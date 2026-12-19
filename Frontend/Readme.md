# ProjectPartner frontend

Follow the [backend setup guide](../Backend/Readme.md) to configure PostgreSQL and Brevo. Serve the frontend and API together using `node Backend/server.js` and open [the homepage](http://localhost:3000).

| Pages | Behavior |
| --- | --- |
| [Home](./index.html) | Search sample projects by skill, filter by category, expand open roles and switch workspace tabs. |
| [Register](./register.html) | Enter a name and email, verify the Brevo code, then set a password to start a session. |
| [Login](./login.html) | Sign in through the backend with an existing Supabase Auth account. Password recovery is still a demo. |
| [Dashboard](./dashboard.html) | View your name and log out. Projects and requests remain sample data. |

Each page group uses its own stylesheet and vanilla JavaScript. The interface uses inline SVG, CSS backgrounds and initials for avatars. No image directory or build step is required.
