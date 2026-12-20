# RoktoSetu — Blood Donation Application (Server)

## Purpose
Modular Express + TypeScript REST API using the native MongoDB driver only (no Mongoose). Includes JWT/RBAC auth, DB-aware health checks, Bangladesh geo endpoints, Stripe funding, and Gemini AI chatbot support.

## Setup
```bash
cd server
npm install
cp .env.example .env
npm run seed:geo
npm run seed:admin
npm run dev
```

Required env vars are validated at startup in `src/config/env.ts`:

- `PORT`, `NODE_ENV`
- `MONGODB_URI`, `MONGODB_DB_NAME`
- `JWT_ACCESS_SECRET`, `JWT_EXPIRES_IN` (app JWT issued after Better Auth session exchange)
- `CLIENT_URLS` (comma-separated allowed origins)
- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (server-only Better Auth secret; never put in client env)

Optional env vars: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME`. The chatbot requires `GEMINI_API_KEY` to be set in the server environment; `GEMINI_MODEL` defaults to `gemini-3.5-flash-lite`. If Gemini is not configured or unavailable, the API reports an error instead of returning canned responses.

## Scripts
- `npm run dev` — tsx watch
- `npm run build` — compile to `dist/` and copy geo JSON data
- `npm run start` — run compiled server
- `npm run lint` / `npm run typecheck` — TypeScript checks (`tsc --noEmit`)
- `npm run seed:geo` — normalize offline district/upazila data into `src/data/`
- `npm run seed:admin` — idempotently create/update the admin from env vars

## API Routes
- `GET /api/health` — MongoDB connectivity check
- `POST /api/auth/register` — donor registration (role/status forced server-side)
- `POST /api/auth/login` — password login, issues access JWT + httpOnly refresh cookie
- `POST /api/auth/logout` — revokes refresh token and clears cookies
- `GET /api/auth/me` — current user (protected)
- `POST /api/auth/jwt` — exchanges a BetterAuth session for an app JWT
- `GET /api/geo/districts?search=`
- `GET /api/geo/upazilas?districtId=&districtName=`
- `GET /api/geo/districts/:id/upazilas`
- `GET /api/donors/search?bloodGroup=&district=&upazila=&page=&limit=` — public donor search
- `GET|PATCH /api/profile/me` (self-service profile for every active role)
- `/api/users/*` is admin-only: `GET /api/users?status=&role=&search=&page=&limit=`, `PATCH /api/users/:id/status`, `PATCH /api/users/:id/role`
- `GET /api/donation-requests/public`, `GET /api/donation-requests/my-requests`, `GET|POST /api/donation-requests`, `GET|PATCH|DELETE /api/donation-requests/:id`, `POST|PATCH /api/donation-requests/:id/donate`, `PATCH /api/donation-requests/:id/status`
- `GET /api/funding`, `GET /api/funding/summary`, `POST /api/funding/create-checkout-session`, `POST /api/funding/confirm-session`, `POST /api/funding/create-payment-intent`, `POST /api/funding/confirm`, `POST /api/funding/webhook`
- `GET /api/dashboard/stats` (role-scoped: donor/volunteer/admin) & `GET /api/stats/dashboard` (admin/volunteer)
- `POST /api/chatbot`

Collections use native MongoDB driver access in `src/config/db.ts`, with indexes created during startup.
