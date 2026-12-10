
import json
import logging
import os
import re
import unicodedata
from urllib.parse import urlparse

from apify_client import ApifyClient
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from backend.models.prediction import (
    PredictionFromReelRequest,
    PredictionFromReelResponse,
    PredictionRequest,
    PredictionResponse,
)
from backend.services.prediction_engine import (
    PredictionConfigurationError,
    PredictionOutputError,
    PredictionProviderError,
    PredictionProviderTimeout,
    generate_prediction,
)
from twelvelabs import TwelveLabs
from twelvelabs.types import (
    AnalyzePromptV2,
    SyncResponseFormat,
    VideoContext_Url,
)

load_dotenv()

app = FastAPI(title="Instagram Video Analyzer")
frontend_origins = [
    origin.strip() for origin in os.getenv(
        "FRONTEND_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",") if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=frontend_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"]
)

ACTOR_ID = "apify/instagram-reel-scraper"
PROFILE_ACTOR_ID = "apify/instagram-profile-scraper"
COMMENT_ACTOR_ID = "nologin/instagram-comments-scraper"
COMMENTS_LIMIT = int(os.getenv("COMMENTS_LIMIT", "200"))
MODEL_NAME = "pegasus1.6"

if COMMENTS_LIMIT < 1:
    raise ValueError("COMMENTS_LIMIT must be at least 1.")

logger = logging.getLogger(__name__)

ANALYSIS_SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string"},
        "summary": {"type": "string"},
        "language": {"type": "string"},
        "category": {"type": "string"},

        "scenes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "start_seconds": {"type": "number"},
                    "end_seconds": {"type": "number"},
                    "description": {"type": "string"},
                    "actions": {
                        "type": "array",
                        "items": {"type": "string"}
                    },
                    "objects": {
                        "type": "array",
                        "items": {"type": "string"}
                    },
                    "on_screen_text": {
                        "type": "array",
                        "items": {"type": "string"}
                    }
                },
                "required": [
                    "start_seconds",
                    "end_seconds",
                    "description",
                    "actions",
                    "objects",
                    "on_screen_text"
                ]
            }
        },

        "audio": {
            "type": "object",
            "properties": {
                "transcript": {"type": "string"},
                "music_and_sounds": {"type": "string"},
                "speaker_descriptions": {
                    "type": "array",
                    "items": {"type": "string"}
                }
            },
            "required": [
                "transcript",
                "music_and_sounds",
                "speaker_descriptions"
            ]
        },

        "sentiment_and_tone": {"type": "string"},
        "content_intent": {"type": "string"},
        "narrative_structure": {"type": "string"},

        "marketing": {
            "type": "object",
            "properties": {
                "brand_or_product": {"type": "string"},
                "call_to_action": {"type": "string"},
                "techniques": {
                    "type": "array",
                    "items": {"type": "string"}
                }
            },
            "required": [
                "brand_or_product",
                "call_to_action",
                "techniques"
            ]
        },

        "notable_observations": {
            "type": "array",
            "items": {"type": "string"}
        },

        "uncertainties": {
            "type": "array",
            "items": {"type": "string"}
        }
    },
    "required": [
        "title",
        "summary",
        "language",
        "category",
        "scenes",
        "audio",
        "sentiment_and_tone",
        "content_intent",
        "narrative_structure",
        "marketing",
        "notable_observations",
        "uncertainties"
    ]
}


PROMPT = """
Analyze the entire Instagram Reel comprehensively.

Examine:

1. Complete video summary and main subject.
2. Individual scenes with approximate start and end timestamps.
3. Objects, people, products and visible activities.
4. On-screen text and captions.
5. Spoken dialogue and its best-effort transcript.
6. Background music, sound effects and audio characteristics.
7. Narrative structure and storytelling.
8. Content category and creator's apparent communication intent.
9. Overall sentiment and observable emotional expressions.
10. Brand promotion, marketing techniques and calls to action.
11. Other important visual or contextual observations.

IMPORTANT:
- Analyse the entire video.
- Distinguish spoken dialogue from on-screen text.
- Do not invent dialogue or events.
- Distinguish visible expressions from assumptions about actual emotions.
- Use approximate timestamps in seconds.
- State uncertainty when something cannot be determined.
- Return the result matching the provided JSON schema.
"""


