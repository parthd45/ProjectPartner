# ProjectPartner frontend

Follow the [backend setup guide](../Backend/Readme.md) to configure PostgreSQL and Brevo. Serve the frontend and API together using `node Backend/server.js` and open [the homepage](http://localhost:3000).

| Pages | Behavior |
| --- | --- |
| [Home](./index.html) | Search sample projects by skill, filter by category, expand open roles and switch workspace tabs. |
| [Register](./register.html) | Continue with Google or verify an email with a Brevo code and set a password. |
| [Login](./login.html) | Continue with Google or enter your email and ProjectPartner password. |
| [Forgot password](./forgot-password.html) | Request a recovery email. The confirmation is the same for registered and unknown addresses. |
| [Reset password](./reset-password.html) | Open the one-time email link, choose a password, then return to login. |
| [Dashboard](./dashboard.html) | View your name and log out. Projects and requests remain sample data. |
| [Profile settings](./settings.html) | Send a first-time password link or change an existing password using the current password. |

Opening Login or Register with an active session shows the signed-in name and lets you
open the dashboard or log out. The sidebar logout action ends the backend session.
The [public preview](./dashboard.html?demo=1) uses separate browser storage and hides
password management. Exiting it leaves any existing login intact.

Dashboard edits and Kanban tasks stay in this browser, separated by account ID.
Older shared entries have no owner ID and stay untouched under their original keys.
Only account credentials and authentication are managed by the password controls.

Both Google buttons navigate to `/api/auth/google`. Complete the [provider setup](../Backend/Readme.md#google-sign-in)
before testing live sign-in. Cancel once to check the retry message, then sign in and confirm
the dashboard opens. Log out and repeat from the other form with the same account.

The reset page removes the token from the address bar. If you refresh before submitting,
reopen the original email link. After saving, verify that reusing the link fails and the
new password works. See the [recovery setup](../Backend/Readme.md#password-recovery).

Each page group uses its own stylesheet and vanilla JavaScript. No build step is required.
