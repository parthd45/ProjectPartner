# ProjectPartner accounts

Brevo delivers the six-digit code. Node checks the code before creating a confirmed Supabase Auth user. Supabase manages passwords and sessions. The browser talks only to the same-origin backend for account operations.

## Supabase setup

1. If you already ran `profiles.sql`, `register.sql` and `login_profile.sql`, keep those tables and policies. For a new project, run those files from `Backend/database` in that order first.
2. Run `database/02_email_verifications.sql` in the SQL Editor. This creates private verification and rate limit records. The earlier draft's custom users and sessions tables are unused. This setup does not migrate or delete them.
3. Keep email/password enabled. Keep **Allow new users to sign up** off until the Google setup below is complete.

## Google sign-in

1. Deploy the updated backend first. Set `APP_ORIGIN=https://projectpartner-xi.vercel.app` in Vercel.
   Use the exact browser origin without a trailing slash. Local development defaults to `http://localhost:3000`.
2. Run the updated [register.sql](database/register.sql) in Supabase SQL Editor, even for existing projects.
   This replaces the trigger for **all new Auth users** on this project. Review any other apps or admin invites first.
   It permits Google and email users created with the backend's verified Brevo marker. Existing users are unchanged.
   Test Brevo registration before enabling public signup. Older backend versions lack the marker.
3. Enable Google in Supabase Auth with the Google web client ID and secret. Use the provider's Supabase callback
   in Google Cloud. Google credentials are unnecessary in the app environment.
4. In Supabase URL Configuration allow both `http://localhost:3000/api/auth/google/callback`
   and `https://projectpartner-xi.vercel.app/api/auth/google/callback`.
5. Enable **Allow new users to sign up** for first-time Google users only after the guard is installed.
   Confirm direct email signup through Supabase is rejected. Disable public signup before rolling back the guard.

Navigate to `/api/auth/google` from either form. Complete the redirect in the same browser within ten minutes.
Success goes to `/dashboard.html`. Callback failure goes to `/login.html?error=google`.
Verify repeat login and a matching verified email retain the same user ID and one profile.
Run offline tests from the repository root with `node --test Backend/google-auth.test.js`.

## Password recovery

Deploy the recovery UI with these endpoints. The old demo page cannot complete a reset.
Reuse the existing Brevo sender and Supabase keys. Configure `APP_ORIGIN` as above.
Keep link tracking disabled for recovery mail so the one-time link stays private.

- Send JSON with `X-ProjectPartner: 1` to both endpoints, as for login.
- `POST /api/forgot-password` accepts `{ "email": "member@example.com" }`. On success show
  "If an account exists, check your inbox for a reset link." The response does not confirm delivery.
- The email opens `/reset-password.html#token=...`. Read the fragment into memory, then clear
  it with `history.replaceState`. Never log or persist the token. Supabase controls its expiry.
- On form submission only, `POST /api/reset-password` with `token` and `password` (8–128 characters).
  Verification consumes the link. Request a fresh link if Supabase rejects the new password.
  On success, send the user to login. The backend requests global logout. Access tokens already
  issued on other devices may remain usable until expiry.

Run `node --test Backend/google-auth.test.js Backend/password-recovery.test.js` for offline tests.
Before rollout, test email delivery, link reuse and login with the new password on test accounts
created by email and Google. Confirm Google login still works on the same account.

## Password settings

Use the same-origin account API from the signed-in settings page. The backend derives the
account ID and verified address from the session. Never send a target email or user ID.

1. Call `GET /api/password-status` when opening settings. Read `user.hasPassword` to choose
   the action. This checks password availability independently of the login provider.
2. If false, call `POST /api/set-password` with an empty JSON object. Ask the user to check
   their inbox. The one-time link opens the same form as password recovery. The password
   is only created when the user submits the form. Google sign-in remains available.
3. If true, call `POST /api/change-password` with `currentPassword` and `password` after
   confirming the new password locally. Supply the current ProjectPartner password.
   The backend verifies it with Supabase and checks the account ID before updating.
4. After a successful change or reset, return to login. If the session expires, refresh
   password status or sign in again. On HTTP 409 reload status before choosing an action.

Both POST requests require the same JSON headers as login. Test setup with a Google-only
account, then test changing its password and signing in through both methods.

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

## Connect GitHub from profile settings

1. Apply [09_github_accounts.sql](database/09_github_accounts.sql) once after creating the profiles and private schema. The profile query uses this table even when linking is disabled.
2. Register a GitHub App under the project owner's developer settings. Use the deployment origin for the homepage and add `https://projectpartner-xi.vercel.app/api/auth/github/callback` as a callback URL for production. For another environment, use its exact APP_ORIGIN followed by `/api/auth/github/callback`.
3. Use the web authorization flow. Leave webhooks off for identity linking. No additional repository or organization permissions are needed. Use a separate app for local development.
4. Set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` and `APP_ORIGIN` in the server environment. Use the client ID, not the numeric app ID. Keep the secret out of browser code and version control. Redeploy after changing hosted variables.
5. Sign in, open Profile Settings and choose **Connect GitHub**. Verify the returned handle. If needed, choose **Use verified URL** and save the profile. Check the badge on the profile page and test disconnecting.

The server verifies the GitHub user ID during authorization and discards the token. Disconnect removes the local association. Users can revoke GitHub authorization through GitHub Settings > Applications. If a handle changes, verify again and save the new URL. The badge records a past verification and does not grant repository access.

[GitHub App authorization guide](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app)
