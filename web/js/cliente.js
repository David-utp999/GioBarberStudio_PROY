// ===== PANTALLA DEL CLIENTE: reservar en 4 pasos y consultar =====

let pasoActual = 1;
let servicioElegido = '';          // id del servicio elegido
let barberoElegido = 'cualquiera'; // id del barbero o 'cualquiera'
let horaElegida = null;            // minutos desde las 00:00 (ej. 15:00 → 900)
let modoFecha = 'hoy';             // 'hoy', 'manana' u 'otro' (calendario)

// Estrellas: se dibujan con el símbolo ★ (no con emoji) para que se vean igual en todos los dispositivos
const ESTRELLA = '<span class="estrella-icono">★</span>';

function htmlEstrellas(n) {
  let html = '';
  for (let i = 1; i <= 5; i++) {
    html += `<span class="${i <= n ? 'llena' : 'vacia'}">★</span>`;
  }
  return `<span class="estrellas-fila" aria-label="${n} de 5 estrellas">${html}</span>`;
}

// Foto con respaldo: si la imagen no existe, se queda el ícono ✂
function htmlFoto(ruta, clase, icono = '✂') {
  return `<div class="foto ${clase}"><span>${icono}</span><img src="${ruta}" alt="" loading="lazy" decoding="async" onerror="this.remove()"></div>`;
}

function iniciarCliente() {
  const fecha = document.getElementById('fecha');
  fecha.min = fechaHoy();
  fecha.value = fechaHoy();
  mostrarServicios();
  mostrarBarberos();
  mostrarPaso(1);
  configurarEventosCliente();

  // Los celulares se escriben con espacios cada 3 números y máximo 9 dígitos
  for (const id of ['celular', 'celularConsulta']) {
    const input = document.getElementById(id);
    input.oninput = () => { input.value = formatearCelular(input.value); };
  }
}

// ---------- Botones de día: Hoy, Mañana, Elegir otro día ----------
function htmlBotonesDia(modo, atributo) {
  const opciones = [
    { id: 'hoy', texto: 'Hoy', sub: formatearFecha(fechaHoy()) },
    { id: 'manana', texto: 'Mañana', sub: formatearFecha(sumarDias(fechaHoy(), 1)) },
    { id: 'otro', texto: 'Elegir otro día', sub: '' }
  ];
  return opciones.map(o => `
    <button type="button" class="chip-dia ${modo === o.id ? 'elegida' : ''}" ${atributo}="${o.id}">
      <b>${o.texto}</b>${o.sub ? `<small>${o.sub}</small>` : ''}
    </button>`).join('');
}

function mostrarBotonesDia() {
  document.getElementById('botonesDia').innerHTML = htmlBotonesDia(modoFecha, 'data-dia');
  document.getElementById('fecha').classList.toggle('oculto', modoFecha !== 'otro');  // el calendario sale solo con "otro"
}

function elegirDia(id) {
  modoFecha = id;
  const input = document.getElementById('fecha');
  if (id === 'hoy') input.value = fechaHoy();
  if (id === 'manana') input.value = sumarDias(fechaHoy(), 1);
  mostrarBotonesDia();
  alCambiarOpciones();
}

// ---------- Paso 1: servicios ----------
function mostrarServicios() {
  document.getElementById('tarjetasServicios').innerHTML = SERVICIOS.map(s => `
    <div class="opcion ${s.id === servicioElegido ? 'elegida' : ''}" data-servicio="${s.id}" role="button" tabindex="0">
      ${htmlFoto(s.imagen, 'foto-servicio')}
      <div class="info">
        <b>${s.nombre}</b>
        <p>${s.descripcion}</p>
        <div class="datos"><span>⏱ aprox. ${s.minutos} min</span><strong>S/ ${s.precio}</strong></div>
      </div>
    </div>`).join('');
}

// ---------- Paso 2: barberos ----------
function mostrarBarberos() {
  let html = `
    <div class="opcion ${barberoElegido === 'cualquiera' ? 'elegida' : ''}" data-barbero="cualquiera" tabindex="0">
      ${htmlFoto('img/barberos/bdisponible.jpg', 'foto-barbero')}
      <div class="info"><b>Cualquiera disponible</b><p>Te asignamos al primer barbero libre en tu horario.</p></div>
    </div>`;
  for (const b of BARBEROS) {
    html += `
    <div class="opcion ${b.id === barberoElegido ? 'elegida' : ''}" data-barbero="${b.id}" tabindex="0">
      ${htmlFoto(b.foto, 'foto-barbero foto-persona')}
      <div class="info">
        <b>${b.nombre}</b>
        <p>${b.especialidad}</p>
        <div class="fila-barbero">
          <small class="puntaje">${ESTRELLA} ${promedioResenas(b)}</small>
          <button type="button" class="btn-acerca" data-acerca="${b.id}">Acerca de</button>
        </div>
      </div>
    </div>`;
  }
  document.getElementById('tarjetasBarberos').innerHTML = html;
}

