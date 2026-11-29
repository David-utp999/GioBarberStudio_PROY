// ===== PANTALLA DEL BARBERO: menú, modo pantalla de turnos y modo horario =====

// Mensajes positivos: cada día se muestra uno distinto
const MENSAJES_POSITIVOS = [
  'Cada corte es una oportunidad de hacer que alguien se sienta increíble.',
  'Tu talento hace que la gente salga con más confianza. ¡Vamos con todo!',
  'Hoy es un gran día para dejar a alguien con una sonrisa nueva.',
  'La constancia y el detalle son tu mejor firma. ¡Disfruta tu jornada!',
  'Un buen corte cambia el ánimo de un día entero. Tú lo haces posible.',
  'Atiende con calma, con precisión y con buena energía. Lo demás viene solo.',
  'Cada cliente que se va conforme es la mejor publicidad. ¡Éxitos hoy!',
  'Tu trabajo se nota en cada detalle. Gracias por dar siempre lo mejor.',
  'Lo bueno se hace con pasión. ¡Que sea un día excelente!',
  'Cuidar la imagen de los demás es un arte, y tú lo dominas.',
  'Un paso a la vez, un corte a la vez. ¡Tú puedes con todo!',
  'Hoy vas a dejar a más de uno mirándose al espejo con una sonrisa.'
];

let modoFechaBarbero = 'hoy';   // 'hoy', 'manana' u 'otro' (calendario)

function mensajeDelDia() {
  const numero = Number(fechaHoy().replace(/-/g, ''));   // ej. 20261108
  return MENSAJES_POSITIVOS[numero % MENSAJES_POSITIVOS.length];
}

// Citas pendientes de un día para un barbero, ordenadas por hora
function pendientesDelDia(fecha, barberoId) {
  return reservasDelDia(fecha, barberoId).filter(r => r.estado === 'pendiente');
}

// Nombre y primer apellido (para la pantalla grande que ve el cliente)
function nombreCorto(nombre) {
  return nombre.trim().split(/\s+/).slice(0, 2).join(' ');
}

// ---------- Menú ----------
function mostrarMenuBarbero() {
  const barbero = buscarBarbero(sesion.barberoId);
  document.getElementById('fotoBarbero').innerHTML = htmlFoto(barbero.foto, 'foto-grande foto-persona');
  document.getElementById('saludoBarbero').textContent = 'Hola, ' + barbero.nombre;
  document.getElementById('mensajePositivo').textContent = mensajeDelDia();
}

function volverAlMenu() {
  mostrarPantalla('barbero-menu');
  mostrarMenuBarbero();
}

// ---------- Modo horario ----------
function abrirModoHorario() {
  modoFechaBarbero = 'hoy';
  document.getElementById('fechaBarbero').value = fechaHoy();
  mostrarPantalla('barbero-horario');
  dibujarHorario();
}

function dibujarHorario() {
  const fecha = document.getElementById('fechaBarbero').value;
  const esHoy = fecha === fechaHoy();
  const esHistorial = fecha < fechaHoy();
  const citasDia = reservasDelDia(fecha, sesion.barberoId);
  const pendientes = citasDia.filter(r => r.estado === 'pendiente');
  const listaVisible = esHistorial ? citasDia : pendientes;

  document.getElementById('botonesDiaBarbero').innerHTML = htmlBotonesDia(modoFechaBarbero, 'data-dia-barbero');
  document.getElementById('fechaBarbero').classList.toggle('oculto', modoFechaBarbero !== 'otro');
  document.getElementById('restantes').textContent = esHistorial
    ? `${listaVisible.length} cita${listaVisible.length === 1 ? '' : 's'} en el historial`
    : `${pendientes.length} cita${pendientes.length === 1 ? '' : 's'}`;

  let html = '';
  if (esHoy) {
    html += '<div class="separador dorado"><span>En turno</span></div>' + htmlEnTurno(pendientes[0]);
    html += '<div class="separador"><span>Siguientes</span></div>';
    const siguientes = pendientes.slice(1);
    html += siguientes.length ? siguientes.map(r => htmlFilaCita(r, false)).join('') : '<p class="vacio">No hay más citas por ahora.</p>';
  } else {
    html += `<div class="separador"><span>${esHistorial ? 'Historial de citas' : 'Citas del ' + formatearFecha(fecha)}</span></div>`;
    html += listaVisible.length
      ? listaVisible.map(r => htmlFilaCita(r, esHistorial)).join('')
      : `<p class="vacio">${esHistorial ? 'No hay citas registradas este día.' : 'Sin citas este día.'}</p>`;
  }
  document.getElementById('horarioBarbero').innerHTML = html;
}

