# Complete Web App Boilerplate

## Current Status

Developing...

## Description

A starter project for building full-stack web applications. It brings a public-facing website, an admin dashboard, and a backend API into one workspace. It includes reusable UI components and common features such as account registration, sign-in, email verification, password reset, and role-based access control.

## Technology Stack

- **Public website** — Next.js and React
- **Admin dashboard** — React and Vite
- **Backend API** — Node.js and Express
- **Database** — MySQL with TypeORM
- **UI and styling** — shadcn/ui and Tailwind CSS
- **Language and validation** — TypeScript and Zod
- **Workspace tooling** — pnpm and Turborepo

## API documentation

Start the development API from the workspace root with `pnpm dev:api`. With the `LISTEN_HOST` and `LISTEN_PORT` values in `apps/api/.env.example`, then copy `apps/api/.env.example` to `apps/api/.env.development` for local development, for production use `apps/api/.env.production`.
Set `OTP_SECRET`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` and `COOKIE_SECRET` to a dedicated random secret of at least 32 bytes in the API environment. For example, generate one locally with:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

The Scalar API reference is available at [http://127.0.0.1:3000/docs](http://127.0.0.1:3000/docs), and the OpenAPI JSON is available at [http://127.0.0.1:3000/openapi.json](http://127.0.0.1:3000/openapi.json).

Protected operations require a Bearer access token. Scalar loads its interface assets from jsDelivr.

## Building the public website

The home page fetches posts during prerendering, so the API must be running and reachable when `pnpm build` or `pnpm build:web` runs. Set `API_URL` in the web app's production environment to its absolute HTTP(S) address; `apps/web/.env.production` defaults to `http://localhost:3000`. The build fails if the API cannot return posts. The web build is not cached by Turbo, so each build checks the API and captures current data.

## Email verification API

Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, and `SMTP_FROM_EMAIL`. Set `SMTP_LOGIN_EMAIL` and `SMTP_LOGIN_PASSWORD` together if the SMTP server requires authentication. Development startup uses the existing TypeORM schema synchronization to create the verification table.

These endpoints accept `application/json` and can be called before sign-in without cookies or an access token.

| Request                          | JSON body                                                                            | Successful response              |
| -------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------- |
| `POST /auth/sign-up`             | `{ "name": "Example", "email": "user@example.com", "password": "example-password" }` | `201` with `{ "success": true }` |
| `POST /auth/verify/email/resend` | `{ "email": "user@example.com" }`                                                    | `202` with `{ "success": true }` |
| `POST /auth/verify/email`        | `{ "email": "user@example.com", "code": "042613" }`                                  | `200` with `{ "success": true }` |

After registration, call `/auth/verify/email/resend` to request the first code. Registration creates the account without sending an email. Use the same endpoint to request another code. Its `202` response acknowledges the request and is the same for ineligible accounts, rate-limited requests, and delivery failures.

Submit the code as a six-digit string. Codes expire after 10 minutes and allow at most five attempts. Sending is limited to once per minute and five times in a rolling hour per account, starting with the first code request. Issuing a new code invalidates the previous one.

The API returns `400 EMAIL_VERIFICATION_INVALID` for a well-formed code that cannot be used and `400 VALIDATION_ERROR` for invalid request fields. After verification, call `POST /auth/sign-in` to create a session. A correct password for a pending account returns `400 EMAIL_NOT_VERIFIED`.

### Cross-site auth cookies

With the security module enabled, add the exact HTTPS origins of browser clients
to allowed origins with `allowed: true` and `disabled: false`. CORS and auth
cookie checks use these database records, and active blocked IP records reject
requests. When the security module is not provided, configure
`CORS_ALLOWED_ORIGINS` instead. Set strong `COOKIE_SECRET`, `JWT_ACCESS_SECRET`,
and `JWT_REFRESH_SECRET` values.
Login and refresh set a signed, HttpOnly cookie named by `auth.cookie.name` with
`SameSite=None; Secure`. Cross-site use requires HTTPS and browser requests must
include credentials. Browsers that block third-party cookies may prevent login
persistence; use a same-site deployment or adjust the browser's cookie policy.
Cookie-bearing refresh requests require an allowed `Origin`; non-browser clients
may send a refresh token in the optional JSON body without an Origin or cookie.
GET `/auth/refresh` also requires a valid access token for the same session and
returns the refresh token to the caller, so treat its response as a credential.
The admin client uses Web Locks to serialize refresh across tabs and requires a
browser with Web Locks support in a secure context. Other clients must likewise
serialize refresh requests for each session to avoid triggering reuse detection.
