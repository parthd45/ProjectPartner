<div align="center">

# ProjectPartner

### Great ideas deserve great teammates.

Find a project that needs your skills. Meet the people building it.

**[Explore projects](https://projectpartner-xi.vercel.app/#explore)** &nbsp; · &nbsp; **[Create an account](https://projectpartner-xi.vercel.app/register.html)** &nbsp; · &nbsp; **[Log in](https://projectpartner-xi.vercel.app/login.html)**

[Progress](#progress) · [Email registration](#email-registration) · [Run locally](#run-locally) · [Roadmap](#roadmap)

</div>

---

Imagine a team building an **AI Resume Analyzer**. They have a working Python model. They need a designer to make the results understandable and a frontend developer to build the interface. ProjectPartner helps students discover where they could contribute, starting with the skills a project needs.

> [!TIP]
> **Try it in a minute.** Search for `Python` on the [live site](https://projectpartner-xi.vercel.app/), expand **2 open roles** on AI Resume Analyzer, then select **All projects** to browse the other examples. You can explore without an account.

## Progress

**24 December 2026** · Google sign-in, password recovery and password settings are connected to the backend. The workspace now includes a Kanban board and dedicated pages for projects, collaborators, requests and activity.

| Feature | Status | What you can do |
| --- | --- | --- |
| Email accounts | Live | Verify a six-digit Brevo code, set a password, sign in and log out. Supabase stores your account and profile. |
| Google accounts | Backend connected | Choose **Continue with Google** on either account form to register or sign in. |
| Password recovery | Backend connected | Request a one-time email link, choose a new password and return to login. |
| Password settings | Backend connected | Set a first password by email for a Google-only account or change an existing password using your current one. |
| Project discovery | Sample data | Search by skill, filter by category and expand open roles. Browse Explore Projects and My Projects. |
| Team activity | Sample data | Browse collaborators, respond to sample requests and invitations, and mark notifications as read. |
| Dashboard and profile | Browser storage | Edit profile details and skills, filter projects and switch themes. |
| My Tasks | Browser storage | Create tasks and drag cards between Kanban columns. |

[Preview the workspace](https://projectpartner-xi.vercel.app/dashboard.html?demo=1) without signing in. Try moving a card in **My Tasks**, then reload the page. Dashboard edits and tasks stay in the current browser, with separate storage for each account and the demo. Teammates cannot see those changes yet. **Exit demo** leaves an existing login intact.

## Email registration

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
<summary><strong>Account API</strong></summary>

The [browser client](./Frontend/account-api.js) sends requests to the same origin. POST requests use JSON and the `X-ProjectPartner: 1` header. The browser carries the verification and session cookies automatically.

| Method | Endpoint | JSON fields | Purpose |
| --- | --- | --- | --- |
| POST | `/api/send-otp` | `fullName`, `email` | Request a Brevo code for a new address |
| POST | `/api/verify-otp` | `email`, `code` | Verify the code and set a temporary proof cookie |
| POST | `/api/register` | `email`, `password` | Consume the proof, create the account and sign in |
| POST | `/api/login` | `email`, `password` | Start a Supabase session |
| GET | `/api/auth/google` | — | Redirect to Google sign-in |
| GET | `/api/auth/google/callback` | — | Complete sign-in and open the dashboard |
| GET | `/api/password-status` | — | Check whether the signed-in account has a password |
| POST | `/api/set-password` | `{}` | Email a link to set the first password |
| POST | `/api/change-password` | `currentPassword`, `password` | Verify the current password and save a new one |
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

1. In a fresh Supabase project, run [profiles.sql](./Backend/database/profiles.sql), [register.sql](./Backend/database/register.sql), [login_profile.sql](./Backend/database/login_profile.sql) and [02_email_verifications.sql](./Backend/database/02_email_verifications.sql) in order. For existing projects, install the verification script if missing and review the updated signup trigger in `register.sql` before enabling Google.
2. Copy [Backend/.env.example](./Backend/.env.example) to `Backend/.env`. Follow the [backend setup guide](./Backend/Readme.md) for the Supabase keys, database connection, OTP secret and verified Brevo sender.
3. Keep the Supabase email provider enabled. Leave public signup disabled until you complete the [Google and Brevo setup](Backend/Readme.md#google-sign-in). The signup setting affects every app sharing the project.
4. Restart Node and [register locally](http://localhost:3000/register.html) with a fresh email address. Verify the code, set a password, reload the dashboard, log out and sign in again.

> [!IMPORTANT]
> Keep secrets in the ignored `Backend/.env` file locally and in Vercel environment variables for deployment. The [Supabase CA certificate](./Backend/supabase-prod-ca.crt) is public and required by the database driver.

### 3. Check Google sign-in and passwords

Run the offline account tests from the repository root.

```sh
node --test Backend/google-auth.test.js Backend/password-recovery.test.js
```

For live checks, set `APP_ORIGIN` to the exact site origin (defaults to `http://localhost:3000` locally). Follow the [Google setup steps](Backend/Readme.md#google-sign-in) to deploy the backend, rerun the updated `register.sql` on existing projects and allow the callback URLs before enabling public signup.

Use a Google-only test account to [set a first password](Backend/Readme.md#password-settings), then try both sign-in methods. Test [password recovery](Backend/Readme.md#password-recovery) with a fresh link and confirm that the same link cannot be reused.

### 4. Deploy on Vercel

Deploy the repository root with [vercel.json](./vercel.json). Vercel serves `Frontend/` at the site root and routes `/api/*` to the Node.js backend. Set the variables from the environment template in the target environment, use the shared transaction pooler URI on port `6543`, then redeploy.

## Roadmap

**Next milestone** — One student publishes a project. A second student discovers it, requests to join and becomes a team member when the owner accepts. Both see the same team after signing back in.

- [x] Build responsive discovery, account and dashboard pages.
- [x] Verify email through Brevo and connect accounts, profiles and sessions to Supabase.
- [x] Connect Google sign-in, password recovery and account password settings.
- [x] Build the workspace pages and a Kanban board with browser storage.
- [ ] Verify Google sign-in, email link delivery, password setup and password changes in production.
- [ ] Sync profile edits and skills across devices and add experience and portfolio links.
- [ ] Save projects, open roles and required skills in PostgreSQL.
- [ ] Persist join requests, invitations and team membership.
- [ ] Add skill matching, shared tasks, milestones, file sharing and peer reviews.

<details>
<summary><strong>Project history</strong></summary>

| Date | Milestone |
| --- | --- |
| 24 Dec 2026 | Connected Google sign-in, recovery and password settings. Updated login redirects, session checks and logout. |
| 22 Dec 2026 | Added project browsing, requests, activity, profile settings and the My Tasks board. |
| 19 Dec 2026 | Integrated Brevo verification, Supabase Auth, automatic profile creation, session refresh and logout. Added database certificate verification for deployment. |
| 18 Dec 2026 | Built the six-page prototype, added dashboard themes and filters, and connected the first Brevo emails. |
| 12 Dec 2026 | Completed Figma designs and evaluation for discovery, authentication and the dashboard. |
| 21 Nov 2026 | Completed use cases, data flow diagrams, three-tier architecture and the entity relationship design. |

</details>

## Code guide

| Area | Start here |
| --- | --- |
| Interface | [Project search](./Frontend/app.js) · [Account forms](./Frontend/auth.js) · [Dashboard](./Frontend/dashboard.js) |
| Workspace | [Session and demo handling](./Frontend/workspace.js) · [Shared page controls](./Frontend/pages.js) · [Kanban board](./Frontend/my-tasks.html) |
| Account controls | [API client](./Frontend/account-api.js) · [Password settings](./Frontend/password-settings.js) |
| Backend | [HTTP routes and Brevo](./Backend/server.js) · [OTP checks](./Backend/auth.js) · [Supabase Auth](./Backend/supabase-auth.js) |
| Database | [PostgreSQL connection](./Backend/db.js) · [SQL scripts](./Backend/database/) |

<div align="center">

[Frontend notes](./Frontend/Readme.md) · [Backend setup](./Backend/Readme.md) · [Back to top](#projectpartner)

</div>