// Marca la tarjeta elegida cambiando solo su clase. Así la transición es suave y no parpadea.
function marcarElegida(contenedor, atributo, valor) {
  for (const tarjeta of document.querySelectorAll(contenedor + ' .opcion')) {
    tarjeta.classList.toggle('elegida', tarjeta.dataset[atributo] === valor);
  }
}

function elegirBarbero(id) {
  barberoElegido = id;
  validarHora();
  marcarElegida('#tarjetasBarberos', 'barbero', id);
  actualizarResumen();
}

// ---------- Paso 3: horas agrupadas en Tarde y Noche ----------
// Devuelve el HTML de las horas (Tarde y Noche). Lo usan la reserva y el cambio de horario.
function htmlHoras(barberoId, fecha, minutos, elegida, ignorarId) {
  const grupos = [
    { titulo: 'Tarde', desde: 12, hasta: 18 },
    { titulo: 'Noche', desde: 18, hasta: 24 }
  ];
  let html = '';
  for (const g of grupos) {
    html += `<h4 class="grupo-hora">${g.titulo}</h4><div class="horas">`;
    for (const h of HORAS.filter(x => x >= g.desde && x < g.hasta)) {
      const inicio = h * 60;
      const libre = horaDisponible(barberoId, fecha, inicio, minutos, ignorarId);
      // "Último cupo": con "cualquiera", solo queda un barbero libre a esa hora
      const libres = BARBEROS.filter(b => barberoLibre(b.id, fecha, inicio, minutos, ignorarId)).length;
      const aviso = libre && barberoId === 'cualquiera' && libres === 1 ? '<small>Último cupo</small>' : '';
      const clase = inicio === elegida ? 'hora elegida' : 'hora';
      html += `<button type="button" class="${clase}" data-hora="${inicio}" ${libre ? '' : 'disabled'}>${formatearHora(inicio)}${aviso}</button>`;
    }
    html += '</div>';
  }
  return html;
}

function mostrarHoras() {
  const contenedor = document.getElementById('horas');
  const servicio = buscarServicio(servicioElegido);
  if (!servicio) {
    contenedor.innerHTML = '<p class="ayuda">Elige un servicio para ver las horas.</p>';
    return;
  }
  const fecha = document.getElementById('fecha').value;
  contenedor.innerHTML = htmlHoras(barberoElegido, fecha, servicio.minutos, horaElegida);
}

// Si cambia servicio, barbero o fecha, la hora elegida puede dejar de ser válida
function validarHora() {
  const servicio = buscarServicio(servicioElegido);
  const fecha = document.getElementById('fecha').value;
  if (horaElegida !== null && (!servicio || !horaDisponible(barberoElegido, fecha, horaElegida, servicio.minutos))) {
    horaElegida = null;
  }
}

function alCambiarOpciones() {
  validarHora();
  mostrarHoras();
  actualizarResumen();
}

// ---------- Resumen "Tu reserva" ----------
function actualizarResumen() {
  const caja = document.getElementById('resumenVivo');
  const servicio = buscarServicio(servicioElegido);
  if (!servicio) {
    caja.innerHTML = '';
    return;
  }
  const barbero = buscarBarbero(barberoElegido);
  const hora = horaElegida === null ? 'hora por elegir' : `${formatearHora(horaElegida)} a ${formatearHora(horaElegida + servicio.minutos)}`;
  caja.innerHTML = `
    ${htmlFoto(servicio.imagen, 'foto-mini')}
    <div class="texto-resumen">
      <h4>Tu reserva</h4>
      <p><b>${servicio.nombre}</b> · aprox. ${servicio.minutos} min</p>
      <p>${barbero ? barbero.nombre : 'Cualquiera disponible'} · ${formatearFecha(document.getElementById('fecha').value)} · ${hora}</p>
    </div>
    <strong class="total">S/ ${servicio.precio}</strong>`;
}

