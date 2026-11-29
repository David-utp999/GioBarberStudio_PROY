#!/usr/bin/env python
"""
PROY · Paso 2 (2a corrección + 2b mejora) · Gio Barbers Studio
Ejecuta de inicio a fin:  python 01_pipeline_modelo.py
(En Colab: subir la carpeta y ejecutar  !pip install -r requirements.txt  y  %run 01_pipeline_modelo.py)

Reglas que cumple este script (consigna PROY):
 - random_state fijo; misma partición y mismo preprocesamiento para TODOS los modelos.
 - Preprocesamiento DENTRO de Pipeline (se ajusta solo con entrenamiento): sin fuga.
 - Los 30 primeros registros reales con desenlace NO entrenan: validan el simulador (caso por caso).
 - Selección del modelo por validación cruzada SOLO sobre entrenamiento; el test se usa UNA vez, al final.
 - Objetivo binario: cancelada (1) vs completada (0). 'ausente' y 'pendiente' se EXCLUYEN (se cuentan y reportan).
"""
import hashlib, json, shutil, warnings
from datetime import datetime
from pathlib import Path

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (average_precision_score, confusion_matrix, f1_score,
                             precision_score, recall_score, roc_auc_score)
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_val_predict, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from coherencia import verificar_coherencia
from generador_datos import SUPUESTOS, generar_simulado
from proy_common import (COSTO_FN, COSTO_FP, FEATURES, FEATURES_CAT, FEATURES_NUM, RANDOM_STATE,
                         REGLA_ANTICIPACION_DIAS, SERVICIOS, construir_features, parse_fecha)

warnings.filterwarnings("ignore")
BASE = Path(__file__).parent
DATA, MODELO, REP = BASE / "data", BASE / "modelo", BASE / "reportes"
for p in (DATA, MODELO, REP):
    p.mkdir(exist_ok=True)
N_REAL_MIN = 30
CV = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
UMBRALES = np.round(np.arange(0.02, 0.91, 0.01), 2)


# ───────────────────────── 1. DATOS ─────────────────────────
def preparar_reales(raw: pd.DataFrame) -> pd.DataFrame:
    """CSV exportado de Supabase (ya anonimizado). Ver supabase/exportar_reales.sql."""
    req = ["id_reserva", "id_barbero", "id_servicio", "fecha_hora_inicio", "fecha_creacion_reserva", "estado_reserva"]
    falta = [c for c in req if c not in raw.columns]
    if falta:
        raise ValueError(f"reales_supabase.csv no tiene las columnas: {falta}")
    d = raw.copy()
    d["id_reserva"] = "R" + d["id_reserva"].astype(str)
    d["estado_reserva"] = d["estado_reserva"].astype(str).str.strip().str.lower()
    d["id_servicio"] = d["id_servicio"].astype(str).str.strip().str.lower()
    d["id_barbero"] = d["id_barbero"].astype(str).str.strip().str.lower()
    if "monto_servicio" not in d:
        d["monto_servicio"] = d["id_servicio"].map(lambda s: SERVICIOS.get(s, (np.nan,))[0])
    if "cliente_recurrente" not in d:
        if "id_cliente" not in d:
            raise ValueError("Se necesita cliente_recurrente o id_cliente (hash) para calcularlo.")
        ini, cre = parse_fecha(d["fecha_hora_inicio"]), parse_fecha(d["fecha_creacion_reserva"])
        comp = d["estado_reserva"] == "completada"
        rec = []
        for i in d.index:   # misma definición que js/riesgo.js: completada que empezó antes de crearse esta reserva
            mismo = (d["id_cliente"] == d.at[i, "id_cliente"]) & comp & (d.index != i) & (ini < cre[i])
            rec.append(int(mismo.any()))
        d["cliente_recurrente"] = rec
    if "id_cliente" not in d:
        d["id_cliente"] = "sin_dato"
    d["origen"] = "real"
    return d[["id_reserva", "id_cliente", "id_barbero", "id_servicio", "fecha_hora_inicio",
              "fecha_creacion_reserva", "monto_servicio", "cliente_recurrente", "origen", "estado_reserva"]]


