"""
Lógica de inferencia del MVP (independiente del framework web, por eso se puede probar sin levantar la API).
 - Valida la entrada y rechaza con mensajes claros (campos vacíos, formatos, fuera de rango).
 - Predice con el modelo exportado (Pipeline + preprocesamiento) y devuelve probabilidad, clase y mensaje de negocio.
 - Registra CADA predicción (entrada, salida, probabilidad, versión, fecha/hora, latencia, modo).
 - Degradación controlada: si el modelo no carga / falla, usa la regla manual de respaldo y lo indica.
"""
import json, os, sqlite3, time, sys
from datetime import datetime
from pathlib import Path

import joblib
import pandas as pd
import requests

BASE = Path(__file__).resolve().parent
RAIZ_PROYECTO = BASE.parent
ML_DIR = RAIZ_PROYECTO / "machine_learning"

sys.path.insert(0, str(ML_DIR))

from proy_common import (
    BARBEROS,
    HORAS_VALIDAS,
    SERVICIOS,
    construir_features,
    parse_fecha,
    regla_respaldo
)


class ErrorEntrada(ValueError):
    """Entrada inválida: la API responde 422 con este mensaje."""


# ───────────── Registro de predicciones ─────────────
class LoggerLocal:
    """SQLite local: respaldo si Supabase no responde (y para las pruebas)."""
    def __init__(self, ruta=BASE / "logs" / "log_predicciones.db"):
        Path(ruta).parent.mkdir(parents=True, exist_ok=True)
        self.ruta = str(ruta)
        with sqlite3.connect(self.ruta) as c:
            c.execute("""CREATE TABLE IF NOT EXISTS predicciones(
                id INTEGER PRIMARY KEY AUTOINCREMENT, creado_en TEXT, id_reserva TEXT, entrada TEXT, salida TEXT,
                probabilidad REAL, umbral REAL, version_modelo TEXT, modo TEXT, latencia_ms REAL)""")

    def __call__(self, r: dict):
        with sqlite3.connect(self.ruta) as c:
            c.execute("INSERT INTO predicciones(creado_en,id_reserva,entrada,salida,probabilidad,umbral,version_modelo,modo,latencia_ms)"
                      " VALUES (?,?,?,?,?,?,?,?,?)",
                      (r["creado_en"], r["id_reserva"], json.dumps(r["entrada"]), json.dumps(r["salida"], ensure_ascii=False),
                       r["probabilidad"], r["umbral"], r["version_modelo"], r["modo"], r["latencia_ms"]))

    def ultimos(self, n=5):
        with sqlite3.connect(self.ruta) as c:
            return c.execute("SELECT * FROM predicciones ORDER BY id DESC LIMIT ?", (n,)).fetchall()


class LoggerSupabase:
    """Inserta en la tabla `predicciones` de Supabase (REST). Usa la SERVICE KEY solo en el servidor, nunca en el frontend."""
    def __init__(self, url=None, key=None, respaldo=None):
        self.url = (url or os.getenv("SUPABASE_URL", "")).rstrip("/")
        self.key = key or os.getenv("SUPABASE_SERVICE_KEY", "")
        self.respaldo = respaldo

    def __call__(self, r: dict):
        try:
            if not (self.url and self.key):
                raise RuntimeError("SUPABASE_URL/SUPABASE_SERVICE_KEY no configurados")
            resp = requests.post(f"{self.url}/rest/v1/predicciones", timeout=3,
                                 headers={
                                     "apikey": self.key,
                                     "Content-Type": "application/json",
                                     "Prefer": "return=minimal"
                                 },
                                 json={"id_reserva": r["id_reserva"], "entrada": r["entrada"], "salida": r["salida"],
                                       "probabilidad": r["probabilidad"], "umbral": r["umbral"],
                                       "version_modelo": r["version_modelo"], "modo": r["modo"],
                                       "latencia_ms": r["latencia_ms"], "creado_en": r["creado_en"]})
            resp.raise_for_status()
        except Exception as e:
            print(f"[LoggerSupabase] Error al guardar: {e}")
            if self.respaldo:
                self.respaldo(r)


# ───────────── Servicio ─────────────
MENSAJES = {
    "ALTO": "Riesgo ALTO de cancelación. Confirmar la cita por WhatsApp hoy y tener un cliente en lista de espera.",
    "MEDIO": "Riesgo MEDIO. Enviar un recordatorio un día antes.",
    "BAJO": "Riesgo BAJO. No se requiere acción adicional.",
}


