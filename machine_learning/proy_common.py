"""
Constantes y funciones compartidas entre el entrenamiento (01_pipeline_modelo.py)
y el servicio de inferencia (servicio_prediccion.py / main.py).
Tener UNA sola función de features evita desajustes entre lo entrenado y lo servido.
"""
import pandas as pd

RANDOM_STATE = 42

BARBEROS = ["b1", "b2", "b3"]
# servicio: (precio de lista en S/, duración en min) -> tomado de APF2
SERVICIOS = {
    "clasico": (25, 30),
    "fade": (35, 45),
    "barba": (20, 30),
    "combo": (45, 60),
    "diseno": (30, 45),
}
HORAS_VALIDAS = [12, 13, 15, 16, 17, 18, 19, 20]   # no hay citas a las 14:00
DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"]   # la web atiende lunes a domingo
ESTADOS = ["completada", "cancelada", "ausente", "pendiente", "por_revisar"]

FEATURES_NUM = ["anticipacion_dias", "hora_inicio"]
FEATURES_CAT = ["id_barbero", "id_servicio", "dia_semana", "cliente_recurrente"]
FEATURES = FEATURES_NUM + FEATURES_CAT

# --- Supuestos de costo (DEBEN validarse con el dueño de la barbería) ---
# Pérdida por cita cancelada no detectada: punto medio del rango S/ 20–45 de APF3.
COSTO_FN = 32.5
# Costo de una alerta innecesaria (un recordatorio por WhatsApp: ~1-2 min de personal).
COSTO_FP = 2.0
# Regla manual de respaldo (también sirve como línea base alterna y como degradación controlada)
REGLA_ANTICIPACION_DIAS = 7.0


def parse_fecha(serie) -> pd.Series:
    """Convierte a datetime naive en hora de Lima. Acepta ISO con o sin zona (Supabase devuelve UTC)."""
    s = pd.Series(serie)
    txt = s.astype(str)
    if txt.str.contains(r"(?:Z|[+-]\d{2}:?\d{2})$", regex=True).any():
        return (pd.to_datetime(s, utc=True, errors="coerce")
                  .dt.tz_convert("America/Lima").dt.tz_localize(None))
    return pd.to_datetime(s, errors="coerce")


def construir_features(df: pd.DataFrame) -> pd.DataFrame:
    """Features derivadas SIN estado ajustado (no hay fuga: solo transforma cada fila)."""
    ini = parse_fecha(df["fecha_hora_inicio"])
    cre = parse_fecha(df["fecha_creacion_reserva"])
    out = pd.DataFrame(index=df.index)
    out["anticipacion_dias"] = (ini - cre).dt.total_seconds() / 86400
    out["hora_inicio"] = ini.dt.hour
    out["dia_semana"] = ini.dt.dayofweek.map(lambda d: DIAS[int(d)] if d == d else "domingo")
    out["id_barbero"] = df["id_barbero"].astype(str)
    out["id_servicio"] = df["id_servicio"].astype(str)
    out["cliente_recurrente"] = df["cliente_recurrente"].astype(int).astype(str)
    return out[FEATURES]


def regla_respaldo(anticipacion_dias: float) -> dict:
    """Regla manual cuando el modelo no responde: reservas hechas con mucha anticipación -> confirmar."""
    alerta = anticipacion_dias >= REGLA_ANTICIPACION_DIAS
    return {"alerta": bool(alerta), "nivel": "REVISAR" if alerta else "NORMAL"}
