// ===== APP: navegación entre pantallas, login y eventos =====

let sesion = null;          // { rol: 'cliente' | 'barbero' | 'admin', barberoId }
let perfilElegido = null;   // perfil que se está intentando abrir en el login

// Fondo de cada pantalla (las imágenes se configuran en el CSS; ver img/fondos/)
const FONDOS = { 'inicio': 'fondo-inicio', 'login': 'fondo-login', 'cliente': 'fondo-cliente', 'barbero-menu': 'fondo-barbero', 'barbero-horario': 'fondo-barbero', 'admin': 'fondo-admin' };

// Muestra una pantalla y oculta las demás
function mostrarPantalla(id) {
  for (const p of document.querySelectorAll('.pantalla')) {
    p.classList.add('oculto');
  }
  document.getElementById(id).classList.remove('oculto');

  for (const clase of Object.values(FONDOS)) {
    document.body.classList.remove(clase);
  }
  if (FONDOS[id]) document.body.classList.add(FONDOS[id]);
  document.getElementById('inicioExtra').classList.toggle('oculto', id !== 'inicio');   // contenido y pie solo en la portada
  actualizarNavegacion();
}

// La barra de navegación (Reservar cita, Barbero...) solo se ve cuando no hay sesión iniciada
function actualizarNavegacion() {
  document.getElementById('navegacion').classList.toggle('oculto', sesion !== null);
  document.getElementById('navPublico').classList.remove('abierto');
  document.querySelector('.sesion').classList.toggle('oculto', sesion === null);   // sin sesión no hay nada que mostrar ahí
}

// Icono de WhatsApp en un solo color (usa el color del texto del botón)
const ICONO_WHATSAPP = '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M16 30C23.732 30 30 23.732 30 16C30 8.26801 23.732 2 16 2C8.26801 2 2 8.26801 2 16C2 18.5109 2.661 20.8674 3.81847 22.905L2 30L9.31486 28.3038C11.3014 29.3854 13.5789 30 16 30ZM16 27.8462C22.5425 27.8462 27.8462 22.5425 27.8462 16C27.8462 9.45755 22.5425 4.15385 16 4.15385C9.45755 4.15385 4.15385 9.45755 4.15385 16C4.15385 18.5261 4.9445 20.8675 6.29184 22.7902L5.23077 26.7692L9.27993 25.7569C11.1894 27.0746 13.5046 27.8462 16 27.8462Z"/><path d="M12.5 9.49989C12.1672 8.83131 11.6565 8.8905 11.1407 8.8905C10.2188 8.8905 8.78125 9.99478 8.78125 12.05C8.78125 13.7343 9.52345 15.578 12.0244 18.3361C14.438 20.9979 17.6094 22.3748 20.2422 22.3279C22.875 22.2811 23.4167 20.0154 23.4167 19.2503C23.4167 18.9112 23.2062 18.742 23.0613 18.696C22.1641 18.2654 20.5093 17.4631 20.1328 17.3124C19.7563 17.1617 19.5597 17.3656 19.4375 17.4765C19.0961 17.8018 18.4193 18.7608 18.1875 18.9765C17.9558 19.1922 17.6103 19.083 17.4665 19.0015C16.9374 18.7892 15.5029 18.1511 14.3595 17.0426C12.9453 15.6718 12.8623 15.2001 12.5959 14.7803C12.3828 14.4444 12.5392 14.2384 12.6172 14.1483C12.9219 13.7968 13.3426 13.254 13.5313 12.9843C13.7199 12.7145 13.5702 12.305 13.4803 12.05C13.0938 10.953 12.7663 10.0347 12.5 9.49989Z"/></svg>';

