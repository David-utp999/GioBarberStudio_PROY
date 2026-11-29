const SUPABASE_URL = 'https://whdfizamrhtbprbyptkz.supabase.co';

const SUPABASE_KEY = 'sb_publishable_NV7FoQN3SG6iVW0Rd5uQhA_E2JIDPry';

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

// ===== CONEXIÓN DE RESERVAS CON SUPABASE =====

// Convierte una reserva de Supabase al formato que utiliza GIO Barbers.
function convertirReservaSupabase(r) {
    const inicio = new Date(r.fecha_hora_inicio);
    const fin = new Date(r.fecha_hora_fin);

    return {
        id: r.id_reserva,
        clienteId: r.id_cliente,
        nombre: r.clientes?.nombre_cliente || '',
        celular: r.clientes?.telefono_cliente || '',
        barberoId: r.id_barbero,
        servicioId: r.id_servicio,

        fecha: [
            inicio.getFullYear(),
            String(inicio.getMonth() + 1).padStart(2, '0'),
            String(inicio.getDate()).padStart(2, '0')
        ].join('-'),

        inicio: inicio.getHours() * 60 + inicio.getMinutes(),
        minutos: Math.round((fin - inicio) / 60000),
        precio: Number(r.monto_servicio),

        estado: r.estado_reserva,
        createdAt: r.created_at,

        // Datos guardados en Supabase.
        codigo: r.codigo_reserva || '',
        nota: r.nota_cliente || '',
        recargo: 0,
        cargoCancelacion: 0
    };
}


// Descarga las reservas guardadas en Supabase.
async function cargarReservasSupabase() {
    const { data, error } = await supabaseClient
        .from('reservas')
        .select(`
            *,
            clientes (
                nombre_cliente,
                telefono_cliente
            )
        `)
        .order('fecha_hora_inicio', { ascending: true });

    if (error) {
        console.error('Error al cargar reservas:', error);
        throw error;
    }

    // Reemplaza los datos de ejemplo por las reservas reales.
    const reservasReales = data.map(convertirReservaSupabase);

    reservas.splice(0, reservas.length, ...reservasReales);

    console.log('Reservas cargadas desde Supabase:', reservas.length);

    return reservas;
}