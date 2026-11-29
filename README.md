# PROY_TD_Grupo8_codigo
```
pip install -r requirements.txt
python 01_pipeline_modelo.py      # entrena, compara, exporta modelo y reportes (random_state=42)
python test_servicio.py           # casos Pasó/No pasó
uvicorn main:app --reload         # API local en http://127.0.0.1:8000/docs
```
Antes de la ejecución final: copiar a `data/reales_supabase.csv` el CSV de `supabase/exportar_reales.sql` (≥30 reales con desenlace).
Las cifras del informe deben salir de TU ejecución (`reportes/` y `modelo/metadata.json`), no de ejecuciones de ejemplo.
