// ===== PANTALLA DEL ADMINISTRADOR: resumen, ingresos, rendimiento, horario y configuración =====

let rangoDias = 7;                 // días hacia atrás para Ingresos y Rendimiento
let pestanaAdmin = 'resumen';
let modoFechaAdmin = 'hoy';        // 'hoy', 'manana' u 'otro' (calendario) en la pestaña Horario
let fechaHorarioAdmin = fechaHoy();

// ---------- Ayudas ----------
const dinero = n => 'S/ ' + n;

function porEstado(lista, estado) {
  return lista.filter(r => r.estado === estado);
}

// Suma lo que costaron las citas (el precio con el que se reservaron)
function sumaPrecios(lista) {
  let total = 0;
  for (const r of lista) total += precioDe(r);
  return total;
}

// Citas de los últimos N días (hasta hoy)
function reservasEnRango() {
  const desde = sumarDias(fechaHoy(), -(rangoDias - 1));
  return reservas.filter(r => r.fecha >= desde && r.fecha <= fechaHoy());
}

function htmlCuadro(titulo, valor, nota) {
  return `<div class="cuadro"><span>${titulo}</span><strong>${valor}</strong><small>${nota || ''}</small></div>`;
}

// Botones "Últimos 7 / 14 / 30 días"
function htmlRango() {
  return '<div class="pestanas">' + [7, 14, 30].map(n =>
    `<button class="${rangoDias === n ? 'activa' : ''}" data-rango="${n}">Últimos ${n} días</button>`).join('') + '</div>';
}

// Cada barra mide proporcional al valor más alto
function crearBarras(datos) {
  const maximo = Math.max(1, ...datos.map(d => d.total));
  return datos.map(d => `
    <div class="barra">
      <span>${d.nombre}</span>
      <div class="barra-fondo"><div class="barra-relleno" style="width: ${(d.total / maximo) * 100}%"></div></div>
      <b>${d.total}</b>
    </div>`).join('');
}

// ---------- Pantalla y pestañas ----------
function mostrarAdmin() {
  const fecha = new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
  document.getElementById('fechaAdminTexto').textContent = fecha.charAt(0).toUpperCase() + fecha.slice(1);
  mostrarPestanaAdmin(pestanaAdmin);
}

function mostrarPestanaAdmin(nombre) {
  pestanaAdmin = nombre;
  for (const boton of document.querySelectorAll('[data-pestana-admin]')) {
    boton.classList.toggle('activa', boton.dataset.pestanaAdmin === nombre);
  }
  for (const panel of document.querySelectorAll('.panel-admin')) {
    panel.classList.toggle('oculto', panel.dataset.panel !== nombre);
  }
  const dibujar = { resumen: dibujarResumen, ingresos: dibujarIngresos, barberos: dibujarRendimiento, horario: dibujarHorarioGeneral, config: dibujarConfiguracion };
  dibujar[nombre]();
}

// ---------- 1. Resumen del día ----------
function dibujarResumen() {
  const hoy = reservas.filter(r => r.fecha === fechaHoy());
  const completadas = porEstado(hoy, 'completada');
  const citas = hoy.length - porEstado(hoy, 'cancelada').length;

  let html = '<div class="cuadros">' +
    htmlCuadro('Citas del día', citas, 'sin contar canceladas') +
    htmlCuadro('Completadas', completadas.length) +
    htmlCuadro('Pendientes', porEstado(hoy, 'pendiente').length) +
    htmlCuadro('Por revisar', porEstado(hoy, 'por_revisar').length) +
    htmlCuadro('No se presentó', porEstado(hoy, 'ausente').length) +
    htmlCuadro('Ingresos del día', dinero(sumaPrecios(completadas)), 'cortes completados') +
    '</div>';

  html += '<h3>Ahora en turno</h3><div class="ahora-barberos">';
  for (const b of BARBEROS) {
    const pendientes = pendientesDelDia(fechaHoy(), b.id);
    const actual = pendientes[0];
    html += `
      <div class="barbero-ahora">
        ${htmlFoto(b.foto, 'foto-mini foto-persona')}
        <div>
          <b>${b.nombre}</b>
          ${actual
            ? `<p>${escapar(nombreCorto(actual.nombre))}</p><span class="codigo-chico">${codigoReserva(actual)}</span>
               <small>${pendientes.length} pendiente${pendientes.length === 1 ? '' : 's'} hoy</small>`
            : '<p class="gris">Sin citas pendientes</p>'}
        </div>
      </div>`;
  }
  html += '</div>';
  document.getElementById('panelResumen').innerHTML = html;
}

