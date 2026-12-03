# Workstream Backend Technical Specification (FastAPI)

This document is the official backend architectural and technical specification for the **Workstream** system. It defines the project domain, PostgreSQL relational schema, Redis caching strategy, dual-token authentication flow, complete API specifications with step-by-step execution flows, standardized error responses across every endpoint, Pydantic models, and automated test coverage guidelines.

---

## 1. Describe What the Project Is

**Workstream** is a web-based collaborative project and task management system designed for teams to organize, track, and complete work across shared workspaces.

### System Overview & Core Workflow

The platform revolves around team members collaborating inside **Projects** to execute **Tasks**:

1. **Workspace Collaboration:** Projects act as containers for related deliverables. An Admin creates a project and assigns team members as collaborators.
2. **Task Lifecycle on Kanban Boards:** Each project contains tasks organized across workflow columns (e.g., *To Do*, *In Progress*, *Completed*). **Only Admins can create tasks**; team members update tasks assigned to them, move tasks across statuses, and post comments. Task priorities are strictly: `low`, `medium`, and `high`.
3. **Audit Trails & Notifications:** Any status transition, task assignment, or comment generates an **Activity** event. Users receive unread notifications that update in real time.
4. **Member Onboarding:** Administrators invite users via email. The system generates an expiring token (48-hour lifespan). Invited users access an activation form to establish their password and activate their account.
5. **Interactive Server-Rendered UI:** The backend integrates **FastAPI with Jinja2 templates and HTMX** to serve interactive HTML components (such as the invitation activation card) directly from the server.
6. **Soft-Delete Architecture:** Every delete operation in the system is a **soft-delete** (`is_deleted = TRUE`) to ensure relational integrity and preserve audit history.

---

### Role-Based Access Control (RBAC) & Permission Matrix

The application enforces strict authorization through two user roles: **Admin** and **Member**.

#### 1. Administrator (`admin`)

- **Organization & User Control:** Only Admins can invite new members, resend pending invitation emails, or soft-delete users from the workspace.
- **Project Ownership:** Only Admins can create new projects, update project collaborator rosters, or soft-delete projects.
- **Workflow Configuration:** Only Admins can create or remove custom Kanban statuses (enforcing a hard system limit of 5 statuses).
- **Task Creation & Management:** Only Admins can create tasks or soft-delete tasks.
- **Super-User Overrides:** Admins can remove any inappropriate comment.

#### 2. Team Member (`member`)

- **Project Collaboration:** Members view projects they belong to and view the workspace user directory.
- **Task Execution:** Members view assigned tasks, update task status, and move tasks through workflow stages.
- **Discussions:** Members can post comments on tasks and soft-delete their own comments.
- **Personal Profile:** Members can update their personal display name, avatar, and password.

---

### Detailed RBAC Permission Matrix

| Functional Area | Operation / Action | Admin | Member | Enforcement / Business Rules |
| --- | --- | --- | --- | --- |
| **Authentication** | Login & Refresh Tokens | ✅ | ✅ | Open to all active accounts |
|  | Self-Registration | ✅ | ✅ | Defaults to `member` role; returns clean confirmation without internal IDs |
|  | Accept Email Invite & Set Password | ✅ | ✅ | Requires valid, unexpired token |
|  | Logout (Revoke Tokens) | ✅ | ✅ | Client passes `access_token` in body; blacklisted in Redis |
| **Users** | View User Directory (`GET /users`) | ✅ | ✅ | Any authenticated user (Cached in Redis) |
|  | Invite New User (`POST /users/invite`) | ✅ | ❌ | **Admin Only** (HTTP 403 for Members) |
|  | Resend Invite (`POST /users/resend-invite`) | ✅ | ❌ | **Admin Only** (User must be `pending`) |
|  | View Single User Profile | ✅ | ✅ | Any authenticated user |
|  | Update Own Profile & Password | ✅ | ✅ | Requires matching `current_password` |
|  | Soft Delete User Account | ✅ | ❌ | **Admin Only** (Sets `is_deleted = true`) |
| **Projects** | List Projects (`GET /projects`) | ✅ | ✅ | Excludes records where `is_deleted = true` |
|  | Create Project (`POST /projects`) | ✅ | ❌ | **Admin Only** (Requires at least 1 collaborator) |
|  | View Project Details & Tasks | ✅ | ✅ | Any authenticated user |
|  | Update Project & Collaborators | ✅ | ❌ | **Admin Only** (Cannot remove member with active tasks) |
|  | Soft Delete Project | ✅ | ❌ | **Admin Only** (Cascades `is_deleted = true` to child tasks) |
| **Tasks** | View & Filter Tasks (`GET /tasks`) | ✅ | ✅ | Filter by project, assignee, status, priority, search |
|  | Create Task (`POST /tasks`) | ✅ | ❌ | **Admin Only** (HTTP 403 for Members) |
|  | View Task Details (`GET /tasks/{id}`) | ✅ | ✅ | Includes threaded comments |
|  | Update Task Status & Details | ✅ | ✅ | Generates status change activity |
|  | Soft Delete Task | ✅ | ❌ | **Admin Only** (Sets `is_deleted = true`) |
| **Comments** | Post Comment on Task | ✅ | ✅ | Appends comment with timestamp |
|  | Soft Delete Own Comment | ✅ | ✅ | Author can soft-delete their own comment |
|  | Soft Delete Another User's Comment | ✅ | ❌ | **Admin Only** (HTTP 403 for Members) |
| **Statuses** | View Workflow Columns (`GET /statuses`) | ✅ | ✅ | Any authenticated user |
|  | Create New Status (`POST /statuses`) | ✅ | ❌ | **Admin Only** (Strict hard cap of 5 statuses max) |
|  | Soft Delete Custom Status | ✅ | ❌ | **Admin Only** (Cannot delete default statuses) |
| **Activities** | View Notification Feed | ✅ | ✅ | Filtered strictly to `user_id` of current user |
|  | Mark Notification(s) as Read | ✅ | ✅ | Single or batch mark-read |

---

## 2. Postgres Schema, Tables & Indexes

Every table includes `created_at`, `updated_at`, and an `is_deleted` flag for soft-delete auditing.

### Table 1: `users`

Stores user identity, role, credentials, and invitation lifecycle state.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique user identifier |
| `email` | `VARCHAR(255)` | **UNIQUE**, **NOT NULL** | User login email |
| `hashed_password` | `VARCHAR(255)` | **NOT NULL** | Bcrypt password hash |
| `name` | `VARCHAR(150)` | **NOT NULL** | Display name |
| `role` | `VARCHAR(20)` | **NOT NULL**, Values: `'admin'`, `'member'` | System permission role |
| `status` | `VARCHAR(20)` | Values: `'active'`, `'pending'`, `'suspended'` | Account activation state |
| `invite_token` | `VARCHAR(255)` | **UNIQUE**, Nullable | Secure token for activation |
| `invite_expires_at` | `TIMESTAMPTZ` | Nullable | Expiration timestamp (48 hours) |
| `avatar` | `VARCHAR(500)` | Nullable | Avatar image URL |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Account creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Last profile update timestamp |
- **Indexes:** `idx_users_email` ON (`email`), `idx_users_invite_token` ON (`invite_token`), `idx_users_is_deleted` ON (`is_deleted`).

---

### Table 2: `projects`

Stores high-level projects grouping tasks and team members.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique project identifier |
| `name` | `VARCHAR(200)` | **NOT NULL** | Project title (min 3 chars) |
| `description` | `TEXT` | Default `''` | Detailed scope and notes |
| `status` | `VARCHAR(30)` | Values: `'active'`, `'completed'`, `'archived'` | Project state |
| `created_by` | `UUID` | **FOREIGN KEY** $\rightarrow$ `users(id)` | Admin creator |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Modification timestamp |
- **Indexes:** `idx_projects_created_by` ON (`created_by`), `idx_projects_is_deleted` ON (`is_deleted`).

---

### Table 3: `project_members` (Junction Table)

Associates users as collaborators on projects.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique membership record identifier |
| `project_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `projects(id)` | Associated project |
| `user_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `users(id)` | Assigned collaborator |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | When member was assigned to project |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Last updated timestamp |
- **Constraints & Indexes:** `UNIQUE(project_id, user_id)`, `idx_pm_project_user` ON (`project_id`, `user_id`).

---

### Table 4: `task_statuses` (Workflow Columns - Max 5 Limit)

Defines dynamic workflow stages on Kanban boards.

> **Clarification for QA:**
> 
> - **`slug` (Backend & DB Key):** URL/code-safe lowercase identifier used in API queries, database keys, and backend logic (e.g. `todo`, `in-progress`, `completed`).
> - **`label` (Frontend & UI Display):** Human-readable text rendered on the screen for users (e.g. `To Do`, `In Progress`, `Completed`).

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique status identifier |
| `slug` | `VARCHAR(50)` | **UNIQUE**, **NOT NULL** | URL & code slug (e.g. `'todo'`) |
| `label` | `VARCHAR(80)` | **NOT NULL** | Badge display text (e.g. `'To Do'`) |
| `color` | `VARCHAR(30)` | Default `'#6366f1'` | Hex color code |
| `is_default` | `BOOLEAN` | Default `FALSE` | System default status |
| `order_num` | `INT` | Values: 1 to 5 | Display order |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Last updated timestamp |
- **Indexes:** `idx_task_statuses_slug` ON (`slug`), `idx_task_statuses_order` ON (`order_num`).

---

### Table 5: `tasks`

The core work item entity.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique task identifier |
| `project_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `projects(id)` | Parent project |
| `title` | `VARCHAR(255)` | **NOT NULL** | Task summary (min 3 chars) |
| `description` | `TEXT` | Default `''` | Requirements and markdown |
| `status_slug` | `VARCHAR(50)` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `task_statuses(slug)` | Current workflow column |
| `priority` | `VARCHAR(20)` | **NOT NULL**, Values: `'low'`, `'medium'`, `'high'` | Task priority |
| `assignee_id` | `UUID` | Nullable, **FOREIGN KEY** $\rightarrow$ `users(id)` | Assigned developer |
| `created_by` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `users(id)` | Task creator (Admin) |
| `due_date` | `TIMESTAMPTZ` | **NOT NULL** | Target deadline |
| `tags` | `TEXT[]` | Default `ARRAY[]::TEXT[]` | Array of label tags |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Modification timestamp |
- **Indexes:** `idx_tasks_project_id` ON (`project_id`), `idx_tasks_assignee_id` ON (`assignee_id`), `idx_tasks_status` ON (`status_slug`), `idx_tasks_priority` ON (`priority`), `idx_tasks_is_deleted` ON (`is_deleted`).

---

### Table 6: `task_comments`

Discussion messages posted on tasks.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique comment ID |
| `task_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `tasks(id)` | Associated task |
| `user_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `users(id)` | Comment author |
| `content` | `TEXT` | **NOT NULL** | Comment text content |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Posted timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Modification timestamp |
- **Indexes:** `idx_comments_task_id` ON (`task_id`), `idx_comments_user_id` ON (`user_id`).

---

### Table 7: `activities` (Simplified)

Real-time audit log and notification events delivered to users.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Audit event ID |
| `user_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `users(id)` | **Recipient user** who sees this notification |
| `actor_name` | `VARCHAR(150)` | **NOT NULL** | Name of user who performed the action |
| `type` | `VARCHAR(50)` | **NOT NULL** | Event type (e.g. `'task_assigned'`) |
| `message` | `TEXT` | **NOT NULL** | Notification text |
| `is_read` | `BOOLEAN` | Default `FALSE` | Unread status |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Event timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Last updated timestamp |
- **Indexes:** `idx_activities_user_read` ON (`user_id`, `is_read`), `idx_activities_created` ON (`created_at` DESC).

---

## 3. External Services - Postgres and Redis

### PostgreSQL

- **Persistent System of Record:** Enforces ACID transaction guarantees, relational constraints, soft-delete filtering (`WHERE is_deleted = FALSE`), and performance indexing.

### Redis (Detailed Implementation Areas)

Redis is utilized across **4 key architectural areas**:

1. **Token Invalidation & Blacklist (`POST /auth/logout`):**
    - Active refresh tokens stored with a 7-day TTL (`refresh:<user_id>`).
    - When a user logs out, the submitted `access_token` is written to a blacklist (`blacklist:<access_token>`) with a TTL matching its remaining lifespan. Any subsequent API request presenting this token is immediately blocked.
    - The user's active refresh token is deleted from Redis immediately.
2. **Rate Limiting (`POST /auth/login`, `POST /auth/register`):**
    - Protects auth endpoints using a sliding-window counter (`ratelimit:ip:<client_ip>`), allowing max 5 attempts per 15 minutes.
3. **Member Directory Caching (`GET /users`):**
    - Stores the serialized user list in key `cache:users:list` with a **10-minute TTL**.
    - **Cache Invalidation:** Automatically cleared (`DEL cache:users:list`) when an Admin invites a user, updates a profile, or soft-deletes an account.
4. **Dashboard Analytics Caching (`GET /analytics/dashboard`):**
    - Caches aggregated analytics data under `cache:analytics:admin` (workspace-wide) and `cache:analytics:user:<user_id>` (personal scope) with a **60-second TTL**.
    - **Cache Invalidation:** Cleared whenever a task's status or priority is updated.

---

## 4. Dual Token Architecture: Access Token & Refresh Token Flow

### The Two Tokens Explained

| Token | Lifespan | Stored Where? | Sent Where? | Purpose |
| --- | --- | --- | --- | --- |
| **Access Token** | **15 minutes** (900s) | In-memory on client | In `Authorization: Bearer <token>` header on every API call | Used to authenticate normal API requests. Short-lived for security. |
| **Refresh Token** | **7 days** (604800s) | Redis (server) & secure storage (client) | Sent **only** to `POST /auth/refresh` | Used strictly to obtain a new access token without re-prompting for credentials. |

---

### Step-by-Step Flow

```mermaid
sequenceDiagram
    autonumber
    actor Client as Frontend Client
    participant API as FastAPI Backend
    participant Redis as Redis Cache
    participant DB as PostgreSQL

    Note over Client,DB: Step 1: Login
    Client->>API: POST /task_management/api/v1/auth/login { email, password }
    API->>DB: Check email & verify bcrypt password hash
    API->>Redis: Store refresh_token_id (TTL: 7 days)
    API-->>Client: 200 OK: { access_token (15m), refresh_token (7d), access_token_expires_in: 900, refresh_token_expires_in: 604800 }

    Note over Client,DB: Step 2: Normal Authenticated API Call
    Client->>API: GET /task_management/api/v1/tasks (Header: Bearer <access_token>)
    API-->>Client: 200 OK: [ List of tasks ]

    Note over Client,DB: Step 3: Access Token Expires (15 minutes later)
    Client->>API: GET /task_management/api/v1/tasks (Expired access_token)
    API-->>Client: 401 Unauthorized (TokenExpiredException)

    Note over Client,DB: Step 4: Silent Token Refresh
    Client->>API: POST /task_management/api/v1/auth/refresh { refresh_token }
    API->>Redis: Check if refresh_token exists and is valid
    API->>Redis: Rotate / replace old refresh token with new one
    API-->>Client: 200 OK: { access_token (fresh 15m), refresh_token (fresh 7d) }

    Note over Client,DB: Step 5: Logout (Pass Access Token Only)
    Client->>API: POST /task_management/api/v1/auth/logout { access_token }
    API->>Redis: Add access_token to blacklist and delete refresh token
    API-->>Client: 200 OK: { success: true, message: "Logged out successfully." }

    Note over Client,DB: Step 6: Verify Revocation
    Client->>API: GET /task_management/api/v1/tasks (Header: Bearer <blacklisted_token>)
    API-->>Client: 401 Unauthorized (InvalidTokenException)
```

---

## 5. Centralized Exception & Error Response Format

To ensure consistent QA testing, **all error responses across every endpoint** follow a standardized JSON structure with `status_code`, `message`, `error_code`, and an optional `details` dictionary:

```json
{
  "status_code": 404,
  "message": "Project not found.",
  "error_code": "PROJECT_NOT_FOUND",
  "details": {
    "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f"
  }
}
```

---

## 6. Complete APIs with Purpose, Flow, Parameters & Payloads

Base prefix: `/task_management/api/v1`

---

### Route Group 1: Authentication (`/auth`) — 5 Endpoints

#### 1. `POST /task_management/api/v1/auth/login`

- **Purpose:** Authenticates user credentials and issues a short-lived access token and long-lived refresh token.
- **Execution Flow:**
    1. Validates email & password in request body.
    2. Queries DB for active, non-deleted user; verifies password using bcrypt.
    3. Generates 15-minute access token and 7-day refresh token.
    4. Stores refresh token in Redis and returns both tokens to client.
- **Headers:** `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "email": "alex.admin@workstream.io",
      "password": "password123"
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "refresh_token": "d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3...",
      "token_type": "bearer",
      "access_token_expires_in": 900,
      "refresh_token_expires_in": 604800
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        {
          "status_code": 401,
          "message": "Incorrect email or password.",
          "error_code": "INVALID_CREDENTIALS",
          "details": {}
        }
        ```
        
    - **HTTP 403 Forbidden:**
        
        ```json
        {
          "status_code": 403,
          "message": "Account is pending invitation acceptance.",
          "error_code": "ACCOUNT_NOT_ACTIVE",
          "details": {}
        }
        ```
        
    - **HTTP 422 Unprocessable Entity:**
        
        ```json
        {
          "status_code": 422,
          "message": "Invalid email address format.",
          "error_code": "VALIDATION_ERROR",
          "details": {
            "field": "email"
          }
        }
        ```
        

---

#### 2. `POST /task_management/api/v1/auth/refresh`

- **Purpose:** Issues a brand new access token without requiring the user to re-enter their credentials.
- **Execution Flow:**
    1. Checks if `refresh_token` exists in Redis.
    2. Validates expiration and user status in DB.
    3. Rotates refresh token (deletes old one from Redis, issues and stores new one).
    4. Returns new access token and rotated refresh token.
- **Headers:** `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "refresh_token": "d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3..."
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...new",
      "refresh_token": "e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6...rotated",
      "token_type": "bearer",
      "access_token_expires_in": 900,
      "refresh_token_expires_in": 604800
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        {
          "status_code": 401,
          "message": "Refresh token is invalid or has been revoked.",
          "error_code": "INVALID_REFRESH_TOKEN",
          "details": {}
        }
        ```
        
    - **HTTP 401 Unauthorized (Expired):**
        
        ```json
        {
          "status_code": 401,
          "message": "Refresh token has expired. Please log in again.",
          "error_code": "REFRESH_TOKEN_EXPIRED",
          "details": {}
        }
        ```
        

---

#### 3. `POST /task_management/api/v1/auth/logout` *(Updated: Access Token Only in Body)*

- **Purpose:** Immediately terminates the user's active session by revoking credentials.
- **Execution Flow:**
    1. Accepts `access_token` in the request body.
    2. Decodes `access_token` to extract user ID and remaining expiration time.
    3. Adds `access_token` to Redis blacklist with its remaining TTL (blocking any further use).
    4. Deletes user's active refresh token from Redis (`DEL refresh:<user_id>`).
    5. Returns clean confirmation.
- **Headers:** `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Logged out successfully."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        {
          "status_code": 401,
          "message": "Invalid or expired access token.",
          "error_code": "INVALID_TOKEN",
          "details": {}
        }
        ```
        
    - **HTTP 422 Unprocessable Entity:**
        
        ```json
        {
          "status_code": 422,
          "message": "Access token is required in request body.",
          "error_code": "VALIDATION_ERROR",
          "details": {
            "field": "access_token"
          }
        }
        ```
        

---

#### 4. `POST /task_management/api/v1/auth/register` *(Updated: User ID Removed from Response)*

- **Purpose:** Registers a new user account with default `member` role without returning internal IDs.
- **Execution Flow:**
    1. Checks if email is already registered in DB.
    2. Hashes password using bcrypt.
    3. Inserts user row with role `'member'` and status `'active'`.
    4. Invalidates Redis member directory cache (`cache:users:list`).
