# MarkIQ

MarkIQ is an AI-powered digital marketing automation platform starter.

## Existing backend modules
- `backend/` — FastAPI application
- `agents/` — Research, Strategy, Content and Optimization agents
- `orchestrator/` — agent workflow coordination
- `ai_services/` — Ollama and RAG service placeholders
- `campaign/` — human approval and campaign execution
- `ml_engine/` — analytics, prediction and evaluation
- `database/` — current database connection and starter schema

## Frontend
The `frontend/` directory contains the React + Vite dashboard scaffold.

### Run frontend
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

### Build frontend
```bash
npm run build
```

### Run backend
From the project root, with your virtual environment active:
```bash
pip install -r requirements.txt
alembic upgrade head          # creates/updates all tables in the DATABASE_URL database
uvicorn backend.main:app --reload
```

- Backend API: `http://localhost:8000`
- Interactive API docs: `http://localhost:8000/docs`
- Database check: `http://localhost:8000/api/health/database`

## Flow
1. Register: creates the user, a workspace (organization), membership and a free trial.
2. Business profile: the Research Agent starts from this.
3. Create a campaign and pick its channels.
4. Run agents: Research → Strategy → Content runs in the background and every step is saved.
5. Approvals: each content item is approved or sent back. Approved items with a date go on the calendar and are queued for publishing.
6. Metrics: add them with `POST /api/campaigns/{id}/metrics` (until platform integrations import them).
7. Analytics and Optimize: a summary, a trend forecast, then the Optimization Agent's recommendations.

See `AGENTS_GUIDE.md` to implement the four agents.

## Not built yet
- Publishing to real platforms and OAuth for platform connections. Connections are recorded with status `pending`, and approved content is queued as `awaiting_integration`.
- PDF and Word parsing in the knowledge base. Only .txt, .md, .csv and .json files are accepted.
- Vector search. Knowledge retrieval currently matches keywords.
- UI for Calendar, Analytics, Knowledge Base, Integrations, Settings and AI Agents. Their API endpoints are done (see `/docs`).


## Campaign creative studio and YouTube setup

Campaigns now support:
- Uploading poster images (JPG, PNG, WEBP) and videos (MP4, MOV, WEBM).
- Generating YouTube title, description, tags and hashtags through the configured local Ollama model.
- Editing the generated metadata and saving a content draft.
- Checking whether a draft is ready for final YouTube publishing review.

Uploads are stored in the backend `uploads/` directory for local development and served from `/uploads`. This local storage is not durable on ephemeral hosting. Before production deployment, move binary assets to a private Supabase Storage bucket and store signed/controlled URLs in `content_items.media_urls`.

### Configure YouTube OAuth

1. Open Google Cloud Console and create/select a project.
2. Enable **YouTube Data API v3**.
3. Configure the OAuth consent screen. During development, add the Google account that owns the YouTube channel as a test user if the app is in Testing.
4. Create an OAuth Client ID of type **Web application**.
5. Add this exact authorized redirect URI:
   `http://127.0.0.1:8000/api/integrations/youtube/callback`
6. Copy the OAuth Client ID and Client Secret into the backend root `.env`:
   - `YOUTUBE_CLIENT_ID`
   - `YOUTUBE_CLIENT_SECRET`
7. Generate a Fernet encryption key:
   `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`
   Set it as `YOUTUBE_TOKEN_ENCRYPTION_KEY`. Back it up securely; losing it makes stored tokens undecryptable.
8. Keep `YOUTUBE_REDIRECT_URI` identical to the URI registered in Google Cloud.
9. Restart FastAPI and open **Integrations → Connect YouTube**.

MarkIQ requests `youtube.upload` and `youtube.readonly` scopes. OAuth uses offline access so the server can refresh access tokens for future publishing. Tokens are encrypted before they are saved in `platform_connections`.

### Current YouTube boundary

This build connects the channel, stores encrypted credentials, creates content drafts, stores YouTube metadata, and checks readiness. It deliberately does **not** call `videos.insert` or publish a video. The final publishing action, resumable upload worker, thumbnail upload, token refresh handling, and publishing status reconciliation are a separate release step. YouTube's video upload endpoint requires OAuth and a media upload request; a metadata-only request is not a publish operation. See the official [YouTube videos.insert documentation](https://developers.google.com/youtube/v3/docs/videos/insert) and [Google web-server OAuth guide](https://developers.google.com/identity/protocols/oauth2/web-server).

The local upload limit defaults to 512 MB (`MAX_UPLOAD_MB`). Increase it deliberately only after configuring reverse-proxy request limits and durable object storage. The YouTube API itself supports larger uploads, but this application does not yet implement resumable uploads.

### Caption generation

Caption generation uses Ollama and the configured `OLLAMA_MODEL`. Start Ollama and pull the model configured in `.env` before using the Generate Caption action. Generated copy is a draft; review facts, claims, title, description and tags before saving.
