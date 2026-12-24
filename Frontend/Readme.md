# ProjectPartner frontend

Follow the [backend setup guide](../Backend/Readme.md) to configure PostgreSQL and Brevo. Serve the frontend and API together using `node Backend/server.js` and open [the homepage](http://localhost:3000).

| Pages | Behavior |
| --- | --- |
| [Home](./index.html) | Search sample projects by skill, filter by category, expand open roles and switch workspace tabs. |
| [Register](./register.html) | Continue with Google or verify an email with a Brevo code and set a password. |
| [Login](./login.html) | Continue with Google or enter your email and ProjectPartner password. The recovery UI is still a demo. |
| [Dashboard](./dashboard.html) | View your name and log out. Projects and requests remain sample data. |

Both Google buttons navigate to `/api/auth/google`. Complete the [provider setup](../Backend/Readme.md#google-sign-in)
before testing live sign-in. Cancel once to check the retry message, then sign in and confirm
the dashboard opens. Log out and repeat from the other form with the same account.

Each page group uses its own stylesheet and vanilla JavaScript. No build step is required.