- **Headers:** `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "name": "Sam Carter",
      "email": "sam@workstream.io",
      "password": "SecurePassword123!"
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "success": true,
      "message": "Account created successfully.",
      "email": "sam@workstream.io",
      "name": "Sam Carter",
      "role": "member"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 409 Conflict:**
        
        ```json
        {
          "status_code": 409,
          "message": "An account with this email address already exists.",
          "error_code": "EMAIL_EXISTS",
          "details": {}
        }
        ```
        
    - **HTTP 422 Unprocessable Entity:**
        
        ```json
        {
          "status_code": 422,
          "message": "Password must be at least 8 characters long.",
          "error_code": "WEAK_PASSWORD",
          "details": {
            "min_length": 8
          }
        }
        ```
        

---

#### 5. `GET /task_management/api/v1/auth/me`

- **Purpose:** Returns the profile and permissions of the currently authenticated user.
- **Execution Flow:**
    1. Reads `access_token` from `Authorization: Bearer` header.
    2. Checks Redis blacklist to ensure token wasn't revoked.
    3. Fetches user details from DB and returns profile payload.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "email": "alex.admin@workstream.io",
      "name": "Alex Morgan",
      "role": "admin",
      "status": "active",
      "avatar": "<https://api.dicebear.com/7.x/avataaars/svg?seed=Alex>",
      "created_at": "2026-10-15T08:00:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        {
          "status_code": 401,
          "message": "Session token has expired. Please refresh token.",
          "error_code": "TOKEN_EXPIRED",
          "details": {}
        }
        ```
        

---

### Route Group 2: Invitations & HTMX (`/auth/invites`) — 2 Endpoints

#### 1. `GET /task_management/api/v1/auth/invites/view` *(Server-Rendered HTML via Jinja2 & HTMX)*

- **Purpose:** Renders an interactive server-side invitation card for users clicking their email activation link.
- **Execution Flow:**
    1. Extracts `token` query param.
    2. Queries DB for pending user matching `invite_token`.
    3. Validates that `invite_expires_at > NOW()`.
    4. Renders Jinja2 template passing `user_email`, `inviter_name`, and `token`.
- **Headers:** None
- **Path Parameters:** None
- **Query Parameters:**
    - `token` (`string`, required) — Invitation security token.
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    - Content-Type: `text/html; charset=utf-8`
    
    ```html
    <div id="invite-card" class="card">
      <h2>Welcome to Workstream</h2>
      <p class="subtitle">
        You have been invited by <strong>{{ inviter_name | default("Admin") }}</strong>
        as <strong>{{ user_email }}</strong>.
      </p>
    
      <form hx-post="/task_management/api/v1/auth/invites/accept"
            hx-target="#invite-card"
            hx-swap="outerHTML">
        <input type="hidden" name="token" value="{{ token }}" />
    
        <div class="form-group">
          <label for="password">Create Password</label>
          <input type="password" id="password" name="password" minlength="8" placeholder="At least 8 characters" required />
        </div>
    
        <div class="form-group">
          <label for="confirm_password">Confirm Password</label>
          <input type="password" id="confirm_password" name="confirm_password" minlength="8" placeholder="Confirm password" required />
        </div>
    
        <button type="submit">Activate Account</button>
      </form>
    </div>
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found (HTML card):**
        
        ```html
        <div class="error-card"><h3>Invalid Invitation</h3><p>This invite link does not exist.</p></div>
        ```
        
    - **HTTP 410 Gone (HTML card):**
        
        ```html
        <div class="error-card"><h3>Invite Expired</h3><p>Link expired. Please contact your admin.</p></div>
        ```
        

---

#### 2. `POST /task_management/api/v1/auth/invites/accept`

- **Purpose:** Sets the password, clears the invitation token, and activates the invited user's account.
- **Execution Flow:**
    1. Validates password from request body.
    2. Finds user by `token`, checks expiration, hashes new password.
    3. Sets `status = 'active'`, `invite_token = NULL`, and `invite_expires_at = NULL`.
    4. Invalidates Redis member directory cache.
- **Headers:** `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "token": "7a8b9c0d1e2f3a4b",
      "password": "NewSecretPassword123!"
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Account activated successfully! You can now log in."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        {
          "status_code": 404,
          "message": "No pending invitation found for this token.",
          "error_code": "INVALID_INVITE_TOKEN",
          "details": {}
        }
        ```
        
    - **HTTP 410 Gone:**
        
        ```json
        {
          "status_code": 410,
          "message": "This invitation link has expired. Request a new invite from your administrator.",
          "error_code": "INVITE_EXPIRED",
          "details": {}
        }
        ```
        

---

### Route Group 3: Users (`/users`) — 6 Endpoints

#### 1. `GET /task_management/api/v1/users`

- **Purpose:** Returns a filtered page of the workspace user directory with pagination metadata.
- **Execution Flow:**
    1. Checks Redis cache `cache:users:list` for the full non-deleted directory.
    2. On a cache miss, queries the database and caches the full directory for 10 minutes.
    3. Applies optional role and search filters, then applies offset and limit before returning the page.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `limit` (integer, optional, default `5`, range 1–100)
    - `offset` (integer, optional, default `0`, minimum 0)
    - `role` (string, optional)
    - `search` (string, optional; matches name or email)
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "items": [
      {
        "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "email": "alex.admin@workstream.io",
        "name": "Alex Morgan",
        "role": "admin",
        "status": "active",
        "avatar": "<https://api.dicebear.com/7.x/avataaars/svg?seed=Alex>",
        "created_at": "2026-10-15T08:00:00Z"
      },
      {
        "id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
        "email": "sarah@workstream.io",
        "name": "Sarah Connor",
        "role": "member",
        "status": "pending",
        "avatar": "<https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah>",
        "created_at": "2026-10-19T11:00:00Z"
      }
      ],
      "pagination": {
        "limit": 5,
        "offset": 0,
        "total": 2,
        "has_more": false
      }
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        {
          "status_code": 401,
          "message": "Invalid or expired access token.",
          "error_code": "INVALID_TOKEN",
          "details": {}
        }
        ```
        

---

#### 2. `POST /task_management/api/v1/users/invite`

- **Purpose:** Allows Admins to invite a new team member via email with an expiring token.
- **Execution Flow:**
    1. Verifies caller has `role = 'admin'` (returns 403 if Member).
    2. Generates secure 64-char hex token and sets `invite_expires_at = NOW() + 48 hours`.
    3. Inserts user with status `'pending'`, sends email, and clears Redis users cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "name": "Sarah Connor",
      "email": "sarah@workstream.io",
      "role": "member"
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "email": "sarah@workstream.io",
      "name": "Sarah Connor",
      "role": "member",
      "status": "pending",
      "created_at": "2026-10-20T10:00:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 403 Forbidden:**
        
        ```json
        {
          "status_code": 403,
          "message": "Admin privileges required to invite new users.",
          "error_code": "ADMIN_REQUIRED",
          "details": {}
        }
        ```
        
    - **HTTP 400 Bad Request:**
        
        ```json
        {
          "status_code": 400,
          "message": "User is already an active member of this workspace.",
          "error_code": "USER_ALREADY_ACTIVE",
          "details": {}
        }
        ```
        

---

#### 3. `POST /task_management/api/v1/users/resend-invite`

- **Purpose:** Resends an invitation email with a freshly generated 48-hour token to a pending user.
- **Execution Flow:**
    1. Verifies caller is Admin.
    2. Queries DB for user by email where `status = 'pending'` and `is_deleted = FALSE`.
    3. Updates row with new token and refreshed 48-hour expiration; triggers email dispatch.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "email": "sarah@workstream.io"
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Invitation email resent successfully to sarah@workstream.io."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        {
          "status_code": 404,
          "message": "User not found with this email.",
          "error_code": "USER_NOT_FOUND",
          "details": {}
        }
        ```
        
    - **HTTP 400 Bad Request:**
        
        ```json
        {
          "status_code": 400,
          "message": "User has already activated their account.",
          "error_code": "USER_ALREADY_ACTIVE",
          "details": {}
        }
        ```
        
    - **HTTP 403 Forbidden:**
        
        ```json
        {
          "status_code": 403,
          "message": "Admin privileges required.",
          "error_code": "ADMIN_REQUIRED",
          "details": {}
        }
        ```
        

---

#### 4. `GET /task_management/api/v1/users/{user_id}`

- **Purpose:** Fetches single user details by UUID.
- **Execution Flow:** Queries DB for `id = user_id` and `is_deleted = FALSE`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `user_id` (`UUID`, required) — Unique identifier of the target user.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "email": "sarah@workstream.io",
      "name": "Sarah Connor",
      "role": "member",
      "status": "active",
      "avatar": "<https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah>",
      "created_at": "2026-10-19T11:00:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        {
          "status_code": 404,
          "message": "User not found.",
          "error_code": "USER_NOT_FOUND",
          "details": {
            "user_id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22"
          }
        }
        ```
        

---

#### 5. `PATCH /task_management/api/v1/users/{user_id}`

- **Purpose:** Updates personal profile details or changes password.
- **Execution Flow:**
    1. If updating password, verifies `current_password` bcrypt hash.
    2. Updates DB, invalidates Redis member cache, and returns updated record.
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:**
    - `user_id` (`UUID`, required) — Unique identifier of the user to update.
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "name": "Sarah Connor-Reese",
      "current_password": "OldPassword1!",
      "new_password": "NewPassword2!"
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "name": "Sarah Connor-Reese",
      "email": "sarah@workstream.io",
      "role": "member",
      "status": "active"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 400 Bad Request:**
        
        ```json
        {
          "status_code": 400,
          "message": "Current password is incorrect. Please try again.",
          "error_code": "INCORRECT_PASSWORD",
          "details": {}
        }
        ```
        
    - **HTTP 404 Not Found:**
        
        ```json
        {
          "status_code": 404,
          "message": "User not found.",
          "error_code": "USER_NOT_FOUND",
          "details": {}
        }
        ```
        

---

#### 6. `DELETE /task_management/api/v1/users/{user_id}` *(Soft Delete)*

- **Purpose:** Soft-deletes a user from the workspace without breaking relational records.
- **Execution Flow:**
    1. Verifies caller is Admin.
    2. Sets `is_deleted = TRUE` and `updated_at = NOW()` on the user row.
    3. Invalidates Redis cache `cache:users:list`.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `user_id` (`UUID`, required) — Unique identifier of the user to delete.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "User deleted successfully."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 403 Forbidden:**
        
        ```json
        {
          "status_code": 403,
          "message": "Admin privileges required to delete users.",
          "error_code": "ADMIN_REQUIRED",
          "details": {}
        }
        ```
        
    - **HTTP 404 Not Found:**
        
        ```json
        {
          "status_code": 404,
          "message": "User not found.",
          "error_code": "USER_NOT_FOUND",
          "details": {}
        }
        ```
        

---

### Route Group 4: Projects (`/projects`) — 5 Endpoints

#### 1. `GET /task_management/api/v1/projects`

- **Purpose:** Retrieves all active projects the user has access to.
- **Execution Flow:** Queries DB for projects where `is_deleted = FALSE`, joining `project_members`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `status` (`string`, optional) — Filter by status: `'active'`, `'completed'`, `'archived'`.
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    [
      {
        "id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
        "name": "Cloud Infrastructure Migration",
        "description": "Migrate AWS workloads to GCP",
        "status": "active",
        "created_by": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11", "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22"],
        "created_at": "2026-10-18T09:00:00Z"
      }
    ]
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        {
          "status_code": 401,
          "message": "Invalid or expired access token.",
          "error_code": "INVALID_TOKEN",
          "details": {}
        }
        ```
        

---

#### 2. `POST /task_management/api/v1/projects`

- **Purpose:** Allows Admins to create a new project workspace with assigned collaborators.
- **Execution Flow:**
    1. Verifies caller is Admin.
    2. Inserts project row and adds `member_ids` to `project_members` table.
    3. Invalidates Redis analytics cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "name": "Cloud Infrastructure Migration",
      "description": "Migrate AWS workloads to GCP",
      "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11", "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22"]
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "name": "Cloud Infrastructure Migration",
      "description": "Migrate AWS workloads to GCP",
      "status": "active",
      "created_by": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11", "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22"],
      "created_at": "2026-10-20T10:15:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 403 Forbidden:**
        
        ```json
        {
          "status_code": 403,
          "message": "Admin privileges required to create projects.",
          "error_code": "ADMIN_REQUIRED",
          "details": {}
        }
        ```
        
    - **HTTP 422 Unprocessable Entity:**
        
        ```json
        {
          "status_code": 422,
          "message": "Project name must be at least 3 characters.",
          "error_code": "INVALID_PROJECT_NAME",
          "details": {
            "min_length": 3
          }
        }
        ```
        

---

#### 3. `GET /task_management/api/v1/projects/{project_id}`

- **Purpose:** Returns single project details and assigned member list.
- **Execution Flow:** Queries DB for matching `project_id` where `is_deleted = FALSE`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `project_id` (`UUID`, required) — Target project identifier.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "name": "Cloud Infrastructure Migration",
      "description": "Migrate AWS workloads to GCP",
      "status": "active",
      "created_by": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11", "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22"],
      "created_at": "2026-10-18T09:00:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        {
          "status_code": 404,
          "message": "Project not found.",
          "error_code": "PROJECT_NOT_FOUND",
          "details": {
            "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f"
          }
        }
        ```
        

---

#### 4. `PATCH /task_management/api/v1/projects/{project_id}`

- **Purpose:** Allows Admins to update project name, description, or collaborator roster.
- **Execution Flow:**
    1. Verifies caller is Admin.
    2. Updates project fields and synchronizes `project_members` entries.
    3. Invalidates analytics cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:**
    - `project_id` (`UUID`, required) — Target project identifier.
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "name": "Cloud Infrastructure Migration Q4",
      "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"]
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "name": "Cloud Infrastructure Migration Q4",
      "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"],
      "status": "active"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 400 Bad Request:**
        
        ```json
        {
          "status_code": 400,
          "message": "Cannot remove member because they have active assigned tasks in this project. Please reassign or delete their tasks first.",
          "error_code": "COLLABORATOR_HAS_ACTIVE_TASKS",
          "details": {}
        }
        ```
        
    - **HTTP 403 Forbidden:**
        
        ```json
        {
          "status_code": 403,
          "message": "Admin privileges required to update projects.",
          "error_code": "ADMIN_REQUIRED",
          "details": {}
        }
        ```
        
    - **HTTP 404 Not Found:**
        
        ```json
        {
          "status_code": 404,
          "message": "Project not found.",
          "error_code": "PROJECT_NOT_FOUND",
          "details": {}
        }
        ```
        

---

#### 5. `DELETE /task_management/api/v1/projects/{project_id}` *(Soft Delete)*

- **Purpose:** Soft-deletes a project and cascades soft-delete to its child tasks.
- **Execution Flow:**
    1. Verifies caller is Admin.
    2. Sets `is_deleted = TRUE` on project row.
    3. Sets `is_deleted = TRUE` on all tasks linked to this `project_id`.
    4. Invalidates Redis analytics cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `project_id` (`UUID`, required) — Target project identifier.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Project deleted successfully."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 403 Forbidden:**
        
        ```json
        {
          "status_code": 403,
          "message": "Admin privileges required to delete projects.",
          "error_code": "ADMIN_REQUIRED",
          "details": {}
        }
        ```
        
    - **HTTP 404 Not Found:**
        
        ```json
        {
          "status_code": 404,
          "message": "Project not found.",
          "error_code": "PROJECT_NOT_FOUND",
          "details": {}
        }
        ```
        

---

### Route Group 5: Tasks (`/tasks`) — 5 Endpoints

#### 1. `GET /task_management/api/v1/tasks` *(Advanced Multi-Filter)*

- **Purpose:** Fetches tasks filtered by project, assignee, status, priority, or search term.
- **Execution Flow:** Constructs dynamic SQL query filtering on `is_deleted = FALSE` and requested criteria.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `project_id` (`UUID`, optional) — E.g. `?project_id=8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f`
    - `assignee_id` (`UUID`, optional) — E.g. `?assignee_id=c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22`
    - `status_slug` (`string`, optional) — E.g. `?status_slug=in-progress`
    - `priority` (`string`, optional) — E.g. `?priority=high` (`low`, `medium`, `high`)
    - `search` (`string`, optional) — E.g. `?search=Redis`
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    [
      {
        "id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
        "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
        "title": "Configure Redis Cache",
        "description": "Setup TTL for refresh tokens and sliding rate limiter",
        "status_slug": "in-progress",
        "priority": "high",
        "assignee_id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
        "due_date": "2026-10-30T18:00:00Z",
        "tags": ["backend", "redis"],
        "created_by": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "created_at": "2026-10-20T10:20:00Z"
      }
    ]
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        {
          "status_code": 401,
          "message": "Invalid or expired access token.",
          "error_code": "INVALID_TOKEN",
          "details": {}
        }
        ```
        

---

#### 2. `POST /task_management/api/v1/tasks`

- **Purpose:** Creates a new task inside a project and dispatches an activity notification.
- **Execution Flow:**
    1. **Enforces Admin role** (Members receive `403 Forbidden`).
    2. Inserts task with priority (`low`, `medium`, or `high`).
    3. Inserts activity notification for the assigned user.
    4. Invalidates Redis analytics cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "title": "Configure Redis Cache",
      "description": "Setup TTL for refresh tokens and sliding rate limiter",
      "status_slug": "todo",
      "priority": "high",
      "assignee_id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "due_date": "2026-10-30T18:00:00Z",
      "tags": ["backend", "redis"]
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
      "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "title": "Configure Redis Cache",
      "status_slug": "todo",
      "priority": "high",
      "assignee_id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "created_at": "2026-10-20T10:25:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 403 Forbidden:**
        
        ```json
        {
          "status_code": 403,
          "message": "Only administrators can create tasks.",
          "error_code": "ADMIN_REQUIRED",
          "details": {}
        }
        ```
        
    - **HTTP 404 Not Found (Project):**
        
        ```json
        {
          "status_code": 404,
          "message": "Project does not exist.",
          "error_code": "PROJECT_NOT_FOUND",
          "details": {}
        }
        ```
        
    - **HTTP 404 Not Found (Assignee):**
        
        ```json
        {
          "status_code": 404,
          "message": "Assignee user ID does not exist.",
          "error_code": "ASSIGNEE_NOT_FOUND",
          "details": {}
        }
        ```
        

---

#### 3. `GET /task_management/api/v1/tasks/{task_id}`

- **Purpose:** Fetches task details along with its threaded comments.
- **Execution Flow:** Queries task row and joins active comments where `is_deleted = FALSE`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `task_id` (`UUID`, required) — Target task identifier.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
      "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "title": "Configure Redis Cache",
      "description": "Setup TTL for refresh tokens and sliding rate limiter",
      "status_slug": "in-progress",
      "priority": "high",
      "assignee_id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "due_date": "2026-10-30T18:00:00Z",
      "tags": ["backend", "redis"],
      "comments": [
        {
          "id": "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d",
          "author_name": "Alex Morgan",
          "author_role": "admin",
          "content": "Redis test instance deployed.",
          "created_at": "2026-10-20T10:30:00Z"
        }
      ],
      "created_at": "2026-10-20T10:25:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        {
          "status_code": 404,
          "message": "Task not found.",
          "error_code": "TASK_NOT_FOUND",
          "details": {
            "task_id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c"
          }
        }
        ```
        

---

#### 4. `PATCH /task_management/api/v1/tasks/{task_id}`

- **Purpose:** Updates task status, priority, or assignee (open to both Admins and Members).
- **Execution Flow:** Validates task, updates fields, creates activity notification, and invalidates Redis analytics cache.
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:**
    - `task_id` (`UUID`, required) — Target task identifier.
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "status_slug": "completed"
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
      "title": "Configure Redis Cache",
      "status_slug": "completed",
      "updated_at": "2026-10-20T10:32:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        {
          "status_code": 404,
          "message": "Task not found.",
          "error_code": "TASK_NOT_FOUND",
          "details": {}
        }
        ```
        
    - **HTTP 400 Bad Request:**
        
        ```json
        {
          "status_code": 400,
          "message": "Target status 'archived' is not valid for this task.",
          "error_code": "INVALID_STATUS_TRANSITION",
          "details": {}
        }
        ```
        

---

#### 5. `DELETE /task_management/api/v1/tasks/{task_id}` *(Soft Delete)*

- **Purpose:** Soft-deletes a task row.
- **Execution Flow:** Verifies Admin role, sets `is_deleted = TRUE`, and clears Redis analytics cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `task_id` (`UUID`, required) — Target task identifier.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Task permanently deleted."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 403 Forbidden:**
        
        ```json
        {
          "status_code": 403,
          "message": "Admin privileges required for task deletion.",
          "error_code": "ADMIN_REQUIRED",
          "details": {}
        }
        ```
        
    - **HTTP 404 Not Found:**
        
        ```json
        {
          "status_code": 404,
          "message": "Task not found.",
          "error_code": "TASK_NOT_FOUND",
          "details": {}
        }
        ```
        

---

### Route Group 6: Task Comments (`/tasks/{id}/comments`) — 2 Endpoints

#### 1. `POST /task_management/api/v1/tasks/{task_id}/comments`

- **Purpose:** Posts a comment on a task and notifies the task assignee.
- **Execution Flow:** Inserts comment row into `task_comments` and logs an activity notification.
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:**
    - `task_id` (`UUID`, required) — Unique ID of the task to attach comment.
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "content": "Database migrations verified in staging environment."
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "id": "2b3c4d5e-6f7a-8b9c-0d1e-2f3a4b5c6d7e",
      "task_id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
      "user_id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "author_name": "Alex Morgan",
      "author_role": "admin",
      "content": "Database migrations verified in staging environment.",
      "created_at": "2026-10-20T10:35:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        {
          "status_code": 404,
          "message": "Task not found.",
          "error_code": "TASK_NOT_FOUND",
          "details": {}
        }
        ```
        
    - **HTTP 422 Unprocessable Entity:**
        
        ```json
        {
          "status_code": 422,
          "message": "Comment content cannot be empty.",
          "error_code": "EMPTY_COMMENT",
          "details": {}
        }
        ```
        