// ---------- 2. Ingresos ----------
function dibujarIngresos() {
const lista = reservasEnRango();
const completadas = porEstado(lista, 'completada');

// Las cancelaciones se cuentan aunque la fecha de la cita sea futura.
const canceladas = porEstado(reservas, 'cancelada');

const porcentaje = lista.length > 0
  ? Math.round(canceladas.length / lista.length * 100)
  : 0;

  // Cargos por cambios de horario y cancelaciones tardías (se muestran aparte de los ingresos)
  let cargos = 0;
  for (const r of lista) cargos += (r.recargo || 0) + (r.cargoCancelacion || 0);

  // Ingresos de cada día del rango
  const dias = [];
  for (let i = rangoDias - 1; i >= 0; i--) {
    const fecha = sumarDias(fechaHoy(), -i);
    dias.push({ fecha: fecha, total: sumaPrecios(completadas.filter(r => r.fecha === fecha)) });
  }
  const maximo = Math.max(1, ...dias.map(d => d.total));
  const columnas = dias.map((d, i) => `
    <div class="col-dia" title="${etiquetaFecha(d.fecha)}: ${dinero(d.total)}">
      <div class="barra-area"><div class="barra-v" style="height: ${(d.total / maximo) * 100}%"></div></div>
      <small>${rangoDias <= 14 || i % 5 === 0 ? etiquetaFecha(d.fecha) : ''}</small>
    </div>`).join('');

  const porServicio = SERVICIOS.map(s => ({ nombre: s.nombre, total: completadas.filter(r => r.servicioId === s.id).length }))
    .sort((a, b) => b.total - a.total);

  document.getElementById('panelIngresos').innerHTML = htmlRango() + `
    <div class="cuadros cuadros-3">
      ${htmlCuadro('Cortes completados', completadas.length, 'servicios realizados')}
      ${htmlCuadro('Ingresos', dinero(sumaPrecios(completadas)), 'estimado')}
      ${htmlCuadro('Cancelaciones', canceladas.length, porcentaje + '% de las citas')}
    </div>
    <div class="dos-columnas">
      <div><h3>Ingresos por día</h3><div class="grafico-dias">${columnas}</div></div>
      <div><h3>Servicios más pedidos</h3>${crearBarras(porServicio)}</div>
    </div>
    ${cargos > 0 ? `<p class="ayuda">Además hay ${dinero(cargos)} en cargos por cambios de horario y cancelaciones tardías (no están incluidos en los ingresos).</p>` : ''}`;
}

// ---------- 3. Rendimiento del barbero ----------
function htmlMetrica(titulo, valor) {
  return `<div class="metrica"><span>${titulo}</span><strong>${valor}</strong></div>`;
}