// ---------- Navegación entre pasos ----------
function mostrarPaso(n) {
  pasoActual = n;
  const items = document.querySelectorAll('.progreso li');
  for (let i = 1; i <= 4; i++) {
    document.getElementById('paso' + i).classList.toggle('oculto', i !== n);
    items[i - 1].className = i < n ? 'hecho' : i === n ? 'activo' : '';
  }
  document.getElementById('btnAtras').classList.toggle('oculto', n === 1);
  document.getElementById('btnSiguiente').classList.toggle('oculto', n === 4);
  document.getElementById('btnConfirmar').classList.toggle('oculto', n !== 4);
  mostrarMensaje('mensajeReserva', '', '');
  if (n === 2) mostrarBarberos();
  if (n === 3) {
    mostrarBotonesDia();
    mostrarHoras();
  }
  actualizarResumen();
}

function irSiguiente() {
  if (pasoActual === 1 && !servicioElegido) {
    mostrarMensaje('mensajeReserva', 'Elige un servicio para continuar.', 'error');
    return;
  }
  if (pasoActual === 3 && horaElegida === null) {
    mostrarMensaje('mensajeReserva', 'Elige una hora para continuar.', 'error');
    return;
  }
  mostrarPaso(pasoActual + 1);
}


async function enviarReserva(evento) {
  evento.preventDefault();

  if (pasoActual !== 4) {
    irSiguiente();
    return;
  }

  const boton = document.getElementById('btnConfirmar');
  boton.disabled = true;

  mostrarMensaje('mensajeReserva', 'Guardando tu reserva...', 'exito');

  try {
    const resultado = await crearReserva({
      nombre: document.getElementById('nombre').value,
      celular: document.getElementById('celular').value,
      servicioId: servicioElegido,
      barberoId: barberoElegido,
      fecha: document.getElementById('fecha').value,
      inicio: horaElegida,
      nota: document.getElementById('nota').value
    });

    if (resultado.error) {
      mostrarMensaje('mensajeReserva', resultado.error, 'error');
      return;
    }

    mostrarMensaje('mensajeReserva', '', '');
    mostrarConfirmacion(resultado.reserva);

  } catch (error) {
    console.error('Error al enviar reserva:', error);
    mostrarMensaje(
      'mensajeReserva',
      'Ocurrió un error al guardar tu reserva.',
      'error'
    );
  } finally {
    boton.disabled = false;
  }
}

// ---------- Ventana "Acerca de" ----------
function abrirAcerca(id) {
  const b = buscarBarbero(id);
  const resenas = resenasDe(b);
  document.getElementById('contenidoModal').innerHTML = `
    <div class="modal-cabecera">
      ${htmlFoto(b.foto, 'foto-grande foto-persona')}
      <div>
        <h2>${b.nombre}</h2>
        <p>${b.especialidad}</p>
        <p class="puntaje">${ESTRELLA} ${promedioResenas(b)}</p>
      </div>
    </div>
    <div class="datos-barbero">
      <div><strong>${b.anios} años</strong><span>de experiencia</span></div>
      <div><strong>${resenas.length}</strong><span>reseñas de clientes</span></div>
    </div>
    <p class="presentacion">“${textoPresentacion(b)}”</p>
    <h3>Mis trabajos</h3>
    <div class="galeria">${b.galeria.map(ruta => htmlFoto(ruta, 'foto-galeria')).join('')}</div>
    <h3>Reseñas</h3>
    ${resenas.map(r => `
      <div class="resena">
        <b>${escapar(r.autor)}</b> · ${htmlEstrellas(r.estrellas)}
        ${r.texto ? '<br>' + escapar(r.texto) : ''}
      </div>`).join('')}
    <button type="button" class="btn-principal" data-elegir="${b.id}">Elegir a ${b.nombre}</button>`;
  document.getElementById('modal').classList.remove('oculto');
}

function cerrarModal() {
  citaEnCambio = null;  // si cierra la ventana, se descarta lo que estaba haciendo
  citaEnResena = null;
  citaEnCancelar = null;
  document.getElementById('modal').classList.add('oculto');
  document.querySelector('#modal .modal-caja').classList.remove('modal-sede');
}

