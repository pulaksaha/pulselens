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
