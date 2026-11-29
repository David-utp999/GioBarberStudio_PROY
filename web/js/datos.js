// ===== DATOS: constantes, guardado en localStorage y funciones de fecha/hora =====

// Horas de inicio de las citas (en horas). No hay 14 (2 PM) porque es el almuerzo.
const HORAS = [12, 13, 15, 16, 17, 18, 19, 20];

// Las rutas de imagen apuntan a la carpeta img/. Si falta una foto, la página muestra un ícono.
const SERVICIOS = [
  { id: 'clasico', nombre: 'Corte clásico', minutos: 30, precio: 25, imagen: 'img/servicios/clasico.jpg',
    descripcion: 'Corte tradicional con acabado limpio y natural.' },
  { id: 'fade', nombre: 'Fade / degradado', minutos: 45, precio: 35, imagen: 'img/servicios/fade.jpg',
    descripcion: 'Degradado progresivo con transición suave y detalle.' },
  { id: 'barba', nombre: 'Arreglo de barba', minutos: 30, precio: 20, imagen: 'img/servicios/barba.jpg',
    descripcion: 'Perfilado y recorte de barba para un acabado prolijo.' },
  { id: 'combo', nombre: 'Corte + barba', minutos: 60, precio: 45, imagen: 'img/servicios/combo.jpg',
    descripcion: 'Corte de cabello y arreglo de barba en una sola visita.' },
  { id: 'diseno', nombre: 'Diseño y perfilado', minutos: 45, precio: 30, imagen: 'img/servicios/diseno.jpg',
    descripcion: 'Líneas y detalles para un look más personalizado.' }
];

// Datos de ejemplo (años, frases y reseñas): se reemplazan luego por los reales.
const BARBEROS = [
  { id: 'b1', nombre: 'Dimas', pin: '1111', anios: 5, foto: 'img/barberos/b1.jpg',
    especialidad: 'Cortes clásicos y modernos',
    frase: 'Trabajo para ayudarte a encontrar tu estilo y que salgas del local sintiéndote seguro. Cuéntame qué buscas y lo hacemos realidad.',
    galeria: ['img/galeria/b1-1.jpg', 'img/galeria/b1-2.jpg', 'img/galeria/b1-3.jpg'],
    resenas: [{ autor: 'Marco Huamán', estrellas: 5, texto: 'Salí con el corte que quería, muy atento y puntual.' },
              { autor: 'Renzo Chávez', estrellas: 4, texto: 'Buen ambiente y buen trabajo, volveré.' }] },
  { id: 'b2', nombre: 'Jhon', pin: '2222', anios: 3, foto: 'img/barberos/b2.jpg',
    especialidad: 'Fade y degradados',
    frase: 'Me apasionan los degradados limpios y los detalles. Si quieres un cambio de look o mantener lo tuyo, te asesoro sin compromiso.',
    galeria: ['img/galeria/b2-1.jpg', 'img/galeria/b2-2.jpg', 'img/galeria/b2-3.jpg'],
    resenas: [{ autor: 'Andrés Quispe', estrellas: 5, texto: 'El mejor fade que me han hecho.' },
              { autor: 'Kevin Salazar', estrellas: 5, texto: 'Prolijo y rápido, lo recomiendo.' }] },
  { id: 'b3', nombre: 'Hector', pin: '3333', anios: 4, foto: 'img/barberos/b3.jpg',
    especialidad: 'Barba y perfilado',
    frase: 'Creo que un buen corte empieza escuchando. Ven, relájate y déjame cuidar tu imagen: la barba y el perfilado son lo mío.',
    galeria: ['img/galeria/b3-1.jpg', 'img/galeria/b3-2.jpg', 'img/galeria/b3-3.jpg'],
    resenas: [{ autor: 'Diego Paredes', estrellas: 5, texto: 'Me arregló la barba justo como la pedí.' },
              { autor: 'Fernando Mamani', estrellas: 4, texto: 'Muy detallista, vale la pena.' }] }
];

