# Frontend — ProjectPartner

The **ProjectPartner** frontend is a multi-page web application built with semantic **HTML5**, modular **CSS3**, and **Vanilla JavaScript**, converted from the finalized Figma design system.

---

## Implemented Pages & Files

| File | Purpose |
|---|---|
| `index.html`, `styles.css`, `app.js` | Public landing page: interactive hero workspace preview tabs, project search & category filtering, Two Ways to Build, Featured Projects, How It Works workflow, Platform Features, Dashboard Showcase, Target Audience, and CTA/Footer. |
| `login.html`, `auth.css`, `auth.js` | User sign-in page with client-side email/password validation, password visibility toggle, and demo redirect to `dashboard.html`. |
| `register.html`, `auth.css`, `auth.js` | Account registration page with validation and demo flow. |
| `forgot-password.html`, `auth.css`, `auth.js` | Password recovery request form with email validation and demo confirmation state. |
| `reset-password.html`, `auth.css`, `auth.js` | Password reset form with matching confirmation check and redirect to login. |
| `dashboard.html`, `dashboard.css`, `dashboard.js` | Authenticated workspace preview: light/dark theme toggle (`localStorage`), collapsible mobile sidebar drawer, project role filter tabs, task overview, recommended projects, deadlines, interactive requests (`Accept`/`Decline`), activity feed, and profile completion. |
| `assets/` | SVG icons, brand marks, background graphics, and user avatars. |

---

## Current Status

- ✅ **Figma UI/UX Design & Evaluation:** Completed
- ✅ **Landing Page (`index.html`):** Built with interactive search, category filters, and preview tabs
- ✅ **Authentication Pages (`login`, `register`, `forgot-password`, `reset-password`):** Built with form validation and demo transitions
- ✅ **Dashboard Page (`dashboard.html`):** Built with light/dark mode and interactive UI controls
- ✅ **Vercel Deployment Config:** Configured via root `vercel.json` (`"outputDirectory": "Frontend"`)
- ⏳ **Backend API Integration:** Pending — currently uses client-side demo data and preview states

---

## Running Locally

All frontend files live inside `Frontend/` and use relative (`./`) paths, so you can serve the `Frontend/` folder directly:

- **VS Code / Antigravity Live Server:** Open `Frontend/index.html` and click **Go Live** (configured for `Frontend/` root).
- **Node / Python Static Server:** Serve `Frontend/` as the root directory and open `http://localhost:<port>/`.

---

## Next Steps

1. Connect authentication forms (`login`, `register`, `forgot-password`, `reset-password`) to Backend / Supabase Auth endpoints.
2. Replace static demo cards in `index.html` and `dashboard.html` with live API responses.
3. Add dedicated workspace views (Project Details, Profile & Skills editor, Team & Tasks board).
