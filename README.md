<div align="center">

# ProjectPartner

### Great ideas deserve great teammates.

Find a project that needs your skills. Meet the people building it.

**[Explore projects](https://projectpartner-xi.vercel.app/#explore)** &nbsp; · &nbsp; **[Create an account](https://projectpartner-xi.vercel.app/register.html)** &nbsp; · &nbsp; **[Log in](https://projectpartner-xi.vercel.app/login.html)**

[Progress](#progress) · [How registration works](#how-registration-works) · [Run locally](#run-locally) · [Roadmap](#roadmap)

</div>

---

Imagine a team building an **AI Resume Analyzer**. They have a working Python model. They need a designer to make the results understandable and a frontend developer to build the interface. ProjectPartner helps students discover where they could contribute, starting with the skills a project needs.

> [!TIP]
> **Try it in a minute.** Search for `Python` on the [live site](https://projectpartner-xi.vercel.app/), expand **2 open roles** on AI Resume Analyzer, then select **All projects** to browse the other examples. You can explore without an account.

## Progress

**19 December 2026 · Verified accounts are live.** You can register with a one-time email code, set a password, sign in and return to your dashboard.

| Feature | Status | What you can do |
| --- | --- | --- |
| Project discovery | 🟣 Interactive demo | Search three sample projects by skill, filter by category and inspect open roles. |
| Registration | 🟢 Live | Verify your inbox through Brevo before choosing a password. |
| Login and sessions | 🟢 Live | Sign in, reload the page, return to your session and log out. |
| Profile | 🟢 Live | See your saved name and initials on the dashboard. |
| Dashboard activity | 🟣 Interactive demo | Filter projects, respond to sample requests and switch themes. Your theme persists. Sample activity resets on reload. |
| Password recovery | Integration testing | Request a one-time email link and set a new password. [Setup and testing](Backend/Readme.md#password-recovery) |

## How registration works

```mermaid
sequenceDiagram
    actor User
    participant App as ProjectPartner
    participant Mail as Brevo
    participant Auth as Supabase Auth
    participant DB as PostgreSQL
    User->>App: Enter name and email
    App->>DB: Check rate limits and save a code hash
    App->>Mail: Request verification email
    Mail-->>User: Deliver six-digit code
    User->>App: Enter code
    App->>DB: Verify code and record one-time proof
    App-->>User: Show password form
    User->>App: Set and confirm password
    App->>DB: Consume proof for this email
    App->>Auth: Create confirmed account
    Auth->>DB: Create profile through signup trigger
    App->>Auth: Sign in
    Auth-->>App: Issue session
    App-->>User: Set HTTP-only cookies and open dashboard
```

**When does an account exist?** The backend asks Supabase Auth to create it only after the user verifies the code and submits a password. Leaving during verification creates no account. If account creation succeeds but automatic sign-in fails, the user can log in with the password they just set.

- **Code lifetime** — 10 minutes, with up to five attempts and a 60-second resend cooldown.
- **Password setup** — Verification gives the user 10 minutes to choose a password. The backend consumes the proof once.
- **Returning users** — Registration skips code delivery for addresses already in Supabase Auth. Existing users should [log in](https://projectpartner-xi.vercel.app/login.html).

<details>
<summary><strong>Account API · six routes</strong></summary>

The [browser client](./Frontend/account-api.js) sends requests to the same origin. POST requests use JSON and the `X-ProjectPartner: 1` header. The browser carries the verification and session cookies automatically.

| Method | Endpoint | JSON fields | Purpose |
| --- | --- | --- | --- |
| POST | `/api/send-otp` | `fullName`, `email` | Request a Brevo code for a new address |
| POST | `/api/verify-otp` | `email`, `code` | Verify the code and set a temporary proof cookie |
| POST | `/api/register` | `email`, `password` | Consume the proof, create the account and sign in |
| POST | `/api/login` | `email`, `password` | Start a Supabase session |
| POST | `/api/forgot-password` | `email` | Request a one-time reset link |
| POST | `/api/reset-password` | `token`, `password` | Verify the link and save a password |
| GET | `/api/session` | — | Read the signed-in user and refresh tokens when needed |
| POST | `/api/logout` | `{}` | End the current session and clear cookies |

</details>

## Run locally

Use a recent Node.js LTS release and npm. The frontend uses plain HTML, CSS and JavaScript with no build step.

### 1. Install and preview

From the repository root, run these commands.

```sh
npm ci --prefix Backend
node Backend/server.js
```

Open [localhost:3000](http://localhost:3000) to browse sample projects. For registration and login, complete the database and email setup below, then restart the server.

### 2. Set up accounts

1. In a fresh Supabase project, run [profiles.sql](./Backend/database/profiles.sql), [register.sql](./Backend/database/register.sql), [login_profile.sql](./Backend/database/login_profile.sql) and [02_email_verifications.sql](./Backend/database/02_email_verifications.sql) in order. If the first three are already installed, run only the verification script.
2. Copy [Backend/.env.example](./Backend/.env.example) to `Backend/.env`. Follow the [backend setup guide](./Backend/Readme.md) for the Supabase keys, database connection, OTP secret and verified Brevo sender.
3. Keep the Supabase email provider enabled. Leave public signup disabled until you complete the [Google and Brevo setup](Backend/Readme.md#google-sign-in). The signup setting affects every app sharing the project.
4. Restart Node and [register locally](http://localhost:3000/register.html) with a fresh email address. Verify the code, set a password, reload the dashboard, log out and sign in again.

> [!IMPORTANT]
> Keep secrets in the ignored `Backend/.env` file locally and in Vercel environment variables for deployment. The [Supabase CA certificate](./Backend/supabase-prod-ca.crt) is public and required by the database driver.

### 3. Deploy on Vercel

Deploy the repository root with [vercel.json](./vercel.json). Vercel serves `Frontend/` at the site root and routes `/api/*` to the Node.js backend. Set the variables from the environment template in the target environment, use the shared transaction pooler URI on port `6543`, then redeploy.

## Roadmap

**Next milestone** — One student publishes a project. A second student discovers it, requests to join and becomes a team member when the owner accepts. Both see the same team after signing back in.

- [x] Build responsive discovery, account and dashboard pages.
- [x] Verify email through Brevo and connect accounts, profiles and sessions to Supabase.
- [ ] Verify live recovery email delivery and password changes.
- [ ] Add skills, experience and portfolio links to profiles.
- [ ] Save projects, open roles and required skills in PostgreSQL.
- [ ] Persist join requests, invitations and team membership.
- [ ] Add skill matching, shared tasks, milestones, file sharing and peer reviews.

<details>
<summary><strong>Project history</strong></summary>

| Date | Milestone |
| --- | --- |
| 19 Dec 2026 | Integrated Brevo verification, Supabase Auth, automatic profile creation, session refresh and logout. Added database certificate verification for deployment. |
| 18 Dec 2026 | Built the six-page prototype, added dashboard themes and filters, and connected the first Brevo emails. |
| 12 Dec 2026 | Completed Figma designs and evaluation for discovery, authentication and the dashboard. |
| 21 Nov 2026 | Completed use cases, data flow diagrams, three-tier architecture and the entity relationship design. |

</details>

## Code guide

| Area | Start here |
| --- | --- |
| Interface | [Project search](./Frontend/app.js) · [Account forms](./Frontend/auth.js) · [Dashboard](./Frontend/dashboard.js) |
| Backend | [HTTP routes and Brevo](./Backend/server.js) · [OTP checks](./Backend/auth.js) · [Supabase Auth](./Backend/supabase-auth.js) |
| Database | [PostgreSQL connection](./Backend/db.js) · [SQL scripts](./Backend/database/) |

<div align="center">

[Frontend notes](./Frontend/Readme.md) · [Backend setup](./Backend/Readme.md) · [Back to top](#projectpartner)

</div>