// Tarjeta grande del corte que toca ahora
function htmlEnTurno(r) {
  if (!r) {
    const huboCitas = reservasDelDia(fechaHoy(), sesion.barberoId).some(x => x.estado !== 'cancelada');
    return `
      <div class="turno-card turno-vacio">
        <b>${huboCitas ? '¡Todo al día!' : 'Sin citas hoy'}</b>
        <p>${huboCitas ? 'Completaste todos los cortes de hoy. ¡Buen trabajo!' : 'Cuando haya una reserva para hoy, aparecerá aquí.'}</p>
      </div>`;
  }
  const servicio = buscarServicio(r.servicioId);
  return `
    <div class="turno-card">
      <div class="turno-card-cabecera">
        <div>
          <div class="turno-hora">${formatearHora(r.inicio)} – ${formatearHora(r.inicio + minutosDe(r))}</div>
          <p class="turno-nombre">${escapar(r.nombre)}</p>
          <p class="turno-servicio">${servicio.nombre}</p>
        </div>
        <div class="turno-codigo"><small>Código</small><strong>${codigoReserva(r)}</strong></div>
      </div>
      ${r.nota ? `<p class="turno-instruccion"><b>Instrucción:</b> ${escapar(r.nota)}</p>` : ''}
      <div class="turno-botones">
        <button class="btn-turno-completar" data-completar="${r.id}">Completar corte</button>
        <button class="btn-secundario" data-detalles="${r.id}">Detalles</button>
      </div>
    </div>`;
}

// Fila de una cita que sigue (solo se atiende después de la que está en turno)
function nombreEstadoCita(estado) {
  return ({ pendiente: 'Pendiente', por_revisar: 'Por revisar', completada: 'Completada', ausente: 'No se presentó', cancelada: 'Cancelada' })[estado] || estado;
}

function htmlFilaCita(r, esHistorial = false) {
  const servicio = buscarServicio(r.servicioId);
  const selector = esHistorial ? `
    <div class="acciones-historial">
      <label class="sr-only" for="estado-${r.id}">Cambiar estado</label>
      <select id="estado-${r.id}" data-estado-reserva="${r.id}">
        ${['por_revisar','completada','ausente','cancelada','pendiente'].map(e => `<option value="${e}" ${r.estado === e ? 'selected' : ''}>${nombreEstadoCita(e)}</option>`).join('')}
      </select>
      <button class="btn-detalles" data-guardar-estado="${r.id}">Guardar</button>
    </div>` : `<div class="acciones"><button class="btn-detalles" data-detalles="${r.id}">Detalles</button></div>`;
  return `
    <div class="cita siguiente">
      <div class="hora-caja">${formatearHora(r.inicio)}<small>hasta ${formatearHora(r.inicio + minutosDe(r))}</small></div>
      <div>
        <b>${escapar(r.nombre)}</b><br>
        <small>${servicio.nombre}${r.nota ? ' · con instrucción' : ''}</small><br>
        <small class="estado-cita estado-${r.estado}">${nombreEstadoCita(r.estado)}</small>
      </div>
      <div class="codigo-chico">${codigoReserva(r)}</div>
      ${selector}
    </div>`;
}

function elegirDiaBarbero(id) {
  modoFechaBarbero = id;
  const input = document.getElementById('fechaBarbero');
  if (id === 'hoy') input.value = fechaHoy();
  if (id === 'manana') input.value = sumarDias(fechaHoy(), 1);
  dibujarHorario();
}

// Al completar, el siguiente cliente pasa solo a "En turno" (y a la pantalla de turnos)

async function completarCita(id) {
  try {
    const resultado = await cambiarEstado(id, 'completada');

    if (resultado.error) {
      mostrarMensaje('mensajeBarbero', resultado.error, 'error');
      return;
    }

    if (!document.getElementById('barbero-horario').classList.contains('oculto')) {
      dibujarHorario();
    }

    dibujarTurnoGrande();

    mostrarMensaje(
      'mensajeBarbero',
      'La cita se completó correctamente.',
      'exito'
    );

  } catch (error) {
    console.error('Error al completar la cita:', error);
    mostrarMensaje('mensajeBarbero', 'No se pudo actualizar la cita.', 'error');
  }
}

