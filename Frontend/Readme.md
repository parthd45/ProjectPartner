# ProjectPartner frontend

Run `node Backend/server.js` from the repository root and open [the homepage](http://localhost:3000). See the [setup guide](../README.md#enable-email-verification) to configure Brevo.

| Pages | Behavior |
| --- | --- |
| [Home](./index.html) | Search sample projects by skill, filter by category, expand open roles and switch workspace tabs. |
| [Register](./register.html) | Verify an email using a six-digit code. Account creation is simulated. |
| [Login](./login.html), [forgot password](./forgot-password.html), [reset password](./reset-password.html) | Preview validation, recovery and dashboard navigation. |
| [Dashboard](./dashboard.html) | Filter sample projects, respond to requests and switch themes. Only the theme persists after reload. |

Each page group uses its own stylesheet and vanilla JavaScript. The interface uses inline SVG, CSS backgrounds and initials for avatars. No image directory or build step is required.