---

#### 2. `DELETE /task_management/api/v1/tasks/{task_id}/comments/{comment_id}` *(Soft Delete)*

- **Purpose:** Soft-deletes a comment (allowed by the comment author or an Admin).
- **Execution Flow:** Verifies authorship/Admin role and sets `is_deleted = TRUE`.
- **Permissions:** Comment Author or Admin.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `task_id` (`UUID`, required) — Unique ID of the associated task.
    - `comment_id` (`UUID`, required) — Unique ID of the comment to remove.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Comment deleted successfully."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 403 Forbidden:**
        
        ```json
        {
          "status_code": 403,
          "message": "You do not have permission to delete this comment.",
          "error_code": "UNAUTHORIZED_COMMENT_DELETION",
          "details": {}
        }
        ```
        
    - **HTTP 404 Not Found:**
        
        ```json
        {
          "status_code": 404,
          "message": "Comment not found.",
          "error_code": "COMMENT_NOT_FOUND",
          "details": {}
        }
        ```
        

---

### Route Group 7: Task Statuses (`/statuses`) — 2 Endpoints

#### 1. `GET /task_management/api/v1/statuses`

- **Purpose:** Returns active Kanban columns ordered by display sequence.
- **Execution Flow:** Queries `task_statuses` where `is_deleted = FALSE` ordered by `order_num ASC`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    [
      { "id": "1", "slug": "todo", "label": "To Do", "color": "#6366f1", "order_num": 1 },
      { "id": "2", "slug": "in-progress", "label": "In Progress", "color": "#3b82f6", "order_num": 2 },
      { "id": "3", "slug": "completed", "label": "Completed", "color": "#10b981", "order_num": 3 }
    ]
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        {
          "status_code": 401,
          "message": "Invalid or expired access token.",
          "error_code": "INVALID_TOKEN",
          "details": {}
        }
        ```
        

---

#### 2. `POST /task_management/api/v1/statuses`

- **Purpose:** Allows Admins to add a custom workflow column (enforcing strict cap of 5 columns max).
- **Execution Flow:** Verifies Admin role, ensures total active status count $< 5$, and inserts status row.
- **Permissions:** **Admin Only**
- **Business Rule:** **Strict hard cap of 5 statuses maximum.**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "slug": "qa-testing",
      "label": "QA Testing",
      "color": "#f59e0b",
      "order_num": 4
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "id": "4",
      "slug": "qa-testing",
      "label": "QA Testing",
      "color": "#f59e0b",
      "order_num": 4
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 400 Bad Request:**
        
        ```json
        {
          "status_code": 400,
          "message": "Maximum limit of 5 task statuses reached. Delete an existing status to add a new one.",
          "error_code": "MAX_STATUS_LIMIT_REACHED",
          "details": {}
        }
        ```
        
    - **HTTP 403 Forbidden:**
        
        ```json
        {
          "status_code": 403,
          "message": "Admin privileges required to create statuses.",
          "error_code": "ADMIN_REQUIRED",
          "details": {}
        }
        ```
        
    - **HTTP 409 Conflict:**
        
        ```json
        {
          "status_code": 409,
          "message": "A status with slug 'qa-testing' already exists.",
          "error_code": "STATUS_SLUG_EXISTS",
          "details": {}
        }
        ```
        

---

### Route Group 8: Activities (`/activities`) — 2 Endpoints

#### 1. `GET /task_management/api/v1/activities`

- **Purpose:** Retrieves the authenticated user's personal notification feed.
- **Execution Flow:** Queries `activities` where `user_id = current_user.id` and `is_deleted = FALSE` ordered by `created_at DESC`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `unread_only` (`boolean`, optional, default: `false`) — Filter for unread notifications only.
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    [
      {
        "id": "act-101",
        "user_id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "type": "task_assigned",
        "message": "Alex Morgan assigned task 'Configure Redis Cache' to you",
        "is_read": false,
        "created_at": "2026-10-20T10:25:00Z"
      }
    ]
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        {
          "status_code": 401,
          "message": "Invalid or expired access token.",
          "error_code": "INVALID_TOKEN",
          "details": {}
        }
        ```
        

---

#### 2. `PATCH /task_management/api/v1/activities/read`

