# RoktoSetu - Blood Donation Application (Server)

A modular Express + TypeScript REST API built using the **native MongoDB driver only** (no Mongoose). It powers the RoktoSetu blood donation platform with JWT/RBAC authentication, DB-aware health checks, Bangladesh district/upazila geo endpoints, Stripe funding integration, and Gemini AI chatbot support.

## Live URL

- **Client:** https://blooddonationclient-phi.vercel.app/
- **Server API:** https://blooddonation-server-three.vercel.app/

## Purpose
<<<<<<< HEAD
Modular Express + TypeScript REST API using the native MongoDB driver only (no Mongoose). Verifies Better Auth JWTs with JWKS and enforces role/status authorization; also includes DB-aware health checks, Bangladesh geo endpoints, Stripe funding, and Gemini AI chatbot support.
## Setup
```bash
cd server
npm install
cp .env.example .env
npm run seed:geo
npm run dev
```
=======

Provide a secure, scalable backend API for **RoktoSetu**, enabling donors, volunteers, and administrators to manage blood donation requests, search eligible donors across Bangladesh, handle platform funding via Stripe, and interact with a Gemini-powered AI chatbot.

## Key Features

- **Native MongoDB Driver Only:** Direct collection access in `src/config/db.ts` with indexes created automatically during startup (no Mongoose).
- **JWT & Role-Based Access Control (RBAC):** Secure password login issuing an access JWT and `httpOnly` refresh cookie, refresh token revocation on logout, server-enforced donor role/status on registration, and role-scoped access for `donor`, `volunteer`, and `admin`.
- **Bangladesh Geo Endpoints:** Offline-seeded district and upazila lookup and search APIs (`/api/geo/districts`, `/api/geo/upazilas`).
- **Public Donor Search:** Filter donors by blood group, district, and upazila with pagination.
- **Donation Request Management:** Public listing, personal request history, full CRUD operations, donating actions, and status updates.
- **Stripe Funding & Webhooks:** Support for Checkout Sessions, Payment Intents, confirmation endpoints, summary statistics, and Stripe webhooks.
- **Role-Scoped Dashboard Stats:** Dedicated analytics endpoints for donors, volunteers, and admins.
- **Gemini AI Chatbot:** Integrated `/api/chatbot` endpoint powered by `GEMINI_API_KEY` (defaults to `gemini-3.5-flash-lite`). Reports an explicit error if Gemini is unconfigured or unavailable instead of returning canned responses.
- **DB-Aware Health Check:** `GET /api/health` verifies live MongoDB connectivity.

## Tech Stack & npm Packages

> *Note: Check your local `package.json` to add any additional helper packages and exact version numbers.*

- **Runtime & Framework:** Node.js, Express
- **Language & Build:** TypeScript, JavaScript, `tsx` (for `npm run dev` watch mode)
- **Database:** `mongodb` (native MongoDB driver only — no Mongoose)
- **Authentication:** JWT (access token + `httpOnly` refresh cookie)
- **Payments:** Stripe (Checkout Sessions, Payment Intents, Webhooks)
- **AI Integration:** Google Gemini API (`gemini-3.5-flash-lite` default model)

## Setup
>>>>>>> ad0bfd1b1829383ba8a4364e33942eb376357783

    cd server
    npm install
    cp .env.example .env
    npm run seed:geo
    npm run seed:admin
    npm run dev

<<<<<<< HEAD
- `PORT`, `NODE_ENV`
- `MONGODB_URI`, `MONGODB_DB_NAME`
- `BETTER_AUTH_URL` (Next.js base URL hosting Better Auth and its JWKS endpoint)
- `CLIENT_URLS` (comma-separated allowed origins)

Optional env vars: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `SEED_ADMIN_EMAIL`. The client and server must use the same MongoDB database. The chatbot requires `GEMINI_API_KEY` to be set in the server environment; `GEMINI_MODEL` defaults to `gemini-3.5-flash-lite`. If Gemini is not configured or unavailable, the API reports an error instead of returning canned responses.

To promote an administrator, register the user through the client, set `SEED_ADMIN_EMAIL` to that account in `.env`, then run `npm run seed:admin`.

