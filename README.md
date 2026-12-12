# IPL Auction

Live IPL-style cricket auction: a FastAPI + MongoDB backend (`fastapi-project/`) and a React + Vite frontend (`frontend/`).

## Quick start for a new developer

Prerequisites: Python 3.12, [uv](https://docs.astral.sh/uv/), Node.js 20+ with npm, Docker + Docker Compose.

```bash
# 1. Backend
cd fastapi-project
cp .env.example .env            # then edit: JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, SMTP_* (see its README)
docker compose up -d            # MongoDB (replica set), S3 storage, Grafana/Loki
uv sync                         # install Python dependencies
uv run db-seed                  # create indexes and the admin account from .env
uv run uvicorn backend.main:app --reload --port 8000

# 2. Frontend (new terminal)
cd frontend
npm install                     # install JavaScript dependencies
npm run dev                     # http://localhost:5173
```

Sign in at http://localhost:5173/login with the `ADMIN_EMAIL` / `ADMIN_PASSWORD` you set in `.env`.

More detail: [`fastapi-project/README.md`](fastapi-project/README.md) (environment variables, API, WebSocket protocol) and [`frontend/README.md`](frontend/README.md).