class ServicioPrediccion:
    def __init__(self, ruta_modelo=ML_DIR / "modelo" / "modelo_actual.joblib",
                 ruta_meta=ML_DIR / "modelo" / "metadata.json",
                 logger=None, umbral=None):
        self.logger = logger or LoggerLocal()
        self.meta = {}
        self.modelo = None
        try:
            self.meta = json.loads(Path(ruta_meta).read_text(encoding="utf-8"))
            self.modelo = joblib.load(ruta_modelo)
        except Exception as e:                       # el servicio sigue vivo en modo respaldo
            self.error_carga = str(e)
        self.version = self.meta.get("version", "sin-modelo")
        self.umbral = float(umbral if umbral is not None else os.getenv("UMBRAL", self.meta.get("umbral_por_defecto", 0.5)))

    # --- validación ---
    @staticmethod
    def validar(e: dict) -> dict:
        req = ["id_barbero", "id_servicio", "fecha_hora_inicio", "fecha_creacion_reserva", "cliente_recurrente"]
        vacios = [c for c in req if e.get(c) in (None, "", [])]
        if vacios:
            raise ErrorEntrada(f"Faltan datos obligatorios: {', '.join(vacios)}.")
        if e["id_barbero"] not in BARBEROS:
            raise ErrorEntrada(f"Barbero '{e['id_barbero']}' no válido. Use: {', '.join(BARBEROS)}.")
        if e["id_servicio"] not in SERVICIOS:
            raise ErrorEntrada(f"Servicio '{e['id_servicio']}' no válido. Use: {', '.join(SERVICIOS)}.")
        if str(e["cliente_recurrente"]) not in ("0", "1", "True", "False", "true", "false"):
            raise ErrorEntrada("cliente_recurrente debe ser 0 o 1.")
        ini, cre = parse_fecha([e["fecha_hora_inicio"]])[0], parse_fecha([e["fecha_creacion_reserva"]])[0]
        if pd.isna(ini) or pd.isna(cre):
            raise ErrorEntrada("Formato de fecha no válido. Use AAAA-MM-DD HH:MM (ISO 8601).")
        if cre > ini:
            raise ErrorEntrada("La fecha de creación no puede ser posterior a la cita.")
        if ini.hour not in HORAS_VALIDAS:
            raise ErrorEntrada(f"Hora {ini.hour}:00 fuera del horario de atención (12 a 20 h, sin 14:00).")
        antic = (ini - cre).total_seconds() / 86400
        if antic > 30:
            raise ErrorEntrada(f"Anticipación de {antic:.0f} días fuera del rango del modelo (0 a 30 días). Revise las fechas.")
        return {**e, "cliente_recurrente": int(str(e["cliente_recurrente"]).lower() in ("1", "true"))}

    # --- predicción ---
    def predecir(self, entrada: dict, id_reserva=None, forzar_caida=False) -> dict:
        t0 = time.perf_counter()
        e = self.validar(dict(entrada))                   # lanza ErrorEntrada si es inválida
        feats = construir_features(pd.DataFrame([e]))
        modo, proba = "modelo", None
        try:
            if forzar_caida or self.modelo is None:
                raise RuntimeError("modelo no disponible")
            proba = float(self.modelo.predict_proba(feats)[0, 1])
            if not (0.0 <= proba <= 1.0) or proba != proba:
                raise RuntimeError("probabilidad fuera de rango")
        except Exception:
            modo = "regla_respaldo"

        if modo == "modelo":
            nivel = "ALTO" if proba >= max(2 * self.umbral, 0.40) else ("MEDIO" if proba >= self.umbral else "BAJO")
            clase = "cancelada" if proba >= self.umbral else "completada"
            mensaje = MENSAJES[nivel]
        else:
            r = regla_respaldo(float(feats.loc[feats.index[0], "anticipacion_dias"]))
            nivel, clase = ("MEDIO" if r["alerta"] else "BAJO"), ("cancelada" if r["alerta"] else "completada")
            mensaje = ("Modelo no disponible: se aplicó la regla manual (reservas con 7 o más días de anticipación se confirman). "
                       + ("Confirmar esta cita." if r["alerta"] else "Sin acción adicional."))
        salida = {"probabilidad": None if proba is None else round(proba, 4), "clase": clase, "nivel": nivel,
                  "umbral": self.umbral, "version_modelo": self.version, "modo": modo, "mensaje": mensaje}
        lat = (time.perf_counter() - t0) * 1000
        self.logger({"creado_en": datetime.now().isoformat(timespec="seconds"), "id_reserva": id_reserva, "entrada": e,
                     "salida": salida, "probabilidad": salida["probabilidad"], "umbral": self.umbral,
                     "version_modelo": self.version, "modo": modo, "latencia_ms": round(lat, 2)})
        return {**salida, "latencia_ms": round(lat, 2)}