// ---------- Eventos de la pantalla del cliente ----------
function configurarEventosCliente() {
  document.getElementById('tarjetasServicios').onclick = (e) => {
    const tarjeta = e.target.closest('[data-servicio]');
    if (tarjeta) {
      servicioElegido = tarjeta.dataset.servicio;
      validarHora();
      marcarElegida('#tarjetasServicios', 'servicio', servicioElegido);
      actualizarResumen();
    }
  };
  document.getElementById('tarjetasBarberos').onclick = (e) => {
    const acerca = e.target.closest('[data-acerca]');
    if (acerca) {
      abrirAcerca(acerca.dataset.acerca);
      return;
    }
    const tarjeta = e.target.closest('[data-barbero]');
    if (tarjeta) elegirBarbero(tarjeta.dataset.barbero);
  };
  // Teclado: Enter o espacio elige la tarjeta enfocada
  for (const id of ['tarjetasServicios', 'tarjetasBarberos']) {
    document.getElementById(id).onkeydown = (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('opcion')) {
        e.preventDefault();
        e.target.click();
      }
    };
  }
  document.getElementById('botonesDia').onclick = (e) => {
    const boton = e.target.closest('[data-dia]');
    if (boton) elegirDia(boton.dataset.dia);
  };
  document.getElementById('btnSiguiente').onclick = irSiguiente;
  document.getElementById('btnAtras').onclick = () => mostrarPaso(pasoActual - 1);
  document.getElementById('btnCerrarModal').onclick = cerrarModal;
  document.getElementById('modal').onclick = (e) => {
    if (e.target.id === 'modal') cerrarModal();
  };
  document.getElementById('contenidoModal').onclick = (e) => {
    const boton = e.target.closest('[data-elegir]');
    if (boton) {
      elegirBarbero(boton.dataset.elegir);
      cerrarModal();
    }
    const cambio = e.target.closest('[data-cambio]');
    if (cambio) accionCambio(cambio.dataset.cambio);
    const dia = e.target.closest('[data-dia-cambio]');
    if (dia) elegirDiaCambio(dia.dataset.diaCambio);
    const cancelar = e.target.closest('[data-cancelar-accion]');
    if (cancelar) accionCancelar(cancelar.dataset.cancelarAccion);
    const estrella = e.target.closest('[data-estrella]');
    if (estrella) {
      estrellasElegidas = Number(estrella.dataset.estrella);
      dibujarEstrellas();
    }
    const resena = e.target.closest('[data-resena]');
    if (resena) accionResena(resena.dataset.resena);
    const hora = e.target.closest('.hora');
    if (hora && !hora.disabled && citaEnCambio !== null) {
      nuevaHoraCambio = Number(hora.dataset.hora);
      for (const h of document.querySelectorAll('#horasCambio .hora')) {
        h.classList.toggle('elegida', h === hora);
      }
      actualizarResumenCambio();
    }
  };
  document.getElementById('contenidoModal').onchange = (e) => {
    if (e.target.id === 'fechaCambio') {
      nuevaHoraCambio = null;
      dibujarHorasCambio();
    }
  };
// Detectar el botón "Cancelar reserva"

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cerrarModal();
  });
}

// Ticket de la reserva. Se usa al confirmar y al consultar.
// tipo: 'confirmada' (recién reservada) o 'consulta' (desde "Mi reserva")
function htmlTicket(r, tipo) {
  const servicio = buscarServicio(r.servicioId);
  const barbero = buscarBarbero(r.barberoId);
  let titulo = 'Tu reserva';
  let subtitulo = `Te esperamos, <b>${escapar(r.nombre)}</b>.`;
  let cruz = false;

  if (tipo === 'confirmada') {
    titulo = '¡Reserva confirmada!';
    subtitulo = `Gracias, <b>${escapar(r.nombre)}</b>. Te esperamos en Gio Barbers Studio.`;
  } else if (r.estado === 'cancelada') {
    titulo = 'Reserva cancelada';
    subtitulo = 'Esta reserva ya no está activa.';
    cruz = true;
  } else if (r.estado === 'ausente') {
    titulo = 'No se presentó';
    subtitulo = 'Esta reserva no pudo atenderse.';
    cruz = true;
  } else if (r.estado === 'completada') {
    titulo = 'Servicio completado';
    subtitulo = `Gracias por visitarnos, <b>${escapar(r.nombre)}</b>.`;
  }

  const figura = cruz
    ? '<path d="M18 18l16 16M34 18L18 34"/>'
    : '<path d="M14 27l8 8 16-17"/>';
  let notas = '';
  if (r.recargo) notas += `<div class="ticket-nota">Horario cambiado · cargo S/ ${r.recargo}</div>`;
  if (r.nota) notas += `<div class="ticket-nota">Tu instrucción: ${escapar(r.nota)}</div>`;
  if (r.cargoCancelacion) notas += `<div class="ticket-nota">Cancelación tardía · cargo S/ ${r.cargoCancelacion}</div>`;
  if (r.resena) notas += `<div class="ticket-nota">Tu reseña: ${htmlEstrellas(r.resena.estrellas)}</div>`;

  return `
    <div class="ticket ${cruz ? 'ticket-cancelado' : ''}" data-codigo="${codigoReserva(r)}">
      <div class="ticket-cabecera">
        <div class="check ${cruz ? 'cruz' : ''}">
          <svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/>${figura}</svg>
        </div>
        <h2>${titulo}</h2>
        <p>${subtitulo}</p>
      </div>
      <div class="ticket-corte"></div>
      <div class="ticket-cuerpo">
        <div class="ticket-fila">
          ${htmlFoto(servicio.imagen, 'foto-mini')}
          <div><small>Servicio</small><b>${servicio.nombre}</b></div>
          <strong>S/ ${precioDe(r)}</strong>
        </div>
        <div class="ticket-fila">
          ${htmlFoto(barbero.foto, 'foto-mini foto-persona')}
          <div><small>Barbero</small><b>${barbero.nombre}</b></div>
        </div>
        <div class="ticket-datos">
          <div><small>Fecha</small><b>${formatearFecha(r.fecha)}</b></div>
          <div><small>Hora</small><b>${formatearHora(r.inicio)}</b></div>
          <div><small>Duración</small><b>~${minutosDe(r)} min</b></div>
        </div>
        ${notas}
        <div class="ticket-codigo"><small>Código de reserva</small><strong>${codigoReserva(r)}</strong></div>
      </div>
    </div>`;
}

