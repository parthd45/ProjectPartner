# Backend — ProjectPartner

The **ProjectPartner** backend handles authentication, skill-based collaborator matching, team formation, workspace management, file metadata, and progress analytics.

---

## Current Status

- ✅ **System Architecture & 17-Table ERD:** Designed across 4 domains (`Profile`, `Project`, `Work`, `Trust & Audit`)
- ✅ **Environment Template (`Backend/.env.example`):** Added Brevo transactional email variables for authentication/notifications
- 🔄 **Backend Implementation:** In progress (folder structured; server & API routes to be implemented here)

---

## Planned Architecture & Tech Stack

- **Runtime & Framework:** Node.js + Express.js (REST API)
- **Database & Auth:** Supabase
  - **Supabase Auth:** Signup, login, sessions, password recovery (`auth.users`)
  - **PostgreSQL:** Profiles, skills, projects, roles, join requests, invitations, members, milestones, tasks, resources, comments, updates, notifications, activity logs, and reviews
  - **Supabase Storage:** Profile photos and project attachments
- **Email Service:** Brevo (transactional & email authentication flows)

---

## Files in `Backend/`

- `.env.example` — Template for required environment variables:
  - `BREVO_API_KEY`
  - `BREVO_SENDER_EMAIL`
  - `BREVO_SENDER_NAME`
- `Readme.md` — Backend documentation and implementation roadmap

---

## Environment Setup (Planned)

1. Copy `Backend/.env.example` to `Backend/.env` (`.env` files are ignored by the root `.gitignore`).
2. Fill in your Brevo credentials and upcoming Supabase configuration keys (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, etc.).

---

## Next Steps

1. Initialize Node.js project (`package.json`) and Express server inside `Backend/`.
2. Provision Supabase PostgreSQL tables, foreign keys, and Row Level Security (RLS) policies from the finalized ERD.
3. Implement Auth, Profile/Skills, Project Discovery, Matching, and Workspace CRUD endpoints.
4. Connect Brevo transactional emails and wire the `Frontend/` pages to live API endpoints.
