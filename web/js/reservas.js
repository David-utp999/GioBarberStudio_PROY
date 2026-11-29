
// ===== LÓGICA DE RESERVAS CON SUPABASE =====

// Convierte una fecha y minutos del día en una fecha ISO para Supabase.
function crearFechaHoraISO(fecha, minutos) {
  const [anio, mes, dia] = fecha.split('-').map(Number);

  const hora = Math.floor(minutos / 60);
  const minuto = minutos % 60;

  const fechaLocal = new Date(anio, mes - 1, dia, hora, minuto, 0);

  return fechaLocal.toISOString();
}


// Comprueba si un barbero está libre en ese horario.
function barberoLibre(barberoId, fecha, inicio, minutos, ignorarId) {
  const fin = inicio + minutos;

  for (const r of reservas) {
    if (
      r.id === ignorarId ||
      r.barberoId !== barberoId ||
      r.fecha !== fecha ||
      r.estado === 'cancelada'
    ) continue;

    const finOtra = r.inicio + minutosDe(r);

    if (inicio < finOtra && fin > r.inicio) {
      return false;
    }
  }

  return true;
}


// Comprueba si se puede reservar a esa hora.
function horaDisponible(barberoId, fecha, inicio, minutos, ignorarId) {
  if (fecha < fechaHoy()) return false;

  if (fecha === fechaHoy() && inicio <= minutosAhora()) {
    return false;
  }

  if (barberoId === 'cualquiera') {
    return BARBEROS.some(b =>
      barberoLibre(b.id, fecha, inicio, minutos, ignorarId)
    );
  }

  return barberoLibre(barberoId, fecha, inicio, minutos, ignorarId);
}


// Busca un cliente por celular o lo registra si no existe.
async function obtenerOCrearCliente(nombre, celular) {
  const { data: clienteExistente, error: errorBusqueda } =
    await supabaseClient
      .from('clientes')
      .select('id_cliente, nombre_cliente, telefono_cliente')
      .eq('telefono_cliente', celular)
      .maybeSingle();

  if (errorBusqueda) {
    throw errorBusqueda;
  }

  if (clienteExistente) {
    return clienteExistente;
  }

  const { data: nuevoCliente, error: errorRegistro } =
    await supabaseClient
      .from('clientes')
      .insert({
        nombre_cliente: nombre,
        telefono_cliente: celular
      })
      .select()
      .single();

  if (errorRegistro) {
    throw errorRegistro;
  }

  return nuevoCliente;
}


// Valida los datos y guarda la reserva en Supabase.
async function crearReserva(datos) {
  try {
    const servicio = buscarServicio(datos.servicioId);

    const nombre = (datos.nombre || '').trim();
    const celular = (datos.celular || '').replace(/\D/g, '');

    if (
      nombre === '' ||
      !servicio ||
      !datos.fecha ||
      datos.inicio === null ||
      datos.inicio === undefined
    ) {
      return { error: 'Completa todos los campos obligatorios.' };
    }

    if (
      (CELULAR_OBLIGATORIO || celular !== '') &&
      !/^9\d{8}$/.test(celular)
    ) {
      return {
        error: 'Ingresa un celular válido de 9 dígitos (ej. 987654321).'
      };
    }

    // Actualiza las reservas antes de comprobar la disponibilidad.
    await cargarReservasSupabase();

    // Asigna automáticamente un barbero si se eligió cualquiera.
    let barberoId = datos.barberoId;

    if (barberoId === 'cualquiera') {
      const libre = BARBEROS.find(b =>
        barberoLibre(
          b.id,
          datos.fecha,
          datos.inicio,
          servicio.minutos
        )
      );

      barberoId = libre ? libre.id : null;
    }

    if (
      !barberoId ||
      !horaDisponible(
        barberoId,
        datos.fecha,
        datos.inicio,
        servicio.minutos
      )
    ) {
      return {
        error: 'Ese horario ya no está disponible. Elige otro.'
      };
    }

    // Busca o registra al cliente.
    const cliente = await obtenerOCrearCliente(nombre, celular);

    // Calcula el inicio y fin de la cita.
    const fechaInicio = crearFechaHoraISO(
      datos.fecha,
      datos.inicio
    );

    const fechaFin = crearFechaHoraISO(
      datos.fecha,
      datos.inicio + servicio.minutos
    );

    const codigo = nuevoCodigo(barberoId);

    // Inserta la reserva en Supabase.
    const { data, error } = await supabaseClient
      .from('reservas')
      .insert({
        id_cliente: cliente.id_cliente,
        id_barbero: barberoId,
        id_servicio: servicio.id,
        fecha_hora_inicio: fechaInicio,
        fecha_hora_fin: fechaFin,
        monto_servicio: servicio.precio,
        estado_reserva: 'pendiente',
        codigo_reserva: codigo,
        nota_cliente: (datos.nota || '').trim().slice(0, 200)
      })
      .select(`
        *,
        clientes (
          nombre_cliente,
          telefono_cliente
        )
      `)
      .single();

    if (error) {
      throw error;
    }

    // Convierte la reserva al formato de la página.
    const nueva = convertirReservaSupabase(data);
    nueva.codigo = data.codigo_reserva;
    nueva.nota = data.nota_cliente || '';

    reservas.push(nueva);

    console.log('Reserva guardada en Supabase:', nueva);

    return { reserva: nueva };

  } catch (error) {
    console.error('Error al crear reserva:', error);

    return {
      error: 'No se pudo guardar la reserva. Inténtalo nuevamente.'
    };
  }
}


