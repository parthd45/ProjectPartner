# ProjectPartner

**ProjectPartner** is a web-based, skill-based collaborator matching, team formation, and project workspace platform for personal, academic, creative, startup, and open-source projects.

---

## Project Structure

```text
ProjectPartner/
├── Frontend/          # Static multi-page UI (HTML, CSS, Vanilla JS, SVG/PNG assets)
│   ├── index.html     # Landing & project discovery page
│   ├── login.html     # Sign-in page
│   ├── register.html  # Account creation page
│   ├── forgot-password.html
│   ├── reset-password.html
│   ├── dashboard.html # User workspace & project overview dashboard
│   ├── styles.css / auth.css / dashboard.css
│   ├── app.js / auth.js / dashboard.js
│   ├── assets/        # Brand marks, icons, illustrations, avatars
│   └── Readme.md      # Frontend documentation & progress
├── Backend/           # Backend API workspace (Node.js + Express + Supabase + Brevo)
│   ├── .env.example   # Environment template (Brevo email service config)
│   └── Readme.md      # Backend architecture, setup & progress
├── vercel.json        # Vercel config serving Frontend/ as outputDirectory
├── .gitignore         # Repo-wide ignore rules (.env, node_modules, build outputs)
└── README.md          # Main project overview & progress log
```

---

## Current Progress

| Area | Status | Summary |
|---|---|---|
| **System Design & Database Architecture** | Done | Business use cases, DFD (Level 0 & Level 1), 3-tier architecture, and 17-table ERD finalized. |
| **UI/UX Design (Figma)** | Done | Home, Authentication, and Dashboard screens designed and evaluated. |
| **Frontend Implementation** | Done (Demo Data) | Built all 6 pages (`index`, `login`, `register`, `forgot-password`, `reset-password`, `dashboard`) with responsive CSS, dark/light dashboard theme, and interactive JS previews. |
| **Frontend Hosting (Vercel)** | Configured | Root `vercel.json` configured with `"outputDirectory": "Frontend"`. |
| **Backend & Database API** | In Progress | Environment template (`Backend/.env.example`) added for Brevo email auth; Express API & Supabase integration upcoming. |

---

## Progress Log

- **21-11-2026:** Completed Business Use Cases, DFD diagrams, ERD, and database structure.
- **12-12-2026:** Completed Figma UI design and evaluation; began UI polish and backend planning.
- **18-12-2026:**
  - Built and styled **Landing Page**, **Auth Flow** (`login`, `register`, `forgot-password`, `reset-password`), and **Dashboard** (`dashboard.html` with light/dark theme toggle and interactive tabs/requests).
  - Configured `vercel.json` for frontend deployment from `Frontend/`.
  - Added `.gitignore` and moved `.env.example` into `Backend/` to keep frontend and backend files cleanly separated.

---

## Documentation

- [Frontend README](./Frontend/Readme.md) — Pages, implemented features, design system, and local preview.
- [Backend README](./Backend/Readme.md) — Planned stack, database domains, environment setup, and next steps.