const PIN_ADMIN = '0000';
const RECARGO_CAMBIO = 5;        // costo en soles por cambiar el día u hora de una reserva
const HORAS_ANTES_CAMBIO = 2;    // el cambio se permite hasta estas horas antes de la cita
const HORAS_CANCELACION_GRATIS = 12;  // cancelar sin costo hasta estas horas antes
const CARGO_CANCELACION_TARDIA = 10;  // cargo si cancela con menos anticipación
const CELULAR_OBLIGATORIO = true; // poner false para que el celular sea opcional
const CLAVE = 'gio_reservas_v7';

// Datos del local (de la ficha del negocio)
const NEGOCIO = {
  direccion: 'Av. Retablo 831, Comas, Lima 15314',
  sede: 'Comas',
  horario: '12:00 PM a 8:00 PM',
  diasAtencion: 'Lunes a Domingo',
  whatsapp: '943488602',
  // Pega aquí los enlaces de tus redes. Las que dejes vacías ('') no se muestran.
  redes: {
    instagram: 'https://www.instagram.com/studiogiosbarber/',
    facebook: '',
    tiktok: 'https://www.tiktok.com/@giosbarberstudio'
  }
};

// Instrucciones de ejemplo que algunos clientes dejan al barbero
const NOTAS_EJEMPLO = [
  'Degradado bajo a los lados y dejar más largo arriba.',
  'Solo repasar los lados y arreglar la barba.',
  'Corte parecido al de la foto que envié por WhatsApp.',
  'Tengo la piel sensible, por favor usar la navaja con cuidado.',
  'Quiero un cambio de look, recomiéndeme algo.'
];

// Nombres de ejemplo para las citas cargadas al inicio
const NOMBRES_EJEMPLO = [
  'Carlos Mendoza Quispe', 'Andrés Torres Huamán', 'Miguel Rojas Flores', 'Luis Pérez Condori',
  'Jorge Salas Vargas', 'Diego Vega Ramos', 'Marco Ruiz Chávez', 'Iván Castro Paredes',
  'Renzo Díaz Mamani', 'Pablo León Cárdenas', 'Julio Sánchez Cruz', 'Víctor Gutiérrez Rivas',
  'Kevin Palomino Ccori', 'Brayan Huanca Soto', 'Anthony Ccahuana Peña', 'Cristian Villanueva Aguilar',
  'Fernando Ortiz Medina', 'Rodrigo Espinoza Lazo', 'Sebastián Quiroz Tello', 'Gonzalo Paucar Zegarra',
  'Álvaro Ramírez Delgado', 'Joel Apaza Núñez', 'Erick Mejía Chuquimia', 'Daniel Cáceres Bravo',
  'Alexis Navarro Ticona', 'Hugo Valdivia Mendoza', 'Nicolás Carrasco Yupanqui', 'Eduardo Alarcón Vilca'
];

// Cada reserva: { id, nombre, celular, servicioId, barberoId, fecha, inicio (en minutos), estado }
// estado puede ser: 'pendiente', 'por_revisar', 'completada', 'ausente' o 'cancelada'
// ---------- Configuración editable: precios, duraciones y claves de los barberos ----------
const CLAVE_CONFIG = 'gio_config_v1';
const CONFIG_ORIGINAL = {   // valores de fábrica (se guardan antes de aplicar los cambios del administrador)
  servicios: SERVICIOS.map(s => ({ id: s.id, precio: s.precio, minutos: s.minutos })),
  pines: BARBEROS.map(b => ({ id: b.id, pin: b.pin }))
};

function aplicarConfiguracion(config) {
  for (const c of config.servicios || []) {
    const servicio = SERVICIOS.find(s => s.id === c.id);
    if (servicio) { servicio.precio = c.precio; servicio.minutos = c.minutos; }
  }
  for (const c of config.pines || []) {
    const barbero = BARBEROS.find(b => b.id === c.id);
    if (barbero) barbero.pin = c.pin;
  }
}