async function guardarEstadoBarbero(id, desdeModal = false) {
  const selector = desdeModal
    ? document.querySelector(`[data-estado-detalle="${id}"]`)
    : document.querySelector(`[data-estado-reserva="${id}"]`);
  if (!selector) return;
  const estado = selector.value;
  const resultado = await cambiarEstado(id, estado);
  if (resultado.error) {
    mostrarMensaje('mensajeBarbero', resultado.error, 'error');
    return;
  }
  if (desdeModal) cerrarModal();
  dibujarHorario();
  dibujarTurnoGrande();
  mostrarMensaje('mensajeBarbero', 'Estado de la cita actualizado.', 'exito');
}

// ---------- Detalles y recordatorio por WhatsApp ----------
function mensajeRecordatorio(r) {
  const servicio = buscarServicio(r.servicioId);
  let dia = formatearFecha(r.fecha);   // ej. "lun, 9 nov."
  if (r.fecha === fechaHoy()) dia = 'hoy';
  if (r.fecha === sumarDias(fechaHoy(), 1)) dia = 'mañana';
  return `Hola ${r.nombre.trim().split(/\s+/)[0]}, te recordamos tu cita en Gio Barbers Studio: ${servicio.nombre} con ${buscarBarbero(r.barberoId).nombre}, ${dia} a las ${formatearHora(r.inicio)}. Tu código es ${codigoReserva(r)}. ¡Te esperamos!`;
}

function abrirDetalles(id) {
  const r = reservas.find(x => x.id === id);

  if (!r) {
    mostrarMensaje('mensajeBarbero', 'No se encontró la reserva.', 'error');
    return;
  }

  const servicio = buscarServicio(r.servicioId);

  const enlace = 'https://wa.me/51' + r.celular +
    '?text=' + encodeURIComponent(mensajeRecordatorio(r));

  const pendientes = pendientesDelDia(r.fecha, r.barberoId);
  const enTurno = r.estado === 'pendiente' &&
    r.fecha === fechaHoy() &&
    pendientes.length > 0 &&
    pendientes[0].id === r.id;

  document.getElementById('contenidoModal').innerHTML = `
    <h2>Detalles de la cita</h2>
    <div class="datos-modal">
      <div><small>Cliente</small><b>${escapar(r.nombre)}</b></div>
      <div><small>Celular</small><b>${formatearCelular(r.celular)}</b></div>
      <div><small>Servicio</small><b>${servicio.nombre}</b></div>
      <div><small>Código de reserva</small><b>${codigoReserva(r)}</b></div>
      <div class="instruccion">
        <small>Instrucción del cliente</small>
        <b>${r.nota ? escapar(r.nota) : 'Sin instrucciones adicionales'}</b>
      </div>
    </div>
    ${r.estado === 'pendiente' ? `<a class="btn-whatsapp" href="${enlace}" target="_blank" rel="noopener">${ICONO_WHATSAPP}Enviar recordatorio</a>` : ''}
    <div class="editor-estado-cita">
      <label for="estado-detalle-${r.id}">Actualizar estado</label>
      <select id="estado-detalle-${r.id}" data-estado-detalle="${r.id}">
        ${['pendiente','por_revisar','completada','ausente','cancelada'].map(e => `<option value="${e}" ${r.estado === e ? 'selected' : ''}>${nombreEstadoCita(e)}</option>`).join('')}
      </select>
      <button type="button" class="btn-detalles" data-guardar-estado-detalle="${r.id}">Guardar estado</button>
    </div>
    ${enTurno ? `<button type="button" class="btn-rojo" data-pasar="${r.id}">Pasar al siguiente</button>` : ''}
  `;

  document.getElementById('modal').classList.remove('oculto');
}

// Aviso "¿Estás seguro?" antes de pasar al siguiente (evita toques accidentales)
function confirmarPasarAlSiguiente(id) {
  const r = reservas.find(x => x.id === id);
  const siguiente = pendientesDelDia(r.fecha, r.barberoId)[1];
  document.getElementById('contenidoModal').innerHTML = `
    <h2>¿Estás seguro?</h2>
    <p><b>${escapar(r.nombre)}</b> quedará marcado como <b>No se presentó</b> y el turno pasará ${siguiente ? 'a <b>' + escapar(nombreCorto(siguiente.nombre)) + '</b>' : 'al siguiente cliente (por ahora no hay más citas)'}.</p>
    <p class="ayuda">Esta acción no se puede deshacer.</p>
    <button type="button" class="btn-peligro" data-pasar-accion="confirmar" data-id="${r.id}">Sí, pasar al siguiente</button>
    <button type="button" class="enlace" data-pasar-accion="volver" data-id="${r.id}">Volver</button>`;
}

// El cliente en turno no llegó: se marca como "ausente" y el siguiente pasa a "En turno"