function mostrarConfirmacion(r) {
  document.getElementById('formReserva').classList.add('oculto');
  const caja = document.getElementById('confirmacion');
  caja.classList.remove('oculto');
  caja.innerHTML = `
    <div class="ticket-grupo">
      ${htmlTicket(r, 'confirmada')}
      <div class="ticket-botones">
        <button id="btnVerMias" class="btn-principal">Ver mis reservas</button>
        <button id="btnPdf" class="btn-secundario">Descargar PDF</button>
      </div>
      <button id="btnOtra" class="enlace">Hacer otra reserva</button>
    </div>`;
  document.getElementById('btnOtra').onclick = nuevaReserva;
  document.getElementById('btnPdf').onclick = (e) => descargarPdf(e.currentTarget);
  document.getElementById('btnVerMias').onclick = async () => {
   nuevaReserva();
   mostrarPestana('consultar');
   document.getElementById('celularConsulta').value = formatearCelular(r.celular);
   seleccionarCita(r);
   await buscarMisCitas();
 };
}

function nuevaReserva() {
  servicioElegido = '';
  barberoElegido = 'cualquiera';
  horaElegida = null;
  document.getElementById('formReserva').reset();
  document.getElementById('formReserva').classList.remove('oculto');
  document.getElementById('confirmacion').classList.add('oculto');
  document.getElementById('fecha').value = fechaHoy();
  modoFecha = 'hoy';
  mostrarServicios();
  mostrarBarberos();
  mostrarPaso(1);
}

// Cambia entre las pestañas "Reservar" y "Mi reserva"
function mostrarPestana(nombre) {
  const reservar = nombre === 'reservar';
  document.getElementById('panelReservar').classList.toggle('oculto', !reservar);
  document.getElementById('panelConsultar').classList.toggle('oculto', reservar);
  document.getElementById('tabReservar').classList.toggle('activa', reservar);
  document.getElementById('tabConsultar').classList.toggle('activa', !reservar);
}

// Botones que van debajo de cada ticket según el estado de la cita
function htmlAcciones(r) {
  console.log('Reserva para generar botones:', r);
  if (r.estado === 'cancelada' || r.estado === 'ausente') return '';
  const pdf = '<button class="btn-secundario" data-pdf="1">Descargar PDF</button>';

  if (r.estado === 'completada') {
    const reseña = r.resena ? '' : `<button class="btn-principal" data-resenar="${r.id}">Dejar reseña</button>`;
    return `<div class="ticket-botones">${reseña}${pdf}</div>`;
  }
  // Pendiente: se puede cambiar el horario solo hasta 2 horas antes
  if (puedeCambiarHorario(r)) {
    return `<div class="ticket-botones"><button class="btn-principal" data-cambiar="${r.id}">Cambiar horario</button>${pdf}</div>
      <button class="enlace" data-cancelar="${r.id}">Cancelar reserva</button>`;
  }
  return `<div class="ticket-botones">${pdf}</div>
    <p class="ayuda centrado">Ya no se puede cambiar el horario (solo hasta ${HORAS_ANTES_CAMBIO} horas antes).</p>
    <button class="enlace" data-cancelar="${r.id}">Cancelar reserva</button>`;
}

let seleccionMia = null;   // fecha elegida en "Mi reserva": { tipo: 'proximas' | 'anteriores', fecha }

// Marca la fecha de una cita para que su ticket se vea al volver a dibujar la lista
function seleccionarCita(r) {
  const proxima = r.estado === 'pendiente' && r.fecha >= fechaHoy();
  seleccionMia = { tipo: proxima ? 'proximas' : 'anteriores', fecha: r.fecha };
}