def cargar_datos():
    sim = generar_simulado(seed=RANDOM_STATE)
    ruta = DATA / "reales_supabase.csv"
    real = preparar_reales(pd.read_csv(ruta)) if ruta.exists() else sim.iloc[0:0].copy()
    if not ruta.exists():
        print(f"⚠  No existe {ruta.name}: se continúa SOLO con simulados (no cumple la condición 5 de la consigna).")
    final = pd.concat([sim, real], ignore_index=True)
    final.to_csv(DATA / "dataset_final.csv", index=False)
    return final


def particion(final: pd.DataFrame):
    final = final.copy()
    final["y"] = np.where(final["estado_reserva"] == "cancelada", 1, np.where(final["estado_reserva"] == "completada", 0, -1))
    excl = final[final["y"] == -1]["estado_reserva"].value_counts().to_dict()
    res = final[final["y"] >= 0].copy()
    res["_ini"] = parse_fecha(res["fecha_hora_inicio"])
    real = res[res["origen"] == "real"].sort_values("_ini")
    holdout = real.head(N_REAL_MIN)                       # NO entrenan
    pool = res.drop(index=holdout.index)                  # simulados + reales adicionales (>30)
    X, y = construir_features(pool), pool["y"].astype(int)
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.20, stratify=y, random_state=RANDOM_STATE)
    return Xtr, Xte, ytr, yte, holdout, excl


# ───────────────────────── 2. MODELOS ─────────────────────────
def preproceso():
    num = Pipeline([("imp", SimpleImputer(strategy="median")), ("sc", StandardScaler())])
    cat = Pipeline([("imp", SimpleImputer(strategy="most_frequent")), ("oh", OneHotEncoder(handle_unknown="ignore"))])
    return ColumnTransformer([("num", num, FEATURES_NUM), ("cat", cat, FEATURES_CAT)])


def pipe(clf):
    return Pipeline([("prep", preproceso()), ("clf", clf)])


def rf(**kw):
    base = dict(n_estimators=200, max_depth=4, min_samples_leaf=5, random_state=RANDOM_STATE, n_jobs=-1)
    base.update(kw)
    return RandomForestClassifier(**base)


def candidatos():
    cv_grid = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    grid_rf = {"clf__n_estimators": [100, 300], "clf__max_depth": [3, 5, 8], "clf__min_samples_leaf": [5, 10]}
    grid_lr = {"clf__C": [0.01, 0.1, 1, 10], "clf__penalty": ["l2"]}
    return {
        "A0_Dummy_sin_modelo": (pipe(DummyClassifier(strategy="most_frequent")), "línea base"),
        "A1_APF3_corregido_RF(200,d4,leaf5)": (pipe(rf()), "APF3 corregido (hiperparámetros de APF3)"),
        "M1_RF_class_weight": (pipe(rf(class_weight="balanced_subsample")), "(e) desbalance"),
        "M2_LogReg_balanced": (pipe(LogisticRegression(class_weight="balanced", max_iter=1000, random_state=RANDOM_STATE)),
                               "(c) algoritmo U3 interpretable"),
        "M3_RF_GridSearch": (GridSearchCV(pipe(rf(class_weight="balanced_subsample")), grid_rf,
                                          scoring="average_precision", cv=cv_grid, n_jobs=-1), "(b) hiperparámetros"),
        "M4_LogReg_GridSearch": (GridSearchCV(pipe(LogisticRegression(class_weight="balanced", max_iter=1000,
                                                                      random_state=RANDOM_STATE)),
                                              grid_lr, scoring="average_precision", cv=cv_grid, n_jobs=-1), "(b) hiperparámetros"),
    }, {"RF": grid_rf, "LogReg": grid_lr}


def costo(y, pred):
    tn, fp, fn, tp = confusion_matrix(y, pred, labels=[0, 1]).ravel()
    return fn * COSTO_FN + fp * COSTO_FP


def umbral_costo(y, proba):
    costos = [costo(y, (proba >= t).astype(int)) for t in UMBRALES]
    return float(UMBRALES[int(np.argmin(costos))]), float(min(costos))