- **Purpose:** Marks a single activity or all notifications as read.
- **Execution Flow:** Updates `is_read = TRUE` for matching `user_id`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `activity_id` (`UUID`, optional) — Mark a specific notification as read.
    - `all` (`boolean`, optional) — When `true`, marks all notifications for current user as read.
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Activities marked as read."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        {
          "status_code": 404,
          "message": "Activity not found.",
          "error_code": "ACTIVITY_NOT_FOUND",
          "details": {}
        }
        ```
        

---

### Route Group 9: Health Check (`/health`) — 1 Endpoint

#### 1. `GET /task_management/api/v1/health`

- **Purpose:** Confirms backend health, DB connectivity, and Redis responsiveness.
- **Headers:** None
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "status": "healthy",
      "database": "connected",
      "redis": "connected",
      "uptime_seconds": 104230,
      "timestamp": "2026-10-20T10:45:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 503 Service Unavailable:**
        
        ```json
        {
          "status_code": 503,
          "message": "Database connection failed.",
          "error_code": "SERVICE_UNAVAILABLE",
          "details": {
            "database": "disconnected"
          }
        }
        ```
        

---

### Route Group 10: Dashboard Analytics (`/analytics`) — 1 Endpoint (Simplified & Unified)

#### 1. `GET /task_management/api/v1/analytics/dashboard`

- **Purpose:** Provides a clean, concise analytics summary for charts and overview metric cards.
- **Execution Flow & Scoping:**
    1. Checks Redis cache (`cache:analytics:admin` for Admin, `cache:analytics:user:<id>` for Member).
    2. If Admin: aggregates workspace-wide statistics.
    3. If Member: automatically aggregates metrics scoped strictly to tasks assigned to them (`assignee_id = current_user.id`).
    4. Caches in Redis with 60-second TTL.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `project_id` (`UUID`, optional) — Scope metrics to a specific project.
- **Request Body:** None
- **Positive Response (HTTP 200 OK - Consistent for both Admin & Member):**
    
    ```json
    {
      "total_projects": 4,
      "total_tasks": 42,
      "completed_tasks": 18,
      "in_progress_tasks": 14,
      "todo_tasks": 10,
      "overdue_tasks": 3,
      "priority_breakdown": {
        "low": 8,
        "medium": 20,
        "high": 14
      },
      "status_distribution": [
        { "slug": "todo", "label": "To Do", "count": 10, "color": "#6366f1" },
        { "slug": "in-progress", "label": "In Progress", "count": 14, "color": "#3b82f6" },
        { "slug": "completed", "label": "Completed", "count": 18, "color": "#10b981" }
      ]
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        {
          "status_code": 401,
          "message": "Session token has expired. Please refresh token.",
          "error_code": "TOKEN_EXPIRED",
          "details": {}
        }
        ```
        

---

## 7. Pydantic Schemas

```python
from datetime import datetime
from typing import List, Optional, Dict, Any
from uuid import UUID
from pydantic import BaseModel, EmailStr, Field, ConfigDict

# ===========================================================================
# Base Configuration (strict=True Enforces No Type Coercion)
# ===========================================================================
class BaseRequestSchema(BaseModel):
    model_config = ConfigDict(strict=True)

class BaseResponseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

# --- Standard Centralized Error Schema ---
class StandardErrorResponse(BaseModel):
    status_code: int
    message: str
    error_code: str
    details: Dict[str, Any] = Field(default_factory=dict)

# ===========================================================================
# Request Body Schemas
# ===========================================================================

# --- Auth Requests ---
class UserLoginRequest(BaseRequestSchema):
    """Used for: POST /auth/login"""
    email: EmailStr
    password: str = Field(..., min_length=6)

class RefreshTokenRequest(BaseRequestSchema):
    """Used for: POST /auth/refresh"""
    refresh_token: str = Field(..., min_length=20)

class UserLogoutRequest(BaseRequestSchema):
    """Used for: POST /auth/logout (Access Token Only)"""
    access_token: str = Field(..., min_length=20)

class UserRegisterRequest(BaseRequestSchema):
    """Used for: POST /auth/register"""
    name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(..., min_length=8)

class InviteAcceptRequest(BaseRequestSchema):
    """Used for: POST /auth/invites/accept"""
    token: str = Field(..., min_length=16)
    password: str = Field(..., min_length=8)

# --- User Requests ---
class UserInviteRequest(BaseRequestSchema):
    """Used for: POST /users/invite"""
    name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    role: str = Field("member", pattern="^(admin|member)$")

class UserResendInviteRequest(BaseRequestSchema):
    """Used for: POST /users/resend-invite"""
    email: EmailStr

class UserUpdateRequest(BaseRequestSchema):
    """Used for: PATCH /users/{user_id}"""
    name: Optional[str] = Field(None, min_length=2, max_length=150)
    current_password: Optional[str] = Field(None, min_length=6)
    new_password: Optional[str] = Field(None, min_length=8)
    avatar: Optional[str] = None

# --- Project Requests ---
class ProjectCreateRequest(BaseRequestSchema):
    """Used for: POST /projects"""
    name: str = Field(..., min_length=3, max_length=200)
    description: Optional[str] = ""
    member_ids: List[UUID] = Field(..., min_items=1)

class ProjectUpdateRequest(BaseRequestSchema):
    """Used for: PATCH /projects/{project_id}"""
    name: Optional[str] = Field(None, min_length=3, max_length=200)
    description: Optional[str] = None
    member_ids: Optional[List[UUID]] = None
    status: Optional[str] = Field(None, pattern="^(active|completed|archived)$")

# --- Task Requests ---
class TaskCreateRequest(BaseRequestSchema):
    """Used for: POST /tasks"""
    project_id: UUID
    title: str = Field(..., min_length=3, max_length=255)
    description: Optional[str] = ""
    status_slug: str = Field(..., max_length=50)
    priority: str = Field("medium", pattern="^(low|medium|high)$")
    assignee_id: Optional[UUID] = None
    due_date: datetime
    tags: List[str] = Field(default_factory=list)

class TaskUpdateRequest(BaseRequestSchema):
    """Used for: PATCH /tasks/{task_id}"""
    title: Optional[str] = Field(None, min_length=3, max_length=255)
    description: Optional[str] = None
    status_slug: Optional[str] = None
    priority: Optional[str] = Field(None, pattern="^(low|medium|high)$")
    assignee_id: Optional[UUID] = None
    due_date: Optional[datetime] = None
    tags: Optional[List[str]] = None

class TaskCommentCreateRequest(BaseRequestSchema):
    """Used for: POST /tasks/{task_id}/comments"""
    content: str = Field(..., min_length=1, max_length=5000)

# --- Status Requests ---
class StatusCreateRequest(BaseRequestSchema):
    """Used for: POST /statuses"""
    slug: str = Field(..., min_length=2, max_length=50, pattern="^[a-z0-9-]+$")
    label: str = Field(..., min_length=2, max_length=80)
    color: str = Field("#6366f1", pattern="^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$")
    order_num: int = Field(..., ge=1, le=5)

# ===========================================================================
# Response Body Schemas
# ===========================================================================

class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    access_token_expires_in: int = 900
    refresh_token_expires_in: int = 604800

class MessageResponse(BaseModel):
    success: bool = True
    message: str

class UserRegisterResponse(BaseModel):
    """Returned by: POST /auth/register (user_id excluded)"""
    success: bool = True
    message: str
    email: EmailStr
    name: str
    role: str

class UserResponse(BaseResponseSchema):
    id: UUID
    email: EmailStr
    name: str
    role: str
    status: str
    avatar: Optional[str] = None
    created_at: datetime

class ProjectResponse(BaseResponseSchema):
    id: UUID
    name: str
    description: str
    status: str
    created_by: UUID
    member_ids: List[UUID]
    created_at: datetime

class TaskCommentResponse(BaseResponseSchema):
    id: UUID
    task_id: UUID
    user_id: UUID
    author_name: str
    author_role: str
    content: str
    created_at: datetime

class TaskResponse(BaseResponseSchema):
    id: UUID
    project_id: UUID
    title: str
    description: Optional[str] = ""
    status_slug: str
    priority: str
    assignee_id: Optional[UUID] = None
    due_date: Optional[datetime] = None
    tags: Optional[List[str]] = None
    comments: List[TaskCommentResponse] = []
    created_at: datetime

class StatusResponse(BaseResponseSchema):
    id: UUID
    slug: str
    label: str
    color: str
    order_num: int
    is_default: bool = False

class ActivityResponse(BaseResponseSchema):
    id: UUID
    user_id: UUID
    type: str
    message: str
    is_read: bool
    created_at: datetime

class StatusDistributionItem(BaseModel):
    slug: str
    label: str
    count: int
    color: str

class PriorityBreakdown(BaseModel):
    low: int = 0
    medium: int = 0
    high: int = 0

class DashboardAnalyticsResponse(BaseModel):
    total_projects: int
    total_tasks: int
    completed_tasks: int
    in_progress_tasks: int
    todo_tasks: int
    overdue_tasks: int
    priority_breakdown: PriorityBreakdown
    status_distribution: List[StatusDistributionItem]

class HealthResponse(BaseModel):
    status: str
    database: str
    redis: str
    uptime_seconds: int
    timestamp: datetime
```

---

## 8. Unit Tests, Integration Tests, Coverage & QA Checklist

### Automated Test Architecture

- **Test Runner:** `pytest` with `pytest-asyncio` and `httpx.AsyncClient`.
- **Database Fixtures:** Transactional rollback per test against an isolated PostgreSQL instance; `fakeredis` for Redis state isolation.
- **Target Minimum Coverage:** **$\ge$ 90%** enforced in CI via `pytest --cov=app --cov-fail-under=90`.

### Coverage Breakdown

1. **Integration Tests (29 tests):** One dedicated test per endpoint verifying status code, response payload schema, and side-effects.
2. **Dual-Token Tests:** Validates token issuance, silent token refresh rotation, and post-logout token revocation rejection (`InvalidTokenException`).
3. **RBAC & Negative Tests:** Validates that Member tokens calling Admin endpoints (including `POST /tasks`) return `403 Forbidden` with `AdminPrivilegesRequiredException`.
4. **Dashboard Analytics Test:** Validates that Admin callers receive organization-wide stats, and Member callers receive personal assigned task metrics with the unified response format.
5. **Business Constraint Tests:** Validates the maximum 5 statuses cap (`MaxStatusLimitReachedException`) and project collaborator task dependency check (`CollaboratorHasActiveTasksException`).
6. **Jinja2 + HTMX Test:** Verifies that `GET /task_management/api/v1/auth/invites/view?token=...` renders valid `text/html` containing required HTMX attributes (`hx-post`).

### QA Verification Checklist

1. **RBAC Rule on Tasks:** Verify that a Member token calling `POST /tasks` receives `HTTP 403 Forbidden` (`ADMIN_REQUIRED`).
2. **Soft Deletes:** After calling `DELETE` on a user, project, or task, verify that the row remains in the database with `is_deleted = TRUE` and does not appear in subsequent `GET` requests.
3. **Logout Revocation:** Call `POST /auth/logout` sending `{ "access_token": "..." }` $\rightarrow$ verify that same access token immediately returns `401 Unauthorized` on any authenticated route.
4. **Registration Confirmation:** Call `POST /auth/register` $\rightarrow$ verify the response contains `email`, `name`, `role`, but does **not** expose internal `user_id`.
5. **Jinja2/HTMX Flow:** Submit the invite activation form with matching 8+ character passwords $\rightarrow$ verify account switches to `active` and returns success card.
6. **Dashboard Analytics:** Log in as Admin $\rightarrow$ check workspace numbers; log in as Member $\rightarrow$ verify numbers reflect only their assigned tasks.

# Workstream Backend Technical Specification (FastAPI)

This document is the official backend architectural and technical specification for the **Workstream** system. It defines the project domain, PostgreSQL relational schema, Redis caching strategy, dual-token authentication flow, complete API specifications with execution flows, Pydantic models, and automated test coverage guidelines.

---

## 1. Describe What the Project Is

**Workstream** is a web-based collaborative project and task management system designed for teams to organize, track, and complete work across shared workspaces.

### System Overview & Core Workflow

The platform revolves around team members collaborating inside **Projects** to execute **Tasks**:

1. **Workspace Collaboration:** Projects act as containers for related deliverables. An Admin creates a project and assigns team members as collaborators.
2. **Task Lifecycle on Kanban Boards:** Each project contains tasks organized across workflow columns (e.g., *To Do*, *In Progress*, *Completed*). **Only Admins can create tasks**; team members update tasks assigned to them, move tasks across statuses, and post comments. Task priorities are strictly: `low`, `medium`, and `high`.
3. **Audit Trails & Notifications:** Any status transition, task assignment, or comment generates an **Activity** event. Users receive unread notifications that update in real time.
4. **Member Onboarding:** Administrators invite users via email. The system generates an expiring token (48-hour lifespan). Invited users access an activation form to establish their password and activate their account.
5. **Interactive Server-Rendered UI:** The backend integrates **FastAPI with Jinja2 templates and HTMX** to serve interactive HTML components (such as the invitation activation card) directly from the server.
6. **Soft-Delete Architecture:** Every delete operation in the system is a **soft-delete** (`is_deleted = TRUE`) to ensure relational integrity and preserve audit history.

---

### Role-Based Access Control (RBAC) & Permission Matrix

The application enforces strict authorization through two user roles: **Admin** and **Member**.

#### 1. Administrator (`admin`)

- **Organization & User Control:** Only Admins can invite new members, resend pending invitation emails, or soft-delete users from the workspace.
- **Project Ownership:** Only Admins can create new projects, update project collaborator rosters, or soft-delete projects.
- **Workflow Configuration:** Only Admins can create or remove custom Kanban statuses (enforcing a hard system limit of 5 statuses).
- **Task Creation & Management:** Only Admins can create tasks or soft-delete tasks.
- **Super-User Overrides:** Admins can remove any inappropriate comment.

#### 2. Team Member (`member`)

- **Project Collaboration:** Members view projects they belong to and view the workspace user directory.
- **Task Execution:** Members view assigned tasks, update task status, and move tasks through workflow stages.
- **Discussions:** Members can post comments on tasks and soft-delete their own comments.
- **Personal Profile:** Members can update their personal display name, avatar, and password.

---

### Detailed RBAC Permission Matrix

| Functional Area | Operation / Action | Admin | Member | Enforcement / Business Rules |
| --- | --- | --- | --- | --- |
| **Authentication** | Login & Refresh Tokens | ✅ | ✅ | Open to all active accounts |
|  | Self-Registration | ✅ | ✅ | Defaults to `member` role; returns clean confirmation without internal IDs |
|  | Accept Email Invite & Set Password | ✅ | ✅ | Requires valid, unexpired token |
|  | Logout (Revoke Tokens) | ✅ | ✅ | Client passes `access_token` in body; blacklisted in Redis |
| **Users** | View User Directory (`GET /users`) | ✅ | ✅ | Any authenticated user (Cached in Redis) |
|  | Invite New User (`POST /users/invite`) | ✅ | ❌ | **Admin Only** (HTTP 403 for Members) |
|  | Resend Invite (`POST /users/resend-invite`) | ✅ | ❌ | **Admin Only** (User must be `pending`) |
|  | View Single User Profile | ✅ | ✅ | Any authenticated user |
|  | Update Own Profile & Password | ✅ | ✅ | Requires matching `current_password` |
|  | Soft Delete User Account | ✅ | ❌ | **Admin Only** (Sets `is_deleted = true`) |
| **Projects** | List Projects (`GET /projects`) | ✅ | ✅ | Excludes records where `is_deleted = true` |
|  | Create Project (`POST /projects`) | ✅ | ❌ | **Admin Only** (Requires at least 1 collaborator) |
|  | View Project Details & Tasks | ✅ | ✅ | Any authenticated user |
|  | Update Project & Collaborators | ✅ | ❌ | **Admin Only** (Cannot remove member with active tasks) |
|  | Soft Delete Project | ✅ | ❌ | **Admin Only** (Cascades `is_deleted = true` to child tasks) |
| **Tasks** | View & Filter Tasks (`GET /tasks`) | ✅ | ✅ | Filter by project, assignee, status, priority, search |
|  | Create Task (`POST /tasks`) | ✅ | ❌ | **Admin Only** (HTTP 403 for Members) |
|  | View Task Details (`GET /tasks/{id}`) | ✅ | ✅ | Includes threaded comments |
|  | Update Task Status & Details | ✅ | ✅ | Generates status change activity |
|  | Soft Delete Task | ✅ | ❌ | **Admin Only** (Sets `is_deleted = true`) |
| **Comments** | Post Comment on Task | ✅ | ✅ | Appends comment with timestamp |
|  | Soft Delete Own Comment | ✅ | ✅ | Author can soft-delete their own comment |
|  | Soft Delete Another User's Comment | ✅ | ❌ | **Admin Only** (HTTP 403 for Members) |
| **Statuses** | View Workflow Columns (`GET /statuses`) | ✅ | ✅ | Any authenticated user |
|  | Create New Status (`POST /statuses`) | ✅ | ❌ | **Admin Only** (Strict hard cap of 5 statuses max) |
|  | Soft Delete Custom Status | ✅ | ❌ | **Admin Only** (Cannot delete default statuses) |
| **Activities** | View Notification Feed | ✅ | ✅ | Filtered strictly to `user_id` of current user |
|  | Mark Notification(s) as Read | ✅ | ✅ | Single or batch mark-read |

---

## 2. Postgres Schema, Tables & Indexes

Every table includes `created_at`, `updated_at`, and an `is_deleted` flag for soft-delete auditing.

### Table 1: `users`

Stores user identity, role, credentials, and invitation lifecycle state.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique user identifier |
| `email` | `VARCHAR(255)` | **UNIQUE**, **NOT NULL** | User login email |
| `hashed_password` | `VARCHAR(255)` | **NOT NULL** | Bcrypt password hash |
| `name` | `VARCHAR(150)` | **NOT NULL** | Display name |
| `role` | `VARCHAR(20)` | **NOT NULL**, Values: `'admin'`, `'member'` | System permission role |
| `status` | `VARCHAR(20)` | Values: `'active'`, `'pending'`, `'suspended'` | Account activation state |
| `invite_token` | `VARCHAR(255)` | **UNIQUE**, Nullable | Secure token for activation |
| `invite_expires_at` | `TIMESTAMPTZ` | Nullable | Expiration timestamp (48 hours) |
| `avatar` | `VARCHAR(500)` | Nullable | Avatar image URL |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Account creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Last profile update timestamp |
- **Indexes:** `idx_users_email` ON (`email`), `idx_users_invite_token` ON (`invite_token`), `idx_users_is_deleted` ON (`is_deleted`).

---

### Table 2: `projects`

Stores high-level projects grouping tasks and team members.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique project identifier |
| `name` | `VARCHAR(200)` | **NOT NULL** | Project title (min 3 chars) |
| `description` | `TEXT` | Default `''` | Detailed scope and notes |
| `status` | `VARCHAR(30)` | Values: `'active'`, `'completed'`, `'archived'` | Project state |
| `created_by` | `UUID` | **FOREIGN KEY** $\rightarrow$ `users(id)` | Admin creator |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Modification timestamp |
- **Indexes:** `idx_projects_created_by` ON (`created_by`), `idx_projects_is_deleted` ON (`is_deleted`).

---

### Table 3: `project_members` (Junction Table)

Associates users as collaborators on projects.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique membership record identifier |
| `project_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `projects(id)` | Associated project |
| `user_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `users(id)` | Assigned collaborator |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | When member was assigned to project |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Last updated timestamp |
- **Constraints & Indexes:** `UNIQUE(project_id, user_id)`, `idx_pm_project_user` ON (`project_id`, `user_id`).

---

### Table 4: `task_statuses` (Workflow Columns - Max 5 Limit)

Defines dynamic workflow stages on Kanban boards.

> [!NOTE]
> 
> - **`slug` (Backend & DB Key):** URL/code-safe lowercase identifier used in API queries, database keys, and backend logic (e.g. `todo`, `in-progress`, `completed`).
> - **`label` (Frontend & UI Display):** Human-readable text rendered on the screen for users (e.g. `To Do`, `In Progress`, `Completed`).

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique status identifier |
| `slug` | `VARCHAR(50)` | **UNIQUE**, **NOT NULL** | URL & code slug (e.g. `'todo'`) |
| `label` | `VARCHAR(80)` | **NOT NULL** | Badge display text (e.g. `'To Do'`) |
| `color` | `VARCHAR(30)` | Default `'#6366f1'` | Hex color code |
| `is_default` | `BOOLEAN` | Default `FALSE` | System default status |
| `order_num` | `INT` | Values: 1 to 5 | Display order |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Last updated timestamp |
- **Indexes:** `idx_task_statuses_slug` ON (`slug`), `idx_task_statuses_order` ON (`order_num`).

---

### Table 5: `tasks`

The core work item entity.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique task identifier |
| `project_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `projects(id)` | Parent project |
| `title` | `VARCHAR(255)` | **NOT NULL** | Task summary (min 3 chars) |
| `description` | `TEXT` | Default `''` | Requirements and markdown |
| `status_slug` | `VARCHAR(50)` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `task_statuses(slug)` | Current workflow column |
| `priority` | `VARCHAR(20)` | **NOT NULL**, Values: `'low'`, `'medium'`, `'high'` | Task priority |
| `assignee_id` | `UUID` | Nullable, **FOREIGN KEY** $\rightarrow$ `users(id)` | Assigned developer |
| `created_by` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `users(id)` | Task creator (Admin) |
| `due_date` | `TIMESTAMPTZ` | **NOT NULL** | Target deadline |
| `tags` | `TEXT[]` | Default `ARRAY[]::TEXT[]` | Array of label tags |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Modification timestamp |
- **Indexes:** `idx_tasks_project_id` ON (`project_id`), `idx_tasks_assignee_id` ON (`assignee_id`), `idx_tasks_status` ON (`status_slug`), `idx_tasks_priority` ON (`priority`), `idx_tasks_is_deleted` ON (`is_deleted`).

---

### Table 6: `task_comments`

Discussion messages posted on tasks.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique comment ID |
| `task_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `tasks(id)` | Associated task |
| `user_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `users(id)` | Comment author |
| `content` | `TEXT` | **NOT NULL** | Comment text content |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Posted timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Modification timestamp |
- **Indexes:** `idx_comments_task_id` ON (`task_id`), `idx_comments_user_id` ON (`user_id`).

---

### Table 7: `activities` (Simplified)

Real-time audit log and notification events delivered to users.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Audit event ID |
| `user_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `users(id)` | **Recipient user** who sees this notification |
| `actor_name` | `VARCHAR(150)` | **NOT NULL** | Name of user who performed the action |
| `type` | `VARCHAR(50)` | **NOT NULL** | Event type (e.g. `'task_assigned'`) |
| `message` | `TEXT` | **NOT NULL** | Notification text |
| `is_read` | `BOOLEAN` | Default `FALSE` | Unread status |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Event timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Last updated timestamp |
- **Indexes:** `idx_activities_user_read` ON (`user_id`, `is_read`), `idx_activities_created` ON (`created_at` DESC).

---

## 3. External Services - Postgres and Redis

### PostgreSQL

- **Persistent System of Record:** Enforces ACID transaction guarantees, relational constraints, soft-delete filtering (`WHERE is_deleted = FALSE`), and performance indexing.

### Redis (Detailed Implementation Areas)

Redis is utilized across **4 key architectural areas**:

1. **Token Invalidation & Blacklist (`POST /auth/logout`):**
    - Active refresh tokens stored with a 7-day TTL (`refresh:<user_id>`).
    - When a user logs out, the submitted `access_token` is written to a blacklist (`blacklist:<access_token>`) with a TTL matching its remaining lifespan. Any subsequent API request presenting this token is immediately blocked.
    - The user's active refresh token is deleted from Redis immediately.
2. **Rate Limiting (`POST /auth/login`, `POST /auth/register`):**
    - Protects auth endpoints using a sliding-window counter (`ratelimit:ip:<client_ip>`), allowing max 5 attempts per 15 minutes.
3. **Member Directory Caching (`GET /users`):**
    - Stores the serialized user list in key `cache:users:list` with a **10-minute TTL**.
    - **Cache Invalidation:** Automatically cleared (`DEL cache:users:list`) when an Admin invites a user, updates a profile, or soft-deletes an account.
4. **Dashboard Analytics Caching (`GET /analytics/dashboard`):**
    - Caches aggregated analytics data under `cache:analytics:admin` (workspace-wide) and `cache:analytics:user:<user_id>` (personal scope) with a **60-second TTL**.
    - **Cache Invalidation:** Cleared whenever a task's status or priority is updated.

---

## 4. Dual Token Architecture: Access Token & Refresh Token Flow

### The Two Tokens Explained

| Token | Lifespan | Stored Where? | Sent Where? | Purpose |
| --- | --- | --- | --- | --- |
| **Access Token** | **15 minutes** (900s) | In-memory on client | In `Authorization: Bearer <token>` header on every API call | Used to authenticate normal API requests. Short-lived for security. |
| **Refresh Token** | **7 days** (604800s) | Redis (server) & secure storage (client) | Sent **only** to `POST /auth/refresh` | Used strictly to obtain a new access token without re-prompting for credentials. |

---

### Step-by-Step Flow

```mermaid
sequenceDiagram
    autonumber
    actor Client as Frontend Client
    participant API as FastAPI Backend
    participant Redis as Redis Cache
    participant DB as PostgreSQL

    Note over Client,DB: Step 1: Login
    Client->>API: POST /task_management/api/v1/auth/login { email, password }
    API->>DB: Check email & verify bcrypt password hash
    API->>Redis: Store refresh_token_id (TTL: 7 days)
    API-->>Client: 200 OK: { access_token (15m), refresh_token (7d), access_token_expires_in: 900, refresh_token_expires_in: 604800 }

    Note over Client,DB: Step 2: Normal Authenticated API Call
    Client->>API: GET /task_management/api/v1/tasks (Header: Bearer <access_token>)
    API-->>Client: 200 OK: [ List of tasks ]

    Note over Client,DB: Step 3: Access Token Expires (15 minutes later)
    Client->>API: GET /task_management/api/v1/tasks (Expired access_token)
    API-->>Client: 401 Unauthorized (TokenExpiredException)

    Note over Client,DB: Step 4: Silent Token Refresh
    Client->>API: POST /task_management/api/v1/auth/refresh { refresh_token }
    API->>Redis: Check if refresh_token exists and is valid
    API->>Redis: Rotate / replace old refresh token with new one
    API-->>Client: 200 OK: { access_token (fresh 15m), refresh_token (fresh 7d) }

    Note over Client,DB: Step 5: Logout (Pass Access Token Only)
    Client->>API: POST /task_management/api/v1/auth/logout { access_token }
    API->>Redis: Add access_token to blacklist and delete refresh token
    API-->>Client: 200 OK: { success: true, message: "Logged out successfully." }

    Note over Client,DB: Step 6: Verify Revocation
    Client->>API: GET /task_management/api/v1/tasks (Header: Bearer <blacklisted_token>)
    API-->>Client: 401 Unauthorized (InvalidTokenException)
```

---

## 5. Centralized Exception & Error Response Format

To ensure consistent QA testing, **all error responses** follow a standardized JSON structure with `status_code`, `message`, `error_code`, and an optional `details` dictionary:

```json
{
  "status_code": 404,
  "message": "Project not found.",
  "error_code": "PROJECT_NOT_FOUND",
  "details": {
    "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f"
  }
}
```

---

## 6. Complete APIs with Purpose, Flow, Parameters & Payloads

Base prefix: `/task_management/api/v1`

---

### Route Group 1: Authentication (`/auth`) — 5 Endpoints

#### 1. `POST /task_management/api/v1/auth/login`

- **Purpose:** Authenticates user credentials and issues a short-lived access token and long-lived refresh token.
- **Execution Flow:**
    1. Validates email & password in request body.
    2. Queries DB for active, non-deleted user; verifies password using bcrypt.
    3. Generates 15-minute access token and 7-day refresh token.
    4. Stores refresh token in Redis and returns both tokens to client.
- **Headers:** `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "email": "alex.admin@workstream.io",
      "password": "password123"
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "refresh_token": "d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3...",
      "token_type": "bearer",
      "access_token_expires_in": 900,
      "refresh_token_expires_in": 604800
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized** | **Exception:** `InvalidCredentialsException`
        
        ```json
        { "status_code": 401,
          "message": "Incorrect email or password.", 
          "error_code": "INVALID_CREDENTIALS", 
          "details": {} 
         }
        ```
        
    - **HTTP 403 Forbidden** | **Exception:** `AccountNotActiveException`
        
        ```json
        { "status_code": 403, "message": "Account is pending invitation acceptance.", "error_code": "ACCOUNT_NOT_ACTIVE", "details": {} }
        ```
        

---

#### 2. `POST /task_management/api/v1/auth/refresh`

- **Purpose:** Issues a brand new access token without requiring the user to re-enter their credentials.
- **Execution Flow:**
    1. Checks if `refresh_token` exists in Redis.
    2. Validates expiration and user status in DB.
    3. Rotates refresh token (deletes old one from Redis, issues and stores new one).
    4. Returns new access token and rotated refresh token.
- **Headers:** `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "refresh_token": "d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3..."
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...new",
      "refresh_token": "e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6...rotated",
      "token_type": "bearer",
      "access_token_expires_in": 900,
      "refresh_token_expires_in": 604800
    }
    ```
    
- **Negative Scenario:**
    - **HTTP 401 Unauthorized** | **Exception:** `InvalidRefreshTokenException`
        
        ```json
        { "status_code": 401, "message": "Refresh token is invalid or has been revoked.", "error_code": "INVALID_REFRESH_TOKEN", "details": {} }
        ```
        

---

#### 3. `POST /task_management/api/v1/auth/logout` *(Updated: Access Token Only in Body)*

- **Purpose:** Immediately terminates the user's active session by revoking credentials.
- **Execution Flow:**
    1. Accepts `access_token` in the request body.
    2. Decodes `access_token` to extract user ID and remaining expiration time.
    3. Adds `access_token` to Redis blacklist with its remaining TTL (blocking any further use).
    4. Deletes user's active refresh token from Redis (`DEL refresh:<user_id>`).
    5. Returns clean confirmation.
- **Headers:** `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Logged out successfully."
    }
    ```
    
- **Negative Scenario:**
    - **HTTP 401 Unauthorized** | **Exception:** `InvalidTokenException`
        
        ```json
        { "status_code": 401, "message": "Invalid or expired access token.", "error_code": "INVALID_TOKEN", "details": {} }
        ```
        

---

#### 4. `POST /task_management/api/v1/auth/register` *(Updated: User ID Removed from Response)*

- **Purpose:** Registers a new user account with default `member` role without returning internal IDs.
- **Execution Flow:**
    1. Checks if email is already registered in DB.
    2. Hashes password using bcrypt.
    3. Inserts user row with role `'member'` and status `'active'`.
    4. Invalidates Redis member directory cache (`cache:users:list`).
- **Headers:** `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "name": "Sam Carter",
      "email": "sam@workstream.io",
      "password": "SecurePassword123!"
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "success": true,
      "message": "Account created successfully.",
      "email": "sam@workstream.io",
      "name": "Sam Carter",
      "role": "member"
    }
    ```
    
- **Negative Scenario:**
    - **HTTP 409 Conflict** | **Exception:** `EmailAlreadyExistsException`
        
        ```json
        { "status_code": 409, "message": "An account with this email address already exists.", "error_code": "EMAIL_EXISTS", "details": {} }
        ```
        

---

#### 5. `GET /task_management/api/v1/auth/me`

- **Purpose:** Returns the profile and permissions of the currently authenticated user.
- **Execution Flow:**
    1. Reads `access_token` from `Authorization: Bearer` header.
    2. Checks Redis blacklist to ensure token wasn't revoked.
    3. Fetches user details from DB and returns profile payload.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "email": "alex.admin@workstream.io",
      "name": "Alex Morgan",
      "role": "admin",
      "status": "active",
      "avatar": "<https://api.dicebear.com/7.x/avataaars/svg?seed=Alex>",
      "created_at": "2026-10-15T08:00:00Z"
    }
    ```
    

---

### Route Group 2: Invitations & HTMX (`/auth/invites`) — 2 Endpoints

#### 1. `GET /task_management/api/v1/auth/invites/view` *(Server-Rendered HTML via Jinja2 & HTMX)*

- **Purpose:** Renders an interactive server-side invitation card for users clicking their email activation link.
- **Execution Flow:**
    1. Extracts `token` query param.
    2. Queries DB for pending user matching `invite_token`.
    3. Validates that `invite_expires_at > NOW()`.
    4. Renders Jinja2 template passing `user_email`, `inviter_name`, and `token`.
- **Headers:** None
- **Path Parameters:** None
- **Query Parameters:**
    - `token` (`string`, required) — Invitation security token.
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    - Content-Type: `text/html; charset=utf-8`
    
    ```html
    <div id="invite-card" class="card">
      <h2>Welcome to Workstream</h2>
      <p class="subtitle">
        You have been invited by <strong>{{ inviter_name | default("Admin") }}</strong>
        as <strong>{{ user_email }}</strong>.
      </p>
    
      <form hx-post="/task_management/api/v1/auth/invites/accept"
            hx-target="#invite-card"
            hx-swap="outerHTML">
        <input type="hidden" name="token" value="{{ token }}" />
    
        <div class="form-group">
          <label for="password">Create Password</label>
          <input type="password" id="password" name="password" minlength="8" placeholder="At least 8 characters" required />
        </div>
    
        <div class="form-group">
          <label for="confirm_password">Confirm Password</label>
          <input type="password" id="confirm_password" name="confirm_password" minlength="8" placeholder="Confirm password" required />
        </div>
    
        <button type="submit">Activate Account</button>
      </form>
    </div>
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found (HTML card):**
        
        ```html
        <div class="error-card"><h3>Invalid Invitation</h3><p>This invite link does not exist.</p></div>
        ```
        
    - **HTTP 410 Gone (HTML card):**
        
        ```html
        <div class="error-card"><h3>Invite Expired</h3><p>Link expired. Please contact your admin.</p></div>
        ```
        

---

#### 2. `POST /task_management/api/v1/auth/invites/accept`

- **Purpose:** Sets the password, clears the invitation token, and activates the invited user's account.
- **Execution Flow:**
    1. Validates password from request body.
    2. Finds user by `token`, checks expiration, hashes new password.
    3. Sets `status = 'active'`, `invite_token = NULL`, and `invite_expires_at = NULL`.
    4. Invalidates Redis member directory cache.
- **Headers:** `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "token": "7a8b9c0d1e2f3a4b",
      "password": "NewSecretPassword123!"
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Account activated successfully! You can now log in."
    }
    ```
    
- **Negative Scenario:**
    - **HTTP 404 Not Found:**
        
        ```json
        { "status_code": 404, "message": "No pending invitation found for this token.", "error_code": "INVALID_INVITE_TOKEN", "details": {} }
        ```
        

---

### Route Group 3: Users (`/users`) — 6 Endpoints

#### 1. `GET /task_management/api/v1/users`