function elegirFechaMia(tipo, fecha) {
  const igual = seleccionMia && seleccionMia.tipo === tipo && seleccionMia.fecha === fecha;
  seleccionMia = igual ? null : { tipo: tipo, fecha: fecha };  // tocar de nuevo la oculta
  buscarMisCitas();
}

function buscarDesdeCero() {
  seleccionMia = null;
  buscarMisCitas();
}

// Agrupa las citas por fecha: [{ fecha, citas: [...] }]
function agruparPorFecha(citas) {
  const grupos = [];
  for (const c of citas) {
    let grupo = grupos.find(g => g.fecha === c.fecha);
    if (!grupo) {
      grupo = { fecha: c.fecha, citas: [] };
      grupos.push(grupo);
    }
    grupo.citas.push(c);
  }
  return grupos;
}

// Una sección (Próximas o Anteriores): botones de fecha y, si eligió una, sus tickets
function htmlSeccionFechas(titulo, tipo, grupos, textoVacio) {
  let html = `<h3>${titulo}</h3>`;
  if (grupos.length === 0) {
    return html + `<p class="vacio">${textoVacio}</p>`;
  }
  const elegido = seleccionMia && seleccionMia.tipo === tipo ? seleccionMia.fecha : null;
  html += '<div class="chips-fecha">' + grupos.map(g => `
    <button type="button" class="chip-fecha ${g.fecha === elegido ? 'elegida' : ''}" data-fecha-mia="${g.fecha}" data-tipo-mia="${tipo}">
      ${etiquetaFecha(g.fecha)}${g.citas.length > 1 ? ` <small>(${g.citas.length})</small>` : ''}
    </button>`).join('') + '</div>';

  const grupo = grupos.find(g => g.fecha === elegido);
  if (grupo) {
    html += grupo.citas.map(r => `<div class="ticket-grupo">${htmlTicket(r, 'consulta')}${htmlAcciones(r)}</div>`).join('');
  } else {
    html += '<p class="ayuda">Toca una fecha para ver tu ticket.</p>';
  }
  return html;
}


async function buscarMisCitas() {
  const celular = document.getElementById('celularConsulta').value.replace(/\D/g, '');
  const lista = document.getElementById('misCitas');

  if (!/^9\d{8}$/.test(celular)) {
    mostrarMensaje('mensajeConsulta', 'Ingresa un celular válido de 9 dígitos.', 'error');
    lista.innerHTML = '';
    return;
  }

  mostrarMensaje('mensajeConsulta', 'Buscando tus reservas...', 'exito');

  try {
    await cargarReservasSupabase();

    mostrarMensaje('mensajeConsulta', '', '');

    const porHora = (a, b) => a.inicio - b.inicio;

    const mias = reservas.filter(r => r.celular === celular);

    const proximas = mias
      .filter(r => r.estado === 'pendiente' && r.fecha >= fechaHoy())
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || porHora(a, b));

    const anteriores = mias
      .filter(r => !proximas.includes(r))
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || porHora(a, b));

    lista.innerHTML =
      htmlSeccionFechas('Próximas', 'proximas', agruparPorFecha(proximas), 'No tienes citas próximas.') +
      htmlSeccionFechas('Anteriores', 'anteriores', agruparPorFecha(anteriores).slice(0, 8), 'No tienes citas anteriores.');

  } catch (error) {
    console.error('Error al consultar reservas:', error);
    lista.innerHTML = '';
    mostrarMensaje('mensajeConsulta', 'No se pudieron consultar tus reservas.', 'error');
  }
}

// Abre el menú de cancelación (gratis hasta 12 horas antes; después tiene un cargo)
let citaEnCancelar = null;

function cancelarCita(id) {
  console.log('ID que llega a cancelarCita:', id, typeof id);
  const r = reservas.find(x => String(x.id) === String(id));

  if (!r) {
    console.error('No se encontró la reserva para cancelar. ID recibido:', id);
    console.log('Reservas disponibles:', reservas);
    mostrarMensaje('mensajeConsulta', 'No se encontró esta reserva. Actualiza la lista e inténtalo nuevamente.', 'error');
    return;
  }
  const gratis = cancelacionGratis(r);
  citaEnCancelar = id;
  document.getElementById('contenidoModal').innerHTML = `
    <h2>¿Cancelar tu reserva?</h2>
    <div class="aviso-cancelacion ${gratis ? 'gratis' : 'tardia'}">
      <strong>${gratis ? 'Gratis' : 'S/ ' + CARGO_CANCELACION_TARDIA}</strong>
      <p>${gratis
        ? `Estás cancelando con más de ${HORAS_CANCELACION_GRATIS} horas de anticipación, por eso no tiene ningún costo.`
        : `Faltan menos de ${HORAS_CANCELACION_GRATIS} horas para tu cita, por eso la cancelación tiene un cargo de S/ ${CARGO_CANCELACION_TARDIA}.`}</p>
    </div>
    <button type="button" class="btn-peligro" data-cancelar-accion="confirmar">Sí, cancelar reserva</button>
    <button type="button" class="enlace" data-cancelar-accion="cerrar">Mejor no cancelar</button>`;
  document.getElementById('modal').classList.remove('oculto');
}


