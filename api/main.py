"""
API FastAPI del modelo (se despliega en Render / Hugging Face Spaces / Railway; el frontend de Netlify la llama).
Arranque local:  uvicorn main:app --reload      Docs interactivas: /docs
Variables de entorno: SUPABASE_URL, SUPABASE_SERVICE_KEY, ALLOWED_ORIGINS, UMBRAL (opcional), DEMO_MODE=1 (solo para la sustentación)
"""
import os
from dotenv import load_dotenv
from pathlib import Path

load_dotenv(Path(__file__).resolve().parent / ".env")
from typing import Optional


from fastapi import FastAPI, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from servicio_prediccion import ErrorEntrada, LoggerLocal, LoggerSupabase, ServicioPrediccion

app = FastAPI(title="Gio Barbers Studio · Riesgo de cancelación", version="1.0")
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("ALLOWED_ORIGINS", "https://giosbarberstudio.netlify.app").split(","),
                   allow_methods=["GET", "POST"], allow_headers=["*"])

local = LoggerLocal()
servicio = ServicioPrediccion(logger=LoggerSupabase(respaldo=local))


class ReservaIn(BaseModel):
    # Todos opcionales a propósito: la validación (y su mensaje en español) vive en el servicio.
    id_reserva: Optional[str] = None
    id_barbero: Optional[str] = None
    id_servicio: Optional[str] = None
    fecha_hora_inicio: Optional[str] = None
    fecha_creacion_reserva: Optional[str] = None
    cliente_recurrente: Optional[int] = None


@app.exception_handler(ErrorEntrada)
async def entrada_invalida(_: Request, exc: ErrorEntrada):
    return JSONResponse(status_code=422, content={"error": "entrada_invalida", "detalle": str(exc)})


@app.post("/predict")
def predict(r: ReservaIn, x_demo_caida: Optional[str] = Header(default=None)):
    forzar = os.getenv("DEMO_MODE") == "1" and x_demo_caida == "1"      # simula modelo caído en la demo
    return servicio.predecir(r.model_dump(exclude={"id_reserva"}), id_reserva=r.id_reserva, forzar_caida=forzar)


@app.get("/health")
def health():
    return {"estado": "ok", "modelo_cargado": servicio.modelo is not None, "version_modelo": servicio.version}


@app.get("/model-info")
def model_info():
    m = servicio.meta
    return {k: m.get(k) for k in ("version", "modelo", "entrenado_en", "umbral_por_defecto", "features",
                                  "esquema_entrada", "esquema_salida", "metricas_prueba", "datos")}