function dibujarRendimiento() {
  const lista = reservas.filter(r =>
  r.fecha >= sumarDias(fechaHoy(), -(rangoDias - 1))
);
  const capacidad = rangoDias * HORAS.length * 60;   // minutos que un barbero podría atender en el período

  const tarjetas = BARBEROS.map(b => {
    const suyas = lista.filter(r => r.barberoId === b.id);
    const completadas = porEstado(suyas, 'completada');
    let ocupados = 0;
    for (const r of suyas) {
      if (r.estado !== 'cancelada') ocupados += minutosDe(r);
    }
    const ocupacion = Math.min(100, Math.round(ocupados / capacidad * 100));
    return `
      <article class="tarjeta-barbero">
        <div class="cabeza">
          ${htmlFoto(b.foto, 'foto-mini foto-persona')}
          <div><b>${b.nombre}</b><span class="puntaje">${ESTRELLA} ${promedioResenas(b)}</span></div>
        </div>
        <div class="metricas">
          ${htmlMetrica('Cortes', completadas.length)}
          ${htmlMetrica('Ingresos', dinero(sumaPrecios(completadas)))}
          ${htmlMetrica('Cancelaciones', porEstado(suyas, 'cancelada').length)}
          ${htmlMetrica('No se presentó', porEstado(suyas, 'ausente').length)}
        </div>
        <div class="ocupacion">
          <span>Agenda ocupada <b>${ocupacion}%</b></span>
          <div class="barra-fondo"><div class="barra-relleno" style="width: ${ocupacion}%"></div></div>
        </div>
      </article>`;
  }).join('');

  document.getElementById('panelBarberos').innerHTML = htmlRango() + `<div class="rendimiento">${tarjetas}</div>`;
}

// ---------- 4. Horario general de los 3 barberos ----------
function dibujarHorarioGeneral() {
  const citas = reservasDelDia(fechaHorarioAdmin);

  let rejilla = '<div></div>';   // esquina vacía
  for (const b of BARBEROS) {
    const cantidad = citas.filter(c => c.barberoId === b.id).length;
    rejilla += `<div class="cab-barbero">${htmlFoto(b.foto, 'foto-mini foto-persona')}<div><b>${b.nombre}</b><small>${cantidad} cita${cantidad === 1 ? '' : 's'}</small></div></div>`;
  }
  for (const h of HORAS) {
    if (h === 15) rejilla += '<div class="fila-almuerzo">Almuerzo · 2:00 PM a 3:00 PM</div>';
    rejilla += `<div class="hora-fila">${formatearHora(h * 60)}</div>`;
    for (const b of BARBEROS) {
      const c = citas.find(x => x.barberoId === b.id && x.inicio === h * 60);
      rejilla += c
        ? `<button class="celda ${c.estado}" data-celda="${c.id}">
    <b>${escapar(nombreCorto(c.nombre))}</b>
    <small>${buscarServicio(c.servicioId)?.nombre || 'Servicio no encontrado'}</small>
    ${c.estado === 'cancelada' ? '<small>Cancelada</small>' : ''}
    ${c.estado === 'ausente' ? '<small>No se presentó</small>' : ''}
    ${c.estado === 'por_revisar' ? '<small>Por revisar</small>' : ''}
    ${c.estado === 'pendiente' ? `<span data-riesgo-id="${c.id}"><span class="riesgo riesgo-sin">Calculando…</span></span>` : ''}
  </button>`
        : '<div class="celda libre">Libre</div>';
    }
  }

  document.getElementById('panelHorarioAdmin').innerHTML = `
    <div class="botones-dia">${htmlBotonesDia(modoFechaAdmin, 'data-dia-admin')}</div>
    <input id="fechaAdmin" type="date" value="${fechaHorarioAdmin}" class="${modoFechaAdmin === 'otro' ? '' : 'oculto'}">
    <div class="tabla-horario"><div class="rejilla-horario">${rejilla}</div></div>
    <div class="leyenda">
  <span class="l-pendiente">Pendiente</span>
  <span class="l-por-revisar">Por revisar</span>
  <span class="l-completada">Completada</span>
  <span class="l-ausente">No se presentó</span>
  <span class="l-cancelada">Cancelada</span>
</div>`;
  pintarRiesgosHorario();   // PROY: riesgo de cancelación de cada cita pendiente
}

