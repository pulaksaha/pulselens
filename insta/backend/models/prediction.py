from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class CreatorContext(BaseModel):
    model_config = ConfigDict(extra="forbid")

    niche: str = Field(min_length=1, max_length=120)
    target_audience: str = Field(min_length=1, max_length=500)
    primary_goal: str = Field(min_length=1, max_length=120)
    content_language: str = Field(min_length=1, max_length=80)
    preferred_content_format: str = Field(min_length=1, max_length=160)
    audience_location: Optional[str] = Field(default=None, max_length=160)
    audience_timezone: Optional[str] = Field(default=None, max_length=80)
    creator_experience: Optional[str] = Field(default=None, max_length=500)
    posting_frequency: Optional[str] = Field(default=None, max_length=160)
    available_resources: Optional[str] = Field(default=None, max_length=1000)
    preferred_video_duration: Optional[int] = Field(default=None, ge=5, le=600)
    content_style: Optional[str] = Field(default=None, max_length=500)
    additional_instructions: Optional[str] = Field(default=None, max_length=2000)

    @field_validator(
        "niche", "target_audience", "primary_goal", "content_language",
        "preferred_content_format", "audience_location", "audience_timezone",
        "creator_experience", "posting_frequency", "available_resources",
        "content_style", "additional_instructions", mode="before"
    )
    @classmethod
    def trim_text(cls, value):
        return value.strip() if isinstance(value, str) else value


class PostingHistorySample(BaseModel):
    model_config = ConfigDict(extra="forbid")

    posted_at: str = Field(min_length=1, max_length=80)
    timezone: Optional[str] = Field(default=None, max_length=80)
    views: Optional[int] = Field(default=None, ge=0)
    likes: Optional[int] = Field(default=None, ge=0)
    comments: Optional[int] = Field(default=None, ge=0)
    engagement_rate: Optional[float] = Field(default=None, ge=0)


class PredictionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    analysis: dict[str, Any]
    creator_context: CreatorContext
    # The current Reel can be passed as `analysis`; add prior API responses here
    # when historical performance is available. No database is assumed.
    historical_analyses: list[dict[str, Any]] = Field(default_factory=list, max_length=50)
    posting_history: list[PostingHistorySample] = Field(default_factory=list, max_length=100)
    authorized_audience_activity_analytics: Optional[dict[str, Any]] = None


class PredictionFromReelRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    instagram_url: str = Field(min_length=1, max_length=2000)
    creator_context: CreatorContext
    historical_analyses: list[dict[str, Any]] = Field(default_factory=list, max_length=50)
    posting_history: list[PostingHistorySample] = Field(default_factory=list, max_length=100)
    authorized_audience_activity_analytics: Optional[dict[str, Any]] = None


class ContentStrategy(BaseModel):
    recommended_topic: str
    recommended_concept: str
    reason: str
    target_audience: str
    content_format: str
    suggested_duration_seconds: int = Field(ge=5, le=600)


class ScriptScene(BaseModel):
    scene_number: int = Field(ge=1)
    start_seconds: int = Field(ge=0)
    end_seconds: int = Field(gt=0)
    visual_instructions: str
    spoken_dialogue_or_voiceover: str
    on_screen_text: str
    editing_and_transition_instructions: str

    @model_validator(mode="after")
    def check_timestamps(self):
        if self.end_seconds <= self.start_seconds:
            raise ValueError("Scene end_seconds must be after start_seconds.")
        return self


class ReelScript(BaseModel):
    title: str
    duration_seconds: int = Field(ge=5, le=600)
    hook: str
    scenes: list[ScriptScene] = Field(min_length=1, max_length=30)
    background_music_direction: str
    caption: str
    call_to_action: str

    @model_validator(mode="after")
    def check_scene_timeline(self):
        previous_end = 0
        for index, scene in enumerate(self.scenes, start=1):
            if scene.scene_number != index:
                raise ValueError("Script scene numbers must be sequential, starting at 1.")
            if scene.start_seconds < previous_end:
                raise ValueError("Script scenes must be ordered and must not overlap.")
            if scene.end_seconds > self.duration_seconds:
                raise ValueError("Script scene timestamps must fit within duration_seconds.")
            previous_end = scene.end_seconds
        return self


class PostingWindow(BaseModel):
    start_time: str = Field(pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    end_time: str = Field(pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    confidence: Literal["low", "medium", "high"]
    evidence_source: Literal[
        "account_historical_performance",
        "authorized_audience_activity",
        "general_estimate",
        "insufficient_data"
    ]


class UploadSchedule(BaseModel):
    timezone: str
    recommended_days: list[str]
    recommended_time_windows: list[PostingWindow]
    reasoning: str
    confidence: Literal["low", "medium", "high"]
    evidence_source: Literal[
        "account_historical_performance",
        "authorized_audience_activity",
        "general_estimate",
        "insufficient_data"
    ]


class HashtagItem(BaseModel):
    hashtag: str
    reason: str
    relevance: str
    historical_performance_evidence: Optional[str] = None


class HashtagStrategy(BaseModel):
    primary: list[HashtagItem]
    niche: list[HashtagItem]
    discovery: list[HashtagItem]
    reasoning: str


class ImprovementRecommendation(BaseModel):
    area: Literal[
        "previous_weakness", "retain_strength", "opening_hook", "pacing_editing",
        "audio_visuals", "caption_cta", "audience_engagement"
    ]
    recommendation: str
    reason: str
    evidence_reference: str


class NumericRange(BaseModel):
    minimum: float = Field(ge=0)
    maximum: float = Field(ge=0)

    @model_validator(mode="after")
    def check_range(self):
        if self.maximum < self.minimum:
            raise ValueError("maximum must be greater than or equal to minimum.")
        return self


class PerformanceForecast(BaseModel):
    status: Literal["available", "insufficient_historical_data"]
    estimated_views: Optional[NumericRange]
    estimated_engagement_rate: Optional[NumericRange]
    confidence: Literal["low", "medium", "high"]
    assumptions: list[str]
    evidence_used: list[str]
    explanation: str

    @model_validator(mode="after")
    def null_estimates_when_insufficient(self):
        if self.status == "insufficient_historical_data":
            self.estimated_views = None
            self.estimated_engagement_rate = None
        return self


class PredictionResponse(BaseModel):
    success: Literal[True] = True
    prediction_id: str
    creator_context: CreatorContext
    content_strategy: ContentStrategy
    script: ReelScript
    upload_schedule: UploadSchedule
    hashtag_strategy: HashtagStrategy
    improvements: list[ImprovementRecommendation]
    performance_forecast: PerformanceForecast
    limitations: list[str]

    @model_validator(mode="after")
    def match_strategy_and_script_duration(self):
        if self.script.duration_seconds != self.content_strategy.suggested_duration_seconds:
            raise ValueError("Script duration must match the recommended content duration.")
        return self


class PredictionFromReelResponse(BaseModel):
    success: Literal[True] = True
    reel_analysis: dict[str, Any]
    prediction: PredictionResponse


class PredictionProviderUsage(BaseModel):
    prompt_tokens: Optional[int] = None
    completion_tokens: Optional[int] = None
    total_tokens: Optional[int] = None