class ReelRequest(BaseModel):
    instagram_url: str


def validate_instagram_url(url: str):
    parsed = urlparse(url.strip())

    if parsed.scheme not in {"http", "https"}:
        raise HTTPException(400, "Invalid URL scheme.")

    if parsed.hostname not in {"instagram.com", "www.instagram.com"}:
        raise HTTPException(400, "Please provide an Instagram URL.")

    if not re.search(r"/(?:reels?|p)/", parsed.path, re.IGNORECASE):
        raise HTTPException(400, "Please provide an Instagram Reel URL.")


def extract_reel(url: str):
    token = os.getenv("APIFY_API_TOKEN")

    if not token:
        raise HTTPException(500, "APIFY_API_TOKEN is missing.")

    client = ApifyClient(token)

    try:
        run = client.actor(ACTOR_ID).call(
            run_input={
                "username": [url],
                "includeTranscript": True,
                "includeDownloadedVideo": False
            }
        )

        dataset_id = getattr(run, "default_dataset_id", None)

        if not dataset_id and isinstance(run, dict):
            dataset_id = run.get("defaultDatasetId")

        if not dataset_id:
            raise RuntimeError("Apify did not return a dataset ID.")

        items = list(
            client.dataset(dataset_id).iterate_items()
        )

        if not items:
            raise RuntimeError("No Reel data was returned.")

        reel = items[0]

        if reel.get("error"):
            raise RuntimeError(f"Instagram extraction error: {reel['error']}")

        video_url = reel.get("videoUrl")

        if not video_url:
            raise RuntimeError("Apify did not return a downloadable video URL.")

        return reel, video_url

    except HTTPException:
        raise
    except Exception as exc:
        logger.error(
            "Apify Reel extraction failed: actor_id=%s error_type=%s",
            ACTOR_ID, type(exc).__name__
        )
        raise HTTPException(
            502,
            f"Apify extraction failed: {str(exc)[:300]}"
        ) from exc


def extract_comments(url: str, limit: int = COMMENTS_LIMIT):
    token = os.getenv("APIFY_API_TOKEN")

    if not token:
        raise HTTPException(500, "APIFY_API_TOKEN is missing.")

    client = ApifyClient(token)

    try:
        run = client.actor(COMMENT_ACTOR_ID).call(
            run_input={
                "directUrls": [url],
                "resultsLimit": limit,
                "sortOrder": "newest",
                "maxPostsPerProfile": 1,
                "includeCommenterProfiles": False,
                "includeNestedComments": False,
                "includeHidden": False
            }
        )

        run_data = dict(run)
        dataset_id = getattr(run, "default_dataset_id", None)

        if not dataset_id:
            dataset_id = run_data.get("defaultDatasetId")

        if not dataset_id:
            raise RuntimeError("Comment scraper did not return a dataset ID.")

        items = list(client.dataset(dataset_id).iterate_items())
        comments = []
        error_rows = []
        unknown_rows = 0
        duplicate_rows = 0
        seen_ids = set()

        for item in items:
            logger.debug("Raw comment Actor dataset item: %s", json.dumps(item, default=str))
            if not isinstance(item, dict):
                unknown_rows += 1
                continue

            if item.get("error"):
                error_rows.append({
                    "error": item.get("error"),
                    "message": item.get("message") or item.get("errorDescription"),
                    "comments_count": item.get("commentsCount"),
                    "shown": item.get("shown"),
                    "need": item.get("need")
                })
                continue

            text = item.get("text")
            if text is None:
                unknown_rows += 1
                continue

            comment_id = item.get("id") or item.get("pk")
            dedupe_key = (
                ("id", str(comment_id)) if comment_id is not None else
                ("fields", str(text), str(item.get("ownerUsername")),
                 str(item.get("createdAt") or item.get("timestamp")))
            )
            if dedupe_key in seen_ids:
                duplicate_rows += 1
                continue
            if len(comments) >= limit:
                continue
            seen_ids.add(dedupe_key)

            comments.append({
                "id": comment_id,
                "text": text,
                "author": item.get("ownerUsername") or item.get("username"),
                "timestamp": item.get("createdAt") or item.get("timestamp"),
                "likes": item.get("likes", item.get("likesCount")),
                "reply_count": item.get("repliesCount", item.get("replyCount")),
                "is_reply": item.get("isReply")
            })

        diagnostics = {
            "actor_id": COMMENT_ACTOR_ID,
            "run_id": run_data.get("id"),
            "run_status": run_data.get("status"),
            "run_status_message": run_data.get("statusMessage"),
            "requested_limit": limit,
            "default_dataset_id": dataset_id,
            "dataset_item_count": len(items),
            "actual_comment_count": len(comments),
            "duplicate_item_count": duplicate_rows,
            "pagination_completed": run_data.get("paginationCompleted"),
            "termination_reason": run_data.get("terminationReason"),
            "errors": error_rows,
            "unclassified_item_count": unknown_rows
        }
        logger.info(
            "Comment Actor completed: %s",
            json.dumps({key: value for key, value in diagnostics.items() if key != "errors"})
        )
        if error_rows:
            logger.info("Comment Actor reported non-comment rows: %s", json.dumps(error_rows))

        return {"comments": comments, "diagnostics": diagnostics}

    except HTTPException:
        raise
    except Exception as exc:
        logger.error(
            "Apify comment extraction failed: actor_id=%s error_type=%s",
            COMMENT_ACTOR_ID, type(exc).__name__
        )
        raise HTTPException(
            502,
            f"Apify comment extraction failed: {str(exc)[:300]}"
        ) from exc


