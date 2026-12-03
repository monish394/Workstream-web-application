> [!NOTE]
> ✨ **Workstream project overview** — includes frontend release notes, backend setup, test flows, and key links.

# Workstream Project Overview

This repository contains the Workstream web application and its API:

- `src/` — Next.js frontend.
- `backend/` — FastAPI backend, database models, and Alembic migrations.

## Frontend Release Notes — Sep 7, 2026

| Service | Version | Date | Target branch |
| :--- | :--- | :--- | :--- |
| **workstream-frontend** | `0.1.0` | Sep 7, 2026 | `main` |

---

## 🎯 Functionality in scope of testing

| # | Task / ticket | Link |
| :-: | :--- | :--- |
| **1** | Zoho Sprints Task #I1011 | [https://sprints.zoho.in/workspace/gadgetsoftware#P7/itemdetails/I1011](https://sprints.zoho.in/workspace/gadgetsoftware#P7/itemdetails/I1011) |

---

## 🔗 Environment & asset links

| Environment / asset | Details | URL |
| :--- | :--- | :--- |
| 🌐 **Base URL (Staging / Production)** | Workstream App (Frontend on Vercel) | [https://workstreamapp.vercel.app/](https://workstreamapp.vercel.app/) |
| ⚡ **Backend Mock Server (API)** | Standalone Mock API Service (Render) | [https://workstream-vek9.onrender.com](https://workstream-vek9.onrender.com) |
| 📁 **Source repository** | Bitbucket (`main` branch) | [https://bitbucket.org/first-task1/workstream.git](https://bitbucket.org/first-task1/workstream.git) |
| 🎨 **Figma design file** | UI/UX Design System & Mockups | [Figma Design System & Mockups](https://www.figma.com/design/1kqN2TkPPTryQ6D6tmF4MH/Design-Files-For-Intern-Onboarding?node-id=0-1&p=f&t=E8a0VOTNz5nzM46f-0) |
| 📖 **QA Test Documentation** | End-to-End Test Plan & Validation Cases | [QA_TEST_DOCUMENTATION.md](./QA_TEST_DOCUMENTATION.md) |

---

## 🔑 QA test accounts & credentials (RBAC)

The environment is pre-configured with test accounts covering all role-based access control (RBAC) tiers:

| Role | Email | Password | Permissions & scope |
| :--- | :--- | :--- | :--- |
| **Admin** | `alice@workstream.io` | `password123` | **Full administrative access**: project create/edit, member management, workflow column setup, admin task directory, global team analytics. |
| **Member** | `bob@workstream.io` | `password123` | **Standard contributor access**: task status updates, Kanban status movement, backlog management, personal task tracking, deliverable execution. |

*Additional seeded accounts (same password `password123`):* `eva@workstream.io` (Admin), `clara@workstream.io` (Member), `david@workstream.io` (Member).

---

## 📋 Release Notes — Scope & Verification Flows

### 1. Authentication Flow
- **Sign In**: Enter email (`alice@workstream.io` or `bob@workstream.io`) and password (`password123`).
- **Feedback**: Instant toast notification confirms successful sign-in or indicates invalid credentials.
- **Route Protection**: Server-side page validation (`getServerSideProps`) blocks unauthenticated access and redirects unauthorized role attempts; direct API calls from unauthenticated users or members targeting admin endpoints return `401 Unauthorized` / `403 Forbidden`.
- **Sign Out**: Logging out prompts a confirmation and triggers a toast alert confirming sign-out.

### 2. Project Details & Kanban Board Flow
- **Header Overview**: View project completion percentage, task counts, and assigned team avatars in a clean, uncluttered header.
- **Project Settings**: Edit project metadata and team member assignments via the unified **"Edit Project"** modal.
- **Board Operations**: Organize and move deliverables across Kanban columns (**To Do**, **In Progress**, **Completed**).
- **Safe Task Removal**: Moving a task to the backlog prompts a confirmation dialog, ensuring items are not removed accidentally.

### 3. Backlog Management & Task Restoration Flow
- **Open Backlog**: Click the **"Backlog"** badge button in the project header to open a minimal, distraction-free popup modal.
- **View Deliverables**: Inspect unassigned or backlogged tasks without cluttering the main Kanban view.
- **Task Restoration**: Clicking **"Restore"** now prompts an explicit confirmation modal. Once confirmed, the deliverable is moved out of the backlog and placed into the **To Do** column on the Kanban board.
- **Admin Actions**: Admins can edit task details or permanently delete backlogged tasks directly from the modal.

### 4. Mobile Responsiveness Flow
- **Header Clearance**: On mobile screens (`<= 768px`), hero headings and page titles have dedicated top clearance (`112px`, +20px breathing room) to prevent any overlap under the fixed navigation bar.
- **Clean Viewport**: Auxiliary announcement pills are hidden on mobile viewports to keep hero content sharp and legible.

---

## 🌟 Core functional highlights

- **Role-based authentication (RBAC)**: NextAuth.js session management, role enforcement (Admin vs. Member), and protected route redirects.
- **Multi-project management**: Workspaces with project deadlines, contributor assignments, automated completion % calculations.
- **Kanban board & backlog**: Workflow columns (**To Do**, **In Progress**, **Completed**, custom columns) with search + multi-criteria filters (priority, assignee, status).
- **Analytics & reporting**: Recharts dashboards (velocity trends, status distributions, priority stratifications, member workload allocations).
- **Activity audit logging**: Chronological, immutable activity timeline (task creation, assignments, status transitions, collaborator comments).

---

## 🛠️ Technical architecture highlights

- **Core technologies**: Next.js (Pages Router) + React 19 + TypeScript (Strict Mode)
- **Design system**: Vanilla CSS with glassmorphism, responsive typography, mobile-friendly layouts
- **Data layer & state**: TanStack React Query (caching + optimistic updates), Zustand (modal state)
- **Form validation**: Zod runtime schema validation across forms and API payloads
- **Resilience**: React Error Boundary integration and self-seeding mock storage fallbacks for zero-setup deployments

---

## 🐍 Backend (FastAPI)

The backend is in `backend/` and uses FastAPI, SQLAlchemy (async), PostgreSQL, Redis, and Alembic. It requires Python 3.13 or newer and [uv](https://docs.astral.sh/uv/).

### Local setup

Start PostgreSQL and Redis, then configure a local `backend/.env` file. Set the database connection (`DATABASE_URL` or the `POSTGRES_*` settings), `REDIS_URL`, application signing keys (`SECRET_KEY` and `token_secret_key`), and `BREVO_SMTP_KEY`. Use your own local values; never commit `.env` files or real credentials.

From the repository root, run:

```powershell
cd backend
uv sync --frozen
uv run alembic upgrade head
uv run python -m app.core.seed
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 4000
```

The API is available at `http://localhost:4000/task_management/api/v1`. Interactive API documentation is at `http://localhost:4000/docs`, and the health endpoint is `http://localhost:4000/health`.

To connect the frontend to this local API, set `NEXT_PUBLIC_API_URL=http://localhost:4000/task_management/api/v1` in the frontend's local environment file. The frontend `.env.example` also documents the mock API option.