def umbral_recall(y, proba, meta=0.70):
    """Mayor umbral (menos alertas) que alcanza recall >= meta en validación cruzada."""
    ok = [t for t in UMBRALES if recall_score(y, (proba >= t).astype(int), zero_division=0) >= meta]
    return float(max(ok)) if ok else float(UMBRALES[0])


def metricas(y, proba, umbral):
    pred = (proba >= umbral).astype(int)
    tn, fp, fn, tp = confusion_matrix(y, pred, labels=[0, 1]).ravel()
    n = len(y)
    return dict(umbral=umbral, accuracy=(tp + tn) / n,
                recall_cancelada=recall_score(y, pred, zero_division=0),
                precision_cancelada=precision_score(y, pred, zero_division=0),
                f1_cancelada=f1_score(y, pred, zero_division=0),
                pr_auc=average_precision_score(y, proba) if proba.std() > 0 else float(np.mean(y)),
                roc_auc=roc_auc_score(y, proba) if proba.std() > 0 else 0.5,
                TN=tn, FP=fp, FN=fn, TP=tp, tasa_alertas=(tp + fp) / n, costo_S=fn * COSTO_FN + fp * COSTO_FP,
                costo_por_100_reservas=100 * (fn * COSTO_FN + fp * COSTO_FP) / n)


def bootstrap_recall(y, proba, umbral, B=1000):
    rng = np.random.default_rng(RANDOM_STATE)
    y, pred = np.asarray(y), (proba >= umbral).astype(int)
    pos = np.where(y == 1)[0]
    r = [pred[rng.choice(pos, len(pos))].mean() for _ in range(B)]
    return float(np.percentile(r, 2.5)), float(np.percentile(r, 97.5))