- **Purpose:** Returns a filtered page of the workspace user directory with pagination metadata.
- **Execution Flow:**
    1. Checks Redis cache `cache:users:list` for the full non-deleted directory.
    2. On a cache miss, queries the database and caches the full directory for 10 minutes.
    3. Applies optional role and search filters, then applies offset and limit before returning the page.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `limit` (integer, optional, default `5`, range 1–100)
    - `offset` (integer, optional, default `0`, minimum 0)
    - `role` (string, optional)
    - `search` (string, optional; matches name or email)
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "items": [
      {
        "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "email": "alex.admin@workstream.io",
        "name": "Alex Morgan",
        "role": "admin",
        "status": "active",
        "avatar": "<https://api.dicebear.com/7.x/avataaars/svg?seed=Alex>",
        "created_at": "2026-10-15T08:00:00Z"
      },
      {
        "id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
        "email": "sarah@workstream.io",
        "name": "Sarah Connor",
        "role": "member",
        "status": "pending",
        "avatar": "<https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah>",
        "created_at": "2026-10-19T11:00:00Z"
      }
      ],
      "pagination": {
        "limit": 5,
        "offset": 0,
        "total": 2,
        "has_more": false
      }
    }
    ```
    

---

#### 2. `POST /task_management/api/v1/users/invite`

- **Purpose:** Allows Admins to invite a new team member via email with an expiring token.
- **Execution Flow:**
    1. Verifies caller has `role = 'admin'` (returns 403 if Member).
    2. Generates secure 64-char hex token and sets `invite_expires_at = NOW() + 48 hours`.
    3. Inserts user with status `'pending'`, sends email, and clears Redis users cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "name": "Sarah Connor",
      "email": "sarah@workstream.io",
      "role": "member"
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "email": "sarah@workstream.io",
      "name": "Sarah Connor",
      "role": "member",
      "status": "pending",
      "created_at": "2026-10-20T10:00:00Z"
    }
    ```
    
- **Negative Scenario:**
    - **HTTP 403 Forbidden:**
        
        ```json
        { "status_code": 403, "message": "Admin privileges required to invite new users.", "error_code": "ADMIN_REQUIRED", "details": {} }
        ```
        

---

#### 3. `POST /task_management/api/v1/users/resend-invite`

- **Purpose:** Resends an invitation email with a freshly generated 48-hour token to a pending user.
- **Execution Flow:**
    1. Verifies caller is Admin.
    2. Queries DB for user by email where `status = 'pending'` and `is_deleted = FALSE`.
    3. Updates row with new token and refreshed 48-hour expiration; triggers email dispatch.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "email": "sarah@workstream.io"
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Invitation email resent successfully to sarah@workstream.io."
    }
    ```
    

---

#### 4. `GET /task_management/api/v1/users/{user_id}`

- **Purpose:** Fetches single user details by UUID.
- **Execution Flow:** Queries DB for `id = user_id` and `is_deleted = FALSE`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `user_id` (`UUID`, required) — Unique identifier of the target user.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "email": "sarah@workstream.io",
      "name": "Sarah Connor",
      "role": "member",
      "status": "active",
      "avatar": "<https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah>",
      "created_at": "2026-10-19T11:00:00Z"
    }
    ```
    

---

#### 5. `PATCH /task_management/api/v1/users/{user_id}`

- **Purpose:** Updates personal profile details or changes password.
- **Execution Flow:**
    1. If updating password, verifies `current_password` bcrypt hash.
    2. Updates DB, invalidates Redis member cache, and returns updated record.
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:**
    - `user_id` (`UUID`, required) — Unique identifier of the user to update.
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "name": "Sarah Connor-Reese",
      "current_password": "OldPassword1!",
      "new_password": "NewPassword2!"
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "name": "Sarah Connor-Reese",
      "email": "sarah@workstream.io",
      "role": "member",
      "status": "active"
    }
    ```
    

---

#### 6. `DELETE /task_management/api/v1/users/{user_id}` *(Soft Delete)*

- **Purpose:** Soft-deletes a user from the workspace without breaking relational records.
- **Execution Flow:**
    1. Verifies caller is Admin.
    2. Sets `is_deleted = TRUE` and `updated_at = NOW()` on the user row.
    3. Invalidates Redis cache `cache:users:list`.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `user_id` (`UUID`, required) — Unique identifier of the user to delete.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "User deleted successfully."
    }
    ```
    

---

### Route Group 4: Projects (`/projects`) — 5 Endpoints

#### 1. `GET /task_management/api/v1/projects`

- **Purpose:** Retrieves all active projects the user has access to.
- **Execution Flow:** Queries DB for projects where `is_deleted = FALSE`, joining `project_members`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `status` (`string`, optional) — Filter by status: `'active'`, `'completed'`, `'archived'`.
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    [
      {
        "id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
        "name": "Cloud Infrastructure Migration",
        "description": "Migrate AWS workloads to GCP",
        "status": "active",
        "created_by": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11", "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22"],
        "created_at": "2026-10-18T09:00:00Z"
      }
    ]
    ```
    

---

#### 2. `POST /task_management/api/v1/projects`

- **Purpose:** Allows Admins to create a new project workspace with assigned collaborators.
- **Execution Flow:**
    1. Verifies caller is Admin.
    2. Inserts project row and adds `member_ids` to `project_members` table.
    3. Invalidates Redis analytics cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "name": "Cloud Infrastructure Migration",
      "description": "Migrate AWS workloads to GCP",
      "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11", "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22"]
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "name": "Cloud Infrastructure Migration",
      "description": "Migrate AWS workloads to GCP",
      "status": "active",
      "created_by": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11", "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22"],
      "created_at": "2026-10-20T10:15:00Z"
    }
    ```
    

---

#### 3. `GET /task_management/api/v1/projects/{project_id}`

- **Purpose:** Returns single project details and assigned member list.
- **Execution Flow:** Queries DB for matching `project_id` where `is_deleted = FALSE`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `project_id` (`UUID`, required) — Target project identifier.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "name": "Cloud Infrastructure Migration",
      "description": "Migrate AWS workloads to GCP",
      "status": "active",
      "created_by": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11", "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22"],
      "created_at": "2026-10-18T09:00:00Z"
    }
    ```
    

---

#### 4. `PATCH /task_management/api/v1/projects/{project_id}`

- **Purpose:** Allows Admins to update project name, description, or collaborator roster.
- **Execution Flow:**
    1. Verifies caller is Admin.
    2. Updates project fields and synchronizes `project_members` entries.
    3. Invalidates analytics cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:**
    - `project_id` (`UUID`, required) — Target project identifier.
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "name": "Cloud Infrastructure Migration Q4",
      "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"]
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "name": "Cloud Infrastructure Migration Q4",
      "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"],
      "status": "active"
    }
    ```
    

---

#### 5. `DELETE /task_management/api/v1/projects/{project_id}` *(Soft Delete)*

- **Purpose:** Soft-deletes a project and cascades soft-delete to its child tasks.
- **Execution Flow:**
    1. Verifies caller is Admin.
    2. Sets `is_deleted = TRUE` on project row.
    3. Sets `is_deleted = TRUE` on all tasks linked to this `project_id`.
    4. Invalidates Redis analytics cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `project_id` (`UUID`, required) — Target project identifier.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Project deleted successfully."
    }
    ```
    

---

### Route Group 5: Tasks (`/tasks`) — 5 Endpoints

#### 1. `GET /task_management/api/v1/tasks` *(Advanced Multi-Filter)*

- **Purpose:** Fetches tasks filtered by project, assignee, status, priority, or search term.
- **Execution Flow:** Constructs dynamic SQL query filtering on `is_deleted = FALSE` and requested criteria.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `project_id` (`UUID`, optional) — E.g. `?project_id=8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f`
    - `assignee_id` (`UUID`, optional) — E.g. `?assignee_id=c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22`
    - `status_slug` (`string`, optional) — E.g. `?status_slug=in-progress`
    - `priority` (`string`, optional) — E.g. `?priority=high` (`low`, `medium`, `high`)
    - `search` (`string`, optional) — E.g. `?search=Redis`
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    [
      {
        "id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
        "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
        "title": "Configure Redis Cache",
        "description": "Setup TTL for refresh tokens and sliding rate limiter",
        "status_slug": "in-progress",
        "priority": "high",
        "assignee_id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
        "due_date": "2026-10-30T18:00:00Z",
        "tags": ["backend", "redis"],
        "created_by": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "created_at": "2026-10-20T10:20:00Z"
      }
    ]
    ```
    

---

#### 2. `POST /task_management/api/v1/tasks`

- **Purpose:** Creates a new task inside a project and dispatches an activity notification.
- **Execution Flow:**
    1. **Enforces Admin role** (Members receive `403 Forbidden`).
    2. Inserts task with priority (`low`, `medium`, or `high`).
    3. Inserts activity notification for the assigned user.
    4. Invalidates Redis analytics cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "title": "Configure Redis Cache",
      "description": "Setup TTL for refresh tokens and sliding rate limiter",
      "status_slug": "todo",
      "priority": "high",
      "assignee_id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "due_date": "2026-10-30T18:00:00Z",
      "tags": ["backend", "redis"]
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
      "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "title": "Configure Redis Cache",
      "status_slug": "todo",
      "priority": "high",
      "assignee_id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "created_at": "2026-10-20T10:25:00Z"
    }
    ```
    

---

#### 3. `GET /task_management/api/v1/tasks/{task_id}`

- **Purpose:** Fetches task details along with its threaded comments.
- **Execution Flow:** Queries task row and joins active comments where `is_deleted = FALSE`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `task_id` (`UUID`, required) — Target task identifier.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
      "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "title": "Configure Redis Cache",
      "description": "Setup TTL for refresh tokens and sliding rate limiter",
      "status_slug": "in-progress",
      "priority": "high",
      "assignee_id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "due_date": "2026-10-30T18:00:00Z",
      "tags": ["backend", "redis"],
      "comments": [
        {
          "id": "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d",
          "author_name": "Alex Morgan",
          "author_role": "admin",
          "content": "Redis test instance deployed.",
          "created_at": "2026-10-20T10:30:00Z"
        }
      ],
      "created_at": "2026-10-20T10:25:00Z"
    }
    ```
    

---

#### 4. `PATCH /task_management/api/v1/tasks/{task_id}`

- **Purpose:** Updates task status, priority, or assignee (open to both Admins and Members).
- **Execution Flow:** Validates task, updates fields, creates activity notification, and invalidates Redis analytics cache.
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:**
    - `task_id` (`UUID`, required) — Target task identifier.
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "status_slug": "completed"
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
      "title": "Configure Redis Cache",
      "status_slug": "completed",
      "updated_at": "2026-10-20T10:32:00Z"
    }
    ```
    

---

#### 5. `DELETE /task_management/api/v1/tasks/{task_id}` *(Soft Delete)*

- **Purpose:** Soft-deletes a task row.
- **Execution Flow:** Verifies Admin role, sets `is_deleted = TRUE`, and clears Redis analytics cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `task_id` (`UUID`, required) — Target task identifier.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Task permanently deleted."
    }
    ```
    

---

### Route Group 6: Task Comments (`/tasks/{id}/comments`) — 2 Endpoints

#### 1. `POST /task_management/api/v1/tasks/{task_id}/comments`

- **Purpose:** Posts a comment on a task and notifies the task assignee.
- **Execution Flow:** Inserts comment row into `task_comments` and logs an activity notification.
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:**
    - `task_id` (`UUID`, required) — Unique ID of the task to attach comment.
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "content": "Database migrations verified in staging environment."
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "id": "2b3c4d5e-6f7a-8b9c-0d1e-2f3a4b5c6d7e",
      "task_id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
      "user_id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "author_name": "Alex Morgan",
      "author_role": "admin",
      "content": "Database migrations verified in staging environment.",
      "created_at": "2026-10-20T10:35:00Z"
    }
    ```
    

---

#### 2. `DELETE /task_management/api/v1/tasks/{task_id}/comments/{comment_id}` *(Soft Delete)*

- **Purpose:** Soft-deletes a comment (allowed by the comment author or an Admin).
- **Execution Flow:** Verifies authorship/Admin role and sets `is_deleted = TRUE`.
- **Permissions:** Comment Author or Admin.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `task_id` (`UUID`, required) — Unique ID of the associated task.
    - `comment_id` (`UUID`, required) — Unique ID of the comment to remove.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Comment deleted successfully."
    }
    ```
    

---

### Route Group 7: Task Statuses (`/statuses`) — 2 Endpoints

#### 1. `GET /task_management/api/v1/statuses`

- **Purpose:** Returns active Kanban columns ordered by display sequence.
- **Execution Flow:** Queries `task_statuses` where `is_deleted = FALSE` ordered by `order_num ASC`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    [
      { "id": "1", "slug": "todo", "label": "To Do", "color": "#6366f1", "order_num": 1 },
      { "id": "2", "slug": "in-progress", "label": "In Progress", "color": "#3b82f6", "order_num": 2 },
      { "id": "3", "slug": "completed", "label": "Completed", "color": "#10b981", "order_num": 3 }
    ]
    ```
    

---

#### 2. `POST /task_management/api/v1/statuses`

- **Purpose:** Allows Admins to add a custom workflow column (enforcing strict cap of 5 columns max).
- **Execution Flow:** Verifies Admin role, ensures total active status count $< 5$, and inserts status row.
- **Permissions:** **Admin Only**
- **Business Rule:** **Strict hard cap of 5 statuses maximum.**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "slug": "qa-testing",
      "label": "QA Testing",
      "color": "#f59e0b",
      "order_num": 4
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "id": "4",
      "slug": "qa-testing",
      "label": "QA Testing",
      "color": "#f59e0b",
      "order_num": 4
    }
    ```
    

---

### Route Group 8: Activities (`/activities`) — 2 Endpoints

#### 1. `GET /task_management/api/v1/activities`

- **Purpose:** Retrieves the authenticated user's personal notification feed.
- **Execution Flow:** Queries `activities` where `user_id = current_user.id` and `is_deleted = FALSE` ordered by `created_at DESC`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `unread_only` (`boolean`, optional, default: `false`) — Filter for unread notifications only.
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    [
      {
        "id": "act-101",
        "user_id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "type": "task_assigned",
        "message": "Alex Morgan assigned task 'Configure Redis Cache' to you",
        "is_read": false,
        "created_at": "2026-10-20T10:25:00Z"
      }
    ]
    ```
    

---

#### 2. `PATCH /task_management/api/v1/activities/read`

- **Purpose:** Marks a single activity or all notifications as read.
- **Execution Flow:** Updates `is_read = TRUE` for matching `user_id`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `activity_id` (`UUID`, optional) — Mark a specific notification as read.
    - `all` (`boolean`, optional) — When `true`, marks all notifications for current user as read.
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Activities marked as read."
    }
    ```
    

---

### Route Group 9: Health Check (`/health`) — 1 Endpoint

#### 1. `GET /task_management/api/v1/health`

- **Purpose:** Confirms backend health, DB connectivity, and Redis responsiveness.
- **Headers:** None
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "status": "healthy",
      "database": "connected",
      "redis": "connected",
      "uptime_seconds": 104230,
      "timestamp": "2026-10-20T10:45:00Z"
    }
    ```
    

---

### Route Group 10: Dashboard Analytics (`/analytics`) — 1 Endpoint (Simplified & Unified)

#### 1. `GET /task_management/api/v1/analytics/dashboard`

- **Purpose:** Provides a clean, concise analytics summary for charts and overview metric cards.
- **Execution Flow & Scoping:**
    1. Checks Redis cache (`cache:analytics:admin` for Admin, `cache:analytics:user:<id>` for Member).
    2. If Admin: aggregates workspace-wide statistics.
    3. If Member: automatically aggregates metrics scoped strictly to tasks assigned to them (`assignee_id = current_user.id`).
    4. Caches in Redis with 60-second TTL.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `project_id` (`UUID`, optional) — Scope metrics to a specific project.
- **Request Body:** None
- **Positive Response (HTTP 200 OK - Consistent for both Admin & Member):**
    
    ```json
    {
      "total_projects": 4,
      "total_tasks": 42,
      "completed_tasks": 18,
      "in_progress_tasks": 14,
      "todo_tasks": 10,
      "overdue_tasks": 3,
      "priority_breakdown": {
        "low": 8,
        "medium": 20,
        "high": 14
      },
      "status_distribution": [
        { "slug": "todo", "label": "To Do", "count": 10, "color": "#6366f1" },
        { "slug": "in-progress", "label": "In Progress", "count": 14, "color": "#3b82f6" },
        { "slug": "completed", "label": "Completed", "count": 18, "color": "#10b981" }
      ]
    }
    ```
    

---

## 7. Pydantic Schemas

```python
from datetime import datetime
from typing import List, Optional, Dict, Any
from uuid import UUID
from pydantic import BaseModel, EmailStr, Field, ConfigDict

# ===========================================================================
# Base Configuration (strict=True Enforces No Type Coercion)
# ===========================================================================
class BaseRequestSchema(BaseModel):
    model_config = ConfigDict(strict=True)

class BaseResponseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

# --- Standard Centralized Error Schema ---
class StandardErrorResponse(BaseModel):
    status_code: int
    message: str
    error_code: str
    details: Dict[str, Any] = Field(default_factory=dict)

# ===========================================================================
# Request Body Schemas
# ===========================================================================

# --- Auth Requests ---
class UserLoginRequest(BaseRequestSchema):
    """Used for: POST /auth/login"""
    email: EmailStr
    password: str = Field(..., min_length=6)

class RefreshTokenRequest(BaseRequestSchema):
    """Used for: POST /auth/refresh"""
    refresh_token: str = Field(..., min_length=20)

class UserLogoutRequest(BaseRequestSchema):
    """Used for: POST /auth/logout (Access Token Only)"""
    access_token: str = Field(..., min_length=20)

class UserRegisterRequest(BaseRequestSchema):
    """Used for: POST /auth/register"""
    name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(..., min_length=8)

class InviteAcceptRequest(BaseRequestSchema):
    """Used for: POST /auth/invites/accept"""
    token: str = Field(..., min_length=16)
    password: str = Field(..., min_length=8)

# --- User Requests ---
class UserInviteRequest(BaseRequestSchema):
    """Used for: POST /users/invite"""
    name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    role: str = Field("member", pattern="^(admin|member)$")

class UserResendInviteRequest(BaseRequestSchema):
    """Used for: POST /users/resend-invite"""
    email: EmailStr

class UserUpdateRequest(BaseRequestSchema):
    """Used for: PATCH /users/{user_id}"""
    name: Optional[str] = Field(None, min_length=2, max_length=150)
    current_password: Optional[str] = Field(None, min_length=6)
    new_password: Optional[str] = Field(None, min_length=8)
    avatar: Optional[str] = None

# --- Project Requests ---
class ProjectCreateRequest(BaseRequestSchema):
    """Used for: POST /projects"""
    name: str = Field(..., min_length=3, max_length=200)
    description: Optional[str] = ""
    member_ids: List[UUID] = Field(..., min_items=1)

class ProjectUpdateRequest(BaseRequestSchema):
    """Used for: PATCH /projects/{project_id}"""
    name: Optional[str] = Field(None, min_length=3, max_length=200)
    description: Optional[str] = None
    member_ids: Optional[List[UUID]] = None
    status: Optional[str] = Field(None, pattern="^(active|completed|archived)$")

# --- Task Requests ---
class TaskCreateRequest(BaseRequestSchema):
    """Used for: POST /tasks"""
    project_id: UUID
    title: str = Field(..., min_length=3, max_length=255)
    description: Optional[str] = ""
    status_slug: str = Field(..., max_length=50)
    priority: str = Field("medium", pattern="^(low|medium|high)$")
    assignee_id: Optional[UUID] = None
    due_date: datetime
    tags: List[str] = Field(default_factory=list)

class TaskUpdateRequest(BaseRequestSchema):
    """Used for: PATCH /tasks/{task_id}"""
    title: Optional[str] = Field(None, min_length=3, max_length=255)
    description: Optional[str] = None
    status_slug: Optional[str] = None
    priority: Optional[str] = Field(None, pattern="^(low|medium|high)$")
    assignee_id: Optional[UUID] = None
    due_date: Optional[datetime] = None
    tags: Optional[List[str]] = None

class TaskCommentCreateRequest(BaseRequestSchema):
    """Used for: POST /tasks/{task_id}/comments"""
    content: str = Field(..., min_length=1, max_length=5000)

# --- Status Requests ---
class StatusCreateRequest(BaseRequestSchema):
    """Used for: POST /statuses"""
    slug: str = Field(..., min_length=2, max_length=50, pattern="^[a-z0-9-]+$")
    label: str = Field(..., min_length=2, max_length=80)
    color: str = Field("#6366f1", pattern="^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$")
    order_num: int = Field(..., ge=1, le=5)