def _external_links(profile: dict) -> list:
    links = []
    for value in [profile.get("externalUrl"), *(profile.get("externalUrls") or [])]:
        if isinstance(value, str):
            link = value
        elif isinstance(value, dict):
            link = value.get("url") or value.get("lynx_url") or value.get("value")
        else:
            link = None
        if link and link not in links:
            links.append(link)
    return links


def extract_creator_profile(reel: dict):
    """Reuse Reel owner metadata, filling missing public fields from one profile run."""
    owner = reel.get("owner") if isinstance(reel.get("owner"), dict) else {}
    username = reel.get("ownerUsername") or owner.get("username")
    profile = {
        "username": username,
        "display_name": reel.get("ownerFullName") or owner.get("fullName"),
        "biography": reel.get("ownerBiography") or owner.get("biography"),
        "profile_picture_url": reel.get("ownerProfilePicUrl") or owner.get("profilePicUrl"),
        "followers_count": reel.get("ownerFollowersCount", owner.get("followersCount")),
        "following_count": reel.get("ownerFollowingCount", owner.get("followsCount")),
        "posts_count": reel.get("ownerPostsCount", owner.get("postsCount")),
        "external_links": _external_links({
            "externalUrl": reel.get("ownerExternalUrl") or owner.get("externalUrl"),
            "externalUrls": reel.get("ownerExternalUrls") or owner.get("externalUrls")
        }),
        "is_verified": reel.get("ownerIsVerified", owner.get("verified")),
        "is_private": reel.get("ownerIsPrivate", owner.get("private")),
        "availability": "unavailable"
    }

    # The Reel Actor schema supplies owner name and picture but not the other
    # requested profile fields. Only request a profile when one can be identified.
    if not username:
        return profile

    required_profile_values = (
        "display_name", "biography", "followers_count", "following_count",
        "posts_count", "profile_picture_url", "is_verified", "is_private"
    )
    missing_fields = [key for key in required_profile_values if profile.get(key) is None]
    if not missing_fields:
        profile["availability"] = "available"
        return profile

    token = os.getenv("APIFY_API_TOKEN")
    if not token:
        profile["availability"] = "partial"
        return profile

    try:
        client = ApifyClient(token)
        run = client.actor(PROFILE_ACTOR_ID).call(
            run_input={"usernames": [username]}
        )
        run_data = dict(run)
        dataset_id = getattr(run, "default_dataset_id", None) or run_data.get("defaultDatasetId")
        if not dataset_id:
            raise RuntimeError("Profile scraper did not return a dataset ID.")

        items = list(client.dataset(dataset_id).iterate_items())
        data = next((item for item in items if isinstance(item, dict) and not item.get("error")), None)
        if data is None:
            raise RuntimeError("Profile scraper returned no profile record.")

        profile.update({
            "username": data.get("username") or username,
            "display_name": data.get("fullName") or profile["display_name"],
            "biography": data.get("biography") if data.get("biography") is not None else profile["biography"],
            "profile_picture_url": data.get("profilePicUrlHD") or data.get("profilePicUrl") or profile["profile_picture_url"],
            "followers_count": data.get("followersCount") if data.get("followersCount") is not None else profile["followers_count"],
            "following_count": data.get("followsCount") if data.get("followsCount") is not None else profile["following_count"],
            "posts_count": data.get("postsCount") if data.get("postsCount") is not None else profile["posts_count"],
            "external_links": list(dict.fromkeys(profile["external_links"] + _external_links(data))),
            "is_verified": data.get("verified") if data.get("verified") is not None else profile["is_verified"],
            "is_private": data.get("private") if data.get("private") is not None else profile["is_private"]
        })
        profile["missing_fields"] = [key for key in (
            "display_name", "biography", "profile_picture_url",
            "followers_count", "following_count", "posts_count",
            "is_verified", "is_private"
        ) if profile.get(key) is None]
        profile["availability"] = "partial" if profile["missing_fields"] else "available"
        return profile
    except Exception as exc:
        logger.warning(
            "Creator profile extraction failed for username %s (%s)",
            username,
            type(exc).__name__
        )
        profile["availability"] = "partial"
        profile["error"] = "Public profile details could not be retrieved."
        return profile


