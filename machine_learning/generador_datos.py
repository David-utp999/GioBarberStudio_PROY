"""
Generador de datos SIMULADOS para Gio Barbers Studio (script entregable y reproducible).

Los supuestos de negocio (no son hallazgos empíricos) están declarados en SUPUESTOS y
deben citarse en el informe. Calibración de escala: ~54 citas/semana del panel del MVP.
Las relaciones (más anticipación -> más cancelación; cliente recurrente -> menos) son
SUPUESTOS a validar con datos reales.
"""
import hashlib
import numpy as np
import pandas as pd
from proy_common import BARBEROS, SERVICIOS, HORAS_VALIDAS, RANDOM_STATE

SUPUESTOS = {
    "ventana": "12 meses, lunes a domingo (igual que la web)",
    "volumen": "Poisson(8)/día (x1.25 sábados, x0.75 domingos) -> ~56 citas/semana (ancla: 54 del panel del MVP)",
    "slots": "3 barberos x 8 horas; sin dos citas del mismo barbero a la misma hora",
    "mezcla_servicios": "clasico 22%, fade 22%, barba 20%, combo 17%, diseno 19%",
    "cliente_recurrente": "60% (supuesto por validar)",
    "anticipacion": "gamma(1.2, 2.5) días, recortada a [0.05, 30] (media ~3 días)",
    "cancelacion": "logística: +0.18/día de anticipación (tope 14), -1.0 si recurrente, +0.30 si hora>=19",
    "tasa_cancelacion_objetivo": 0.16,
    "ausentes": "4% de las citas no canceladas (no son cancelaciones; se excluyen del objetivo)",
}


def _sigmoid(z):
    return 1.0 / (1.0 + np.exp(-z))


def generar_simulado(seed: int = RANDOM_STATE, inicio="2025-11-01", fin="2026-10-31",
                     tasa_cancel=0.16, tasa_ausente=0.04) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    pesos_hora = {12: .8, 13: .9, 15: 1.0, 16: 1.2, 17: 1.4, 18: 1.5, 19: 1.4, 20: 1.1}
    nombres = list(SERVICIOS)
    p_serv = np.array([.22, .22, .20, .17, .19])
    slots = [(b, h) for b in BARBEROS for h in HORAS_VALIDAS]

    filas, clientes = [], []
    for dia in pd.date_range(inicio, fin, freq="D"):
        sab = dia.dayofweek == 5
        factor = 1.25 if sab else (0.75 if dia.dayofweek == 6 else 1.0)    # sábado más demanda, domingo menos
        n = min(int(rng.poisson(8 * factor)), len(slots))
        w = np.array([pesos_hora[h] * (1.2 if sab else 1.0) for _, h in slots])
        idx = rng.choice(len(slots), size=n, replace=False, p=w / w.sum())
        for i in idx:
            barbero, hora = slots[i]
            servicio = nombres[rng.choice(len(nombres), p=p_serv)]
            recurrente = int(len(clientes) > 0 and rng.random() < 0.60)
            if recurrente:
                id_cli = clientes[rng.integers(len(clientes))]
            else:
                tel = f"9{rng.integers(10_000_000, 99_999_999)}"
                id_cli = hashlib.sha256(("gio-salt-" + tel).encode()).hexdigest()[:12]
                clientes.append(id_cli)
            antic = float(np.clip(rng.gamma(1.2, 2.5), 0.05, 30))
            inicio_cita = dia + pd.Timedelta(hours=hora)
            filas.append(dict(
                id_cliente=id_cli, id_barbero=barbero, id_servicio=servicio,
                fecha_hora_inicio=inicio_cita,
                fecha_creacion_reserva=inicio_cita - pd.Timedelta(days=antic),
                monto_servicio=SERVICIOS[servicio][0], cliente_recurrente=recurrente,
                _antic=antic, _hora=hora))
    df = pd.DataFrame(filas)

    # calibrar el intercepto para alcanzar la tasa objetivo (bisección)
    base = 0.18 * df["_antic"].clip(upper=14) - 1.0 * df["cliente_recurrente"] + 0.30 * (df["_hora"] >= 19)
    lo, hi = -10.0, 5.0
    for _ in range(60):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if _sigmoid(base + mid).mean() < tasa_cancel else (lo, mid)
    p = _sigmoid(base + (lo + hi) / 2)

    u = rng.random(len(df))
    estado = np.where(u < p, "cancelada",
                      np.where(rng.random(len(df)) < tasa_ausente / (1 - tasa_cancel), "ausente", "completada"))
    df["estado_reserva"] = estado
    df["origen"] = "simulado"
    df = df.sort_values("fecha_creacion_reserva").reset_index(drop=True)
    df["id_reserva"] = [f"S{i + 1:05d}" for i in range(len(df))]
    cols = ["id_reserva", "id_cliente", "id_barbero", "id_servicio", "fecha_hora_inicio",
            "fecha_creacion_reserva", "monto_servicio", "cliente_recurrente", "origen", "estado_reserva"]
    return df[cols]


if __name__ == "__main__":
    d = generar_simulado()
    print(d.shape, d.estado_reserva.value_counts(normalize=True).round(3).to_dict())
