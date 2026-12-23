import pathlib
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from app.core.config import get_settings
from app.core.database import check_database_connection
from app.routers.auth import router as auth_router
from app.routers.products import router as products_router
from app.routers.admin_products import router as admin_products_router
from app.routers.admin_variants import router as admin_variants_router
from app.routers.account import router as account_router
from app.routers.admin_operations import router as admin_operations_router

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version='0.1.0',
    description='NUVEE Footwear E-Commerce & Atelier Administration API',
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=settings.cors_origin_regex.strip() or None,
    allow_credentials=True,
    allow_methods=['*'],
    allow_headers=['*'],
)

upload_path = pathlib.Path(settings.upload_dir)
upload_path.mkdir(parents=True, exist_ok=True)
app.mount('/uploads', StaticFiles(directory=str(upload_path)), name='uploads')

app.include_router(auth_router)
app.include_router(products_router)
app.include_router(admin_products_router)
app.include_router(admin_variants_router)
app.include_router(account_router)
app.include_router(admin_operations_router)


@app.get('/health', tags=['Health'])
@app.get('/api/v1/health', tags=['Health'])
def health_check():
    db_ok = check_database_connection()
    payload = {
        'status': 'ok' if db_ok else 'degraded',
        'service': settings.app_name,
        'database': 'connected' if db_ok else 'unreachable',
    }
    return JSONResponse(status_code=200 if db_ok else 503, content=payload)
