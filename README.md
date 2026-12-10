# Reel Intelligence

FastAPI backend and React frontend for analyzing public Instagram Reels.

## Run locally

Install backend requirements in the existing project virtual environment, then start FastAPI:

```bash
cd backend
../.venv/bin/pip install -r requirements.txt
../.venv/bin/uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

In another terminal, install and start the frontend:

```bash
cd frontend
npm install
npm run dev
```

Open the URL printed by Vite (normally `http://localhost:5173`). Configure the frontend API origin in `frontend/.env` using `frontend/.env.example`. Provider credentials remain in `backend/.env`; do not put them in frontend environment variables.

## API integration

- `GET /` returns the API health message and model name.
- `POST /api/analyze-reel` accepts `{"instagram_url": "https://www.instagram.com/reel/..."}`.
- The endpoint is synchronous. The frontend allows up to three minutes for a response and shows a neutral loading state without invented stage progress.
- The current backend response includes Reel metadata, TwelveLabs analysis, comment data, creator profile, hashtag intelligence, and audience demographic availability / sampled-comment language data.
- Recommendations are not returned by the current backend, so the frontend does not invent them or show an empty recommendations page.
- Development CORS allows `localhost:5173` and `127.0.0.1:5173`. Set backend `FRONTEND_ORIGINS` to a comma-separated list of production frontend origins when deploying.

## Verification

```bash
cd backend
../.venv/bin/python -m unittest -v test_intelligence.py
cd ../frontend
npm run build
```

No sanitized full analysis response was available as a fixture when this frontend was added, so the UI does not include fabricated demo results. Use **Load saved report** to open a real, sanitized JSON response from disk; it is parsed locally and labelled **Demo data** without calling Apify or TwelveLabs. Keep provider diagnostics and unnecessary personal data out of any fixture you share.

## Reel prediction engine (backend)

The prediction endpoint accepts a previously returned Reel analysis payload and creator questionnaire. It does not rerun Apify or TwelveLabs. There is no database or saved analysis lookup in this project; clients must pass `analysis` in the request. Optional `historical_analyses` can contain earlier response payloads. Numerical forecasts are forced to `null` until five usable Reel performance samples (the current analysis plus provided history) are available. Optional `posting_history` and `authorized_audience_activity_analytics` can supply account-specific timing evidence.

Configure the prediction provider in `backend/.env` using `backend/.env.example`. The adapter uses the OpenAI-compatible Chat Completions API with non-streaming responses and validates JSON against Pydantic models. Set `PREDICTION_AI_BASE_URL`, `PREDICTION_AI_API_KEY`, and `PREDICTION_AI_MODEL`; `PREDICTION_AI_TIMEOUT_SECONDS` defaults to 120 (allowed: 1–300), and NVIDIA reasoning effort defaults to `none` for this structured response task. No AI SDK dependency is added. Logs include prompt character count, elapsed time, token usage when returned, and schema error paths; prompts, API keys, comments, and creator context are not logged.

Endpoint: `POST /api/predictions/generate`.

For the one-submit flow, use `POST /api/predictions/from-reel` with an `instagram_url` and `creator_context`. The backend runs the existing Reel analysis once, immediately passes its result to the prediction engine, and returns both as `reel_analysis` and `prediction`. This avoids manually copying the analysis response. It still requires the Apify, TwelveLabs, and prediction-provider credentials to be configured.

Example one-submit request:

```json
{
  "instagram_url": "https://www.instagram.com/reel/REEL_ID/",
  "creator_context": {
    "niche": "Fitness",
    "target_audience": "Busy beginners",
    "primary_goal": "Increase engagement",
    "content_language": "English",
    "preferred_content_format": "Voiceover tutorial",
    "audience_timezone": "Asia/Kolkata",
    "available_resources": "Phone camera and resistance band",
    "preferred_video_duration": 30
  }
}
```

Example request:

```json
{
  "analysis": {
    "success": true,
    "instagram": {"views": 1200, "likes": 70, "comments": 8, "caption": "A short home workout #fitness", "hashtags": ["fitness"]},
    "analysis": {"summary": "A short resistance band workout", "category": "Fitness", "scenes": [], "audio": {"transcript": "Start here"}},
    "comments_data": {"comments": [{"text": "Helpful routine", "likes": 2}], "extracted": 1},
    "creator_profile": {"followers_count": 850}
  },
  "creator_context": {
    "niche": "independent fitness coaching",
    "target_audience": "busy beginners who want short home workouts",
    "primary_goal": "Increase engagement",
    "content_language": "English",
    "preferred_content_format": "voiceover tutorial",
    "audience_location": "India",
    "audience_timezone": "Asia/Kolkata",
    "creator_experience": "Two years of coaching",
    "posting_frequency": "Three Reels per week",
    "available_resources": "phone camera, resistance band",
    "preferred_video_duration": 30,
    "content_style": "Practical and encouraging",
    "additional_instructions": "Use beginner-friendly movements."
  },
  "historical_analyses": [],
  "posting_history": [],
  "authorized_audience_activity_analytics": null
}
```

Optional timing evidence fields must only contain account data the caller is authorized to use. General timing estimates are returned with low confidence. No provider or AI model name is hardcoded in application logic.

Run backend tests (including mocked prediction-provider cases) from `backend`:

```bash
../.venv/bin/python -m unittest -v test_intelligence.py test_prediction.py
```