function elegirDiaAdmin(id) {
  modoFechaAdmin = id;
  if (id === 'hoy') fechaHorarioAdmin = fechaHoy();
  if (id === 'manana') fechaHorarioAdmin = sumarDias(fechaHoy(), 1);
  dibujarHorarioGeneral();
}

// Detalles de una cita: el administrador puede corregir cualquier estado.
function abrirDetallesAdmin(id) {
  const r = reservas.find(x => x.id === id);
  if (!r) return;
  const servicio = buscarServicio(r.servicioId);
  const estados = { pendiente: 'Pendiente', por_revisar: 'Por revisar', completada: 'Completada', ausente: 'No se presentó', cancelada: 'Cancelada' };
  const enlace = 'https://wa.me/51' + r.celular + '?text=' + encodeURIComponent(mensajeRecordatorio(r));
  const acciones = r.estado === 'pendiente'
    ? `<a class="btn-whatsapp" href="${enlace}" target="_blank" rel="noopener">${ICONO_WHATSAPP}Enviar recordatorio</a>`
    : '';
  document.getElementById('contenidoModal').innerHTML = `
    <h2>Detalles de la cita</h2>
    <div class="datos-modal">
      <div><small>Cliente</small><b>${escapar(r.nombre)}</b></div>
      <div><small>Celular</small><b>${formatearCelular(r.celular)}</b></div>
      <div><small>Servicio</small><b>${servicio.nombre} · ${dinero(precioDe(r))}</b></div>
      <div><small>Barbero</small><b>${buscarBarbero(r.barberoId).nombre}</b></div>
      <div><small>Horario</small><b>${formatearFecha(r.fecha)} · ${formatearHora(r.inicio)} a ${formatearHora(r.inicio + minutosDe(r))}</b></div>
      <div><small>Código y estado</small><b>${codigoReserva(r)} · ${estados[r.estado] || r.estado}</b></div>
      <div class="instruccion"><small>Instrucción del cliente</small><b>${r.nota ? escapar(r.nota) : 'Sin instrucciones adicionales'}</b></div>
    </div>
    ${r.estado === 'pendiente' ? '<div id="cajaRiesgo" class="caja-riesgo">Calculando riesgo de cancelación…</div>' : ''}
    ${acciones}
    <div class="editor-estado-cita">
      <label for="estado-admin-${r.id}">Actualizar estado de la cita</label>
      <select id="estado-admin-${r.id}" data-estado-admin="${r.id}">
        ${['pendiente','por_revisar','completada','ausente','cancelada'].map(e => `<option value="${e}" ${r.estado === e ? 'selected' : ''}>${estados[e]}</option>`).join('')}
      </select>
      <button type="button" class="btn-detalles" data-guardar-estado-admin="${r.id}">Guardar estado</button>
    </div>`;
  document.getElementById('modal').classList.remove('oculto');
  if (r.estado === 'pendiente') pintarRiesgoModal(r);   // PROY
}

function confirmarCancelarCita(id) {
  const r = reservas.find(x => x.id === id);
  document.getElementById('contenidoModal').innerHTML = `
    <h2>¿Cancelar esta cita?</h2>
    <p>La cita de <b>${escapar(r.nombre)}</b> (${formatearHora(r.inicio)}, ${buscarBarbero(r.barberoId).nombre}) quedará cancelada y el horario volverá a estar libre. No se cobra ningún cargo al cliente.</p>
    <button type="button" class="btn-peligro" data-cancelar-cita-accion="confirmar" data-id="${r.id}">Sí, cancelar cita</button>
    <button type="button" class="enlace" data-cancelar-cita-accion="volver" data-id="${r.id}">Volver</button>`;
}

