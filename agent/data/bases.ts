// Los viajes de varias bases (bloque 15), en datos: las maneras de ir de una base a otra y los números de partida que
// firmó el PM el 30-nov. La forma del viaje con bases está en `agent/output/bases.ts`.

/**
 * Cómo se va de una base a la siguiente: en coche y en transporte, con la fuente de rutas; en avión, con la de vuelos;
 * y el ferri, de lo que diga el de moverse con su página. Cada traslado lleva lo que se sabe de cada uno.
 */
export const MODOS_DE_TRASLADO = ["car", "transit", "flight", "ferry"] as const;
export type ModoDeTraslado = (typeof MODOS_DE_TRASLADO)[number];

/** De cerca se miran dos alojamientos por base (el más barato y el mejor por lo que cuesta): de partida, del PM. */
export const MIRADOS_POR_BASE = 2;

/** Y diez como mucho en todo el viaje, porque mirar es lo que más gasta: de partida, del PM. */
export const MIRADOS_EN_EL_VIAJE = 10;
