// La ruta, en datos: lo que puede medir una zona donde buscar alojamiento y los topes del asiento de la ruta. Los
// mismos valores que lee el asiento en su contrato; una prueba mira que digan lo mismo.

/** Los radios que puede tener una zona, en metros. */
export const RADIOS = [500, 800, 1200, 1500, 2000, 3000];

export const ZONAS_POR_BASE = 3;
export const ANCLAS_POR_ZONA = 3;
export const CERCA_POR_ZONA = 8;

/** Con más de una base, cada una lleva al menos estas noches. */
export const NOCHES_POR_BASE = 2;

/**
 * En qué va un traslado de la ruta. `transit` es el transporte público que midió la casa sin decir cuál (15.2): el
 * asiento lo copia de `in/transfers.json`.
 */
export const MEDIOS = ["train", "bus", "car", "ferry", "flight", "transit"];

/** Lo más que mide el nombre de una base o de una zona, en letras. Lo dice también el contrato. */
export const LETRAS_DE_UN_NOMBRE = 80;

/** Cuántos sitios de los datos abiertos se le dan al asiento de la ruta. */
export const LUGARES_PARA_LA_RUTA = 60;