HASHTAG_CATEGORY_TERMS = {
    "fashion_lifestyle": {
        "fashion", "style", "ootd", "outfit", "beauty", "skincare", "makeup",
        "lifestyle", "wellness", "home", "interior", "travelstyle"
    },
    "entertainment": {
        "comedy", "funny", "meme", "memes", "music", "dance", "movie", "movies",
        "film", "gaming", "games", "entertainment"
    },
    "trending_general": {"viral", "trending", "reels", "explore", "fyp", "love", "instagood"},
    "content_niche": {
        "fitness", "workout", "food", "recipe", "cooking", "tech", "technology",
        "education", "photography", "art", "business", "parenting", "fitnessmotivation"
    },
    "location_related": {
        "india", "mumbai", "delhi", "london", "paris", "newyork", "nyc", "tokyo",
        "california", "usa", "uk", "canada", "australia"
    }
}

SUGGESTED_HASHTAGS_BY_TOPIC = {
    "fitness": ["#fitnessmotivation", "#workout", "#healthylifestyle"],
    "food": ["#foodie", "#homecooking", "#easyrecipes"],
    "travel": ["#travelinspiration", "#travelguide", "#exploremore"],
    "fashion": ["#styleinspiration", "#outfitideas", "#personalstyle"],
    "beauty": ["#beautytips", "#skincareroutine", "#makeuplook"],
    "technology": ["#techreview", "#techtips", "#innovation"],
    "education": ["#learnsomething", "#educationalcontent", "#howto"],
    "entertainment": ["#comedyreels", "#funnyvideos", "#entertainment"]
}


def _normalize_hashtag(value: str) -> str:
    return unicodedata.normalize("NFKC", value.lstrip("#")).casefold()


def _extract_hashtags(caption: str, actor_hashtags=None) -> list:
    raw_tags = re.findall(r"#([\w\u200c\u200d]+)", caption or "", flags=re.UNICODE)
    if isinstance(actor_hashtags, list):
        raw_tags.extend(actor_hashtags)
    elif isinstance(actor_hashtags, str):
        raw_tags.append(actor_hashtags)
    tags, seen = [], set()
    for raw in raw_tags:
        if not isinstance(raw, str) or not raw.strip():
            continue
        display = "#" + raw.strip().lstrip("#")
        normalized = _normalize_hashtag(display)
        if normalized and normalized not in seen:
            seen.add(normalized)
            tags.append({"hashtag": display, "normalized": normalized})
    return tags