// Ventana de ubicación: sede, dirección, horario, mapa y WhatsApp
function abrirUbicacion() {
  const consulta = encodeURIComponent(NEGOCIO.direccion);
  document.getElementById('contenidoModal').innerHTML = `
    <div class="sede">
      <div class="sede-info">
        <small class="sede-etiqueta">Sede</small>
        <h2>${NEGOCIO.sede}</h2>
        <p class="sede-direccion">${NEGOCIO.direccion}</p>
        <a class="btn-whatsapp" href="https://wa.me/51${NEGOCIO.whatsapp}" target="_blank" rel="noopener">${ICONO_WHATSAPP}WhatsApp</a>
        <div class="sede-horario">
          <small>Horario</small>
          <b>${NEGOCIO.diasAtencion}</b>
          <span>${NEGOCIO.horario}</span>
        </div>
      </div>
      <div class="sede-mapa">
        <iframe title="Mapa de ${NEGOCIO.sede}" src="https://www.google.com/maps?q=${consulta}&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
        <a class="sede-abrir" href="https://www.google.com/maps/search/?api=1&query=${consulta}" target="_blank" rel="noopener">Abrir en Maps ↗</a>
      </div>
    </div>`;
  document.querySelector('#modal .modal-caja').classList.add('modal-sede');
  document.getElementById('modal').classList.remove('oculto');
}

// Pie de página: contacto, horario y redes (solo muestra las redes que tengan enlace)
const ICONOS_REDES = {
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none"/></svg>',
  facebook: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 8.5V6.9c0-.7.2-1.2 1.2-1.2H17V2.5h-2.6C11.6 2.5 10.5 4.3 10.5 6.6v1.9H8v3.2h2.5V21.5H14v-9.8h2.6l.4-3.2z"/></svg>',
  tiktok: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.5 3c.3 2.4 1.7 4 4 4.3v3.2c-1.5 0-2.9-.5-4-1.3V15a6 6 0 1 1-6-6c.3 0 .7 0 1 .1v3.3a2.8 2.8 0 1 0 1.8 2.6V3z"/></svg>'
};

// Tarjetas del equipo (usa la lista de barberos que ya existe)
function renderizarEquipo() {
  document.getElementById('equipoGrid').innerHTML = BARBEROS.map(b => `
    <article class="equipo-card revelar">
      <img loading="lazy" src="${b.foto}" alt="${b.nombre}" onerror="this.style.visibility='hidden'">
      <div class="equipo-info">
        <h3>${b.nombre}</h3>
        <span>${b.especialidad}</span>
        <small>${b.anios} años de experiencia</small>
      </div>
    </article>`).join('');
}

function renderizarPie() {
  const redes = Object.entries(NEGOCIO.redes || {}).filter(([, url]) => url);
  const iconos = redes.map(([nombre, url]) =>
    `<a class="pie-red" href="${url}" target="_blank" rel="noopener" aria-label="${nombre}">${ICONOS_REDES[nombre] || nombre}</a>`).join('');
  document.getElementById('pie').innerHTML = `
    <div class="pie-contenido">
      <div class="pie-marca">
        <img src="img/logo.png" alt="Logo de Gio Barbers Studio">
        <b>Gio Barbers Studio</b>
        <span>Precisión, estilo y pasión.</span>
      </div>
      <div class="pie-col">
        <h4>Contacto</h4>
        <p>${NEGOCIO.direccion}</p>
        <p>WhatsApp: <a href="https://wa.me/51${NEGOCIO.whatsapp}" target="_blank" rel="noopener">${formatearCelular(NEGOCIO.whatsapp)}</a></p>
        <p>${NEGOCIO.diasAtencion}: ${NEGOCIO.horario}</p>
      </div>
      <div class="pie-col">
        <h4>Síguenos</h4>
        <div class="pie-redes">
          ${iconos}
          <a class="pie-red pie-wa" href="https://wa.me/51${NEGOCIO.whatsapp}" target="_blank" rel="noopener" aria-label="WhatsApp">${ICONO_WHATSAPP}</a>
        </div>
      </div>
    </div>
    <div class="pie-copy">© ${new Date().getFullYear()} Gio Barbers Studio. Todos los derechos reservados.</div>`;
}

