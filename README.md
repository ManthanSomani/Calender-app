# Full-Stack Team Calendar & Automated Reminder System

A production-grade, full-stack event scheduling application featuring real-time synchronization with **Google Calendar** and an autonomous background task scheduler that broadcasts **automated email alerts** to multi-tier teams using Role-Based Access Control (RBAC).

## 🚀 Live Links

* **Frontend Deployment (Vercel):** [https://calender-app-ruddy.vercel.app/](https://calender-app-ruddy.vercel.app/)
* **Backend Production Server (Render):** [https://calender-backend-3r48.onrender.com](https://calender-backend-3r48.onrender.com)

---

## 🛠️ Tech Stack & Architectural Rationales

| Layer | Technology | Selection Rationale |
| --- | --- | --- |
| **Frontend** | React.js (Vite) | High-performance state management, efficient component re-rendering, and seamless integration with `react-big-calendar`. |
| **Backend** | FastAPI (Python) | High concurrency capabilities out-of-the-box, structural async support, native data validation via Pydantic, and automatic OpenAPI generation. |
| **Database** | SQLite + SQLAlchemy | Lightweight relational data store suited for single-instance applications; SQLAlchemy ORM abstracts data relations and maps the RBAC team-member schema safely. |
| **Background Tasks** | APScheduler | Provides a decoupled, robust event polling engine running concurrently with the server heartbeat without requiring heavy memory footprints like Celery/Redis. |
| **Authentication & APIs** | Google OAuth 2.0 & Google Calendar API | End-to-end identity management via Google OAuth Client IDs and direct server-to-server interaction with Google’s event resource infrastructure. |

---

## 🔄 Complete System Workflow

```text
[ React Frontend (Vercel) ]
         │
         │ (1) User logs in via OAuth / Creates Event or Team
         ▼
[ FastAPI Backend (Render) ] ────(2) Stores data relational schema────► [ SQLite Database ]
         │                                                                   │
         │ (3) Client-Side OAuth Token used to write                         │ (4) Decoupled engine polls
         ▼                                                                   │     every 60 seconds
[ Google Calendar API ]                                                      ▼
                                                                     [ APScheduler Heartbeat ]
                                                                             │
                                                                             │ (5) If Event start time - 15 mins
                                                                             ▼
                                                                     [ SMTP Relay (Gmail) ]
                                                                             │
                                                                             │ (6) Broadcasts reminders
                                                                             ▼
                                                                     [ All Team Member Inboxes ]

```

1. **Authentication Flow:** The user authenticates securely via the frontend using Google Client-Side OAuth 2.0. The app obtains a user profile identity along with a short-lived scoped `accessToken`.
2. **Team & Event Setup:** The user can create a unique team (which registers them as the *Administrator*) and add subsequent members with distinct roles (`Administrator`, `Manager`, `Employee`, `Viewer`).
3. **Dual-Channel Event Scheduling:** When an event is scheduled:
* **Local Record:** It is persisted to our internal relational database mapped to a unique `Team ID` (if provided).
* **External Cloud Sync:** It is pushed directly to the user's live physical Google Calendar account via an authorized server-side API request using the OAuth access token.


4. **Autonomous Notification Engine:** A background execution thread loops every 60 seconds checking for pending events. When an event is exactly 15 minutes away from starting, it triggers an automation script. It recursively queries the database to gather the emails of *all* active participants mapped to that specific Team ID and dispatches a concurrent automated email notification using an SMTP gateway.

---

## 🔑 Role-Based Access Control (RBAC) Logic

The system implements a structured relational model designed to mimic real-world workspace privileges.

* **`teams` table:** Track organizational clusters and ownership (`created_by`).
* **`team_members` table:** A junction table enforcing unique email-team pairs and enforcing four rigid roles.
* **`events` table:** Maps explicit event occurrences, connecting them conditionally to a nullable `team_id`.

When a member is queried, permissions propagate down hierarchically:

* **Administrators / Managers:** Empowered to manipulate schedules and add members.
* **Employees / Viewers:** Restricted to reading visibility, preventing unauthorized modifications across shared client environments.

---

## 🌍 External API Integrations

### **1. Google OAuth 2.0 & User Info API**

Ensures zero password storage vulnerabilities. The app delegates credential authorization safely to Google. Upon confirmation, the application securely queries `https://www.googleapis.com/oauth2/v3/userinfo` to establish runtime context (`email`, `name`, `picture`).

### **2. Google Calendar REST API v3**

Events created natively instantly propagate into the cloud. The system maps frontend state fields (`title`, `start_time`, `end_time`) into valid ISO-8601 strings and handles communication with `https://www.googleapis.com/calendar/v3/calendars/primary/events`.

### **3. Secure SMTP Email Relay**

Utilizes secure standard Python library pipelines (`smtplib` + `email.mime`) communicating through TLS encryption over port `587`. The background job utilizes a cryptographically isolated 16-character App Password to authorize communication directly through Google mail relays without exposing master password states.

---

## 📦 Monorepo Deployment Strategy

To simplify codebase maintainability, the project uses a unified **Monorepo Architecture** split neatly into root subdirectories (`/frontend` and `/Backend`).

### **Backend Configuration (Render)**

* **Service Category:** Web Service (Python 3 Free Tier Tier).
* **Root Directory Constraint:** Specified as `Backend` (case-sensitive) to isolate environment compilation away from frontend assets.
* **Build Command:** Runs standard packaging compilation: `pip install -r requirements.txt`.
* **Runtime Process:** Executed with standard network interfaces: `uvicorn main:app --host 0.0.0.0 --port $PORT`.

### **Frontend Configuration (Vercel)**

* **Framework Preset:** Vite (Static Optimization Pipeline).
* **Root Directory Constraint:** Directed cleanly to `/frontend`.
* **API Dynamic Routing:** All raw static IP links (`http://127.0.0.1:8000`) were parameterized into a global configuration pointer matching the production production backend instance (`https://calender-backend-3r48.onrender.com`).

### **Google Cloud Authorization Update**

To permit end-to-end production operations, the live production application address (`https://calender-app-ruddy.vercel.app`) was added directly into the **Authorized JavaScript Origins** inside the Google Cloud Console Developer Hub, safely permitting cross-origin browser transactions.