def build_hashtag_intelligence(caption: str, actor_hashtags, analysis: dict) -> dict:
    tags = _extract_hashtags(caption, actor_hashtags)
    categories = {
        "content_niche": [],
        "fashion_lifestyle": [],
        "entertainment": [],
        "trending_general": [],
        "location_related": [],
        "brand_product_related": [],
        "other": []
    }
    marketing = analysis.get("marketing") if isinstance(analysis.get("marketing"), dict) else {}
    brand_text = str(marketing.get("brand_or_product") or "").casefold().strip()
    if (brand_text in {"none", "no brand", "unknown", "not applicable", "n/a"}
            or "no brand" in brand_text or "no product" in brand_text):
        brand_text = ""
    for item in tags:
        tag = item["normalized"]
        matched = [name for name, words in HASHTAG_CATEGORY_TERMS.items() if tag in words]
        if brand_text and tag in re.findall(r"[\w]+", brand_text):
            matched.append("brand_product_related")
        if not matched:
            matched = ["other"]
        for category in matched:
            categories[category].append(item["hashtag"])

    caption_lower = (caption or "").casefold()
    analysis_text = " ".join(str(analysis.get(key) or "") for key in ("category", "summary", "content_intent")).casefold()
    combined = " ".join([caption_lower, analysis_text, " ".join(item["normalized"] for item in tags)])
    niche = analysis.get("category") or None
    hashtag_topic_signals = [name for name, words in HASHTAG_CATEGORY_TERMS.items()
                             if name in {"content_niche", "fashion_lifestyle", "entertainment"}
                             and any(item["normalized"] in words for item in tags)]
    if not niche:
        for topic in SUGGESTED_HASHTAGS_BY_TOPIC:
            if topic in combined or any(topic in item["normalized"] for item in tags):
                niche = topic.title()
                break

    suggestion_key = next((topic for topic in SUGGESTED_HASHTAGS_BY_TOPIC if topic in combined), None)
    suggestions = [tag for tag in SUGGESTED_HASHTAGS_BY_TOPIC.get(suggestion_key, [])
                   if _normalize_hashtag(tag) not in {item["normalized"] for item in tags}]

    return {
        "extracted_hashtags": tags,
        "categories": categories,
        "main_content_niche": niche,
        "niche_evidence": {
            "video_analysis_category": analysis.get("category"),
            "caption_used": bool(caption),
            "hashtag_category_signals": hashtag_topic_signals
        },
        "suggested_hashtags": suggestions,
        "suggestion_source": "rule_based_from_caption_and_video_analysis",
        "trend_data_checked": False,
        "historical_frequency": None
    }


def _comment_language(text: str) -> str:
    letters = [char for char in text if char.isalpha()]
    if not letters:
        return "undetermined"
    script_counts = {}
    for char in letters:
        name = unicodedata.name(char, "")
        script = next((candidate for candidate in (
            "ARABIC", "CYRILLIC", "DEVANAGARI", "GREEK", "HEBREW",
            "HIRAGANA", "KATAKANA", "HANGUL", "THAI", "CJK"
        ) if candidate in name), "LATIN" if "LATIN" in name else "OTHER")
        script_counts[script] = script_counts.get(script, 0) + 1
    script, count = max(script_counts.items(), key=lambda pair: pair[1])
    if count / len(letters) < 0.6:
        return "mixed/undetermined"
    script_labels = {
        "ARABIC": "Arabic-script (language uncertain)",
        "CYRILLIC": "Cyrillic-script (language uncertain)",
        "DEVANAGARI": "Devanagari-script (language uncertain)",
        "GREEK": "Greek-script",
        "HEBREW": "Hebrew-script",
        "HIRAGANA": "Japanese-script",
        "KATAKANA": "Japanese-script",
        "HANGUL": "Korean-script",
        "THAI": "Thai-script",
        "CJK": "CJK-script (language uncertain)"
    }
    return script_labels.get(script, "Latin-script (language uncertain)")