// ---------- 5. Configuración ----------
function dibujarConfiguracion() {
  const filasServicios = SERVICIOS.map(s => `
    <div class="config-fila">
      <b>${s.nombre}</b>
      <input type="number" name="precio_${s.id}" min="1" max="999" step="1" value="${s.precio}" aria-label="Precio de ${s.nombre}">
      <input type="number" name="minutos_${s.id}" min="15" max="60" step="5" value="${s.minutos}" aria-label="Duración de ${s.nombre}">
    </div>`).join('');
  const filasClaves = BARBEROS.map(b => `
    <div class="config-fila config-clave">
      ${htmlFoto(b.foto, 'foto-mini foto-persona')}
      <b>${b.nombre}</b>
      <input type="password" name="pin_${b.id}" maxlength="4" inputmode="numeric" autocomplete="off" value="${b.pin}" aria-label="Clave de ${b.nombre}">
    </div>`).join('');

  document.getElementById('panelConfig').innerHTML = `
    <div class="dos-columnas">
      <form id="formServicios" class="config-grupo" novalidate>
        <h3>Servicios</h3>
        <div class="config-fila config-titulos"><span>Servicio</span><span>Precio (S/)</span><span>Minutos</span></div>
        ${filasServicios}
        <p class="ayuda">Duración entre 15 y 60 minutos. Los cambios valen para las nuevas reservas; las citas ya hechas conservan su precio y duración.</p>
        <button type="submit" class="btn-principal">Guardar servicios</button>
        <p id="mensajeServicios" class="mensaje"></p>
      </form>

      <form id="formClaves" class="config-grupo" novalidate>
        <h3>Claves de los barberos</h3>
        ${filasClaves}
        <p class="ayuda">Cada clave tiene 4 números y debe ser distinta para cada barbero.</p>
        <button type="button" class="btn-secundario" data-ver-claves data-visible="0">Mostrar claves</button>
        <button type="submit" class="btn-principal">Guardar claves</button>
        <p id="mensajeClaves" class="mensaje"></p>
      </form>
    </div>

    <div class="config-pie">
      <button id="btnRestaurar" class="btn-secundario">Restaurar precios, duraciones y claves originales</button>
      <button id="btnReiniciar" class="btn-secundario">Restablecer datos de demostración</button>
    </div>
    <p id="mensajeReinicio" class="mensaje"></p>`;
}

function guardarServicios(form) {
  const datos = new FormData(form);
  const nuevos = [];
  for (const s of SERVICIOS) {
    const precio = Number(datos.get('precio_' + s.id));
    const minutos = Number(datos.get('minutos_' + s.id));
    if (!Number.isInteger(precio) || precio < 1 || precio > 999) {
      mostrarMensaje('mensajeServicios', `El precio de "${s.nombre}" debe ser un número entero entre 1 y 999.`, 'error');
      return;
    }
    if (!Number.isInteger(minutos) || minutos < 15 || minutos > 60 || minutos % 5 !== 0) {
      mostrarMensaje('mensajeServicios', `La duración de "${s.nombre}" debe estar entre 15 y 60 minutos (de 5 en 5).`, 'error');
      return;
    }
    nuevos.push({ servicio: s, precio: precio, minutos: minutos });
  }
  for (const n of nuevos) {   // solo se guarda si todo está correcto
    n.servicio.precio = n.precio;
    n.servicio.minutos = n.minutos;
  }
  guardarConfiguracion();
  mostrarMensaje('mensajeServicios', 'Servicios actualizados.', 'exito');
}

function guardarClaves(form) {
  const datos = new FormData(form);
  const pines = BARBEROS.map(b => String(datos.get('pin_' + b.id)).trim());
  if (!pines.every(p => /^\d{4}$/.test(p))) {
    mostrarMensaje('mensajeClaves', 'Cada clave debe tener exactamente 4 números.', 'error');
    return;
  }
  if (new Set(pines).size !== pines.length) {
    mostrarMensaje('mensajeClaves', 'Cada barbero debe tener una clave distinta.', 'error');
    return;
  }
  if (pines.includes(PIN_ADMIN)) {
    mostrarMensaje('mensajeClaves', 'Una clave no puede ser igual a la del administrador.', 'error');
    return;
  }
  BARBEROS.forEach((b, i) => { b.pin = pines[i]; });
  guardarConfiguracion();
  mostrarMensaje('mensajeClaves', 'Claves actualizadas.', 'exito');
}