async function accionCancelar(accion) {
  if (accion === 'cerrar') {
    cerrarModal();
    return;
  }

  // Espera a que Supabase termine de cancelar la reserva.
  const resultado = await cancelarReserva(citaEnCancelar);

  cerrarModal();

  if (resultado.error) {
    mostrarMensaje('mensajeConsulta', resultado.error, 'error');
    return;
  }

  // Actualiza la lista después de recibir la respuesta.
  seleccionarCita(resultado.reserva);
  await buscarMisCitas();

  mostrarMensaje(
    'mensajeConsulta',
    resultado.cargo > 0
      ? `Reserva cancelada. Se registró un cargo de S/ ${resultado.cargo}.`
      : 'Reserva cancelada sin costo.',
    'exito'
  );
}

// ---------- Cambiar horario de una reserva (con aviso de costo) ----------
let citaEnCambio = null;     // id de la cita que se está cambiando
let nuevaHoraCambio = null;  // minutos de la nueva hora elegida

function abrirCambio(id) {
  citaEnCambio = id;
  nuevaHoraCambio = null;
  document.getElementById('contenidoModal').innerHTML = `
    <h2>¿Cambiar el horario?</h2>
    <div class="aviso-costo">
      <strong>S/ ${RECARGO_CAMBIO}</strong>
      <p>Cambiar el día o la hora de tu reserva tiene un costo adicional. Solo puedes hacerlo hasta ${HORAS_ANTES_CAMBIO} horas antes de la cita.</p>
    </div>
    <button type="button" class="btn-principal" data-cambio="continuar">Entiendo, continuar</button>
    <button type="button" class="enlace" data-cambio="cerrar">Mejor no cambiar</button>`;
  document.getElementById('modal').classList.remove('oculto');
}

function mostrarSeleccionCambio() {
  const r = reservas.find(x => x.id === citaEnCambio);
  document.getElementById('contenidoModal').innerHTML = `
    <h2>Elige tu nuevo horario</h2>
    <p class="ayuda">${buscarServicio(r.servicioId).nombre} con ${buscarBarbero(r.barberoId).nombre} · actual: ${formatearFecha(r.fecha)}, ${formatearHora(r.inicio)}</p>
    <label>Nueva fecha</label>
    <div id="botonesDiaCambio" class="botones-dia"></div>
    <input id="fechaCambio" type="date" min="${fechaHoy()}" value="${r.fecha < fechaHoy() ? fechaHoy() : r.fecha}">
    <label>Nueva hora</label>
    <div id="horasCambio"></div>
    <p id="resumenCambio" class="resumen"></p>
    <p id="mensajeCambio" class="mensaje"></p>
    <button type="button" class="btn-principal" data-cambio="confirmar">Confirmar cambio (S/ ${RECARGO_CAMBIO})</button>
    <button type="button" class="enlace" data-cambio="cerrar">Cancelar</button>`;
  // Al abrir, se marca "Hoy" o "Mañana" si la cita ya está en ese día; si no, se ve el calendario
  modoFechaCambio = r.fecha === fechaHoy() ? 'hoy' : r.fecha === sumarDias(fechaHoy(), 1) ? 'manana' : 'otro';
  dibujarBotonesDiaCambio();
  dibujarHorasCambio();
}

let modoFechaCambio = 'otro';

function dibujarBotonesDiaCambio() {
  document.getElementById('botonesDiaCambio').innerHTML = htmlBotonesDia(modoFechaCambio, 'data-dia-cambio');
  document.getElementById('fechaCambio').classList.toggle('oculto', modoFechaCambio !== 'otro');
}

function elegirDiaCambio(id) {
  modoFechaCambio = id;
  const input = document.getElementById('fechaCambio');
  if (id === 'hoy') input.value = fechaHoy();
  if (id === 'manana') input.value = sumarDias(fechaHoy(), 1);
  nuevaHoraCambio = null;
  dibujarBotonesDiaCambio();
  dibujarHorasCambio();
}

