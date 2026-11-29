"""Ficha de coherencia (los 7 criterios de la sección 4.2 de APF3) ejecutada EN CÓDIGO."""
import numpy as np
import pandas as pd
from scipy import stats
from proy_common import (BARBEROS, SERVICIOS, HORAS_VALIDAS, ESTADOS, parse_fecha, construir_features)

COLUMNAS_CONTRATO = ["id_reserva", "id_cliente", "id_barbero", "id_servicio", "fecha_hora_inicio",
                     "fecha_creacion_reserva", "monto_servicio", "cliente_recurrente", "origen", "estado_reserva"]
ESCALA_SEMANAL_MVP = 54   # citas/semana del panel del MVP (APF1/APF2)


def verificar_coherencia(df: pd.DataFrame, auc_modelo=None, f1_modelo=None, ahora=None):
    """Devuelve (ficha: DataFrame, cumple_prev: bool). cumple_prev = criterios 1,2,3,4,6,7 (requisito del Paso 2b)."""
    ahora = ahora or pd.Timestamp.now()
    d = df.copy()
    ini, cre = parse_fecha(d["fecha_hora_inicio"]), parse_fecha(d["fecha_creacion_reserva"])
    d["_ini"], d["_cre"] = ini, cre
    d["_antic"] = (ini - cre).dt.total_seconds() / 86400
    d["estado_reserva"] = d["estado_reserva"].astype(str).str.lower()
    filas = []

    def add(n, criterio, estado, evidencia):
        filas.append({"n": n, "criterio": criterio, "estado": estado, "evidencia": evidencia})

    # 1. Escala del negocio
    sim = d[d["origen"] == "simulado"]
    if len(sim):
        sem = sim.groupby(sim["_ini"].dt.to_period("W")).size()
        sem = sem.iloc[1:-1] if len(sem) > 4 else sem    # se descartan semanas incompletas
        prom = float(sem.mean())
        ok = 0.75 * ESCALA_SEMANAL_MVP <= prom <= 1.30 * ESCALA_SEMANAL_MVP
        add(1, "Escala del negocio", "Cumple" if ok else "No cumple",
            f"Promedio semanal simulado {prom:.1f} vs {ESCALA_SEMANAL_MVP} del panel del MVP "
            f"(tolerancia declarada -25 %/+30 %). Total {len(d)} filas.")
    else:
        add(1, "Escala del negocio", "Pendiente", "Sin filas simuladas para comparar escala.")

    # 2. Rangos y unidades
    reglas = {
        "precio fuera de S/20-45": (d["monto_servicio"].notna() & ~d["monto_servicio"].between(20, 45)),
        "hora no habilitada (fuera de 12-20 o 14:00)": ~d["_ini"].dt.hour.isin(HORAS_VALIDAS),
        "anticipación fuera de 0-30 días": ~d["_antic"].between(0, 30),
        "reserva creada en el futuro": d["_cre"] > ahora,
        "servicio fuera del catálogo": ~d["id_servicio"].isin(SERVICIOS),
        "barbero fuera del catálogo": ~d["id_barbero"].isin(BARBEROS),
    }
    viol = {k: int(v.sum()) for k, v in reglas.items()}
    tot = sum(viol.values())
    detalle = "; ".join(f"{k}: {v}" for k, v in viol.items() if v) or "ninguna"
    add(2, "Rangos y unidades", "Cumple" if tot == 0 else "No cumple",
        f"{tot} violaciones en {len(reglas)} reglas (detalle: {detalle}).")

    # 3. Consistencia lógica y temporal
    activos = d[d["estado_reserva"] != "cancelada"]
    cruces = int(activos.duplicated(["id_barbero", "_ini"]).sum())
    c3 = {
        "creación posterior al inicio": int((d["_cre"] > d["_ini"]).sum()),
        "estado no permitido": int((~d["estado_reserva"].isin(ESTADOS)).sum()),
        "cruce mismo barbero y hora (citas no canceladas)": cruces,
        "id_reserva duplicado": int(d["id_reserva"].duplicated().sum()),
        "fechas nulas": int(d[["_ini", "_cre"]].isna().any(axis=1).sum()),
    }
    t3 = sum(c3.values())
    add(3, "Consistencia lógica y temporal", "Cumple" if t3 == 0 else "No cumple",
        f"{t3} violaciones en {len(c3)} reglas (" + "; ".join(f"{k}: {v}" for k, v in c3.items()) + ").")

    # 4. Relaciones plausibles (sobre reservas con desenlace: completada/cancelada)
    r = d[d["estado_reserva"].isin(["completada", "cancelada"])].copy()
    r["y"] = (r["estado_reserva"] == "cancelada").astype(int)
    try:
        r["terc"] = pd.qcut(r["_antic"], 3, labels=["baja", "media", "alta"], duplicates="drop")
        tasas = r.groupby("terc", observed=True)["y"].mean()
        mono = bool(tasas.is_monotonic_increasing and len(tasas) >= 2)
    except ValueError:
        tasas, mono = pd.Series(dtype=float), False
    rec = r.groupby(r["cliente_recurrente"].astype(int))["y"].mean()
    rel2 = bool(len(rec) == 2 and rec.loc[0] > rec.loc[1])
    add(4, "Relaciones plausibles", "Cumple" if (mono and rel2) else "No cumple",
        f"Tasa de cancelación por anticipación (baja/media/alta): {tasas.round(3).to_dict()}; "
        f"nuevo vs recurrente: {rec.round(3).to_dict()}.")

    # 5. Señal ni nula ni perfecta
    if auc_modelo is None:
        add(5, "Señal ni nula ni perfecta", "Pendiente", "Se completa tras el modelado (AUC en CV y F1 en prueba).")
    else:
        ok = 0.55 <= auc_modelo <= 0.98 and (f1_modelo is None or f1_modelo < 0.98)
        add(5, "Señal ni nula ni perfecta", "Cumple" if ok else "No cumple",
            f"ROC-AUC (validación cruzada, entrenamiento) = {auc_modelo:.3f}; "
            f"F1 clase cancelada en prueba = {f1_modelo:.3f}. Rango aceptado: AUC 0.55-0.98, F1 < 0.98.")

    # 6. Coherencia con el Contrato de Datos
    faltan = [c for c in COLUMNAS_CONTRATO if c not in d.columns]
    nulos = {c: int(d[c].isna().sum()) for c in COLUMNAS_CONTRATO if c in d.columns and d[c].isna().any()}
    orig_ok = set(d["origen"].unique()) <= {"real", "simulado"}
    ok6 = not faltan and not nulos and orig_ok
    add(6, "Coherencia con el Contrato de Datos", "Cumple" if ok6 else "No cumple",
        f"Columnas del contrato presentes: {not faltan} (faltan: {faltan or 'ninguna'}); nulos: {nulos or 'ninguno'}; "
        f"valores de origen válidos: {orig_ok}.")

    # 7. Mezcla real + simulado
    rr = r[r["origen"] == "real"]
    ss = r[r["origen"] == "simulado"]
    if len(rr) < 30:
        add(7, "Mezcla real + simulado", "No cumple",
            f"Solo {len(rr)} registros reales con desenlace (mínimo 30). Capturar más desde el MVP/Supabase.")
    else:
        dif_tasa = abs(rr["y"].mean() - ss["y"].mean())
        ks = stats.ks_2samp(rr["_antic"], ss["_antic"])
        dif_rel = abs(rr["_antic"].mean() - ss["_antic"].mean()) / max(ss["_antic"].mean(), 1e-9)
        ok7 = dif_tasa <= 0.10 and dif_rel <= 0.50
        add(7, "Mezcla real + simulado", "Cumple" if ok7 else "No cumple",
            f"Reales n={len(rr)} vs simulados n={len(ss)}. Tasa de cancelación {rr['y'].mean():.3f} vs {ss['y'].mean():.3f} "
            f"(dif {dif_tasa:.3f}, umbral 0.10); anticipación media {rr['_antic'].mean():.2f} vs {ss['_antic'].mean():.2f} días "
            f"(dif relativa {dif_rel:.2f}, umbral 0.50); KS p={ks.pvalue:.3f} (informativo).")

    ficha = pd.DataFrame(filas)
    cumple_prev = bool(ficha[ficha["n"].isin([1, 2, 3, 4, 6, 7])]["estado"].eq("Cumple").all())
    return ficha, cumple_prev