## Scripts
- `npm run dev` â€” tsx watch
- `npm run build` â€” compile to `dist/` and copy geo JSON data
- `npm run start` â€” run compiled server
- `npm run lint` / `npm run typecheck` â€” TypeScript checks (`tsc --noEmit`)
- `npm run seed:geo` â€” normalize offline district/upazila data into `src/data/`
- `npm run seed:admin` â€” promote an existing Better Auth user to admin
- `npm run qa:smoke` â€” manual API smoke check; requires both apps, a shared database, and `QA_AUTH_URL`, `QA_ADMIN_EMAIL`, and `QA_ADMIN_PASSWORD`

## API Routes
- `GET /api/health` â€” MongoDB connectivity check
- Express API bearer tokens are Better Auth JWTs, verified against `${BETTER_AUTH_URL}/api/auth/jwks`; user role/status are loaded from MongoDB for authorization.
=======
### Environment Variables

Required environment variables are validated at startup in `src/config/env.ts`:

- `PORT`
- `NODE_ENV`
- `MONGODB_URI`
- `MONGODB_DB_NAME`
- `JWT_ACCESS_SECRET`
- `JWT_EXPIRES_IN`
- `CLIENT_URLS` (comma-separated allowed origins)

Optional environment variables:

- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `GEMINI_API_KEY` (required for `/api/chatbot`)
- `GEMINI_MODEL` (defaults to `gemini-3.5-flash-lite`)
- `SEED_ADMIN_EMAIL`
- `SEED_ADMIN_PASSWORD`
- `SEED_ADMIN_NAME`

## Scripts

- `npm run dev` — tsx watch
- `npm run build` — compile to `dist/` and copy geo JSON data
- `npm run start` — run compiled server
- `npm run lint` / `npm run typecheck` — TypeScript checks (`tsc --noEmit`)
- `npm run seed:geo` — normalize offline district/upazila data into `src/data/`
- `npm run seed:admin` — idempotently create/update the admin from env vars

## API Routes

### Health
- `GET /api/health` — MongoDB connectivity check

### Auth
- `POST /api/auth/register` — donor registration (role/status forced server-side)
- `POST /api/auth/login` — password login, issues access JWT + `httpOnly` refresh cookie
- `POST /api/auth/logout` — revokes refresh token and clears cookies
- `GET /api/auth/me` — current user (protected)

### Geography (Bangladesh)
>>>>>>> ad0bfd1b1829383ba8a4364e33942eb376357783
- `GET /api/geo/districts?search=`
- `GET /api/geo/upazilas?districtId=&districtName=`
- `GET /api/geo/districts/:id/upazilas`

### Donors & Profile
- `GET /api/donors/search?bloodGroup=&district=&upazila=&page=&limit=` — public donor search
- `GET|PATCH /api/profile/me` — self-service profile for every active role

### Users (Admin Only)
- `GET /api/users?status=&role=&search=&page=&limit=`
- `PATCH /api/users/:id/status`
- `PATCH /api/users/:id/role`

### Donation Requests
- `GET /api/donation-requests/public`
- `GET /api/donation-requests/my-requests`
- `GET|POST /api/donation-requests`
- `GET|PATCH|DELETE /api/donation-requests/:id`
- `POST|PATCH /api/donation-requests/:id/donate`
- `PATCH /api/donation-requests/:id/status`

### Funding (Stripe)
- `GET /api/funding`
- `GET /api/funding/summary`
- `POST /api/funding/create-checkout-session`
- `POST /api/funding/confirm-session`
- `POST /api/funding/create-payment-intent`
- `POST /api/funding/confirm`
- `POST /api/funding/webhook`

### Dashboard & Stats
- `GET /api/dashboard/stats` — role-scoped (`donor` / `volunteer` / `admin`)
- `GET /api/stats/dashboard` — `admin` / `volunteer`

### AI Chatbot
- `POST /api/chatbot` — Gemini AI assistant endpoint

## Project Structure

- `scripts/` — API smoke checks and production safeguards
- `src/` — Application source code (`src/config/env.ts`, `src/config/db.ts`, `src/data/`, etc.)
- `.env.example` — Environment variable template
- `package.json` — Scripts and dependencies
- `tsconfig.json` — TypeScript configuration

## Repository

- **GitHub:** https://github.com/rayhan612007/Blooddonation_server