function dibujarHorasCambio() {
  const r = reservas.find(x => x.id === citaEnCambio);
  const minutos = minutosDe(r);
  const fecha = document.getElementById('fechaCambio').value;
  document.getElementById('horasCambio').innerHTML = htmlHoras(r.barberoId, fecha, minutos, nuevaHoraCambio, r.id);
  actualizarResumenCambio();
}

function actualizarResumenCambio() {
  const r = reservas.find(x => x.id === citaEnCambio);
  const minutos = minutosDe(r);
  const fecha = document.getElementById('fechaCambio').value;
  document.getElementById('resumenCambio').textContent = nuevaHoraCambio === null ? '' :
    `Nuevo horario: ${formatearFecha(fecha)} · ${formatearHora(nuevaHoraCambio)} a ${formatearHora(nuevaHoraCambio + minutos)}`;
  mostrarMensaje('mensajeCambio', '', '');
}


async function accionCambio(accion) {
  if (accion === 'cerrar') {
    citaEnCambio = null;
    cerrarModal();

  } else if (accion === 'continuar') {
    mostrarSeleccionCambio();

  } else if (accion === 'confirmar') {
    const resultado = await reprogramarReserva(
      citaEnCambio,
      document.getElementById('fechaCambio').value,
      nuevaHoraCambio
    );

    if (resultado.error) {
      mostrarMensaje('mensajeCambio', resultado.error, 'error');
      return;
    }

    citaEnCambio = null;
    cerrarModal();

    seleccionarCita(resultado.reserva);
    await buscarMisCitas();

    mostrarMensaje(
      'mensajeConsulta',
      `Horario cambiado. Se registró un cargo de S/ ${RECARGO_CAMBIO}.`,
      'exito'
    );
  }
}


// ---------- Dejar reseña al barbero ----------
let citaEnResena = null;     // id de la cita que se está reseñando
let estrellasElegidas = 0;   // de 1 a 5

function abrirResena(id) {
  const r = reservas.find(x => x.id === id);
  citaEnResena = id;
  estrellasElegidas = 0;
  document.getElementById('contenidoModal').innerHTML = `
    <h2>Deja tu reseña</h2>
    <p class="ayuda">Cuéntanos cómo te fue con ${buscarBarbero(r.barberoId).nombre}.</p>
    <div id="estrellas" class="estrellas"></div>
    <label for="comentario">Comentario (opcional)</label>
    <textarea id="comentario" maxlength="200" rows="3" placeholder="Ej. Muy buen corte, atención amable…"></textarea>
    <p id="mensajeResena" class="mensaje"></p>
    <button type="button" class="btn-principal" data-resena="enviar">Enviar reseña</button>
    <button type="button" class="enlace" data-resena="cerrar">Ahora no</button>`;
  dibujarEstrellas();
  document.getElementById('modal').classList.remove('oculto');
}

function dibujarEstrellas() {
  let html = '';
  for (let i = 1; i <= 5; i++) {
    html += `<button type="button" class="estrella ${i <= estrellasElegidas ? 'on' : ''}" data-estrella="${i}" aria-label="${i} estrellas">★</button>`;
  }
  document.getElementById('estrellas').innerHTML = html;
}

function accionResena(accion) {
  if (accion === 'cerrar') {
    cerrarModal();
    return;
  }
  const resultado = guardarResena(citaEnResena, estrellasElegidas, document.getElementById('comentario').value);
  if (resultado.error) {
    mostrarMensaje('mensajeResena', resultado.error, 'error');
    return;
  }
  cerrarModal();
  buscarMisCitas();
  mostrarMensaje('mensajeConsulta', '¡Gracias por tu reseña! Ya aparece en el perfil del barbero.', 'exito');
}

// ---------- Descargar el ticket en PDF ----------
// Usa la impresión del navegador: en la ventana que se abre, elige "Guardar como PDF".
// Se copia solo el ticket a una zona de impresión para que el PDF salga limpio.
function descargarPdf(boton) {
  const ticket = boton.closest('.ticket-grupo').querySelector('.ticket');
  const zona = document.createElement('div');
  zona.id = 'zonaImpresion';
  zona.innerHTML = '<h1>✂ Gio Barbers Studio</h1>';
  zona.appendChild(ticket.cloneNode(true));
  document.body.appendChild(zona);
  document.body.classList.add('imprimiendo');

  const tituloAnterior = document.title;
  document.title = 'Reserva ' + ticket.dataset.codigo;  // sugiere el nombre del archivo

  window.addEventListener('afterprint', () => {
    document.title = tituloAnterior;
    document.body.classList.remove('imprimiendo');
    zona.remove();
  }, { once: true });
  window.print();
}
