# Workstream

Workstream is a project and task management application with a Next.js frontend and a FastAPI backend.

## Application

- **Frontend:** Next.js, React, TypeScript, TanStack Query, Zustand, and Zod.
- **Backend:** FastAPI, SQLAlchemy (async), PostgreSQL, Redis, and Alembic.
- **API base path:** `/task_management/api/v1`

The frontend can use its built-in mock API for local UI development or connect to the FastAPI backend.

## Repository layout

- `src/` — Next.js frontend.
- `backend/` — FastAPI application, database models, migrations, and backend tests.
- `public/` — static frontend assets.

## Requirements

- Node.js and npm.
- Python 3.13 or newer and [uv](https://docs.astral.sh/uv/).
- PostgreSQL and Redis to run the backend.

## Run the frontend

From the repository root:

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

The frontend runs at `http://localhost:3000`. The example environment file uses the mock API by default. To use the local backend instead, set this in `.env.local`:

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:4000/task_management/api/v1
```

## Run the backend

Start PostgreSQL and Redis, then create `backend/.env` with your local configuration. Configure the database with `DATABASE_URL` or the `POSTGRES_*` settings, set `REDIS_URL`, provide application signing keys, and set `BREVO_SMTP_KEY` for the backend email configuration.

From the repository root, run:

```powershell
Set-Location backend
uv sync --frozen
uv run alembic upgrade head
uv run python -m app.core.seed
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 4000
```

The backend runs at `http://localhost:4000`. Interactive API documentation is available at `http://localhost:4000/docs`, and the health endpoint is `http://localhost:4000/health`.

## Environment and credentials

Keep local environment files such as `.env`, `.env.local`, and `backend/.env` out of version control. Use `.env.example` for frontend variable names, and configure backend settings locally. Never put real API keys, passwords, SMTP credentials, or signing secrets in source code or documentation.