// Cambia el estado de una reserva en Supabase.
async function cambiarEstado(id, estado) {
  try {
    const { data, error } = await supabaseClient
      .from('reservas')
      .update({ estado_reserva: estado })
      .eq('id_reserva', id)
      .select(`
        *,
        clientes (
          nombre_cliente,
          telefono_cliente
        )
      `)
      .single();

    if (error) throw error;

    const actualizada = convertirReservaSupabase(data);
    const posicion = reservas.findIndex(r => r.id === id);

    if (posicion !== -1) {
      reservas[posicion] = {
        ...reservas[posicion],
        ...actualizada
      };
    }

    return { reserva: actualizada };

  } catch (error) {
    console.error('Error al cambiar estado:', error);
    return { error: 'No se pudo actualizar el estado de la reserva.' };
  }
}


// Reservas de un día, ordenadas por hora.
function reservasDelDia(fecha, barberoId) {
  return reservas
    .filter(r =>
      r.fecha === fecha &&
      (!barberoId || r.barberoId === barberoId)
    )
    .sort((a, b) => a.inicio - b.inicio);
}


// Cambia la fecha y hora de una cita pendiente.
async function reprogramarReserva(id, fecha, inicio) {
  try {
    await cargarReservasSupabase();

    const r = reservas.find(x => x.id === id);

    if (!r || r.estado !== 'pendiente') {
      return { error: 'Esta cita ya no se puede cambiar.' };
    }

    if (!puedeCambiarHorario(r)) {
      return {
        error: `Solo puedes cambiar el horario hasta ${HORAS_ANTES_CAMBIO} horas antes de la cita.`
      };
    }

    if (!fecha || inicio === null || inicio === undefined) {
      return { error: 'Elige la nueva fecha y hora.' };
    }

    if (fecha === r.fecha && inicio === r.inicio) {
      return { error: 'Elige un día u hora distinto al actual.' };
    }

    const minutos = minutosDe(r);

    if (
      !horaDisponible(r.barberoId, fecha, inicio, minutos, r.id)
    ) {
      return { error: 'Ese horario no está disponible. Elige otro.' };
    }

    const fechaInicio = crearFechaHoraISO(fecha, inicio);
    const fechaFin = crearFechaHoraISO(fecha, inicio + minutos);

    const { data, error } = await supabaseClient
      .from('reservas')
      .update({
        fecha_hora_inicio: fechaInicio,
        fecha_hora_fin: fechaFin
      })
      .eq('id_reserva', id)
      .select(`
        *,
        clientes (
          nombre_cliente,
          telefono_cliente
        )
      `)
      .single();

    if (error) throw error;

    const actualizada = convertirReservaSupabase(data);

    actualizada.codigo = r.codigo;
    actualizada.nota = r.nota;
    actualizada.recargo = (r.recargo || 0) + RECARGO_CAMBIO;

    const posicion = reservas.findIndex(x => x.id === id);

    if (posicion !== -1) {
      reservas[posicion] = actualizada;
    }

    return { reserva: actualizada };

  } catch (error) {
    console.error('Error al reprogramar:', error);
    return { error: 'No se pudo reprogramar la reserva.' };
  }
}


// Horas que faltan para la cita.
function horasHastaCita(r) {
  const inicioCita = new Date(r.fecha + 'T00:00:00');
  inicioCita.setMinutes(r.inicio);

  return (inicioCita - new Date()) / (60 * 60 * 1000);
}


// Comprueba si todavía se puede cambiar el horario.
function puedeCambiarHorario(r) {
  return (
    r.estado === 'pendiente' &&
    horasHastaCita(r) >= HORAS_ANTES_CAMBIO
  );
}


// Comprueba si cancelar es gratis.
function cancelacionGratis(r) {
  return horasHastaCita(r) >= HORAS_CANCELACION_GRATIS;
}


// Cancela una cita pendiente en Supabase.
async function cancelarReserva(id) {
  const r = reservas.find(x => x.id === id);

  if (!r || r.estado !== 'pendiente') {
    return { error: 'Esta cita ya no se puede cancelar.' };
  }

  let cargo = 0;

  if (!cancelacionGratis(r)) {
    cargo = CARGO_CANCELACION_TARDIA;
  }

  const resultado = await cambiarEstado(id, 'cancelada');

  if (resultado.error) {
    return resultado;
  }

  const actualizada = reservas.find(x => x.id === id);

  if (actualizada) {
    actualizada.cargoCancelacion = cargo;
  }

  return {
    reserva: actualizada,
    cargo: cargo
  };
}


// Guarda una reseña en la reserva durante la sesión actual.
function guardarResena(id, estrellas, texto) {
  const r = reservas.find(x => x.id === id);

  if (!r || r.estado !== 'completada') {
    return {
      error: 'Solo puedes dejar reseña de un servicio completado.'
    };
  }

  if (r.resena) {
    return { error: 'Ya dejaste una reseña para esta cita.' };
  }

  if (!(estrellas >= 1 && estrellas <= 5)) {
    return { error: 'Elige de 1 a 5 estrellas.' };
  }

  r.resena = {
    estrellas: estrellas,
    texto: texto.trim(),
    fecha: fechaHoy()
  };

  guardarReservas();

  return { reserva: r };
}