// Las secciones del inicio aparecen suavemente al hacer scroll
// La barra de navegación del inicio se queda arriba y se desenfoca al hacer scroll
function configurarBarraScroll() {
  const alternar = () => document.body.classList.toggle('con-scroll', window.scrollY > 40);
  window.addEventListener('scroll', alternar, { passive: true });
  alternar();
}

function configurarReveal() {
  const elementos = document.querySelectorAll('.revelar');
  if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.documentElement.classList.add('con-reveal');
  const obs = new IntersectionObserver((entradas) => {
    for (const e of entradas) {
      if (e.isIntersecting) { e.target.classList.add('visible'); obs.unobserve(e.target); }
    }
  }, { threshold: 0.15 });
  elementos.forEach((el, i) => { el.style.transitionDelay = (i % 4) * 0.08 + 's'; obs.observe(el); });
}

function entrar(nuevaSesion) {
  sesion = nuevaSesion;
  sessionStorage.setItem('gio_sesion', JSON.stringify(sesion));
  document.getElementById('btnSalir').classList.remove('oculto');

  if (sesion.rol === 'cliente') {
    document.getElementById('textoSesion').textContent = '';   // el cliente solo ve el botón Salir
    mostrarPantalla('cliente');
    nuevaReserva();   // vuelve a leer precios y duraciones (el administrador pudo cambiarlos)
  } else if (sesion.rol === 'barbero') {
    document.getElementById('textoSesion').textContent = '';   // el nombre ya aparece en la bienvenida
    mostrarPantalla('barbero-menu');
    mostrarMenuBarbero();
  } else {
    document.getElementById('textoSesion').textContent = '';   // el cargo ya aparece en la bienvenida
    mostrarPantalla('admin');
    mostrarAdmin();
  }
}

function salir() {
  cerrarTurnoGrande();
  sesion = null;
  sessionStorage.removeItem('gio_sesion');
  document.getElementById('btnSalir').classList.add('oculto');
  document.getElementById('textoSesion').textContent = '';
  nuevaReserva();
  mostrarPestana('reservar');
  mostrarPantalla('inicio');
}

function elegirPerfil(perfil) {
  if (perfil === 'cliente') {
    entrar({ rol: 'cliente' });
    return;
  }
  perfilElegido = perfil;
  document.getElementById('tituloLogin').textContent = perfil === 'admin' ? 'Administrador' : 'Barbero';
  document.getElementById('campoBarbero').classList.toggle('oculto', perfil === 'admin');
  document.getElementById('pin').value = '';
  mostrarMensaje('mensajeLogin', '', '');
  mostrarPantalla('login');
}

function iniciarSesion(evento) {
  evento.preventDefault();
  const pin = document.getElementById('pin').value;

  if (perfilElegido === 'admin') {
    if (pin === PIN_ADMIN) return entrar({ rol: 'admin' });
  } else {
    const id = document.getElementById('barberoLogin').value;
    if (pin === buscarBarbero(id).pin) return entrar({ rol: 'barbero', barberoId: id });
  }
  mostrarMensaje('mensajeLogin', 'PIN incorrecto.', 'error');
}

