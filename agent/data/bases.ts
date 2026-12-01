// Los viajes de varias bases (bloque 15), en datos: las maneras de ir de una base a otra y los números de partida, unos
// firmados por el PM el 30-nov y otros a su vista, dicho en cada uno. La forma del viaje con bases está en
// `agent/output/bases.ts`.

/**
 * Cómo se va de una base a la siguiente: en coche y en transporte, con la fuente de rutas; en avión, con la de vuelos;
 * y el ferri, de lo que diga el de moverse con su página. Cada traslado lleva lo que se sabe de cada uno.
 */
export const MODOS_DE_TRASLADO = ["car", "transit", "flight", "ferry"] as const;
export type ModoDeTraslado = (typeof MODOS_DE_TRASLADO)[number];

/**
 * Cuántas bases puede tener un viaje, como mucho: lo que se pide a las fuentes (la búsqueda, el alojamiento, los
 * sitios y cada traslado) se multiplica por ellas, y el techo del viajero solo cuenta la IA. Con más, la puerta 3
 * devuelve la ruta a su asiento para que quite bases (RU2). De partida, seis, a la vista del PM, que no lo ha firmado:
 * su ensayo propuso cinco, y con el tope de diez miradas se miran dos por base hasta cinco bases.
 */
export const BASES_COMO_MUCHO = 6;

/** De cerca se miran dos alojamientos por base (el más barato y el mejor por lo que cuesta): de partida, del PM. */
export const MIRADOS_POR_BASE = 2;

/** Y diez como mucho en todo el viaje, porque mirar es lo que más gasta: de partida, del PM. */
export const MIRADOS_EN_EL_VIAJE = 10;

/**
 * Llegar y volver (15.3): cuántos pares de aeropuertos se piden a cada punta, como mucho, con dos vuelos de ida. Tres
 * y tres, para que llegar y volver juntos no pidan más que la parrilla de un viaje de una base (seis pares). De
 * partida.
 */
export const PARES_POR_PUNTA = 3;

/** Y cuántos para la palanca de recorrer la ruta al revés, a cada punta, solo para las fechas del viaje. */
export const PARES_AL_REVES = 1;

// Los traslados (15.2): lo que el código mide entre dos bases seguidas, y lo más que puede durar uno.

/**
 * Medio día de traslado, en minutos de puerta a puerta por el modo más rápido que se sepa: lo más que puede durar ir
 * de una base a la siguiente. Si no cabe, el de la ruta la rehace con los tiempos medidos. Medio día como mucho lo
 * firmó el PM; cuántos minutos son (240), de partida, a la vista del PM, que no lo ha firmado.
 */
export const MEDIO_DIA_DE_TRASLADO = 240;

/**
 * El avión de un traslado: de cuántos sitios con vuelos se mira alrededor de cada base, cuántos pares se piden como
 * mucho, y los minutos que se cuentan en los aeropuertos (llegar antes, embarcar, salir) para que el vuelo se mida de
 * puerta a puerta, con lo de ir y volver de cada aeropuerto por la cuenta de la casa. De partida, a la vista del PM,
 * que no los ha firmado.
 */
export const VUELO_DE_UN_TRASLADO = { aeropuertos: 2, pares: 2, minutosEnLosAeropuertos: 90 };
