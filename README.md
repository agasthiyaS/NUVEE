# NUVEE — Premium Footwear E-Commerce Platform

Full-stack footwear e-commerce platform organised into two clearly separated folders:

- **`frontend/`** — React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, Framer Motion, Zustand, TanStack Query, React Router DOM.
- **`backend/`** — Python FastAPI, PostgreSQL, SQLAlchemy, Alembic, Argon2 password hashing, JWT auth & RBAC.

## Project Structure

```text
NUVEE/
  backend/      # FastAPI API, SQLAlchemy models, Alembic migrations, uploads, Procfile, pytest tests
  frontend/     # React + TypeScript + Vite storefront, admin dashboard & vercel.json
  docs/         # Project documentation (image library inventory)
  render.yaml   # Render Web Service deployment blueprint (rootDir: backend)
  .gitignore
  README.md
```

## Local Quick Start

### 1. Backend (`backend/`)
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
alembic upgrade head
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
- API Health Check: `http://127.0.0.1:8000/api/v1/health`
- First-time setup details: see [backend/README.md](backend/README.md).

### 2. Frontend (`frontend/`)
```powershell
cd frontend
npm install
npm run dev -- --port 5173
```
- Customer Storefront: `http://localhost:5173/`
- Admin Login: `http://localhost:5173/admin/login`
- Admin Dashboard: `http://localhost:5173/admin`

## Deployment Architecture (Supabase + Render + Vercel)

### Database & Storage — Supabase
1. Create a Supabase PostgreSQL project.
2. Copy the **Session Pooler** connection string (IPv4-compatible, port `5432`) and use the `postgresql+psycopg://` driver prefix with SSL:
   ```env
   DATABASE_URL=postgresql+psycopg://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
   ```
   *(The backend also normalizes `postgres://` and `postgresql://` prefixes to `postgresql+psycopg://` automatically.)*
3. In **Supabase Dashboard → Storage**, create a **public** bucket named `nuvee-product-images` (used for persistent product photography uploaded from the Admin Dashboard).

### Backend — Render
- Deploy using [render.yaml](render.yaml) (or manually with Root Directory `backend`).
- Build Command: `pip install -r requirements.txt`
- Start Command: `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Health Check Path: `/api/v1/health`
- Required Environment Variables:
  - `DATABASE_URL` — Supabase PostgreSQL URI (`postgresql+psycopg://...?sslmode=require`)
  - `JWT_SECRET_KEY` — Strong random secret (auto-generated in `render.yaml`)
  - `CORS_ORIGINS` — Your Vercel production URL, e.g. `https://your-project.vercel.app` (comma-separated, no trailing slash)
  - `CORS_ORIGIN_REGEX` *(optional)* — Regex for Vercel preview URLs, e.g. `^https://your-project-.*\.vercel\.app$`
  - `STORAGE_BACKEND` — `supabase` in production (`auto` in local dev)
  - `SUPABASE_URL` — Your Supabase project URL (`https://<project-ref>.supabase.co`)
  - `SUPABASE_SERVICE_ROLE_KEY` — Backend-only Supabase service role key (never expose in `frontend/`)
  - `SUPABASE_STORAGE_BUCKET` — `nuvee-product-images`
  - `RESEND_API_KEY` — Resend API key for HTTPS email delivery (Render Free blocks outbound SMTP ports 25/465/587)
  - `RESEND_FROM_EMAIL` — Verified Resend sender address (e.g. `orders@yourdomain.com` or `onboarding@resend.dev` for testing)
  - `RESEND_FROM_NAME` — `NUVEE`
  - `ADMIN_NOTIFICATION_EMAIL` — Admin email address for new-order notifications
  - `OTP_SECRET_KEY` — Strong random secret for HMAC-SHA256 OTP hashing (auto-generated in `render.yaml`)
  - `GOOGLE_SHEETS_WEBHOOK_URL` — Deployed Google Apps Script Web App URL
  - `GOOGLE_SHEETS_SHARED_SECRET` — Shared secret matching `NUVEE_WEBHOOK_SECRET` in Apps Script Properties

### Frontend — Vercel
- Import the repository in Vercel with **Root Directory** set to `frontend`.
- SPA routing is configured in [frontend/vercel.json](frontend/vercel.json) (`/(.*)` → `/index.html`).
- Required Environment Variable:
  - `VITE_API_BASE_URL` — `https://<your-render-service>.onrender.com/api/v1`

## Environment Variables
- `backend/.env` — copy from `backend/.env.example`. Never commit `.env`.
- `frontend/.env` — optional; copy from `frontend/.env.example`.

## Testing & Build
- Backend tests (from `backend/`): `pytest -v`
- Frontend build (from `frontend/`): `npm run build`