// ---------- Eventos ----------
function configurarEventos() {
  // Inicio y login
  for (const boton of document.querySelectorAll('[data-perfil]')) {
    boton.onclick = () => elegirPerfil(boton.dataset.perfil);
  }
  document.getElementById('formLogin').onsubmit = iniciarSesion;

  // Barra de navegación: Ubicación y menú desplegable en celulares
  document.getElementById('btnUbicacion').onclick = abrirUbicacion;

  // Quiénes somos / Nuestro equipo / Galería: lleva a esa sección del inicio
  for (const boton of document.querySelectorAll('[data-ancla]')) {
    boton.onclick = () => {
      if (document.getElementById('inicio').classList.contains('oculto')) mostrarPantalla('inicio');
      setTimeout(() => document.getElementById(boton.dataset.ancla).scrollIntoView({ behavior: 'smooth' }), 50);
    };
  }

  // "Mi reserva": entra como cliente y abre directo la pestaña de consulta
  document.getElementById('btnMiReserva').onclick = () => {
    entrar({ rol: 'cliente' });
    mostrarPestana('consultar');
  };

  // "Login": despliega Barbero / Administrador
  const navLogin = document.getElementById('navLogin');
  document.getElementById('btnLogin').onclick = (ev) => {
    ev.stopPropagation();   // evita que se cierre el menú del celular
    const abierto = navLogin.classList.toggle('abierto');
    ev.currentTarget.setAttribute('aria-expanded', abierto);
  };
  document.addEventListener('click', (ev) => {
    if (!navLogin.contains(ev.target)) navLogin.classList.remove('abierto');
  });
  document.getElementById('btnMenu').onclick = () => {
    document.getElementById('navPublico').classList.toggle('abierto');
  };
  document.getElementById('navPublico').addEventListener('click', () => {
    document.getElementById('navPublico').classList.remove('abierto');   // se cierra al elegir una opción
  });
  document.getElementById('btnVolver').onclick = () => mostrarPantalla('inicio');
  document.getElementById('btnSalir').onclick = salir;
  // Cliente
  document.getElementById('tabReservar').onclick = () => mostrarPestana('reservar');
  document.getElementById('tabConsultar').onclick = () => mostrarPestana('consultar');
  document.getElementById('fecha').onchange = alCambiarOpciones;
  document.getElementById('formReserva').onsubmit = enviarReserva;
  document.getElementById('btnBuscar').onclick = buscarDesdeCero;
  document.getElementById('horas').onclick = (e) => {
    const boton = e.target.closest('.hora');
    if (boton && !boton.disabled) {
      horaElegida = Number(boton.dataset.hora);
      for (const h of document.querySelectorAll('#horas .hora')) {
        h.classList.toggle('elegida', h === boton);   // solo cambia la clase: transición suave
      }
      actualizarResumen();
    }
  };
document.getElementById('misCitas').onclick = (e) => {
  const boton = e.target.closest('button');
  if (!boton) return;

  if (boton.dataset.fechaMia) {
    elegirFechaMia(boton.dataset.tipoMia, boton.dataset.fechaMia);
    return;
  }

  if (boton.dataset.cancelar) cancelarCita(boton.dataset.cancelar);
  if (boton.dataset.cambiar) abrirCambio(boton.dataset.cambiar);
  if (boton.dataset.resenar) abrirResena(boton.dataset.resenar);
  if (boton.dataset.pdf) descargarPdf(boton);
};

}

// ---------- Inicio de la app ----------
function iniciar() {
  let opciones = '';
  for (const b of BARBEROS) {
    opciones += `<option value="${b.id}">${b.nombre}</option>`;
  }
  document.getElementById('barberoLogin').innerHTML = opciones;

  iniciarCliente();
  configurarEventosBarbero();
  configurarEventosAdmin();
  if (!CELULAR_OBLIGATORIO) {
    document.getElementById('labelCelular').textContent = 'Celular (opcional)';
  }
  renderizarPie();
  renderizarEquipo();
  configurarBarraScroll();
  configurarReveal();
  configurarEventos();

  // Si ya había una sesión abierta en esta pestaña, se mantiene
  const guardada = sessionStorage.getItem('gio_sesion');
  if (guardada) {
    entrar(JSON.parse(guardada));
  } else {
    mostrarPantalla('inicio');
  }
}


async function iniciarApp() {
  try {
    // Primero carga las reservas reales de Supabase.
    await cargarReservasSupabase();
  } catch (error) {
    console.error('Error al iniciar con Supabase:', error);

    // Evita mostrar las reservas simuladas si falla la conexión.
    reservas = [];
  }

  // Después inicia la aplicación.
  iniciar();
}

iniciarApp();