# ===========================================================================
# Response Body Schemas
# ===========================================================================

class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    access_token_expires_in: int = 900
    refresh_token_expires_in: int = 604800

class MessageResponse(BaseModel):
    success: bool = True
    message: str

class UserRegisterResponse(BaseModel):
    """Returned by: POST /auth/register (user_id excluded)"""
    success: bool = True
    message: str
    email: EmailStr
    name: str
    role: str

class UserResponse(BaseResponseSchema):
    id: UUID
    email: EmailStr
    name: str
    role: str
    status: str
    avatar: Optional[str] = None
    created_at: datetime

class ProjectResponse(BaseResponseSchema):
    id: UUID
    name: str
    description: str
    status: str
    created_by: UUID
    member_ids: List[UUID]
    created_at: datetime

class TaskCommentResponse(BaseResponseSchema):
    id: UUID
    task_id: UUID
    user_id: UUID
    author_name: str
    author_role: str
    content: str
    created_at: datetime

class TaskResponse(BaseResponseSchema):
    id: UUID
    project_id: UUID
    title: str
    description: Optional[str] = ""
    status_slug: str
    priority: str
    assignee_id: Optional[UUID] = None
    due_date: Optional[datetime] = None
    tags: Optional[List[str]] = None
    comments: List[TaskCommentResponse] = []
    created_at: datetime

class StatusResponse(BaseResponseSchema):
    id: UUID
    slug: str
    label: str
    color: str
    order_num: int
    is_default: bool = False

class ActivityResponse(BaseResponseSchema):
    id: UUID
    user_id: UUID
    type: str
    message: str
    is_read: bool
    created_at: datetime

class StatusDistributionItem(BaseModel):
    slug: str
    label: str
    count: int
    color: str

class PriorityBreakdown(BaseModel):
    low: int = 0
    medium: int = 0
    high: int = 0

class DashboardAnalyticsResponse(BaseModel):
    total_projects: int
    total_tasks: int
    completed_tasks: int
    in_progress_tasks: int
    todo_tasks: int
    overdue_tasks: int
    priority_breakdown: PriorityBreakdown
    status_distribution: List[StatusDistributionItem]

class HealthResponse(BaseModel):
    status: str
    database: str
    redis: str
    uptime_seconds: int
    timestamp: datetime
```

---

## 8. Unit Tests, Integration Tests, Coverage & QA Checklist

### Automated Test Architecture

- **Test Runner:** `pytest` with `pytest-asyncio` and `httpx.AsyncClient`.
- **Database Fixtures:** Transactional rollback per test against an isolated PostgreSQL instance; `fakeredis` for Redis state isolation.
- **Target Minimum Coverage:** **$\ge$ 90%** enforced in CI via `pytest --cov=app --cov-fail-under=90`.

### Coverage Breakdown

1. **Integration Tests (29 tests):** One dedicated test per endpoint verifying status code, response payload schema, and side-effects.
2. **Dual-Token Tests:** Validates token issuance, silent token refresh rotation, and post-logout token revocation rejection (`InvalidTokenException`).
3. **RBAC & Negative Tests:** Validates that Member tokens calling Admin endpoints (including `POST /tasks`) return `403 Forbidden` with `AdminPrivilegesRequiredException`.
4. **Dashboard Analytics Test:** Validates that Admin callers receive organization-wide stats, and Member callers receive personal assigned task metrics with the unified response format.
5. **Business Constraint Tests:** Validates the maximum 5 statuses cap (`MaxStatusLimitReachedException`) and project collaborator task dependency check (`CollaboratorHasActiveTasksException`).
6. **Jinja2 + HTMX Test:** Verifies that `GET /task_management/api/v1/auth/invites/view?token=...` renders valid `text/html` containing required HTMX attributes (`hx-post`).

### QA Verification Checklist

1. **RBAC Rule on Tasks:** Verify that a Member token calling `POST /tasks` receives `HTTP 403 Forbidden` (`ADMIN_REQUIRED`).
2. **Soft Deletes:** After calling `DELETE` on a user, project, or task, verify that the row remains in the database with `is_deleted = TRUE` and does not appear in subsequent `GET` requests.
3. **Logout Revocation:** Call `POST /auth/logout` sending `{ "access_token": "..." }` $\rightarrow$ verify that same access token immediately returns `401 Unauthorized` on any authenticated route.
4. **Registration Confirmation:** Call `POST /auth/register` $\rightarrow$ verify the response contains `email`, `name`, `role`, but does **not** expose internal `user_id`.
5. **Jinja2/HTMX Flow:** Submit the invite activation form with matching 8+ character passwords $\rightarrow$ verify account switches to `active` and returns success card.
6. **Dashboard Analytics:** Log in as Admin $\rightarrow$ check workspace numbers; log in as Member $\rightarrow$ verify numbers reflect only their assigned tasks.

# Workstream Backend Technical Specification (FastAPI)

This document is the official backend architectural and technical specification for the **Workstream** system. It defines the project domain, PostgreSQL relational schema, Redis caching strategy, dual-token authentication flow, complete API specifications with step-by-step execution flows, standardized error responses across every endpoint, Pydantic models, and automated test coverage guidelines.

---

## 1. Describe What the Project Is

**Workstream** is a web-based collaborative project and task management system designed for teams to organize, track, and complete work across shared workspaces.

### System Overview & Core Workflow

The platform revolves around team members collaborating inside **Projects** to execute **Tasks**:

1. **Workspace Collaboration:** Projects act as containers for related deliverables. An Admin creates a project and assigns team members as collaborators.
2. **Task Lifecycle on Kanban Boards:** Each project contains tasks organized across workflow columns (e.g., *To Do*, *In Progress*, *Completed*). **Only Admins can create tasks**; team members update tasks assigned to them, move tasks across statuses, and post comments. Task priorities are strictly: `low`, `medium`, and `high`.
3. **Audit Trails & Notifications:** Any status transition, task assignment, or comment generates an **Activity** event. Users receive unread notifications that update in real time.
4. **Member Onboarding:** Administrators invite users via email. The system generates an expiring token (48-hour lifespan). Invited users access an activation form to establish their password and activate their account.
5. **Interactive Server-Rendered UI:** The backend integrates **FastAPI with Jinja2 templates and HTMX** to serve interactive HTML components (such as the invitation activation card) directly from the server.
6. **Soft-Delete Architecture:** Every delete operation in the system is a **soft-delete** (`is_deleted = TRUE`) to ensure relational integrity and preserve audit history.

---

### Role-Based Access Control (RBAC) & Permission Matrix

The application enforces strict authorization through two user roles: **Admin** and **Member**.

#### 1. Administrator (`admin`)

- **Organization & User Control:** Only Admins can invite new members, resend pending invitation emails, or soft-delete users from the workspace.
- **Project Ownership:** Only Admins can create new projects, update project collaborator rosters, or soft-delete projects.
- **Workflow Configuration:** Only Admins can create or remove custom Kanban statuses (enforcing a hard system limit of 5 statuses).
- **Task Creation & Management:** Only Admins can create tasks or soft-delete tasks.
- **Super-User Overrides:** Admins can remove any inappropriate comment.

#### 2. Team Member (`member`)

- **Project Collaboration:** Members view projects they belong to and view the workspace user directory.
- **Task Execution:** Members view assigned tasks, update task status, and move tasks through workflow stages.
- **Discussions:** Members can post comments on tasks and soft-delete their own comments.
- **Personal Profile:** Members can update their personal display name, avatar, and password.

---

### Detailed RBAC Permission Matrix

| Functional Area | Operation / Action | Admin | Member | Enforcement / Business Rules |
| --- | --- | --- | --- | --- |
| **Authentication** | Login & Refresh Tokens | ✅ | ✅ | Open to all active accounts |
|  | Self-Registration | ✅ | ✅ | Defaults to `member` role; returns clean confirmation without internal IDs |
|  | Accept Email Invite & Set Password | ✅ | ✅ | Requires valid, unexpired token |
|  | Logout (Revoke Tokens) | ✅ | ✅ | Client passes `access_token` in body; blacklisted in Redis |
| **Users** | View User Directory (`GET /users`) | ✅ | ✅ | Any authenticated user (Cached in Redis) |
|  | Invite New User (`POST /users/invite`) | ✅ | ❌ | **Admin Only** (HTTP 403 for Members) |
|  | Resend Invite (`POST /users/resend-invite`) | ✅ | ❌ | **Admin Only** (User must be `pending`) |
|  | View Single User Profile | ✅ | ✅ | Any authenticated user |
|  | Update Own Profile & Password | ✅ | ✅ | Requires matching `current_password` |
|  | Soft Delete User Account | ✅ | ❌ | **Admin Only** (Sets `is_deleted = true`) |
| **Projects** | List Projects (`GET /projects`) | ✅ | ✅ | Excludes records where `is_deleted = true` |
|  | Create Project (`POST /projects`) | ✅ | ❌ | **Admin Only** (Requires at least 1 collaborator) |
|  | View Project Details & Tasks | ✅ | ✅ | Any authenticated user |
|  | Update Project & Collaborators | ✅ | ❌ | **Admin Only** (Cannot remove member with active tasks) |
|  | Soft Delete Project | ✅ | ❌ | **Admin Only** (Cascades `is_deleted = true` to child tasks) |
| **Tasks** | View & Filter Tasks (`GET /tasks`) | ✅ | ✅ | Filter by project, assignee, status, priority, search |
|  | Create Task (`POST /tasks`) | ✅ | ❌ | **Admin Only** (HTTP 403 for Members) |
|  | View Task Details (`GET /tasks/{id}`) | ✅ | ✅ | Includes threaded comments |
|  | Update Task Status & Details | ✅ | ✅ | Generates status change activity |
|  | Soft Delete Task | ✅ | ❌ | **Admin Only** (Sets `is_deleted = true`) |
| **Comments** | Post Comment on Task | ✅ | ✅ | Appends comment with timestamp |
|  | Soft Delete Own Comment | ✅ | ✅ | Author can soft-delete their own comment |
|  | Soft Delete Another User's Comment | ✅ | ❌ | **Admin Only** (HTTP 403 for Members) |
| **Statuses** | View Workflow Columns (`GET /statuses`) | ✅ | ✅ | Any authenticated user |
|  | Create New Status (`POST /statuses`) | ✅ | ❌ | **Admin Only** (Strict hard cap of 5 statuses max) |
|  | Soft Delete Custom Status | ✅ | ❌ | **Admin Only** (Cannot delete default statuses) |
| **Activities** | View Notification Feed | ✅ | ✅ | Filtered strictly to `user_id` of current user |
|  | Mark Notification(s) as Read | ✅ | ✅ | Single or batch mark-read |

---

## 2. Postgres Schema, Tables & Indexes

Every table includes `created_at`, `updated_at`, and an `is_deleted` flag for soft-delete auditing.

### Table 1: `users`

Stores user identity, role, credentials, and invitation lifecycle state.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique user identifier |
| `email` | `VARCHAR(255)` | **UNIQUE**, **NOT NULL** | User login email |
| `hashed_password` | `VARCHAR(255)` | **NOT NULL** | Bcrypt password hash |
| `name` | `VARCHAR(150)` | **NOT NULL** | Display name |
| `role` | `VARCHAR(20)` | **NOT NULL**, Values: `'admin'`, `'member'` | System permission role |
| `status` | `VARCHAR(20)` | Values: `'active'`, `'pending'`, `'suspended'` | Account activation state |
| `invite_token` | `VARCHAR(255)` | **UNIQUE**, Nullable | Secure token for activation |
| `invite_expires_at` | `TIMESTAMPTZ` | Nullable | Expiration timestamp (48 hours) |
| `avatar` | `VARCHAR(500)` | Nullable | Avatar image URL |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Account creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Last profile update timestamp |
- **Indexes:** `idx_users_email` ON (`email`), `idx_users_invite_token` ON (`invite_token`), `idx_users_is_deleted` ON (`is_deleted`).

---

### Table 2: `projects`

Stores high-level projects grouping tasks and team members.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique project identifier |
| `name` | `VARCHAR(200)` | **NOT NULL** | Project title (min 3 chars) |
| `description` | `TEXT` | Default `''` | Detailed scope and notes |
| `status` | `VARCHAR(30)` | Values: `'active'`, `'completed'`, `'archived'` | Project state |
| `created_by` | `UUID` | **FOREIGN KEY** $\rightarrow$ `users(id)` | Admin creator |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Modification timestamp |
- **Indexes:** `idx_projects_created_by` ON (`created_by`), `idx_projects_is_deleted` ON (`is_deleted`).

---

### Table 3: `project_members` (Junction Table)

Associates users as collaborators on projects.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique membership record identifier |
| `project_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `projects(id)` | Associated project |
| `user_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `users(id)` | Assigned collaborator |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | When member was assigned to project |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Last updated timestamp |
- **Constraints & Indexes:** `UNIQUE(project_id, user_id)`, `idx_pm_project_user` ON (`project_id`, `user_id`).

---

### Table 4: `task_statuses` (Workflow Columns - Max 5 Limit)

Defines dynamic workflow stages on Kanban boards.

> **Clarification for QA:**
> 
> - **`slug` (Backend & DB Key):** URL/code-safe lowercase identifier used in API queries, database keys, and backend logic (e.g. `todo`, `in-progress`, `completed`).
> - **`label` (Frontend & UI Display):** Human-readable text rendered on the screen for users (e.g. `To Do`, `In Progress`, `Completed`).

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique status identifier |
| `slug` | `VARCHAR(50)` | **UNIQUE**, **NOT NULL** | URL & code slug (e.g. `'todo'`) |
| `label` | `VARCHAR(80)` | **NOT NULL** | Badge display text (e.g. `'To Do'`) |
| `color` | `VARCHAR(30)` | Default `'#6366f1'` | Hex color code |
| `is_default` | `BOOLEAN` | Default `FALSE` | System default status |
| `order_num` | `INT` | Values: 1 to 5 | Display order |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Last updated timestamp |
- **Indexes:** `idx_task_statuses_slug` ON (`slug`), `idx_task_statuses_order` ON (`order_num`).

---

### Table 5: `tasks`

The core work item entity.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique task identifier |
| `project_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `projects(id)` | Parent project |
| `title` | `VARCHAR(255)` | **NOT NULL** | Task summary (min 3 chars) |
| `description` | `TEXT` | Default `''` | Requirements and markdown |
| `status_slug` | `VARCHAR(50)` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `task_statuses(slug)` | Current workflow column |
| `priority` | `VARCHAR(20)` | **NOT NULL**, Values: `'low'`, `'medium'`, `'high'` | Task priority |
| `assignee_id` | `UUID` | Nullable, **FOREIGN KEY** $\rightarrow$ `users(id)` | Assigned developer |
| `created_by` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `users(id)` | Task creator (Admin) |
| `due_date` | `TIMESTAMPTZ` | **NOT NULL** | Target deadline |
| `tags` | `TEXT[]` | Default `ARRAY[]::TEXT[]` | Array of label tags |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Modification timestamp |
- **Indexes:** `idx_tasks_project_id` ON (`project_id`), `idx_tasks_assignee_id` ON (`assignee_id`), `idx_tasks_status` ON (`status_slug`), `idx_tasks_priority` ON (`priority`), `idx_tasks_is_deleted` ON (`is_deleted`).

---

### Table 6: `task_comments`

Discussion messages posted on tasks.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Unique comment ID |
| `task_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `tasks(id)` | Associated task |
| `user_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `users(id)` | Comment author |
| `content` | `TEXT` | **NOT NULL** | Comment text content |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Posted timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Modification timestamp |
- **Indexes:** `idx_comments_task_id` ON (`task_id`), `idx_comments_user_id` ON (`user_id`).

---

### Table 7: `activities` (Simplified)

Real-time audit log and notification events delivered to users.

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | **PRIMARY KEY**, Default `gen_random_uuid()` | Audit event ID |
| `user_id` | `UUID` | **NOT NULL**, **FOREIGN KEY** $\rightarrow$ `users(id)` | **Recipient user** who sees this notification |
| `actor_name` | `VARCHAR(150)` | **NOT NULL** | Name of user who performed the action |
| `type` | `VARCHAR(50)` | **NOT NULL** | Event type (e.g. `'task_assigned'`) |
| `message` | `TEXT` | **NOT NULL** | Notification text |
| `is_read` | `BOOLEAN` | Default `FALSE` | Unread status |
| `is_deleted` | `BOOLEAN` | **NOT NULL**, Default `FALSE` | Soft delete flag |
| `created_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Event timestamp |
| `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` | Last updated timestamp |
- **Indexes:** `idx_activities_user_read` ON (`user_id`, `is_read`), `idx_activities_created` ON (`created_at` DESC).

---

## 3. External Services - Postgres and Redis

### PostgreSQL

- **Persistent System of Record:** Enforces ACID transaction guarantees, relational constraints, soft-delete filtering (`WHERE is_deleted = FALSE`), and performance indexing.

### Redis (Detailed Implementation Areas)

Redis is utilized across **4 key architectural areas**:

1. **Token Invalidation & Blacklist (`POST /auth/logout`):**
    - Active refresh tokens stored with a 7-day TTL (`refresh:<user_id>`).
    - When a user logs out, the submitted `access_token` is written to a blacklist (`blacklist:<access_token>`) with a TTL matching its remaining lifespan. Any subsequent API request presenting this token is immediately blocked.
    - The user's active refresh token is deleted from Redis immediately.
2. **Rate Limiting (`POST /auth/login`, `POST /auth/register`):**
    - Protects auth endpoints using a sliding-window counter (`ratelimit:ip:<client_ip>`), allowing max 5 attempts per 15 minutes.
3. **Member Directory Caching (`GET /users`):**
    - Stores the serialized user list in key `cache:users:list` with a **10-minute TTL**.
    - **Cache Invalidation:** Automatically cleared (`DEL cache:users:list`) when an Admin invites a user, updates a profile, or soft-deletes an account.
4. **Dashboard Analytics Caching (`GET /analytics/dashboard`):**
    - Caches aggregated analytics data under `cache:analytics:admin` (workspace-wide) and `cache:analytics:user:<user_id>` (personal scope) with a **60-second TTL**.
    - **Cache Invalidation:** Cleared whenever a task's status or priority is updated.

---

## 4. Dual Token Architecture: Access Token & Refresh Token Flow

### The Two Tokens Explained

| Token | Lifespan | Stored Where? | Sent Where? | Purpose |
| --- | --- | --- | --- | --- |
| **Access Token** | **15 minutes** (900s) | In-memory on client | In `Authorization: Bearer <token>` header on every API call | Used to authenticate normal API requests. Short-lived for security. |
| **Refresh Token** | **7 days** (604800s) | Redis (server) & secure storage (client) | Sent **only** to `POST /auth/refresh` | Used strictly to obtain a new access token without re-prompting for credentials. |

---

### Step-by-Step Flow

```mermaid
sequenceDiagram
    autonumber
    actor Client as Frontend Client
    participant API as FastAPI Backend
    participant Redis as Redis Cache
    participant DB as PostgreSQL

    Note over Client,DB: Step 1: Login
    Client->>API: POST /task_management/api/v1/auth/login { email, password }
    API->>DB: Check email & verify bcrypt password hash
    API->>Redis: Store refresh_token_id (TTL: 7 days)
    API-->>Client: 200 OK: { access_token (15m), refresh_token (7d), access_token_expires_in: 900, refresh_token_expires_in: 604800 }

    Note over Client,DB: Step 2: Normal Authenticated API Call
    Client->>API: GET /task_management/api/v1/tasks (Header: Bearer <access_token>)
    API-->>Client: 200 OK: [ List of tasks ]

    Note over Client,DB: Step 3: Access Token Expires (15 minutes later)
    Client->>API: GET /task_management/api/v1/tasks (Expired access_token)
    API-->>Client: 401 Unauthorized (TokenExpiredException)

    Note over Client,DB: Step 4: Silent Token Refresh
    Client->>API: POST /task_management/api/v1/auth/refresh { refresh_token }
    API->>Redis: Check if refresh_token exists and is valid
    API->>Redis: Rotate / replace old refresh token with new one
    API-->>Client: 200 OK: { access_token (fresh 15m), refresh_token (fresh 7d) }

    Note over Client,DB: Step 5: Logout (Pass Access Token Only)
    Client->>API: POST /task_management/api/v1/auth/logout { access_token }
    API->>Redis: Add access_token to blacklist; delete user's refresh token
    API-->>Client: 200 OK: { success: true, message: "Logged out successfully." }

    Note over Client,DB: Step 6: Verify Revocation
    Client->>API: GET /task_management/api/v1/tasks (Header: Bearer <blacklisted_token>)
    API-->>Client: 401 Unauthorized (InvalidTokenException)