function alternarClaves(boton) {
  const visibles = boton.dataset.visible === '1';
  for (const input of document.querySelectorAll('#formClaves input')) {
    input.type = visibles ? 'password' : 'text';
  }
  boton.dataset.visible = visibles ? '0' : '1';
  boton.textContent = visibles ? 'Mostrar claves' : 'Ocultar claves';
}

// ---------- Eventos ----------
function configurarEventosAdmin() {
  const admin = document.getElementById('admin');

  admin.addEventListener('click', async (e) => {
    const pestana = e.target.closest('[data-pestana-admin]');
    if (pestana) return mostrarPestanaAdmin(pestana.dataset.pestanaAdmin);

    const rango = e.target.closest('[data-rango]');
    if (rango) {
      rangoDias = Number(rango.dataset.rango);
      return mostrarPestanaAdmin(pestanaAdmin);
    }
    const dia = e.target.closest('[data-dia-admin]');
    if (dia) return elegirDiaAdmin(dia.dataset.diaAdmin);

    const celda = e.target.closest('[data-celda]');
    if (celda) return abrirDetallesAdmin(celda.dataset.celda);

    const claves = e.target.closest('[data-ver-claves]');
    if (claves) return alternarClaves(claves);

    if (e.target.closest('#btnRestaurar')) {
      restaurarConfiguracion();
      dibujarConfiguracion();
      mostrarMensaje('mensajeReinicio', 'Se restauraron los precios, duraciones y claves originales.', 'exito');
    }
    if (e.target.closest('#btnReiniciar') && confirm('Se borrarán las citas y se cargarán datos de ejemplo. ¿Continuar?')) {
      localStorage.removeItem(CLAVE);
      reservas = crearDatosEjemplo();
      guardarReservas();
      mostrarMensaje('mensajeReinicio', 'Datos restablecidos.', 'exito');
    }
  });

  admin.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.id === 'formServicios') guardarServicios(e.target);
    if (e.target.id === 'formClaves') guardarClaves(e.target);
  });

  admin.addEventListener('change', (e) => {
    if (e.target.id === 'fechaAdmin') {
      fechaHorarioAdmin = e.target.value || fechaHoy();
      dibujarHorarioGeneral();
    }
  });

// Dentro de la ventana de detalles: cancelar una cita (con confirmación)
document.getElementById('contenidoModal').addEventListener('click', (e) => {
  const guardarEstado = e.target.closest('[data-guardar-estado-admin]');
  if (guardarEstado) {
    const id = guardarEstado.dataset.guardarEstadoAdmin;
    const selector = document.querySelector(`[data-estado-admin="${id}"]`);
    if (!selector) return;
    cambiarEstado(id, selector.value).then(resultado => {
      if (resultado.error) return mostrarMensaje('mensajeAdmin', resultado.error, 'error');
      cerrarModal();
      mostrarPestanaAdmin(pestanaAdmin);
      mostrarMensaje('mensajeAdmin', 'Estado de la cita actualizado.', 'exito');
    });
    return;
  }
  const cancelar = e.target.closest('[data-cancelar-cita]');

  if (cancelar) {
    return confirmarCancelarCita(cancelar.dataset.cancelarCita);
  }

  const accion = e.target.closest('[data-cancelar-cita-accion]');
  if (!accion) return;

  const id = accion.dataset.id;

  if (accion.dataset.cancelarCitaAccion === 'volver') {
    return abrirDetallesAdmin(id);
  }

  if (accion.dataset.cancelarCitaAccion === 'confirmar') {
    cambiarEstado(id, 'cancelada').then(() => {
      cerrarModal();
      mostrarPestanaAdmin(pestanaAdmin);
    }).catch(error => {
      console.error('Error al cancelar cita:', error);
    });
  }
});
}