# ───────────────────────── 3. EJECUCIÓN ─────────────────────────
def main():
    print("=" * 70, "\nPASO 2a — DATOS Y COHERENCIA\n", "=" * 70, sep="")
    final = cargar_datos()
    Xtr, Xte, ytr, yte, holdout, excl = particion(final)
    n_real = int((final["origen"] == "real").sum())
    print(f"Filas totales: {len(final)} | reales: {n_real} | simuladas: {len(final) - n_real}")
    print(f"Excluidas del objetivo binario (sin desenlace útil): {excl}")
    print(f"Holdout real (validación del simulador, NO entrena): {len(holdout)} de {N_REAL_MIN} requeridos")
    print(f"Entrenamiento: {len(Xtr)} (cancel. {ytr.mean():.1%}) | Prueba: {len(Xte)} (cancel. {yte.mean():.1%})")

    ficha0, cumple = verificar_coherencia(final)
    print("\nFicha de coherencia (previa al modelado):")
    print(ficha0[["n", "criterio", "estado"]].to_string(index=False))
    if not cumple:
        print("\n⛔ La ficha NO cumple los criterios 1-4, 6, 7: según la consigna el Paso 2b NO se califica."
              "\n   Corrige los datos (p. ej. capturar ≥30 registros reales) y vuelve a ejecutar. Se continúa solo para diagnóstico.")

    print("\n", "=" * 70, "\nPASO 2b — COMPARACIÓN (CV solo en entrenamiento)\n", "=" * 70, sep="")
    cands, espacios = candidatos()
    oof, cv_info = {}, {}
    for nombre, (est, linea) in cands.items():
        proba = cross_val_predict(est, Xtr, ytr, cv=CV, method="predict_proba", n_jobs=1)[:, 1]
        t_cost, c_cost = umbral_costo(ytr, proba)
        oof[nombre] = proba
        cv_info[nombre] = dict(linea=linea, umbral_costo=t_cost, costo_cv=c_cost,
                               umbral_recall70=umbral_recall(ytr, proba),
                               pr_auc_cv=average_precision_score(ytr, proba) if proba.std() > 0 else float(ytr.mean()),
                               roc_auc_cv=roc_auc_score(ytr, proba) if proba.std() > 0 else 0.5)
        print(f"{nombre:38s} costo CV (umbral óptimo {t_cost:.2f}) = S/ {c_cost:8.1f} | PR-AUC CV {cv_info[nombre]['pr_auc_cv']:.3f}")

    # Criterio de selección (declarado ANTES de ver el test): mayor PR-AUC en validación cruzada
    # (mide qué tan bien ordena el riesgo de la clase minoritaria). El costo en CV se reporta, pero con
    # COSTO_FP muy bajo el umbral óptimo tiende a "alertar a todos", por eso no decide por sí solo.
    elegibles = {k: v for k, v in cv_info.items() if not k.startswith("A0")}
    elegido = max(elegibles, key=lambda k: elegibles[k]["pr_auc_cv"])
    print(f"\n→ Modelo elegido por PR-AUC en CV (sin tocar el test): {elegido}")

    # Ajuste final de todos con TODO el entrenamiento
    ajustados = {}
    for nombre, (est, _) in cands.items():
        est.fit(Xtr, ytr)
        ajustados[nombre] = est.best_estimator_ if isinstance(est, GridSearchCV) else est
    mejores = {n: cands[n][0].best_params_ for n in cands if isinstance(cands[n][0], GridSearchCV)}

    # ── Prueba: se usa UNA sola vez, ahora ──
    filas = [dict(modelo="APF3 entregado (referencia, métricas del informe APF3)", umbral="0.50 (3 clases)",
                  accuracy=0.55, recall_cancelada=0.0, precision_cancelada=np.nan, f1_cancelada=np.nan,
                  pr_auc=np.nan, roc_auc=np.nan, costo_por_100_reservas=np.nan,
                  nota="Otro problema (3 clases) y 20 filas de prueba: solo referencia, no comparable estrictamente.")]
    probas_te = {}
    for nombre in cands:
        p = ajustados[nombre].predict_proba(Xte)[:, 1]
        probas_te[nombre] = p
        u_cost = cv_info[nombre]["umbral_costo"] if not nombre.startswith("A0") else 0.5
        filas.append(dict(modelo=nombre, **metricas(yte, p, 0.5), nota="umbral 0.50 (por defecto)"))
        if not nombre.startswith("A0"):
            filas.append(dict(modelo=nombre + " @umbral_recall70", **metricas(yte, p, cv_info[nombre]["umbral_recall70"]),
                              nota="(d) umbral para meta recall≥0.70, elegido en CV"))
            filas.append(dict(modelo=nombre + " @umbral_costo", **metricas(yte, p, u_cost), nota="(d) umbral de mínimo costo, elegido en CV"))
    pred_regla = (Xte["anticipacion_dias"] >= REGLA_ANTICIPACION_DIAS).astype(int).values
    filas.append(dict(modelo="B1_Regla_manual(anticipación≥7d)", umbral="regla",
                      **{k: v for k, v in metricas(yte, pred_regla.astype(float), 0.5).items() if k != "umbral"}, nota="regla de respaldo"))
    filas.append(dict(modelo="B2_Alertar_a_todos", umbral="regla",
                      **{k: v for k, v in metricas(yte, np.ones(len(yte)), 0.5).items() if k != "umbral"}, nota="cota de costo: recordar a todos"))
    tabla = pd.DataFrame(filas)
    tabla.to_csv(REP / "tabla_comparacion_APF3_PROY.csv", index=False)

    final_pipe = ajustados[elegido]
    # Umbral de operación = el que alcanza la meta de negocio (recall >= 0.70) en CV con menos alertas.
    u_final = cv_info[elegido]["umbral_recall70"]
    u_costo_final = cv_info[elegido]["umbral_costo"]
    m_final = metricas(yte, probas_te[elegido], u_final)
    ic = bootstrap_recall(yte, probas_te[elegido], u_final)
    base_corr = metricas(yte, probas_te["A1_APF3_corregido_RF(200,d4,leaf5)"], 0.5)
    print("\nTabla comparativa (conjunto de prueba, única evaluación):")
    cols = ["modelo", "umbral", "recall_cancelada", "precision_cancelada", "f1_cancelada", "pr_auc", "tasa_alertas", "costo_por_100_reservas"]
    print(tabla[cols].round(3).to_string(index=False))
    print(f"\nModelo final: {elegido} @umbral {u_final:.2f} → recall {m_final['recall_cancelada']:.3f} "
          f"(IC95% bootstrap {ic[0]:.2f}-{ic[1]:.2f}), precisión {m_final['precision_cancelada']:.3f}, "
          f"alertas {m_final['tasa_alertas']:.1%} de las reservas, costo/100 reservas S/ {m_final['costo_por_100_reservas']:.1f} "
          f"(APF3 corregido @0.5: S/ {base_corr['costo_por_100_reservas']:.1f}; "
          f"sin modelo: S/ {metricas(yte, np.zeros(len(yte)), 0.5)['costo_por_100_reservas']:.1f})")
    print(f"Meta de negocio recall ≥ 0.70: {'CUMPLIDA' if m_final['recall_cancelada'] >= 0.70 else 'NO CUMPLIDA'} en prueba "
          f"(umbral de operación = {u_final:.2f}; umbral de mínimo costo en CV = {u_costo_final:.2f}, "
          f"con S/{COSTO_FP:.0f} por alerta tiende a alertar casi todo).")

    # Sobreajuste: tren vs CV
    p_tr = final_pipe.predict_proba(Xtr)[:, 1]
    print(f"Sobreajuste ({elegido}): PR-AUC entrenamiento {average_precision_score(ytr, p_tr):.3f} vs CV {cv_info[elegido]['pr_auc_cv']:.3f}")

    # Ficha final de coherencia (criterio 5 con métricas reales del modelo)
    ficha, _ = verificar_coherencia(final, auc_modelo=cv_info[elegido]["roc_auc_cv"], f1_modelo=m_final["f1_cancelada"])
    ficha.to_csv(REP / "ficha_coherencia.csv", index=False)
    md = ["| N.º | Criterio | Estado | Evidencia |", "|---|---|---|---|"]
    md += [f"| {r.n} | {r.criterio} | {r.estado} | {r.evidencia} |" for r in ficha.itertuples()]
    (REP / "ficha_coherencia.md").write_text("\n".join(md), encoding="utf-8")
    print("\nFicha de coherencia FINAL:")
    print(ficha[["n", "criterio", "estado"]].to_string(index=False))

    # Importancia por permutación (en ENTRENAMIENTO: el test no se vuelve a tocar)
    imp = permutation_importance(final_pipe, Xtr, ytr, scoring="average_precision", n_repeats=10, random_state=RANDOM_STATE)
    imp_df = pd.DataFrame({"variable": FEATURES, "importancia": imp.importances_mean, "desv": imp.importances_std}) \
        .sort_values("importancia", ascending=False)
    imp_df.to_csv(REP / "importancia_variables.csv", index=False)
    print("\nImportancia por permutación (entrenamiento):\n", imp_df.round(4).to_string(index=False))

    # Holdout real: caso por caso (NO sirve para elegir modelo)
    if len(holdout):
        Xr = construir_features(holdout)
        pr = final_pipe.predict_proba(Xr)[:, 1]
        det = holdout[["id_reserva", "fecha_hora_inicio", "estado_reserva"]].copy()
        det["probabilidad"], det["prediccion"] = pr.round(3), np.where(pr >= u_final, "cancelada", "completada")
        det["acierto"] = det["prediccion"] == det["estado_reserva"]
        det.to_csv(REP / "validacion_real_caso_por_caso.csv", index=False)
        cm = confusion_matrix(holdout["y"], (pr >= u_final).astype(int), labels=[0, 1])
        print(f"\nValidación con {len(holdout)} reales: aciertos {int(det['acierto'].sum())}/{len(det)}; "
              f"matriz [[TN,FP],[FN,TP]] = {cm.tolist()}")
    else:
        print("\n(Sin registros reales: la validación caso por caso queda PENDIENTE.)")

    # Gráficos
    fig, ax = plt.subplots(1, 2, figsize=(10, 4))
    cm = confusion_matrix(yte, (probas_te[elegido] >= u_final).astype(int))
    ax[0].imshow(cm, cmap="Blues")
    for (i, j), v in np.ndenumerate(cm):
        ax[0].text(j, i, v, ha="center", va="center")
    ax[0].set(xticks=[0, 1], yticks=[0, 1], xticklabels=["completada", "cancelada"], yticklabels=["completada", "cancelada"],
              xlabel="Predicho", ylabel="Real", title=f"Matriz de confusión (prueba)\numbral {u_final:.2f}")
    for nombre in ["A1_APF3_corregido_RF(200,d4,leaf5)", elegido]:
        from sklearn.metrics import precision_recall_curve
        pr_, rc_, _ = precision_recall_curve(yte, probas_te[nombre])
        ax[1].plot(rc_, pr_, label=nombre[:22])
    ax[1].axvline(0.70, ls="--", c="gray")
    ax[1].set(xlabel="Recall cancelada", ylabel="Precisión", title="Curva precisión-recall (meta recall 0.70)")
    ax[1].legend(fontsize=7)
    plt.tight_layout()
    plt.savefig(REP / "matriz_y_pr.png", dpi=150)

    # ── Exportar modelo servido: versión, esquema JSON, umbral configurable ──
    tmp = MODELO / "tmp.joblib"
    joblib.dump(final_pipe, tmp)
    h = hashlib.sha256(tmp.read_bytes()).hexdigest()[:8]
    version = f"{datetime.now():%Y%m%d}-{h}"
    destino = MODELO / f"modelo_cancelacion_{version}.joblib"
    shutil.move(tmp, destino)
    shutil.copy(destino, MODELO / "modelo_actual.joblib")
    meta = dict(
        version=version, entrenado_en=datetime.now().isoformat(timespec="seconds"), modelo=elegido,
        random_state=RANDOM_STATE, umbral_por_defecto=u_final, umbral_recall70=cv_info[elegido]["umbral_recall70"], umbral_costo_minimo=u_costo_final,
        costos_supuestos=dict(costo_fn_S=COSTO_FN, costo_fp_S=COSTO_FP), mejores_hiperparametros=mejores,
        espacios_busqueda=espacios, supuestos_simulacion=SUPUESTOS,
        datos=dict(filas_totales=len(final), reales=n_real, entrenamiento=len(Xtr), prueba=len(Xte), excluidas=excl),
        metricas_prueba={k: (float(v) if not isinstance(v, str) else v) for k, v in m_final.items()},
        recall_ic95=ic, features=FEATURES,
        esquema_entrada={"id_barbero": "b1|b2|b3", "id_servicio": "clasico|fade|barba|combo|diseno",
                         "fecha_hora_inicio": "ISO-8601", "fecha_creacion_reserva": "ISO-8601", "cliente_recurrente": "0|1"},
        esquema_salida={"probabilidad": "0-1", "clase": "cancelada|completada", "nivel": "BAJO|MEDIO|ALTO",
                        "version_modelo": "str", "umbral": "float", "mensaje": "texto de negocio"})
    (MODELO / "metadata.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False, default=str), encoding="utf-8")

    # Predicción de ejemplo con el modelo recargado (exigido en el entregable de código)
    cargado = joblib.load(MODELO / "modelo_actual.joblib")
    ej = pd.DataFrame([dict(id_barbero="b2", id_servicio="fade", fecha_hora_inicio="2026-12-05 18:00",
                            fecha_creacion_reserva="2026-11-20 10:00", cliente_recurrente=0)])
    p = float(cargado.predict_proba(construir_features(ej))[0, 1])
    print(f"\nPredicción de ejemplo (modelo recargado v{version}): P(cancelación) = {p:.3f} → "
          f"{'ALERTA' if p >= u_final else 'normal'} (umbral {u_final:.2f})")
    print(f"\nArchivos: {destino.name}, metadata.json, reportes/*.csv, reportes/matriz_y_pr.png, data/dataset_final.csv")


if __name__ == "__main__":
    main()
