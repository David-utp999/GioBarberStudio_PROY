// ===== RIESGO DE CANCELACIÓN (PROY): conecta el panel del administrador con el modelo de ML =====
// El modelo se ejecuta en el servidor (API FastAPI). Si la API no responde o no está configurada,
// se aplica una regla manual de respaldo (degradación controlada) y el panel sigue funcionando.

const RIESGO_API_URL = 'https://TU-SERVICIO.onrender.com';   // <- cambiar al desplegar la API
const RIESGO_TIMEOUT_MS = 4000;      // si tarda más, se usa la regla de respaldo
const RIESGO_REGLA_DIAS = 7;         // regla de respaldo: 7 o más días de anticipación -> confirmar
const cacheRiesgo = new Map();       // evita llamar al modelo varias veces por la misma cita en una sesión

// Cliente recurrente = tenía una cita COMPLETADA que empezó antes de crear esta reserva.
function esClienteRecurrente(r) {
  const creada = new Date(r.createdAt);
  return reservas.some(o =>
    o.id !== r.id && o.clienteId === r.clienteId && o.estado === 'completada' &&
    new Date(crearFechaHoraISO(o.fecha, o.inicio)) < creada) ? 1 : 0;
}

function datosParaModelo(r) {
  return {
    id_reserva: String(r.id),
    id_barbero: r.barberoId,
    id_servicio: r.servicioId,
    fecha_hora_inicio: crearFechaHoraISO(r.fecha, r.inicio),
    fecha_creacion_reserva: r.createdAt,
    cliente_recurrente: esClienteRecurrente(r)
  };
}

function riesgoDeRespaldo(r, motivo) {
  const dias = (new Date(crearFechaHoraISO(r.fecha, r.inicio)) - new Date(r.createdAt)) / 86400000;
  const alerta = dias >= RIESGO_REGLA_DIAS;
  return {
    probabilidad: null, nivel: alerta ? 'MEDIO' : 'BAJO', modo: 'regla_respaldo',
    mensaje: 'Modelo no disponible (' + motivo + '): se aplicó la regla manual. ' +
             (alerta ? 'Conviene confirmar esta cita.' : 'Sin acción adicional.')
  };
}

async function obtenerRiesgo(r) {
  const clave = r.id + '|' + r.fecha + '|' + r.inicio;
  if (cacheRiesgo.has(clave)) return cacheRiesgo.get(clave);

  let resultado;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), RIESGO_TIMEOUT_MS);
  try {
    if (!r.createdAt) throw new Error('sin fecha de creación');
    if (RIESGO_API_URL.includes('TU-SERVICIO')) throw new Error('API sin configurar');
    const res = await fetch(RIESGO_API_URL + '/predict', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(datosParaModelo(r)), signal: ctrl.signal });
    const data = await res.json();
    if (res.status === 422) resultado = { error: true, mensaje: data.detalle || 'Datos no válidos para el modelo.' };
    else if (!res.ok) throw new Error('error ' + res.status);
    else resultado = data;
  } catch (e) {
    resultado = riesgoDeRespaldo(r, e.name === 'AbortError' ? 'tardó demasiado' : e.message);
  } finally { clearTimeout(timer); }

  cacheRiesgo.set(clave, resultado);
  return resultado;
}

// Insignia corta (para la celda del horario)
function htmlInsigniaRiesgo(res) {
  if (res.error) return '<span class="riesgo riesgo-sin">Sin riesgo calculado</span>';
  const pct = res.probabilidad == null ? '' : ' ' + Math.round(res.probabilidad * 100) + '%';
  return `<span class="riesgo riesgo-${res.nivel.toLowerCase()}" title="${res.modo === 'regla_respaldo' ? 'Regla manual de respaldo' : 'Modelo v' + res.version_modelo}">Riesgo ${res.nivel.toLowerCase()}${pct}</span>`;
}

// Caja completa (para el modal de detalles)
function htmlCajaRiesgo(res) {
  if (res.error) return `<b>Riesgo de cancelación</b><p>${escapar(res.mensaje)}</p>`;
  const pct = res.probabilidad == null ? 'no disponible' : Math.round(res.probabilidad * 100) + '%';
  return `<b>Riesgo de cancelación: ${htmlInsigniaRiesgo(res)}</b>
    <p>Probabilidad estimada: <b>${pct}</b>. ${escapar(res.mensaje)}</p>
    <small>${res.modo === 'regla_respaldo' ? 'Calculado con regla manual de respaldo.' : 'Modelo versión ' + escapar(res.version_modelo) + '. Es una ayuda: la decisión final es del administrador.'}</small>`;
}

function pintarRiesgosHorario() {
  for (const el of document.querySelectorAll('[data-riesgo-id]')) {
    const r = reservas.find(x => String(x.id) === el.dataset.riesgoId);
    if (r) obtenerRiesgo(r).then(res => { el.innerHTML = htmlInsigniaRiesgo(res); });
  }
}

function pintarRiesgoModal(r) {
  const caja = document.getElementById('cajaRiesgo');
  if (caja) obtenerRiesgo(r).then(res => { caja.className = 'caja-riesgo riesgo-fondo-' + (res.error ? 'sin' : res.nivel.toLowerCase()); caja.innerHTML = htmlCajaRiesgo(res); });
}
