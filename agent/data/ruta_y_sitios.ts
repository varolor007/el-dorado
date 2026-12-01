// La ruta y los sitios, con un mensaje (16.6), en datos: las clases de lo que pide cada uno en `rehecho.json`, lo que
// puede llevar tu frase para la ruta, cuántos sitios se enseñan para elegir cuando hay varios con el mismo nombre, y lo
// que lleva de partida un sitio que añades tú. Son de partida y generales: nada es de un destino ni de un caso.

/** La clase de un cambio de la ruta con tus palabras, en lo que pide el momento (`rehecho.json`, campo `pedido`). */
export const UN_CAMBIO_DE_RUTA = "route_change";

/** La clase de un sitio tuyo que no estaba entre tus paradas, en lo que pide el momento. */
export const UN_SITIO_TUYO = "your_sight";

/**
 * Cuántas frases tuyas de antes sobre la ruta se le siguen dando al de la ruta, además de la de ahora: lo que pediste
 * sigue valiendo en las versiones que vengan, y una ruta que se rehace por otra cosa (otras fechas) lo vuelve a leer.
 */
export const FRASES_DE_ANTES = 3;

/** Cuántos sitios con el mismo nombre se enseñan para elegir, como mucho. */
export const SITIOS_PARA_ELEGIR_UNO = 5;

/** Lo más que puede llevar el nombre de un sitio que buscas, en letras. */
export const LARGO_DE_UN_NOMBRE = 80;

/** Lo que lleva de partida ver un sitio que añades tú, en minutos: uno de `MINUTOS_DE_VISITA`. */
export const MINUTOS_DE_UN_SITIO_TUYO = 60;

/**
 * Cuántos sitios tuyos se guardan en un viaje, como mucho: los que añadiste y no estaban entre tus paradas. Y cuántos
 * se pueden añadir así de un viaje en esas horas (cada uno deja una versión). Es de partida y es del PM.
 */
export const SITIOS_TUYOS = { deUnViaje: 20, alDia: 10, horas: 24 };

/**
 * Por qué ir a un sitio que añadiste tú, en el idioma del viajero: la casa no lo sabe, y no lo inventa. Los dos de la
 * web; en otro idioma, en inglés.
 */
export const POR_QUE_UN_SITIO_TUYO: Record<string, string> = {
  en: "You added it.",
  es: "Lo has añadido tú.",
};