def build_audience_demographics(comments: list) -> dict:
    counts = {}
    for comment in comments:
        language = _comment_language(str(comment.get("text") or ""))
        counts[language] = counts.get(language, 0) + 1
    total = sum(counts.values())
    distribution = [
        {"language_or_script": name, "count": count,
         "share": round(count / total, 3) if total else 0}
        for name, count in sorted(counts.items(), key=lambda pair: (-pair[1], pair[0]))
    ]
    unavailable = {
        "status": "unavailable",
        "reason": "Requires authorized Instagram Insights data; public Reel data does not provide this demographic."
    }
    return {
        "age_distribution": dict(unavailable),
        "gender_distribution": dict(unavailable),
        "geographic_distribution": dict(unavailable),
        "comment_language_distribution": {
            "status": "estimated_from_sampled_comments",
            "label": "Language/script distribution of sampled comments",
            "sample_size": len(comments),
            "method": "Unicode script classification; Latin-script language is left uncertain.",
            "data": distribution
        }
    }


def analyze_video(video_url: str, transcript: str = None):
    api_key = os.getenv("TWELVELABS_API_KEY")

    if not api_key:
        raise HTTPException(500, "TWELVELABS_API_KEY is missing.")

    client = TwelveLabs(api_key=api_key)
    analysis_prompt = PROMPT
    if transcript and transcript.strip():
        analysis_prompt += f"""VERIFIED SPEECH TRANSCRIPT:{transcript}Use this transcript to improve your understanding.Do not invent dialogue or confuse speech with on-screen text."""
    try:
        response = client.analyze(
            model_name=MODEL_NAME,
            video=VideoContext_Url(url=video_url),
            prompt_v_2=AnalyzePromptV2(
                input_text=analysis_prompt
            ),
            response_format=SyncResponseFormat(
                type="json_schema",
                json_schema=ANALYSIS_SCHEMA
            ),
            temperature=0.2,
            max_tokens=8192
        )

        raw_data = response.data

        logger.info(
            "TwelveLabs analysis returned: finish_reason=%s output_length=%d provider_error=%s",
            getattr(response, "finish_reason", "unknown"),
            len(str(raw_data)) if raw_data else 0,
            bool(getattr(response, "error", None))
        )

        if isinstance(raw_data, str):
            analysis = json.loads(raw_data)
        else:
            analysis = raw_data or {}

        return {
            "analysis": analysis,
            "finish_reason": str(
                getattr(response, "finish_reason", "unknown")
            )
        }

    except json.JSONDecodeError as exc:
        logger.error(
            "TwelveLabs returned invalid JSON: error_type=%s output_length=%d",
            type(exc).__name__, len(str(raw_data)) if raw_data else 0
        )
        raise HTTPException(
            502,
            "TwelveLabs returned invalid JSON."
        ) from exc
    except Exception as exc:
        logger.error("TwelveLabs analysis failed: error_type=%s", type(exc).__name__)
        raise HTTPException(
            502,
            f"TwelveLabs analysis failed: {str(exc)[:300]}"
        ) from exc


@app.get("/")
def home():
    return {
        "message": "Instagram Video Analyzer API is running.",
        "model": MODEL_NAME
    }


@app.post("/api/analyze-reel")
def analyze_reel(request: ReelRequest):
    return analyze_reel_data(request.instagram_url)


