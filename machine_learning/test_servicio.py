"""Casos Pasó / No pasó del servicio de inferencia. Ejecutar:  python test_servicio.py"""
import os, tempfile, unittest
from servicio_prediccion import ErrorEntrada, LoggerLocal, ServicioPrediccion

OK = dict(id_barbero="b1", id_servicio="clasico", fecha_hora_inicio="2026-12-04 17:00",
          fecha_creacion_reserva="2026-11-28 10:00", cliente_recurrente=0)


class T(unittest.TestCase):
    def setUp(self):
        self.log = LoggerLocal(os.path.join(tempfile.mkdtemp(), "t.db"))
        self.s = ServicioPrediccion(logger=self.log)

    def test_01_valido_devuelve_probabilidad_y_mensaje(self):
        r = self.s.predecir(OK, id_reserva="T1")
        self.assertEqual(r["modo"], "modelo"); self.assertTrue(0 <= r["probabilidad"] <= 1)
        self.assertIn(r["nivel"], ("BAJO", "MEDIO", "ALTO")); self.assertTrue(r["mensaje"])

    def test_02_cada_prediccion_queda_registrada(self):
        self.s.predecir(OK, id_reserva="T2")
        fila = self.log.ultimos(1)[0]
        self.assertEqual(fila[2], "T2"); self.assertEqual(fila[7], self.s.version); self.assertTrue(fila[1])

    def test_03_campo_vacio_rechazado(self):
        with self.assertRaisesRegex(ErrorEntrada, "Faltan datos"):
            self.s.predecir({**OK, "id_barbero": ""})

    def test_04_barbero_invalido_rechazado(self):
        with self.assertRaisesRegex(ErrorEntrada, "Barbero"):
            self.s.predecir({**OK, "id_barbero": "b9"})

    def test_05_formato_de_fecha_incorrecto(self):
        with self.assertRaisesRegex(ErrorEntrada, "Formato de fecha"):
            self.s.predecir({**OK, "fecha_hora_inicio": "mañana por la tarde"})

    def test_06_creacion_posterior_a_la_cita(self):
        with self.assertRaisesRegex(ErrorEntrada, "posterior"):
            self.s.predecir({**OK, "fecha_creacion_reserva": "2026-12-10 10:00"})

    def test_07_hora_no_habilitada_14h(self):
        with self.assertRaisesRegex(ErrorEntrada, "horario"):
            self.s.predecir({**OK, "fecha_hora_inicio": "2026-12-04 14:00"})

    def test_08_anticipacion_fuera_de_rango(self):
        with self.assertRaisesRegex(ErrorEntrada, "fuera del rango"):
            self.s.predecir({**OK, "fecha_creacion_reserva": "2026-09-01 10:00"})

    def test_09_modelo_caido_usa_regla_de_respaldo(self):
        r = self.s.predecir(OK, forzar_caida=True)
        self.assertEqual(r["modo"], "regla_respaldo"); self.assertIsNone(r["probabilidad"])
        self.assertIn("Modelo no disponible", r["mensaje"])

    def test_10_sin_archivo_de_modelo_el_servicio_sigue_vivo(self):
        s = ServicioPrediccion(ruta_modelo="no_existe.joblib", logger=self.log)
        self.assertEqual(s.predecir(OK)["modo"], "regla_respaldo")


if __name__ == "__main__":
    unittest.main(verbosity=2)
