# NUVEE FastAPI Backend

## 1. Create Virtual Environment & Install Dependencies
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## 2. Configure PostgreSQL & Environment
1. Copy `.env.example` to `.env` and set your PostgreSQL `DATABASE_URL` and a strong `JWT_SECRET_KEY`:
   ```env
   DATABASE_URL=postgresql+psycopg://postgres:<your-password>@localhost:5432/nuvee
   ```
2. Ensure the `nuvee` database exists in PostgreSQL (`CREATE DATABASE nuvee;`).

## 3. Run Database Migrations
```powershell
alembic upgrade head
```

## 4. Create Initial Admin Account
```powershell
python -m app.cli.create_admin
```
*(Prompts for name, email, and masked password; or reads `NUVEE_ADMIN_NAME`, `NUVEE_ADMIN_EMAIL`, `NUVEE_ADMIN_PASSWORD` from environment. Public registration only creates `customer` accounts.)*

## 5. Run Backend Tests
```powershell
pytest -v
```

## 6. Start Backend & Frontend
Backend (from `backend/`):
```powershell
uvicorn app.main:app --reload --port 8000
```
Frontend (from `frontend/`):
```powershell
cd ../frontend
npm run dev -- --port 5173
```
Health check: `GET http://localhost:8000/api/v1/health`