```

---

## 5. Centralized Exception & Error Response Format

To ensure consistent QA testing, **all error responses across every endpoint** follow a standardized JSON structure with `status_code`, `message`, `error_code`, and an optional `details` dictionary:

```json
{
  "status_code": 404,
  "message": "Project not found.",
  "error_code": "PROJECT_NOT_FOUND",
  "details": {
    "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f"
  }
}
```

---

## 6. Complete APIs with Purpose, Flow, Parameters & Payloads

Base prefix: `/task_management/api/v1`

---

### Route Group 1: Authentication (`/auth`) — 5 Endpoints

#### 1. `POST /task_management/api/v1/auth/login`

- **Purpose:** Authenticates user credentials and issues a short-lived access token and long-lived refresh token.
- **Execution Flow:**
    1. Validates email & password in request body.
    2. Queries DB for active, non-deleted user; verifies password using bcrypt.
    3. Generates 15-minute access token and 7-day refresh token.
    4. Stores refresh token in Redis and returns both tokens to client.
- **Headers:** `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "email": "alex.admin@workstream.io",
      "password": "password123"
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "refresh_token": "d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3...",
      "token_type": "bearer",
      "access_token_expires_in": 900,
      "refresh_token_expires_in": 604800
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        { "status_code": 401, "message": "Incorrect email or password.", "error_code": "INVALID_CREDENTIALS", "details": {} }
        ```
        
    - **HTTP 403 Forbidden:**
        
        ```json
        { "status_code": 403, "message": "Account is pending invitation acceptance.", "error_code": "ACCOUNT_NOT_ACTIVE", "details": {} }
        ```
        
    - **HTTP 422 Unprocessable Entity:**
        
        ```json
        { "status_code": 422, "message": "Invalid email address format.", "error_code": "VALIDATION_ERROR", "details": { "field": "email" } }
        ```
        

---

#### 2. `POST /task_management/api/v1/auth/refresh`

- **Purpose:** Issues a brand new access token without requiring the user to re-enter their credentials.
- **Execution Flow:**
    1. Checks if `refresh_token` exists in Redis.
    2. Validates expiration and user status in DB.
    3. Rotates refresh token (deletes old one from Redis, issues and stores new one).
    4. Returns new access token and rotated refresh token.
- **Headers:** `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "refresh_token": "d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3..."
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...new",
      "refresh_token": "e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6...rotated",
      "token_type": "bearer",
      "access_token_expires_in": 900,
      "refresh_token_expires_in": 604800
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        { "status_code": 401, "message": "Refresh token is invalid or has been revoked.", "error_code": "INVALID_REFRESH_TOKEN", "details": {} }
        ```
        
    - **HTTP 401 Unauthorized (Expired):**
        
        ```json
        { "status_code": 401, "message": "Refresh token has expired. Please log in again.", "error_code": "REFRESH_TOKEN_EXPIRED", "details": {} }
        ```
        

---

#### 3. `POST /task_management/api/v1/auth/logout` *(Updated: Access Token Only in Body)*

- **Purpose:** Immediately terminates the user's active session by revoking credentials.
- **Execution Flow:**
    1. Accepts `access_token` in the request body.
    2. Decodes `access_token` to extract user ID and remaining expiration time.
    3. Adds `access_token` to Redis blacklist with its remaining TTL (blocking any further use).
    4. Deletes user's active refresh token from Redis (`DEL refresh:<user_id>`).
    5. Returns clean confirmation.
- **Headers:** `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Logged out successfully."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        { "status_code": 401, "message": "Invalid or expired access token.", "error_code": "INVALID_TOKEN", "details": {} }
        ```
        
    - **HTTP 422 Unprocessable Entity:**
        
        ```json
        { "status_code": 422, "message": "Access token is required in request body.", "error_code": "VALIDATION_ERROR", "details": { "field": "access_token" } }
        ```
        

---

#### 4. `POST /task_management/api/v1/auth/register` *(Updated: User ID Removed from Response)*

- **Purpose:** Registers a new user account with default `member` role without returning internal IDs.
- **Execution Flow:**
    1. Checks if email is already registered in DB.
    2. Hashes password using bcrypt.
    3. Inserts user row with role `'member'` and status `'active'`.
    4. Invalidates Redis member directory cache (`cache:users:list`).
- **Headers:** `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "name": "Sam Carter",
      "email": "sam@workstream.io",
      "password": "SecurePassword123!"
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "success": true,
      "message": "Account created successfully.",
      "email": "sam@workstream.io",
      "name": "Sam Carter",
      "role": "member"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 409 Conflict:**
        
        ```json
        { "status_code": 409, "message": "An account with this email address already exists.", "error_code": "EMAIL_EXISTS", "details": {} }
        ```
        
    - **HTTP 422 Unprocessable Entity:**
        
        ```json
        { "status_code": 422, "message": "Password must be at least 8 characters long.", "error_code": "WEAK_PASSWORD", "details": { "min_length": 8 } }
        ```
        

---

#### 5. `GET /task_management/api/v1/auth/me`

- **Purpose:** Returns the profile and permissions of the currently authenticated user.
- **Execution Flow:**
    1. Reads `access_token` from `Authorization: Bearer` header.
    2. Checks Redis blacklist to ensure token wasn't revoked.
    3. Fetches user details from DB and returns profile payload.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "email": "alex.admin@workstream.io",
      "name": "Alex Morgan",
      "role": "admin",
      "status": "active",
      "avatar": "<https://api.dicebear.com/7.x/avataaars/svg?seed=Alex>",
      "created_at": "2026-10-15T08:00:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        { "status_code": 401, "message": "Session token has expired. Please refresh token.", "error_code": "TOKEN_EXPIRED", "details": {} }
        ```
        

---

### Route Group 2: Invitations & HTMX (`/auth/invites`) — 2 Endpoints

#### 1. `GET /task_management/api/v1/auth/invites/view` *(Server-Rendered HTML via Jinja2 & HTMX)*

- **Purpose:** Renders an interactive server-side invitation card for users clicking their email activation link.
- **Execution Flow:**
    1. Extracts `token` query param.
    2. Queries DB for pending user matching `invite_token`.
    3. Validates that `invite_expires_at > NOW()`.
    4. Renders Jinja2 template passing `user_email`, `inviter_name`, and `token`.
- **Headers:** None
- **Path Parameters:** None
- **Query Parameters:**
    - `token` (`string`, required) — Invitation security token.
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    - Content-Type: `text/html; charset=utf-8`
    
    ```html
    <div id="invite-card" class="card">
      <h2>Welcome to Workstream</h2>
      <p class="subtitle">
        You have been invited by <strong>{{ inviter_name | default("Admin") }}</strong>
        as <strong>{{ user_email }}</strong>.
      </p>
    
      <form hx-post="/task_management/api/v1/auth/invites/accept"
            hx-target="#invite-card"
            hx-swap="outerHTML">
        <input type="hidden" name="token" value="{{ token }}" />
    
        <div class="form-group">
          <label for="password">Create Password</label>
          <input type="password" id="password" name="password" minlength="8" placeholder="At least 8 characters" required />
        </div>
    
        <div class="form-group">
          <label for="confirm_password">Confirm Password</label>
          <input type="password" id="confirm_password" name="confirm_password" minlength="8" placeholder="Confirm password" required />
        </div>
    
        <button type="submit">Activate Account</button>
      </form>
    </div>
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found (HTML card):**
        
        ```html
        <div class="error-card"><h3>Invalid Invitation</h3><p>This invite link does not exist.</p></div>
        ```
        
    - **HTTP 410 Gone (HTML card):**
        
        ```html
        <div class="error-card"><h3>Invite Expired</h3><p>Link expired. Please contact your admin.</p></div>
        ```
        

---

#### 2. `POST /task_management/api/v1/auth/invites/accept`

- **Purpose:** Sets the password, clears the invitation token, and activates the invited user's account.
- **Execution Flow:**
    1. Validates password from request body.
    2. Finds user by `token`, checks expiration, hashes new password.
    3. Sets `status = 'active'`, `invite_token = NULL`, and `invite_expires_at = NULL`.
    4. Invalidates Redis member directory cache.
- **Headers:** `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "token": "7a8b9c0d1e2f3a4b",
      "password": "NewSecretPassword123!"
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Account activated successfully! You can now log in."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        { "status_code": 404, "message": "No pending invitation found for this token.", "error_code": "INVALID_INVITE_TOKEN", "details": {} }
        ```
        
    - **HTTP 410 Gone:**
        
        ```json
        { "status_code": 410, "message": "This invitation link has expired. Request a new invite from your administrator.", "error_code": "INVITE_EXPIRED", "details": {} }
        ```
        

---

### Route Group 3: Users (`/users`) — 6 Endpoints

#### 1. `GET /task_management/api/v1/users`

- **Purpose:** Returns a filtered page of the workspace user directory with pagination metadata.
- **Execution Flow:**
    1. Checks Redis cache `cache:users:list` for the full non-deleted directory.
    2. On a cache miss, queries the database and caches the full directory for 10 minutes.
    3. Applies optional role and search filters, then applies offset and limit before returning the page.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `limit` (integer, optional, default `5`, range 1–100)
    - `offset` (integer, optional, default `0`, minimum 0)
    - `role` (string, optional)
    - `search` (string, optional; matches name or email)
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "items": [
      {
        "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "email": "alex.admin@workstream.io",
        "name": "Alex Morgan",
        "role": "admin",
        "status": "active",
        "avatar": "<https://api.dicebear.com/7.x/avataaars/svg?seed=Alex>",
        "created_at": "2026-10-15T08:00:00Z"
      },
      {
        "id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
        "email": "sarah@workstream.io",
        "name": "Sarah Connor",
        "role": "member",
        "status": "pending",
        "avatar": "<https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah>",
        "created_at": "2026-10-19T11:00:00Z"
      }
      ],
      "pagination": {
        "limit": 5,
        "offset": 0,
        "total": 2,
        "has_more": false
      }
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        { "status_code": 401, "message": "Invalid or expired access token.", "error_code": "INVALID_TOKEN", "details": {} }
        ```
        

---

#### 2. `POST /task_management/api/v1/users/invite`

- **Purpose:** Allows Admins to invite a new team member via email with an expiring token.
- **Execution Flow:**
    1. Verifies caller has `role = 'admin'` (returns 403 if Member).
    2. Generates secure 64-char hex token and sets `invite_expires_at = NOW() + 48 hours`.
    3. Inserts user with status `'pending'`, sends email, and clears Redis users cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "name": "Sarah Connor",
      "email": "sarah@workstream.io",
      "role": "member"
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "email": "sarah@workstream.io",
      "name": "Sarah Connor",
      "role": "member",
      "status": "pending",
      "created_at": "2026-10-20T10:00:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 403 Forbidden:**
        
        ```json
        { "status_code": 403, "message": "Admin privileges required to invite new users.", "error_code": "ADMIN_REQUIRED", "details": {} }
        ```
        
    - **HTTP 400 Bad Request:**
        
        ```json
        { "status_code": 400, "message": "User is already an active member of this workspace.", "error_code": "USER_ALREADY_ACTIVE", "details": {} }
        ```
        

---

#### 3. `POST /task_management/api/v1/users/resend-invite`

- **Purpose:** Resends an invitation email with a freshly generated 48-hour token to a pending user.
- **Execution Flow:**
    1. Verifies caller is Admin.
    2. Queries DB for user by email where `status = 'pending'` and `is_deleted = FALSE`.
    3. Updates row with new token and refreshed 48-hour expiration; triggers email dispatch.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "email": "sarah@workstream.io"
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Invitation email resent successfully to sarah@workstream.io."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        { "status_code": 404, "message": "User not found with this email.", "error_code": "USER_NOT_FOUND", "details": {} }
        ```
        
    - **HTTP 400 Bad Request:**
        
        ```json
        { "status_code": 400, "message": "User has already activated their account.", "error_code": "USER_ALREADY_ACTIVE", "details": {} }
        ```
        
    - **HTTP 403 Forbidden:**
        
        ```json
        { "status_code": 403, "message": "Admin privileges required.", "error_code": "ADMIN_REQUIRED", "details": {} }
        ```
        

---

#### 4. `GET /task_management/api/v1/users/{user_id}`

- **Purpose:** Fetches single user details by UUID.
- **Execution Flow:** Queries DB for `id = user_id` and `is_deleted = FALSE`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `user_id` (`UUID`, required) — Unique identifier of the target user.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "email": "sarah@workstream.io",
      "name": "Sarah Connor",
      "role": "member",
      "status": "active",
      "avatar": "<https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah>",
      "created_at": "2026-10-19T11:00:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        { "status_code": 404, "message": "User not found.", "error_code": "USER_NOT_FOUND", "details": { "user_id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22" } }
        ```
        

---

#### 5. `PATCH /task_management/api/v1/users/{user_id}`

- **Purpose:** Updates personal profile details or changes password.
- **Execution Flow:**
    1. If updating password, verifies `current_password` bcrypt hash.
    2. Updates DB, invalidates Redis member cache, and returns updated record.
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:**
    - `user_id` (`UUID`, required) — Unique identifier of the user to update.
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "name": "Sarah Connor-Reese",
      "current_password": "OldPassword1!",
      "new_password": "NewPassword2!"
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "name": "Sarah Connor-Reese",
      "email": "sarah@workstream.io",
      "role": "member",
      "status": "active"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 400 Bad Request:**
        
        ```json
        { "status_code": 400, "message": "Current password is incorrect. Please try again.", "error_code": "INCORRECT_PASSWORD", "details": {} }
        ```
        
    - **HTTP 404 Not Found:**
        
        ```json
        { "status_code": 404, "message": "User not found.", "error_code": "USER_NOT_FOUND", "details": {} }
        ```
        

---

#### 6. `DELETE /task_management/api/v1/users/{user_id}` *(Soft Delete)*

- **Purpose:** Soft-deletes a user from the workspace without breaking relational records.
- **Execution Flow:**
    1. Verifies caller is Admin.
    2. Sets `is_deleted = TRUE` and `updated_at = NOW()` on the user row.
    3. Invalidates Redis cache `cache:users:list`.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `user_id` (`UUID`, required) — Unique identifier of the user to delete.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "User deleted successfully."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 403 Forbidden:**
        
        ```json
        { "status_code": 403, "message": "Admin privileges required to delete users.", "error_code": "ADMIN_REQUIRED", "details": {} }
        ```
        
    - **HTTP 404 Not Found:**
        
        ```json
        { "status_code": 404, "message": "User not found.", "error_code": "USER_NOT_FOUND", "details": {} }
        ```
        

---

### Route Group 4: Projects (`/projects`) — 5 Endpoints

#### 1. `GET /task_management/api/v1/projects`

- **Purpose:** Retrieves all active projects the user has access to.
- **Execution Flow:** Queries DB for projects where `is_deleted = FALSE`, joining `project_members`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `status` (`string`, optional) — Filter by status: `'active'`, `'completed'`, `'archived'`.
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    [
      {
        "id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
        "name": "Cloud Infrastructure Migration",
        "description": "Migrate AWS workloads to GCP",
        "status": "active",
        "created_by": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11", "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22"],
        "created_at": "2026-10-18T09:00:00Z"
      }
    ]
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        { "status_code": 401, "message": "Invalid or expired access token.", "error_code": "INVALID_TOKEN", "details": {} }
        ```
        

---

#### 2. `POST /task_management/api/v1/projects`

- **Purpose:** Allows Admins to create a new project workspace with assigned collaborators.
- **Execution Flow:**
    1. Verifies caller is Admin.
    2. Inserts project row and adds `member_ids` to `project_members` table.
    3. Invalidates Redis analytics cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "name": "Cloud Infrastructure Migration",
      "description": "Migrate AWS workloads to GCP",
      "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11", "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22"]
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "name": "Cloud Infrastructure Migration",
      "description": "Migrate AWS workloads to GCP",
      "status": "active",
      "created_by": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11", "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22"],
      "created_at": "2026-10-20T10:15:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 403 Forbidden:**
        
        ```json
        { "status_code": 403, "message": "Admin privileges required to create projects.", "error_code": "ADMIN_REQUIRED", "details": {} }
        ```
        
    - **HTTP 422 Unprocessable Entity:**
        
        ```json
        { "status_code": 422, "message": "Project name must be at least 3 characters.", "error_code": "INVALID_PROJECT_NAME", "details": { "min_length": 3 } }
        ```
        

---

#### 3. `GET /task_management/api/v1/projects/{project_id}`

- **Purpose:** Returns single project details and assigned member list.
- **Execution Flow:** Queries DB for matching `project_id` where `is_deleted = FALSE`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `project_id` (`UUID`, required) — Target project identifier.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "name": "Cloud Infrastructure Migration",
      "description": "Migrate AWS workloads to GCP",
      "status": "active",
      "created_by": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11", "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22"],
      "created_at": "2026-10-18T09:00:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        { "status_code": 404, "message": "Project not found.", "error_code": "PROJECT_NOT_FOUND", "details": { "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f" } }
        ```
        

---

#### 4. `PATCH /task_management/api/v1/projects/{project_id}`

- **Purpose:** Allows Admins to update project name, description, or collaborator roster.
- **Execution Flow:**
    1. Verifies caller is Admin.
    2. Updates project fields and synchronizes `project_members` entries.
    3. Invalidates analytics cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:**
    - `project_id` (`UUID`, required) — Target project identifier.
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "name": "Cloud Infrastructure Migration Q4",
      "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"]
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "name": "Cloud Infrastructure Migration Q4",
      "member_ids": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"],
      "status": "active"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 400 Bad Request:**
        
        ```json
        { "status_code": 400, "message": "Cannot remove member because they have active assigned tasks in this project. Please reassign or delete their tasks first.", "error_code": "COLLABORATOR_HAS_ACTIVE_TASKS", "details": {} }
        ```
        
    - **HTTP 403 Forbidden:**
        
        ```json
        { "status_code": 403, "message": "Admin privileges required to update projects.", "error_code": "ADMIN_REQUIRED", "details": {} }
        ```
        
    - **HTTP 404 Not Found:**
        
        ```json
        { "status_code": 404, "message": "Project not found.", "error_code": "PROJECT_NOT_FOUND", "details": {} }
        ```
        

---

#### 5. `DELETE /task_management/api/v1/projects/{project_id}` *(Soft Delete)*

- **Purpose:** Soft-deletes a project and cascades soft-delete to its child tasks.
- **Execution Flow:**
    1. Verifies caller is Admin.
    2. Sets `is_deleted = TRUE` on project row.
    3. Sets `is_deleted = TRUE` on all tasks linked to this `project_id`.
    4. Invalidates Redis analytics cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `project_id` (`UUID`, required) — Target project identifier.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Project deleted successfully."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 403 Forbidden:**
        
        ```json
        { "status_code": 403, "message": "Admin privileges required to delete projects.", "error_code": "ADMIN_REQUIRED", "details": {} }
        ```
        
    - **HTTP 404 Not Found:**
        
        ```json
        { "status_code": 404, "message": "Project not found.", "error_code": "PROJECT_NOT_FOUND", "details": {} }
        ```
        

---

### Route Group 5: Tasks (`/tasks`) — 5 Endpoints

#### 1. `GET /task_management/api/v1/tasks` *(Advanced Multi-Filter)*

- **Purpose:** Fetches tasks filtered by project, assignee, status, priority, or search term.
- **Execution Flow:** Constructs dynamic SQL query filtering on `is_deleted = FALSE` and requested criteria.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `project_id` (`UUID`, optional) — E.g. `?project_id=8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f`
    - `assignee_id` (`UUID`, optional) — E.g. `?assignee_id=c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22`
    - `status_slug` (`string`, optional) — E.g. `?status_slug=in-progress`
    - `priority` (`string`, optional) — E.g. `?priority=high` (`low`, `medium`, `high`)
    - `search` (`string`, optional) — E.g. `?search=Redis`
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    [
      {
        "id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
        "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
        "title": "Configure Redis Cache",
        "description": "Setup TTL for refresh tokens and sliding rate limiter",
        "status_slug": "in-progress",
        "priority": "high",
        "assignee_id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
        "due_date": "2026-10-30T18:00:00Z",
        "tags": ["backend", "redis"],
        "created_by": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "created_at": "2026-10-20T10:20:00Z"
      }
    ]
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        { "status_code": 401, "message": "Invalid or expired access token.", "error_code": "INVALID_TOKEN", "details": {} }
        ```
        