async function pasarAlSiguiente(id) {
  try {
    const resultado = await cambiarEstado(id, 'ausente');

    if (resultado.error) {
      mostrarMensaje('mensajeBarbero', resultado.error, 'error');
      return;
    }

    cerrarModal();

    if (!document.getElementById('barbero-horario').classList.contains('oculto')) {
      dibujarHorario();
    }

    dibujarTurnoGrande();

    mostrarMensaje(
      'mensajeBarbero',
      'La cita se marcó como no presentada.',
      'exito'
    );

  } catch (error) {
    console.error('Error al actualizar la cita:', error);
    mostrarMensaje(
      'mensajeBarbero',
      'No se pudo actualizar la cita.',
      'error'
    );
  }
}

// ---------- Modo pantalla de turnos (la ve el cliente) ----------
function dibujarTurnoGrande() {
  if (!sesion || sesion.rol !== 'barbero') return;
  const barbero = buscarBarbero(sesion.barberoId);
  const actual = pendientesDelDia(fechaHoy(), barbero.id)[0];
  const contenido = document.getElementById('contenidoTurno');

  if (!actual) {
    contenido.innerHTML = `
      <img class="tg-logo" src="img/logo.png" alt="">
      <h2 class="tg-nombre">Sin citas pendientes</h2>
      <p class="tg-servicio">¡Gracias por tu visita!</p>`;
    return;
  }

  const servicio = buscarServicio(actual.servicioId);
  contenido.innerHTML = `
    <img class="tg-logo" src="img/logo.png" alt="">
    <p class="tg-etiqueta">Es el turno de</p>
    <h2 class="tg-nombre">${escapar(nombreCorto(actual.nombre))}</h2>
    <div class="tg-codigo">${codigoReserva(actual)}</div>
    <p class="tg-servicio">${servicio.nombre} · ${formatearHora(actual.inicio)}</p>
    <p class="tg-barbero">Te atiende ${barbero.nombre}</p>`;
}

function abrirTurnoGrande() {
  dibujarTurnoGrande();
  const pantalla = document.getElementById('turnoGrande');
  pantalla.classList.remove('oculto');
  if (pantalla.requestFullscreen) {
    pantalla.requestFullscreen().catch(() => {});   // si el navegador no lo permite, igual cubre toda la ventana
  }
}

function cerrarTurnoGrande() {
  document.getElementById('turnoGrande').classList.add('oculto');
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
}

// ---------- Eventos ----------
function configurarEventosBarbero() {
  // Menú
  document.getElementById('btnModoTurnos').onclick = abrirTurnoGrande;
  document.getElementById('btnModoHorario').onclick = abrirModoHorario;
  document.getElementById('btnVolverMenu').onclick = volverAlMenu;

  // Pantalla de turnos (solo se mira: no tiene botones para completar)
  document.getElementById('btnCerrarTurno').onclick = cerrarTurnoGrande;

  // Horario: Completar y Detalles
  document.getElementById('horarioBarbero').onclick = (e) => {
    const boton = e.target.closest('button');
    if (!boton) return;
    if (boton.dataset.completar) completarCita(boton.dataset.completar);
    if (boton.dataset.detalles) abrirDetalles(boton.dataset.detalles);
    if (boton.dataset.guardarEstado) guardarEstadoBarbero(boton.dataset.guardarEstado);
  };

  // Dentro de la ventana de detalles: "Pasar al siguiente" y su confirmación
  document.getElementById('contenidoModal').addEventListener('click', (e) => {
    const guardarEstado = e.target.closest('[data-guardar-estado-detalle]');
    if (guardarEstado) return guardarEstadoBarbero(guardarEstado.dataset.guardarEstadoDetalle, true);
    const pasar = e.target.closest('[data-pasar]');
    if (pasar) confirmarPasarAlSiguiente(pasar.dataset.pasar);
    const accion = e.target.closest('[data-pasar-accion]');
    if (!accion) return;
    if (accion.dataset.pasarAccion === 'confirmar') pasarAlSiguiente(accion.dataset.id);
    if (accion.dataset.pasarAccion === 'volver') abrirDetalles(accion.dataset.id);
  });

  // Botones de día: Hoy, Mañana, Elegir otro día
  document.getElementById('botonesDiaBarbero').onclick = (e) => {
    const boton = e.target.closest('[data-dia-barbero]');
    if (boton) elegirDiaBarbero(boton.dataset.diaBarbero);
  };
  document.getElementById('fechaBarbero').onchange = dibujarHorario;

  // Si el usuario sale de pantalla completa con Esc, se oculta la pantalla de turnos
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) document.getElementById('turnoGrande').classList.add('oculto');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cerrarTurnoGrande();
  });
}
