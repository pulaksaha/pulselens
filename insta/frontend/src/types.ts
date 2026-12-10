export interface InstagramData {
  url?: string | null;
  creator?: string | null;
  caption?: string | null;
  likes?: number | null;
  comments?: number | null;
  views?: number | null;
  duration_seconds?: number | null;
  hashtags?: string[] | null;
}

export interface Scene {
  start_seconds?: number;
  end_seconds?: number;
  description?: string;
  actions?: string[];
  objects?: string[];
  on_screen_text?: string[];
}

export interface VideoAnalysis {
  title?: string;
  summary?: string;
  language?: string;
  category?: string;
  scenes?: Scene[];
  audio?: {
    transcript?: string;
    music_and_sounds?: string;
    speaker_descriptions?: string[];
  };
  sentiment_and_tone?: string;
  content_intent?: string;
  narrative_structure?: string;
  marketing?: {
    brand_or_product?: string;
    call_to_action?: string;
    techniques?: string[];
  };
  notable_observations?: string[];
  uncertainties?: string[];
  recommendations?: string[] | Record<string, unknown>;
}

export interface CreatorProfile {
  username?: string | null;
  display_name?: string | null;
  biography?: string | null;
  profile_picture_url?: string | null;
  followers_count?: number | null;
  following_count?: number | null;
  posts_count?: number | null;
  external_links?: string[];
  is_verified?: boolean | null;
  is_private?: boolean | null;
  availability?: 'available' | 'partial' | 'unavailable' | string;
  missing_fields?: string[];
  error?: string;
}

export interface Comment {
  id?: string | number | null;
  text?: string | null;
  author?: string | null;
  timestamp?: string | null;
  likes?: number | null;
  reply_count?: number | null;
  is_reply?: boolean | null;
}

export interface CommentLanguageData {
  status?: string;
  label?: string;
  method?: string;
  sample_size?: number;
  data?: Array<{
    language_or_script?: string;
    count?: number;
    share?: number;
  }>;
}

export interface AnalysisResponse {
  success?: boolean;
  instagram?: InstagramData;
  model?: string;
  analysis?: VideoAnalysis;
  finish_reason?: string;
  transcript_available?: boolean;
  creator_profile?: CreatorProfile;
  hashtag_intelligence?: {
    extracted_hashtags?: Array<string | { hashtag?: string; normalized?: string }>;
    categories?: Record<string, string[]>;
    main_content_niche?: string | null;
    niche_evidence?: {
      video_analysis_category?: string | null;
      caption_used?: boolean;
      hashtag_category_signals?: string[];
    };
    suggested_hashtags?: string[];
    suggestion_source?: string;
    trend_data_checked?: boolean;
    historical_frequency?: unknown;
  };
  audience_demographics?: {
    age_distribution?: { status?: string; reason?: string };
    gender_distribution?: { status?: string; reason?: string };
    geographic_distribution?: { status?: string; reason?: string };
    comment_language_distribution?: CommentLanguageData;
  };
  comments_data?: {
    requested?: number;
    extracted?: number;
    comments?: Comment[];
    diagnostics?: {
      errors?: Array<{ error?: string; message?: string; comments_count?: number; shown?: number; need?: string }>;
    };
  };
  recommendations?: unknown;
}

export interface CreatorQuestionnaire {
  niche: string;
  target_audience: string;
  primary_goal: string;
  content_language: string;
  preferred_content_format: string;
  audience_timezone?: string;
  available_resources?: string;
  preferred_video_duration?: number;
}

export interface PredictionScene {
  scene_number: number;
  start_seconds: number;
  end_seconds: number;
  visual_instructions: string;
  spoken_dialogue_or_voiceover: string;
  on_screen_text: string;
  editing_and_transition_instructions: string;
}

export interface PredictionResponse {
  success: true;
  prediction_id: string;
  creator_context: CreatorQuestionnaire & Record<string, unknown>;
  content_strategy: {
    recommended_topic: string;
    recommended_concept: string;
    reason: string;
    target_audience: string;
    content_format: string;
    suggested_duration_seconds: number;
  };
  script: {
    title: string;
    duration_seconds: number;
    hook: string;
    scenes: PredictionScene[];
    background_music_direction: string;
    caption: string;
    call_to_action: string;
  };
  upload_schedule: {
    timezone: string;
    recommended_days: string[];
    recommended_time_windows: Array<{
      start_time: string;
      end_time: string;
      confidence: 'low' | 'medium' | 'high';
      evidence_source: string;
    }>;
    reasoning: string;
    confidence: 'low' | 'medium' | 'high';
    evidence_source: string;
  };
  hashtag_strategy: {
    primary: PredictionHashtag[];
    niche: PredictionHashtag[];
    discovery: PredictionHashtag[];
    reasoning: string;
  };
  improvements: Array<{
    area: string;
    recommendation: string;
    reason: string;
    evidence_reference: string;
  }>;
  performance_forecast: {
    status: 'available' | 'insufficient_historical_data';
    estimated_views: { minimum: number; maximum: number } | null;
    estimated_engagement_rate: { minimum: number; maximum: number } | null;
    confidence: 'low' | 'medium' | 'high';
    assumptions: string[];
    evidence_used: string[];
    explanation: string;
  };
  limitations: string[];
}

export interface PredictionHashtag {
  hashtag: string;
  reason: string;
  relevance: string;
  historical_performance_evidence: string | null;
}

export interface PredictionFromReelResponse {
  success: true;
  reel_analysis: AnalysisResponse;
  prediction: PredictionResponse;
}
