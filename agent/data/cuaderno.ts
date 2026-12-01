// El cuaderno de arreglos (16.7): sus topes y sus nombres. Cada asiento tiene el suyo, en la mesa, fuera del
// repositorio. Lo que es del PM (cuántas entradas, cuánto vive una, cuántas veces hacen falta para avisarle) está aquí
// con lo más prudente.

/** La carpeta de la mesa donde viven los cuadernos, uno por asiento, y la lista para el PM. */
export const CUADERNOS = "cuadernos";
/** La lista para el PM: los rojos que se arreglan una y otra vez en un mismo asiento. */
export const PARA_EL_PM = "para-el-pm.json";
/** Cómo se llama el cuaderno en el material de un asiento, y en el del conductor cuando mira ese asiento. */
export const EN_EL_MATERIAL = "house-fixes.json";
export const EN_EL_DEL_CONDUCTOR = "seat-fixes.json";

/** Cuántas entradas guarda el cuaderno de un asiento. Con una más, se va la que hace más que no se vio. */
export const ENTRADAS_POR_ASIENTO = 12;
/** Cuántos rojos de una parada entran, como mucho, de un mismo arreglo: uno por entrada. */
export const ROJOS_POR_ARREGLO = 3;
/** Lo más largo del rojo que se guarda (dónde y qué, ya limpio), en letras. La indicación, la del conductor (400). */
export const LARGO_DEL_ROJO = 240;
/** Cuántos días vale una entrada desde la última vez que se arregló con ella. Después, ni se da ni se guarda. */
export const DIAS_DE_UNA_ENTRADA = 90;
/** De dónde salió cada entrada (viaje, run y puesto): se guardan las últimas, para la prueba que va al PM. */
export const ORIGENES_POR_ENTRADA = 10;
/** Cuántas veces se arregla el mismo rojo en un asiento para que vaya a la lista para el PM. */
export const VECES_PARA_EL_PM = 3;
/** Lo que pesa, como mucho, el cuaderno que se le da a un asiento, en letras. Lo que no cabe, no va. */
export const PESO_AL_ASIENTO = 6000;

/** Lo que pasó con un arreglo al ir al cuaderno, por claves: queda en lo que dejó el conductor de esa llamada. */
export const AL_CUADERNO = [
  // Guardado: la vuelta pasó todas sus puertas, y el rojo y la indicación pasaron su comprobación.
  "saved",
  // La vuelta de más no pasó sus puertas (o no entregó): no es un arreglo.
  "not_fixed",
  // La parada no venía de un rojo de una puerta (el asiento no entregó): el cuaderno solo sale de los rojos.
  "not_from_a_gate",
  // La indicación no pasó su comprobación: llevaba algo del viaje, una cifra, un nombre o una cita.
  "hint_refused",
  // Ninguno de los rojos quedó limpio para guardarse.
  "red_refused",
  // El run no vive en una mesa: no hay dónde guardarlo.
  "no_table",
] as const;
export type AlCuaderno = (typeof AL_CUADERNO)[number];
