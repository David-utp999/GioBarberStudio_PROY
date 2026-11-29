// ===== LÓGICA DE RESERVAS: disponibilidad y creación de citas =====

// ¿Este barbero está libre en ese horario? (revisa que no se cruce con otra cita)
// ignorarId: al cambiar una cita, ella misma no debe bloquear su nuevo horario
function barberoLibre(barberoId, fecha, inicio, minutos, ignorarId) {
  const fin = inicio + minutos;
  for (const r of reservas) {
    if (r.id === ignorarId || r.barberoId !== barberoId || r.fecha !== fecha || r.estado === 'cancelada') continue;
    const finOtra = r.inicio + minutosDe(r);
    if (inicio < finOtra && fin > r.inicio) {
      return false; // se cruza
    }
  }
  return true;
}

// ¿Se puede reservar a esa hora? (no en el pasado y con barbero libre)
function horaDisponible(barberoId, fecha, inicio, minutos, ignorarId) {
  if (fecha < fechaHoy()) return false;
  if (fecha === fechaHoy() && inicio <= minutosAhora()) return false;

  if (barberoId === 'cualquiera') {
    return BARBEROS.some(b => barberoLibre(b.id, fecha, inicio, minutos, ignorarId));
  }
  return barberoLibre(barberoId, fecha, inicio, minutos, ignorarId);
}

// Valida los datos y guarda la reserva. Devuelve { error } o { reserva }
function crearReserva(datos) {
  const servicio = buscarServicio(datos.servicioId);

  if (datos.nombre.trim() === '' || !servicio || !datos.fecha || datos.inicio === null) {
    return { error: 'Completa todos los campos obligatorios.' };
  }
  // Celular: 9 dígitos y empieza con 9 (si es opcional, solo se valida cuando lo escriben)
  const celular = datos.celular.replace(/\D/g, '');
  if ((CELULAR_OBLIGATORIO || celular !== '') && !/^9\d{8}$/.test(celular)) {
    return { error: 'Ingresa un celular válido de 9 dígitos (ej. 987654321).' };
  }

  // Si eligió "cualquiera", se asigna el primer barbero libre
  let barberoId = datos.barberoId;
  if (barberoId === 'cualquiera') {
    const libre = BARBEROS.find(b => barberoLibre(b.id, datos.fecha, datos.inicio, servicio.minutos));
    barberoId = libre ? libre.id : null;
  }
  if (!barberoId || !horaDisponible(barberoId, datos.fecha, datos.inicio, servicio.minutos)) {
    return { error: 'Ese horario ya no está disponible. Elige otro.' };
  }

  const nueva = {
    id: Date.now(),
    nombre: datos.nombre.trim(),
    celular: celular,
    servicioId: servicio.id,
    minutos: servicio.minutos,   // se guardan para que un cambio de precio no altere esta cita
    precio: servicio.precio,
    barberoId: barberoId,
    fecha: datos.fecha,
    inicio: datos.inicio,
    codigo: nuevoCodigo(barberoId),   // se queda igual aunque luego cambie el horario
    nota: (datos.nota || '').trim().slice(0, 200),   // instrucción opcional para el barbero
    estado: 'pendiente'
  };
  reservas.push(nueva);
  guardarReservas();
  return { reserva: nueva };
}

function cambiarEstado(id, estado) {
  const r = reservas.find(x => x.id === id);
  if (r) {
    r.estado = estado;
    guardarReservas();
  }
}

// Reservas de un día (de un barbero si se indica), ordenadas por hora
function reservasDelDia(fecha, barberoId) {
  return reservas
    .filter(r => r.fecha === fecha && (!barberoId || r.barberoId === barberoId))
    .sort((a, b) => a.inicio - b.inicio);
}

// Cambia SOLO la fecha y la hora de una cita pendiente (el servicio y el barbero se mantienen)
function reprogramarReserva(id, fecha, inicio) {
  const r = reservas.find(x => x.id === id);
  if (!r || r.estado !== 'pendiente') {
    return { error: 'Esta cita ya no se puede cambiar.' };
  }
  if (!puedeCambiarHorario(r)) {
    return { error: `Solo puedes cambiar el horario hasta ${HORAS_ANTES_CAMBIO} horas antes de la cita.` };
  }
  if (!fecha || inicio === null) {
    return { error: 'Elige la nueva fecha y hora.' };
  }
  if (fecha === r.fecha && inicio === r.inicio) {
    return { error: 'Elige un día u hora distinto al actual.' };
  }
  const minutos = minutosDe(r);
  if (!horaDisponible(r.barberoId, fecha, inicio, minutos, r.id)) {
    return { error: 'Ese horario no está disponible. Elige otro.' };
  }
  r.fecha = fecha;
  r.inicio = inicio;
  r.recargo = (r.recargo || 0) + RECARGO_CAMBIO;  // se acumula si cambia más de una vez
  guardarReservas();
  return { reserva: r };
}

// Horas que faltan para la cita (negativo si ya pasó)
function horasHastaCita(r) {
  const inicioCita = new Date(r.fecha + 'T00:00:00');
  inicioCita.setMinutes(r.inicio);
  return (inicioCita - new Date()) / (60 * 60 * 1000);
}

// ¿Todavía se puede cambiar el horario? Solo si faltan al menos HORAS_ANTES_CAMBIO horas
function puedeCambiarHorario(r) {
  return r.estado === 'pendiente' && horasHastaCita(r) >= HORAS_ANTES_CAMBIO;
}

// ¿Cancelar es gratis? Solo si faltan al menos HORAS_CANCELACION_GRATIS horas
function cancelacionGratis(r) {
  return horasHastaCita(r) >= HORAS_CANCELACION_GRATIS;
}

// Cancela una cita pendiente. Si es tarde, registra un cargo. Devuelve { reserva, cargo } o { error }
function cancelarReserva(id) {
  const r = reservas.find(x => x.id === id);
  if (!r || r.estado !== 'pendiente') {
    return { error: 'Esta cita ya no se puede cancelar.' };
  }
  let cargo = 0;
  if (!cancelacionGratis(r)) {
    cargo = CARGO_CANCELACION_TARDIA;
    r.cargoCancelacion = cargo;
  }
  r.estado = 'cancelada';
  guardarReservas();
  return { reserva: r, cargo: cargo };
}

// Guarda la reseña del cliente (solo una por cita, y solo si el servicio fue completado)
function guardarResena(id, estrellas, texto) {
  const r = reservas.find(x => x.id === id);
  if (!r || r.estado !== 'completada') {
    return { error: 'Solo puedes dejar reseña de un servicio completado.' };
  }
  if (r.resena) {
    return { error: 'Ya dejaste una reseña para esta cita.' };
  }
  if (!(estrellas >= 1 && estrellas <= 5)) {
    return { error: 'Elige de 1 a 5 estrellas.' };
  }
  r.resena = { estrellas: estrellas, texto: texto.trim(), fecha: fechaHoy() };
  guardarReservas();
  return { reserva: r };
}
