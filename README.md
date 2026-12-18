<div align="center">

<img src="./Frontend/assets/9f571c9a9c0ce7b1.svg" width="68" height="68" alt="ProjectPartner logo">

# ProjectPartner

**Great ideas deserve great teammates.**

Discover projects that fit your skills, find collaborators for your idea, and build together.

[Explore the prototype](#explore-the-prototype) · [Run locally](#run-locally) · [Architecture](#architecture) · [Roadmap](#roadmap)

</div>

---

ProjectPartner is for people on either side of a project idea. A student building a campus app might need a UI designer. A designer looking for portfolio work might want a team with a developer already on board. ProjectPartner aims to connect them through the skills a project needs, then give them a shared place to manage the work.

> [!NOTE]
> **December 2026 · Interactive prototype**
>
> All six pages are in place. Registration can send and verify real email codes through Brevo. Account creation, sign-in and password recovery are still demos. Projects and dashboard activity use sample data.

## Explore the prototype

| Where to start | What to try |
| --- | --- |
| [Discover projects](./Frontend/index.html) | Search for **AI Resume Analyzer**, combine a search with a skill or category filter, then reset the results. |
| [Register](./Frontend/register.html) | Request a six-digit email code, verify it and complete the form. The success message ends the demo. |
| [Sign in](./Frontend/login.html) | Try the form validation and follow the redirect to the dashboard. Credentials are checked for format only. |
| [Recover access](./Frontend/forgot-password.html) | Follow the simulated recovery link to the [reset page](./Frontend/reset-password.html) and try entering mismatched passwords. |
| [Open the dashboard](./Frontend/dashboard.html) | Filter owned, joined and completed projects. Respond to a request and watch the pending count change. Switch themes and reload. |

The dashboard remembers your theme in `localStorage`. Reloading restores the sample requests and project data.

## Run locally

Use a recent Node.js LTS release with built-in `fetch`. The server uses Node.js built-ins, so there is no package installation or frontend build step.

From the repository root, run the following command.

```sh
node Backend/server.js
```

Open [ProjectPartner on localhost](http://localhost:3000). The same server handles the frontend and both API routes. You can explore the sample projects and dashboard without email credentials.

### Enable email verification

1. Copy [`Backend/.env.example`](./Backend/.env.example) to `Backend/.env`.
2. Set the values below, then restart the server.
3. Open [registration](http://localhost:3000/register.html) and request a code at an email address you control.

| Variable | Purpose |
| --- | --- |
| `BREVO_API_KEY` | Required for sending transactional email |
| `BREVO_SENDER_EMAIL` | Required sender address configured in Brevo |
| `BREVO_SENDER_NAME` | Optional display name, defaults to `Project Partner` |
| `OTP_SECRET` | Optional dedicated secret for signing verification tokens. Set the same value across server instances. |
| `PORT` | Optional local server port, defaults to `3000` |

Keep credentials in the ignored `Backend/.env` file locally and in the hosting environment for deployment.

## Architecture

```mermaid
flowchart LR
    A[Browser] -->|Page requests| B[Static frontend]
    A -->|Send or verify code| C[Node.js API]
    C -->|Send email| D[Brevo]
    D --> E[User inbox]
    C -. Planned .-> F[Supabase Auth, PostgreSQL and Storage]
```

| Layer | Current implementation |
| --- | --- |
| Interface | Responsive HTML and CSS, vanilla JavaScript, local SVG and PNG assets |
| Server | [Node.js HTTP handler](./Backend/server.js) for local development and Vercel |
| Email | Brevo transactional email and HMAC-based verification tokens |
| Deployment | [Vercel routes](./vercel.json) serve `Frontend/` at the site root and direct `/api/*` to `Backend/server.js` |

### Email verification API

Both endpoints accept JSON. The registration page handles the verification token automatically.

| Method | Route | Request fields | Result |
| --- | --- | --- | --- |
| `POST` | `/api/send-otp` | `email` | Sends a six-digit code and returns an `otpToken` |
| `POST` | `/api/verify-otp` | `email`, `code`, `otpToken` | Returns `verified: true` on success |

Codes expire after **10 minutes**. The registration page waits **30 seconds** before allowing a resend. The signed token allows a different serverless instance to verify the code. The server also supports an in-memory fallback when the token is omitted.

Verification confirms access to an inbox. It does not create a user or start a session. Server-side resend limits and consistent attempt limits across verification paths remain open work.

## Roadmap

**Next milestone** — Two people can sign in, publish and discover a project, and form a team through an accepted join request.

- [ ] **Accounts** — Connect Supabase Auth, persist sessions, protect the dashboard and enable password recovery.
- [ ] **Profiles** — Store skills, experience and portfolio links in PostgreSQL.
- [ ] **Projects** — Let owners publish projects with open roles and required skills.
- [ ] **Matching and teams** — Rank projects by skill fit, manage invitations and save membership decisions.
- [ ] **Shared workspace** — Add tasks, milestones, comments and file sharing.
- [ ] **Contributions** — Track activity, project progress and peer reviews.

The database design covers **17 tables** across four domains — profiles, projects, work, and trust and audit. Database implementation is pending. The [backend notes](./Backend/Readme.md) describe the planned Express and Supabase stack.

## Milestones

| Date | Progress |
| --- | --- |
| 19 Dec 2026 | Updated Vercel routing and added token-based email verification across serverless invocations. |
| 18 Dec 2026 | Built the six-page prototype, added dashboard themes and filters, and connected registration to Brevo through Node.js. |
| 12 Dec 2026 | Completed the Figma designs and evaluation for discovery, authentication and the dashboard. |
| 21 Nov 2026 | Completed business use cases, level 0 and 1 data flow diagrams, three-tier architecture and the entity relationship design. |

## Repository guide

| Path | Contents |
| --- | --- |
| [`Frontend/`](./Frontend/) | Six HTML pages, stylesheets, scripts and visual assets |
| [`Frontend/app.js`](./Frontend/app.js) | Project search, categories and landing page interactions |
| [`Frontend/auth.js`](./Frontend/auth.js) | Form validation, email verification and demo authentication flows |
| [`Frontend/dashboard.js`](./Frontend/dashboard.js) | Theme, navigation, project filters and request interactions |
| [`Backend/server.js`](./Backend/server.js) | Environment loading, email delivery, OTP verification and local static hosting |
| [`vercel.json`](./vercel.json) | Static frontend and Node.js deployment configuration |

[Frontend notes](./Frontend/Readme.md) · [Backend plans](./Backend/Readme.md) · [Back to top](#projectpartner)
