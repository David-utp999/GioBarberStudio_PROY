| N.º | Criterio | Estado | Evidencia |
|---|---|---|---|
| 1 | Escala del negocio | Cumple | Promedio semanal simulado 56.3 vs 54 del panel del MVP (tolerancia declarada -25 %/+30 %). Total 2930 filas. |
| 2 | Rangos y unidades | Cumple | 0 violaciones en 6 reglas (detalle: ninguna). |
| 3 | Consistencia lógica y temporal | Cumple | 0 violaciones en 5 reglas (creación posterior al inicio: 0; estado no permitido: 0; cruce mismo barbero y hora (citas no canceladas): 0; id_reserva duplicado: 0; fechas nulas: 0). |
| 4 | Relaciones plausibles | Cumple | Tasa de cancelación por anticipación (baja/media/alta): {'baja': 0.103, 'media': 0.138, 'alta': 0.257}; nuevo vs recurrente: {0: 0.235, 1: 0.119}. |
| 5 | Señal ni nula ni perfecta | Cumple | ROC-AUC (validación cruzada, entrenamiento) = 0.693; F1 clase cancelada en prueba = 0.341. Rango aceptado: AUC 0.55-0.98, F1 < 0.98. |
| 6 | Coherencia con el Contrato de Datos | Cumple | Columnas del contrato presentes: True (faltan: ninguna); nulos: ninguno; valores de origen válidos: True. |
| 7 | Mezcla real + simulado | No cumple | Solo 0 registros reales con desenlace (mínimo 30). Capturar más desde el MVP/Supabase. |