def analyze_reel_data(instagram_url: str):
    """Run the existing extraction and video analysis pipeline exactly once."""
    validate_instagram_url(instagram_url)

    # Stage 1: Extract Instagram video
    reel, video_url = extract_reel(instagram_url)
    comments_result = extract_comments(instagram_url, limit=COMMENTS_LIMIT)
    creator_profile = extract_creator_profile(reel)
    transcript = reel.get("transcript")

    # Stage 2: Analyse video with TwelveLabs
    result = analyze_video(video_url, transcript)
    hashtag_intelligence = build_hashtag_intelligence(
        reel.get("caption") or "",
        reel.get("hashtags"),
        result["analysis"]
    )
    audience_demographics = build_audience_demographics(comments_result["comments"])

    # Stage 3: Return complete response
    return {
        "success": True,
        "instagram": {
            "url": reel.get("url"),
            "creator": reel.get("ownerUsername"),
            "caption": reel.get("caption"),
            "likes": reel.get("likesCount"),
            "comments": reel.get("commentsCount"),
            "views": reel.get("videoPlayCount") or reel.get("igPlayCount"),
            "duration_seconds": reel.get("videoDuration"),
            "hashtags": reel.get("hashtags") or []
        },
        "model": MODEL_NAME,
        "analysis": result["analysis"],
        "finish_reason": result["finish_reason"],
        "transcript_available": bool(transcript),
        "creator_profile": creator_profile,
        "hashtag_intelligence": hashtag_intelligence,
        "audience_demographics": audience_demographics,
        "comments_data": {
            "requested": COMMENTS_LIMIT,
            "extracted": len(comments_result["comments"]),
            "comments": comments_result["comments"],
            "diagnostics": comments_result["diagnostics"]
        }
    }


@app.post("/api/predictions/generate", response_model=PredictionResponse)
def generate_reel_prediction(request: PredictionRequest):
    """Generate a next-Reel plan from a previously returned analysis payload."""
    try:
        return generate_prediction(request)
    except HTTPException:
        raise
    except PredictionConfigurationError as exc:
        logger.error("Prediction provider configuration unavailable: %s", str(exc))
        raise HTTPException(503, str(exc)) from exc
    except PredictionProviderTimeout as exc:
        logger.warning("Prediction provider timed out.")
        raise HTTPException(504, str(exc)) from exc
    except PredictionProviderError as exc:
        logger.warning("Prediction provider request failed: %s", str(exc))
        raise HTTPException(502, str(exc)) from exc
    except PredictionOutputError as exc:
        logger.warning("Prediction provider returned invalid structured output.")
        raise HTTPException(502, str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected prediction engine failure.")
        raise HTTPException(500, "Prediction generation failed.") from exc


@app.post(
    "/api/predictions/from-reel",
    response_model=PredictionFromReelResponse
)
def analyze_reel_and_predict(request: PredictionFromReelRequest):
    """Analyze one Reel and immediately generate a prediction from that result."""
    reel_analysis = analyze_reel_data(request.instagram_url)
    prediction_request = PredictionRequest(
        analysis=reel_analysis,
        creator_context=request.creator_context,
        historical_analyses=request.historical_analyses,
        posting_history=request.posting_history,
        authorized_audience_activity_analytics=request.authorized_audience_activity_analytics
    )
    try:
        prediction = generate_prediction(prediction_request)
    except PredictionConfigurationError as exc:
        logger.error("Prediction provider configuration unavailable: %s", str(exc))
        raise HTTPException(503, detail={
            "message": str(exc), "reel_analysis": reel_analysis,
            "prediction_retry_endpoint": "/api/predictions/generate"
        }) from exc
    except PredictionProviderTimeout as exc:
        logger.warning("Prediction provider timed out after Reel analysis completed.")
        raise HTTPException(504, detail={
            "message": str(exc), "reel_analysis": reel_analysis,
            "prediction_retry_endpoint": "/api/predictions/generate"
        }) from exc
    except PredictionProviderError as exc:
        logger.warning("Prediction provider failed after Reel analysis: %s", str(exc))
        raise HTTPException(502, detail={
            "message": str(exc), "reel_analysis": reel_analysis,
            "prediction_retry_endpoint": "/api/predictions/generate"
        }) from exc
    except PredictionOutputError as exc:
        logger.warning("Prediction provider returned invalid output after Reel analysis.")
        raise HTTPException(502, detail={
            "message": str(exc), "reel_analysis": reel_analysis,
            "prediction_retry_endpoint": "/api/predictions/generate"
        }) from exc
    except Exception as exc:
        logger.exception("Unexpected prediction failure after Reel analysis.")
        raise HTTPException(500, "Prediction generation failed after Reel analysis.") from exc

    return {
        "success": True,
        "reel_analysis": reel_analysis,
        "prediction": prediction
    }
