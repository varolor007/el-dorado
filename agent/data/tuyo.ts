// Lo tuyo (16.5), en datos: un alojamiento que has visto tú, la media de los vuelos de los días de alrededor (3.7) y
// la captura de un vuelo que has buscado tú. Son de partida y prudentes: todos son del PM, y se ajustan con casos
// reales. Ninguno lleva el nombre de un sitio, de una fuente de vuelos ni de un comparador concreto.
//
// Sin nada de Node: la web lo puede leer igual.

/**
 * Buscar un alojamiento tuyo por su nombre en la fuente: cuántos se enseñan como mucho para que elijas, cuántas
 * letras tiene como mucho lo que pasas, y hasta dónde se busca alrededor del centro del destino, en metros.
 */
export const TUYO = { candidatos: 5, letras: 200, radio: 30_000, minimoDeLetras: 3 };

/** Cuántas veces se puede buscar un alojamiento tuyo en la fuente, por viaje y en tantas horas: no gasta IA. */
export const BUSQUEDAS_DE_LO_TUYO = { deUnViaje: 20, horas: 24 };

/**
 * Cuántos alojamientos tuyos se pueden añadir a un viaje en tantas horas: cada uno gasta una mirada y rehace las
 * maneras. Como los cambios de alojamiento (8.2).
 */
export const ALOJAMIENTOS_TUYOS = { deUnViaje: 6, horas: 24, enUnViaje: 3 };

/**
 * La media de los días de alrededor (3.7): cuántos días distintos con precio guardado hacen falta para darla. Con
 * menos, no hay media, y el viaje sigue diciendo que no tiene transporte para sus fechas.
 */
export const MEDIA_DE_ALREDEDOR = { minimoDeDias: 2 };

/**
 * La captura de un vuelo: lo más que pesa la imagen que subes (en bytes, antes de pasarla a texto), los tipos que
 * valen (por sus primeros bytes, no por lo que diga quien la manda), el lado mayor y la calidad con que se guarda
 * encogida, y cuántas se pueden subir y leer por viaje en tantas horas.
 */
export const CAPTURA = {
  bytes: 4 * 1024 * 1024,
  tipos: ["png", "jpg", "webp"] as const,
  lado: 1600,
  calidad: 85,
  subidas: { deUnViaje: 10, horas: 24 },
  lecturas: { deUnViaje: 6, horas: 24 },
  /** Vueltas del que lee la captura con lo que salió mal, como mucho, después de la primera. */
  vueltas: 1,
};

/** Lo más que pesa una petición con la captura dentro: la imagen pasada a texto, y algo más. */
export const PESO_DE_LA_CAPTURA = Math.ceil((CAPTURA.bytes * 4) / 3) + 4 * 1024;

/**
 * Cuántas letras tiene como mucho cada texto que copia el que lee la captura: el nombre de una compañía, de una
 * ciudad o de un aeropuerto. Lo que pasa de ahí no es un nombre: no entra.
 */
export const LETRAS_DE_LA_CAPTURA = 60;
