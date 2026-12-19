# ProjectPartner accounts

Brevo delivers the six-digit code. Node checks the code before creating a confirmed Supabase Auth user. Supabase manages passwords and sessions. The browser talks only to the same-origin backend for account operations.

## Supabase setup

1. If you already ran `profiles.sql`, `register.sql` and `login_profile.sql`, keep those tables and policies. For a new project, run those files from `Backend/database` in that order first.
2. Run `database/02_email_verifications.sql` in the SQL Editor. This creates private verification and rate limit records. The earlier draft's custom users and sessions tables are unused. This setup does not migrate or delete them.
3. Keep the email/password provider enabled. At cutover turn off **Allow new users to sign up** under Authentication. This project-wide setting closes public signup. The backend uses the admin API after Brevo verification. Check other apps sharing this project before changing the setting.

## Vercel environment variables

Use `Backend/.env.example` as the checklist. Keep secrets out of Git and client scripts.

- Keep `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Add a server-only `SUPABASE_SECRET_KEY` beginning with `sb_secret_` from Supabase API Keys. All three must belong to the same project.
- In Supabase Connect, copy the transaction pooler URI (port 6543) into `DATABASE_URL`. Substitute the URL-encoded database password. Use the same project as Auth.
- Generate `OTP_SECRET` once with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Store only the output in the environment variable.
- Keep `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` and `BREVO_SENDER_NAME`. Use a verified sender. Brevo SMTP configuration is unnecessary.

## Local checks

Combine both branches' changes first. Put local variables in `Backend/.env`, run `npm ci --prefix Backend` then `node Backend/server.js`. Open http://localhost:3000/register.html.

Register a fresh email. Check for one Brevo code, then verify, set a password, log out and sign in again. Confirm the profile appears in Supabase. Existing confirmed Supabase users can log in directly. A pre-existing unconfirmed account needs separate attention in Supabase Auth. Registration never overwrites existing accounts.

Codes expire after ten minutes or five guesses. Verification grants ten minutes to choose a password. The server consumes the proof once before calling Supabase. If creation fails, restart verification. Session tokens stay in HTTP-only cookies. The refresh cookie lasts seven days from issue or renewal. Password recovery is still a demo.
