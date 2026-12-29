# Deployment Guide: Vercel + Railway + Supabase Free

Target architecture for the MVP (branch `deploy/vercel-railway`):

- **Frontend:** Vercel Hobby (`frontend/`, Next.js 16 App Router)
- **Backend:** Railway Trial / Free (`backend/`, FastAPI + in-process `asyncio` worker)
- **Database & Storage:** Existing Supabase Free project (`eu-west-1`, PostgreSQL + private buckets `receipts` and `avatars`)

---

## 0. Security Checklist Before Going Public

1. **Keep secrets out of Git.** Always configure `DATABASE_URL`, `SUPABASE_SECRET_KEY`, `OPENROUTER_API_KEY`, and observability tokens solely in Railway/Vercel environment variables (never commit `.env`). Note: if you ever shared a copy of `.env` or pasted real keys into a tracked file, rotate those credentials before deploying publicly.
2. **Protect the single-user deployment.** The MVP still uses Option A (single profile via `app_installation` -> `profiles.id`) with no login yet:
   - Enable **Vercel Authentication** (free on Hobby) in **Project Settings -> Deployment Protection** so only authorized accounts can open the frontend URL.
   - Note that `CORS_ORIGINS` only restricts browsers; it does **not** block direct requests to the Railway backend URL. Avoid sharing the backend URL publicly and prioritize implementing Supabase Auth JWT verification before opening the app to other users.

---

## 1. Supabase Free Preparation

1. Keep your existing project in **West EU (Ireland / `eu-west-1`)**.
2. Confirm two **private** Storage buckets exist: `receipts` and `avatars`.
3. Copy the **Session pooler** (or direct) connection string on **port `5432`** (not transaction pooler `6543`, because `asyncpg` uses prepared statements by default). Use the `postgresql+asyncpg://` driver prefix.
4. **Row Level Security (RLS):** Migration `0002_enable_rls` enables RLS on all 19 tables in `public` (18 application tables + `alembic_version`) with **no** `anon`/`authenticated` PostgREST policies (default-deny). The backend connects directly via `DATABASE_URL` (`postgres` role with `BYPASSRLS`) and continues operating normally, while direct Supabase Data API requests with the public/anon key return no rows. As defense-in-depth, you may also disable the Data API or remove `public` from exposed schemas in **Project Settings -> Data API**.
5. Note: Free projects pause after 7 days of inactivity, which is normally avoided while the Railway worker polls the database. Keep an eye on the **5 GB monthly egress** quota.

---

## 2. Backend Deployment on Railway

1. Create a new project in Railway -> **Deploy from GitHub repo** -> select this repository and branch `deploy/vercel-railway`.
2. In the service **Settings**:
   - **Root Directory:** `backend`
   - **Region:** select an **EU** region (e.g., Europe West / Amsterdam) to minimize latency to Supabase `eu-west-1`.
   - `backend/railway.json` automatically configures:
     - `DOCKERFILE` builder (`backend/Dockerfile`)
     - `numReplicas: 1` (required for the in-memory rate limiter)
     - Healthcheck path `/api/v1/health` (timeout 60s)
     - Restart policy `ON_FAILURE` (max 5 retries)
3. Set these **Variables** on Railway (do **not** omit `SUPABASE_URL` or `SUPABASE_SECRET_KEY` — production mode fails fast without them):
   - `ENVIRONMENT=production`
   - `DATABASE_URL=postgresql+asyncpg://...` (port `5432`)
   - `SUPABASE_URL=https://<your-project>.supabase.co`
   - `SUPABASE_SECRET_KEY=<your-supabase-secret-key>`
   - `SUPABASE_RECEIPTS_BUCKET=receipts`
   - `SUPABASE_AVATARS_BUCKET=avatars`
   - `OPENROUTER_API_KEY=<your-openrouter-api-key>`
   - `OPENROUTER_MODEL=anthropic/claude-sonnet-4.6`
   - `OPENROUTER_VISION_MODEL=anthropic/claude-sonnet-4.6`
   - `OPENROUTER_CLASSIFICATION_MODEL=anthropic/claude-haiku-4.5`
   - `OPENROUTER_FALLBACK_MODELS=openai/gpt-4.1-mini,openai/gpt-4.1`
   - `OPENROUTER_PROVIDER_ZDR=true`
   - `OPENROUTER_DATA_COLLECTION=deny`
   - `OPENROUTER_REQUIRE_PARAMETERS=true`
   - `RECEIPT_WORKER_POLL_INTERVAL_SECONDS=12` (reduces idle DB polling egress on Supabase Free)
   - `RECEIPT_WORKER_CONCURRENCY=1` (keeps memory usage safer under the 512 MB Free cap)
   - `RECEIPT_WATCHDOG_INTERVAL_SECONDS=60`
   - `CORS_ORIGINS=https://<your-app>.vercel.app` (update once Vercel assigns the production URL)
   - Optional observability: `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_HOST` (or `LOGFIRE_TOKEN`)
4. Generate a public domain in **Settings -> Networking -> Generate Domain** (e.g., `https://<service>.up.railway.app`).
5. On **Workspace -> Usage**, configure a **Hard Limit** and email alert so compute never exceeds your intended budget.
6. The container entrypoint runs `alembic upgrade head` automatically before starting `uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}`.

---

## 3. Frontend Deployment on Vercel

1. In Vercel -> **Add New -> Project** -> import this repository and select branch `deploy/vercel-railway` (or deploy preview branch).
2. Configure the project:
   - **Framework Preset:** Next.js
   - **Root Directory:** `frontend`
   - **Build Command:** `npm run build` (default)
3. Add **Environment Variable**:
   - `NEXT_PUBLIC_API_URL=https://<service>.up.railway.app/api/v1`
   - Remember `NEXT_PUBLIC_*` values are embedded at **build time** — redeploy after changing this variable.
4. Enable **Vercel Authentication** under **Settings -> Deployment Protection** while the app is single-user.
5. Deploy, copy your Vercel URL (`https://<your-app>.vercel.app`), and make sure it matches `CORS_ORIGINS` on Railway (redeploy/restart Railway if you changed `CORS_ORIGINS`).

---

## 4. Smoke-Test Checklist

1. `GET https://<service>.up.railway.app/api/v1/health` returns `{"status": "ok", "environment": "production", ...}`.
2. Open the Vercel URL, confirm the dashboard loads without CORS errors in browser DevTools.
3. Upload a test receipt image/PDF and verify the background worker processes it and persists the file in the private Supabase `receipts` bucket.
4. Open the AI Assistant chat and verify SSE streaming completes end-to-end (`POST /api/v1/agent/chat`).
5. Check Railway **Metrics** (watch peak RAM during PDF rendering against the 512 MB Free limit) and **Usage** after the first few days.

---

## 5. Next Milestone: Multi-User Registration

When adding user registration (e.g., Supabase Auth, free up to 50k MAU):
1. Replace `get_current_profile` in `backend/app/api/deps.py` to verify JWTs instead of resolving the `app_installation` singleton.
2. Attach `Authorization: Bearer <token>` in `frontend/src/lib/api-client.ts` and `frontend/src/lib/sse.ts`.
3. Update `receipts/{id}/file` and `profile/avatar` image/download flows to work with auth (short-lived signed URLs or authenticated blob fetch).
4. Change `SlidingWindowRateLimiter` keys from static strings to per-`user_id`.
