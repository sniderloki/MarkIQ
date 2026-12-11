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
From the project root:
```bash
pip install -r requirements.txt
uvicorn backend.main:app --reload
```

Backend API: `http://localhost:8000`

The frontend currently contains navigation and page scaffolds. Live authentication, campaign data, agent execution, approvals, RAG uploads, platform integrations and analytics will be connected in subsequent implementation phases. Dashboard metrics are intentionally shown as unavailable rather than fabricated.