---

#### 2. `POST /task_management/api/v1/tasks`

- **Purpose:** Creates a new task inside a project and dispatches an activity notification.
- **Execution Flow:**
    1. **Enforces Admin role** (Members receive `403 Forbidden`).
    2. Inserts task with priority (`low`, `medium`, or `high`).
    3. Inserts activity notification for the assigned user.
    4. Invalidates Redis analytics cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "title": "Configure Redis Cache",
      "description": "Setup TTL for refresh tokens and sliding rate limiter",
      "status_slug": "todo",
      "priority": "high",
      "assignee_id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "due_date": "2026-10-30T18:00:00Z",
      "tags": ["backend", "redis"]
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
      "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "title": "Configure Redis Cache",
      "status_slug": "todo",
      "priority": "high",
      "assignee_id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "created_at": "2026-10-20T10:25:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 403 Forbidden:**
        
        ```json
        { "status_code": 403, "message": "Only administrators can create tasks.", "error_code": "ADMIN_REQUIRED", "details": {} }
        ```
        
    - **HTTP 404 Not Found (Project):**
        
        ```json
        { "status_code": 404, "message": "Project does not exist.", "error_code": "PROJECT_NOT_FOUND", "details": {} }
        ```
        
    - **HTTP 404 Not Found (Assignee):**
        
        ```json
        { "status_code": 404, "message": "Assignee user ID does not exist.", "error_code": "ASSIGNEE_NOT_FOUND", "details": {} }
        ```
        

---

#### 3. `GET /task_management/api/v1/tasks/{task_id}`

- **Purpose:** Fetches task details along with its threaded comments.
- **Execution Flow:** Queries task row and joins active comments where `is_deleted = FALSE`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `task_id` (`UUID`, required) — Target task identifier.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
      "project_id": "8d3e2a10-2b1c-4e3f-9a1b-1a2b3c4d5e6f",
      "title": "Configure Redis Cache",
      "description": "Setup TTL for refresh tokens and sliding rate limiter",
      "status_slug": "in-progress",
      "priority": "high",
      "assignee_id": "c1f7b889-1d2e-4bb8-8c1d-1bb2bd380b22",
      "due_date": "2026-10-30T18:00:00Z",
      "tags": ["backend", "redis"],
      "comments": [
        {
          "id": "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d",
          "author_name": "Alex Morgan",
          "author_role": "admin",
          "content": "Redis test instance deployed.",
          "created_at": "2026-10-20T10:30:00Z"
        }
      ],
      "created_at": "2026-10-20T10:25:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        { "status_code": 404, "message": "Task not found.", "error_code": "TASK_NOT_FOUND", "details": { "task_id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c" } }
        ```
        

---

#### 4. `PATCH /task_management/api/v1/tasks/{task_id}`

- **Purpose:** Updates task status, priority, or assignee (open to both Admins and Members).
- **Execution Flow:** Validates task, updates fields, creates activity notification, and invalidates Redis analytics cache.
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:**
    - `task_id` (`UUID`, required) — Target task identifier.
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "status_slug": "completed"
    }
    ```
    
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
      "title": "Configure Redis Cache",
      "status_slug": "completed",
      "updated_at": "2026-10-20T10:32:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        { "status_code": 404, "message": "Task not found.", "error_code": "TASK_NOT_FOUND", "details": {} }
        ```
        
    - **HTTP 400 Bad Request:**
        
        ```json
        { "status_code": 400, "message": "Target status 'archived' is not valid for this task.", "error_code": "INVALID_STATUS_TRANSITION", "details": {} }
        ```
        

---

#### 5. `DELETE /task_management/api/v1/tasks/{task_id}` *(Soft Delete)*

- **Purpose:** Soft-deletes a task row.
- **Execution Flow:** Verifies Admin role, sets `is_deleted = TRUE`, and clears Redis analytics cache.
- **Permissions:** **Admin Only**
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `task_id` (`UUID`, required) — Target task identifier.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Task permanently deleted."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 403 Forbidden:**
        
        ```json
        { "status_code": 403, "message": "Admin privileges required for task deletion.", "error_code": "ADMIN_REQUIRED", "details": {} }
        ```
        
    - **HTTP 404 Not Found:**
        
        ```json
        { "status_code": 404, "message": "Task not found.", "error_code": "TASK_NOT_FOUND", "details": {} }
        ```
        

---

### Route Group 6: Task Comments (`/tasks/{id}/comments`) — 2 Endpoints

#### 1. `POST /task_management/api/v1/tasks/{task_id}/comments`

- **Purpose:** Posts a comment on a task and notifies the task assignee.
- **Execution Flow:** Inserts comment row into `task_comments` and logs an activity notification.
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:**
    - `task_id` (`UUID`, required) — Unique ID of the task to attach comment.
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "content": "Database migrations verified in staging environment."
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "id": "2b3c4d5e-6f7a-8b9c-0d1e-2f3a4b5c6d7e",
      "task_id": "f2a1b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
      "user_id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "author_name": "Alex Morgan",
      "author_role": "admin",
      "content": "Database migrations verified in staging environment.",
      "created_at": "2026-10-20T10:35:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        { "status_code": 404, "message": "Task not found.", "error_code": "TASK_NOT_FOUND", "details": {} }
        ```
        
    - **HTTP 422 Unprocessable Entity:**
        
        ```json
        { "status_code": 422, "message": "Comment content cannot be empty.", "error_code": "EMPTY_COMMENT", "details": {} }
        ```
        

---

#### 2. `DELETE /task_management/api/v1/tasks/{task_id}/comments/{comment_id}` *(Soft Delete)*

- **Purpose:** Soft-deletes a comment (allowed by the comment author or an Admin).
- **Execution Flow:** Verifies authorship/Admin role and sets `is_deleted = TRUE`.
- **Permissions:** Comment Author or Admin.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:**
    - `task_id` (`UUID`, required) — Unique ID of the associated task.
    - `comment_id` (`UUID`, required) — Unique ID of the comment to remove.
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Comment deleted successfully."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 403 Forbidden:**
        
        ```json
        { "status_code": 403, "message": "You do not have permission to delete this comment.", "error_code": "UNAUTHORIZED_COMMENT_DELETION", "details": {} }
        ```
        
    - **HTTP 404 Not Found:**
        
        ```json
        { "status_code": 404, "message": "Comment not found.", "error_code": "COMMENT_NOT_FOUND", "details": {} }
        ```
        

---

### Route Group 7: Task Statuses (`/statuses`) — 2 Endpoints

#### 1. `GET /task_management/api/v1/statuses`

- **Purpose:** Returns active Kanban columns ordered by display sequence.
- **Execution Flow:** Queries `task_statuses` where `is_deleted = FALSE` ordered by `order_num ASC`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    [
      { "id": "1", "slug": "todo", "label": "To Do", "color": "#6366f1", "order_num": 1 },
      { "id": "2", "slug": "in-progress", "label": "In Progress", "color": "#3b82f6", "order_num": 2 },
      { "id": "3", "slug": "completed", "label": "Completed", "color": "#10b981", "order_num": 3 }
    ]
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        { "status_code": 401, "message": "Invalid or expired access token.", "error_code": "INVALID_TOKEN", "details": {} }
        ```
        

---

#### 2. `POST /task_management/api/v1/statuses`

- **Purpose:** Allows Admins to add a custom workflow column (enforcing strict cap of 5 columns max).
- **Execution Flow:** Verifies Admin role, ensures total active status count $< 5$, and inserts status row.
- **Permissions:** **Admin Only**
- **Business Rule:** **Strict hard cap of 5 statuses maximum.**
- **Headers:** `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:**
    
    ```json
    {
      "slug": "qa-testing",
      "label": "QA Testing",
      "color": "#f59e0b",
      "order_num": 4
    }
    ```
    
- **Positive Response (HTTP 201 Created):**
    
    ```json
    {
      "id": "4",
      "slug": "qa-testing",
      "label": "QA Testing",
      "color": "#f59e0b",
      "order_num": 4
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 400 Bad Request:**
        
        ```json
        { "status_code": 400, "message": "Maximum limit of 5 task statuses reached. Delete an existing status to add a new one.", "error_code": "MAX_STATUS_LIMIT_REACHED", "details": {} }
        ```
        
    - **HTTP 403 Forbidden:**
        
        ```json
        { "status_code": 403, "message": "Admin privileges required to create statuses.", "error_code": "ADMIN_REQUIRED", "details": {} }
        ```
        
    - **HTTP 409 Conflict:**
        
        ```json
        { "status_code": 409, "message": "A status with slug 'qa-testing' already exists.", "error_code": "STATUS_SLUG_EXISTS", "details": {} }
        ```
        

---

### Route Group 8: Activities (`/activities`) — 2 Endpoints

#### 1. `GET /task_management/api/v1/activities`

- **Purpose:** Retrieves the authenticated user's personal notification feed.
- **Execution Flow:** Queries `activities` where `user_id = current_user.id` and `is_deleted = FALSE` ordered by `created_at DESC`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `unread_only` (`boolean`, optional, default: `false`) — Filter for unread notifications only.
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    [
      {
        "id": "act-101",
        "user_id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "type": "task_assigned",
        "message": "Alex Morgan assigned task 'Configure Redis Cache' to you",
        "is_read": false,
        "created_at": "2026-10-20T10:25:00Z"
      }
    ]
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        { "status_code": 401, "message": "Invalid or expired access token.", "error_code": "INVALID_TOKEN", "details": {} }
        ```
        

---

#### 2. `PATCH /task_management/api/v1/activities/read`

- **Purpose:** Marks a single activity or all notifications as read.
- **Execution Flow:** Updates `is_read = TRUE` for matching `user_id`.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `activity_id` (`UUID`, optional) — Mark a specific notification as read.
    - `all` (`boolean`, optional) — When `true`, marks all notifications for current user as read.
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "success": true,
      "message": "Activities marked as read."
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 404 Not Found:**
        
        ```json
        { "status_code": 404, "message": "Activity not found.", "error_code": "ACTIVITY_NOT_FOUND", "details": {} }
        ```
        

---

### Route Group 9: Health Check (`/health`) — 1 Endpoint

#### 1. `GET /task_management/api/v1/health`

- **Purpose:** Confirms backend health, DB connectivity, and Redis responsiveness.
- **Headers:** None
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:** None
- **Positive Response (HTTP 200 OK):**
    
    ```json
    {
      "status": "healthy",
      "database": "connected",
      "redis": "connected",
      "uptime_seconds": 104230,
      "timestamp": "2026-10-20T10:45:00Z"
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 503 Service Unavailable:**
        
        ```json
        { "status_code": 503, "message": "Database connection failed.", "error_code": "SERVICE_UNAVAILABLE", "details": { "database": "disconnected" } }
        ```
        

---

### Route Group 10: Dashboard Analytics (`/analytics`) — 1 Endpoint (Simplified & Unified)

#### 1. `GET /task_management/api/v1/analytics/dashboard`

- **Purpose:** Provides a clean, concise analytics summary for charts and overview metric cards.
- **Execution Flow & Scoping:**
    1. Checks Redis cache (`cache:analytics:admin` for Admin, `cache:analytics:user:<id>` for Member).
    2. If Admin: aggregates workspace-wide statistics.
    3. If Member: automatically aggregates metrics scoped strictly to tasks assigned to them (`assignee_id = current_user.id`).
    4. Caches in Redis with 60-second TTL.
- **Headers:** `Authorization: Bearer <access_token>`
- **Path Parameters:** None
- **Query Parameters:**
    - `project_id` (`UUID`, optional) — Scope metrics to a specific project.
- **Request Body:** None
- **Positive Response (HTTP 200 OK - Consistent for both Admin & Member):**
    
    ```json
    {
      "total_projects": 4,
      "total_tasks": 42,
      "completed_tasks": 18,
      "in_progress_tasks": 14,
      "todo_tasks": 10,
      "overdue_tasks": 3,
      "priority_breakdown": {
        "low": 8,
        "medium": 20,
        "high": 14
      },
      "status_distribution": [
        { "slug": "todo", "label": "To Do", "count": 10, "color": "#6366f1" },
        { "slug": "in-progress", "label": "In Progress", "count": 14, "color": "#3b82f6" },
        { "slug": "completed", "label": "Completed", "count": 18, "color": "#10b981" }
      ]
    }
    ```
    
- **Negative Scenarios:**
    - **HTTP 401 Unauthorized:**
        
        ```json
        { "status_code": 401, "message": "Session token has expired. Please refresh token.", "error_code": "TOKEN_EXPIRED", "details": {} }
        ```
        

---

## 7. Pydantic Schemas

```python
from datetime import datetime
from typing import List, Optional, Dict, Any
from uuid import UUID
from pydantic import BaseModel, EmailStr, Field, ConfigDict

# ===========================================================================
# Base Configuration (strict=True Enforces No Type Coercion)
# ===========================================================================
class BaseRequestSchema(BaseModel):
    model_config = ConfigDict(strict=True)

class BaseResponseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

# --- Standard Centralized Error Schema ---
class StandardErrorResponse(BaseModel):
    status_code: int
    message: str
    error_code: str
    details: Dict[str, Any] = Field(default_factory=dict)

# ===========================================================================
# Request Body Schemas
# ===========================================================================

# --- Auth Requests ---
class UserLoginRequest(BaseRequestSchema):
    """Used for: POST /auth/login"""
    email: EmailStr
    password: str = Field(..., min_length=6)

class RefreshTokenRequest(BaseRequestSchema):
    """Used for: POST /auth/refresh"""
    refresh_token: str = Field(..., min_length=20)

class UserLogoutRequest(BaseRequestSchema):
    """Used for: POST /auth/logout (Access Token Only)"""
    access_token: str = Field(..., min_length=20)

class UserRegisterRequest(BaseRequestSchema):
    """Used for: POST /auth/register"""
    name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(..., min_length=8)

class InviteAcceptRequest(BaseRequestSchema):
    """Used for: POST /auth/invites/accept"""
    token: str = Field(..., min_length=16)
    password: str = Field(..., min_length=8)

# --- User Requests ---
class UserInviteRequest(BaseRequestSchema):
    """Used for: POST /users/invite"""
    name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    role: str = Field("member", pattern="^(admin|member)$")

class UserResendInviteRequest(BaseRequestSchema):
    """Used for: POST /users/resend-invite"""
    email: EmailStr

class UserUpdateRequest(BaseRequestSchema):
    """Used for: PATCH /users/{user_id}"""
    name: Optional[str] = Field(None, min_length=2, max_length=150)
    current_password: Optional[str] = Field(None, min_length=6)
    new_password: Optional[str] = Field(None, min_length=8)
    avatar: Optional[str] = None

# --- Project Requests ---
class ProjectCreateRequest(BaseRequestSchema):
    """Used for: POST /projects"""
    name: str = Field(..., min_length=3, max_length=200)
    description: Optional[str] = ""
    member_ids: List[UUID] = Field(..., min_items=1)

class ProjectUpdateRequest(BaseRequestSchema):
    """Used for: PATCH /projects/{project_id}"""
    name: Optional[str] = Field(None, min_length=3, max_length=200)
    description: Optional[str] = None
    member_ids: Optional[List[UUID]] = None
    status: Optional[str] = Field(None, pattern="^(active|completed|archived)$")

# --- Task Requests ---
class TaskCreateRequest(BaseRequestSchema):
    """Used for: POST /tasks"""
    project_id: UUID
    title: str = Field(..., min_length=3, max_length=255)
    description: Optional[str] = ""
    status_slug: str = Field(..., max_length=50)
    priority: str = Field("medium", pattern="^(low|medium|high)$")
    assignee_id: Optional[UUID] = None
    due_date: datetime
    tags: List[str] = Field(default_factory=list)

class TaskUpdateRequest(BaseRequestSchema):
    """Used for: PATCH /tasks/{task_id}"""
    title: Optional[str] = Field(None, min_length=3, max_length=255)
    description: Optional[str] = None
    status_slug: Optional[str] = None
    priority: Optional[str] = Field(None, pattern="^(low|medium|high)$")
    assignee_id: Optional[UUID] = None
    due_date: Optional[datetime] = None
    tags: Optional[List[str]] = None

class TaskCommentCreateRequest(BaseRequestSchema):
    """Used for: POST /tasks/{task_id}/comments"""
    content: str = Field(..., min_length=1, max_length=5000)

# --- Status Requests ---
class StatusCreateRequest(BaseRequestSchema):
    """Used for: POST /statuses"""
    slug: str = Field(..., min_length=2, max_length=50, pattern="^[a-z0-9-]+$")
    label: str = Field(..., min_length=2, max_length=80)
    color: str = Field("#6366f1", pattern="^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$")
    order_num: int = Field(..., ge=1, le=5)

# ===========================================================================
# Response Body Schemas
# ===========================================================================

class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    access_token_expires_in: int = 900
    refresh_token_expires_in: int = 604800

class MessageResponse(BaseModel):
    success: bool = True
    message: str

class UserRegisterResponse(BaseModel):
    """Returned by: POST /auth/register (user_id excluded)"""
    success: bool = True
    message: str
    email: EmailStr
    name: str
    role: str

class UserResponse(BaseResponseSchema):
    id: UUID
    email: EmailStr
    name: str
    role: str
    status: str
    avatar: Optional[str] = None
    created_at: datetime

class ProjectResponse(BaseResponseSchema):
    id: UUID
    name: str
    description: str
    status: str
    created_by: UUID
    member_ids: List[UUID]
    created_at: datetime

class TaskCommentResponse(BaseResponseSchema):
    id: UUID
    task_id: UUID
    user_id: UUID
    author_name: str
    author_role: str
    content: str
    created_at: datetime

class TaskResponse(BaseResponseSchema):
    id: UUID
    project_id: UUID
    title: str
    description: Optional[str] = ""
    status_slug: str
    priority: str
    assignee_id: Optional[UUID] = None
    due_date: Optional[datetime] = None
    tags: Optional[List[str]] = None
    comments: List[TaskCommentResponse] = []
    created_at: datetime

class StatusResponse(BaseResponseSchema):
    id: UUID
    slug: str
    label: str
    color: str
    order_num: int
    is_default: bool = False

class ActivityResponse(BaseResponseSchema):
    id: UUID
    user_id: UUID
    type: str
    message: str
    is_read: bool
    created_at: datetime

class StatusDistributionItem(BaseModel):
    slug: str
    label: str
    count: int
    color: str

class PriorityBreakdown(BaseModel):
    low: int = 0
    medium: int = 0
    high: int = 0

class DashboardAnalyticsResponse(BaseModel):
    total_projects: int
    total_tasks: int
    completed_tasks: int
    in_progress_tasks: int
    todo_tasks: int
    overdue_tasks: int
    priority_breakdown: PriorityBreakdown
    status_distribution: List[StatusDistributionItem]

class HealthResponse(BaseModel):
    status: str
    database: str
    redis: str
    uptime_seconds: int
    timestamp: datetime
```

---

## 8. Unit Tests, Integration Tests, Coverage & QA Checklist

### Automated Test Architecture

- **Test Runner:** `pytest` with `pytest-asyncio` and `httpx.AsyncClient`.
- **Database Fixtures:** Transactional rollback per test against an isolated PostgreSQL instance; `fakeredis` for Redis state isolation.
- **Target Minimum Coverage:** **$\ge$ 90%** enforced in CI via `pytest --cov=app --cov-fail-under=90`.

### Coverage Breakdown

1. **Integration Tests (29 tests):** One dedicated test per endpoint verifying status code, response payload schema, and side-effects.
2. **Dual-Token Tests:** Validates token issuance, silent token refresh rotation, and post-logout token revocation rejection (`InvalidTokenException`).
3. **RBAC & Negative Tests:** Validates that Member tokens calling Admin endpoints (including `POST /tasks`) return `403 Forbidden` with `AdminPrivilegesRequiredException`.
4. **Dashboard Analytics Test:** Validates that Admin callers receive organization-wide stats, and Member callers receive personal assigned task metrics with the unified response format.
5. **Business Constraint Tests:** Validates the maximum 5 statuses cap (`MaxStatusLimitReachedException`) and project collaborator task dependency check (`CollaboratorHasActiveTasksException`).
6. **Jinja2 + HTMX Test:** Verifies that `GET /task_management/api/v1/auth/invites/view?token=...` renders valid `text/html` containing required HTMX attributes (`hx-post`).