function guardarConfiguracion() {
  localStorage.setItem(CLAVE_CONFIG, JSON.stringify({
    servicios: SERVICIOS.map(s => ({ id: s.id, precio: s.precio, minutos: s.minutos })),
    pines: BARBEROS.map(b => ({ id: b.id, pin: b.pin }))
  }));
}

function restaurarConfiguracion() {
  aplicarConfiguracion(CONFIG_ORIGINAL);
  localStorage.removeItem(CLAVE_CONFIG);
}

try {
  const guardada = JSON.parse(localStorage.getItem(CLAVE_CONFIG));
  if (guardada) aplicarConfiguracion(guardada);
} catch (e) { /* si los datos están dañados, se usan los valores de fábrica */ }

// Precio y duración de una cita: los que tenía al reservar (no cambian si luego se editan los servicios)
function precioDe(r) {
  return r.precio ?? buscarServicio(r.servicioId).precio;
}

function minutosDe(r) {
  return r.minutos ?? buscarServicio(r.servicioId).minutos;
}

let reservas = cargarReservas();

// ---------- Guardado ----------
function cargarReservas() {
  const guardado = localStorage.getItem(CLAVE);
  if (guardado) {
    return JSON.parse(guardado);
  }
  return crearDatosEjemplo();
}

function guardarReservas() {
  localStorage.setItem(CLAVE, JSON.stringify(reservas));
}

function crearDatosEjemplo() {
  const lista = [];
  const contadores = {};   // último número de código de cada barbero (los códigos empiezan en 101)
  let id = 1;
  // Historial de 14 días atrás y 2 días adelante (para que las estadísticas tengan datos)
  for (let dia = -14; dia <= 2; dia++) {
    for (let b = 0; b < BARBEROS.length; b++) {
      for (let i = 0; i < 3; i++) {
        const servicio = SERVICIOS[(dia + 14 + b + i) % SERVICIOS.length];
        let estado = 'completada';
        if (dia >= 0) estado = 'pendiente';
        else if (id % 7 === 0) estado = 'cancelada';
        // El celular de prueba (987654321) es de un mismo cliente: tiene citas pasadas (para reseñar) y una próxima
        const posicion = (id * 11) % NOMBRES_EJEMPLO.length;   // 11 y 28 no comparten divisores: se recorren todos los nombres
        // (una sola cita por día, rotando de barbero, para que nunca coincida con otra a la misma hora)
        const esDePrueba = (dia < 0 && dia % 3 === 0 && b === (-dia / 3) % 3 && i === 0) || (dia === 1 && b === 0 && i === 0);
        lista.push({
          id: id,
          nombre: esDePrueba ? 'Jorge Huamán Salas' : NOMBRES_EJEMPLO[posicion],
          celular: esDePrueba ? '987654321' : '9' + String(10000000 + posicion * 2345678),   // cada cliente siempre tiene el mismo celular
          servicioId: servicio.id,
          minutos: servicio.minutos,
          precio: servicio.precio,
          barberoId: BARBEROS[b].id,
          fecha: sumarDias(fechaHoy(), dia),
          inicio: HORAS[(i * 2 + b) % HORAS.length] * 60,
          estado: estado,
          nota: id % 4 === 0 ? NOTAS_EJEMPLO[id % NOTAS_EJEMPLO.length] : '',
          codigo: formatoCodigo(BARBEROS[b].id, contadores[BARBEROS[b].id] = (contadores[BARBEROS[b].id] || 100) + 1)
        });
        id++;
      }
    }
  }
  return lista;
}

// ---------- Búsquedas ----------
function buscarServicio(id) {
  return SERVICIOS.find(s => s.id === id);
}

function buscarBarbero(id) {
  return BARBEROS.find(b => b.id === id);
}

// ---------- Fechas y horas ----------
function fechaHoy() {
  return new Date().toLocaleDateString('en-CA'); // formato AAAA-MM-DD
}

function sumarDias(fecha, dias) {
  const d = new Date(fecha + 'T12:00:00');
  d.setDate(d.getDate() + dias);
  return d.toLocaleDateString('en-CA');
}

function minutosAhora() {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function formatearFecha(fecha) {
  return new Date(fecha + 'T12:00:00').toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric', month: 'short' });
}

// Convierte minutos a formato AM/PM. Ej: 900 → "3:00 PM"
function formatearHora(minutos) {
  const h = Math.floor(minutos / 60);
  const m = String(minutos % 60).padStart(2, '0');
  const sufijo = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return h12 + ':' + m + ' ' + sufijo;
}

// Evita que un nombre con símbolos raros rompa el HTML
function escapar(texto) {
  const div = document.createElement('div');
  div.textContent = texto;
  return div.innerHTML;
}

// Muestra un mensaje en un <p class="mensaje">. tipo: 'exito' o 'error'
function mostrarMensaje(id, texto, tipo) {
  const p = document.getElementById(id);
  p.textContent = texto;
  p.className = texto ? 'mensaje ' + tipo : 'mensaje';
}

// ---------- Datos del barbero para su perfil ----------

// Reseñas del barbero: las reales (dejadas por clientes) primero, luego las de ejemplo
function resenasDe(barbero) {
  const reales = reservas
    .filter(r => r.barberoId === barbero.id && r.resena)
    .sort((x, y) => y.resena.fecha.localeCompare(x.resena.fecha))
    // El autor se muestra con nombre y primer apellido (las dos primeras palabras)
    .map(r => ({ autor: r.nombre.trim().split(/\s+/).slice(0, 2).join(' '), estrellas: r.resena.estrellas, texto: r.resena.texto, ejemplo: false }));
  const ejemplo = barbero.resenas.map(r => ({ ...r, ejemplo: true }));
  return reales.concat(ejemplo);
}

function promedioResenas(barbero) {
  const lista = resenasDe(barbero);
  let suma = 0;
  for (const r of lista) suma += r.estrellas;
  return (suma / lista.length).toFixed(1);
}

function textoPresentacion(barbero) {
  return `Hola, soy ${barbero.nombre}. Llevo ${barbero.anios} años haciendo cortes. ${barbero.frase}`;
}

// Código corto para identificar la reserva. Ej: GIO-0042
// Código de la reserva: GIO + inicial del barbero + número consecutivo de ese barbero. Ej: GIO-D137, GIO-H102
function formatoCodigo(barberoId, numero) {
  return 'GIO-' + buscarBarbero(barberoId).nombre[0].toUpperCase() + String(numero).padStart(3, '0');
}

// El siguiente código libre de un barbero (el número más alto + 1)
function nuevoCodigo(barberoId) {
  let mayor = 100;
  for (const r of reservas) {
    if (r.barberoId === barberoId && r.codigo) {
      mayor = Math.max(mayor, parseInt(r.codigo.slice(5), 10) || 0);   // "GIO-D137" → 137
    }
  }
  return formatoCodigo(barberoId, mayor + 1);
}

function codigoReserva(reserva) {
  return reserva.codigo;
}

// Celular con espacios cada 3 números y máximo 9 dígitos. Ej: 931321321 → 931 321 321
function formatearCelular(texto) {
  let digitos = String(texto).replace(/\D/g, '');
  if (digitos.length > 9 && digitos.startsWith('51')) {
    digitos = digitos.slice(2);   // por si pegan el número con el código +51
  }
  return digitos.slice(0, 9).replace(/(\d{3})(?=\d)/g, '$1 ');
}

// Fecha corta como Día/Mes. Ej: 2026-10-15 → 15/10 (se usa en las fechas de "Mi reserva")
function etiquetaFecha(fecha) {
  const partes = fecha.split('-');
  return partes[2] + '/' + partes[1];
}
