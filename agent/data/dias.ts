// El día a día, en datos: lo que puede decir el asiento que elige los sitios y los topes de un día. Los mismos
// valores que lee el asiento en su contrato; una prueba mira que digan lo mismo.

/** Lo que puede llevar una visita, en minutos. */
export const MINUTOS_DE_VISITA = [30, 45, 60, 90, 120, 180, 240];

export const RESERVAR = ["yes", "no", "unknown"];

/** Lo imprescindible es raro: como mucho, tantos por noche. */
export const IMPRESCINDIBLES_POR_NOCHE = 2;

/**
 * Cuántos sitios de los datos abiertos se le dan a elegir al asiento: tantos por noche, con un suelo y un techo. Una
 * noche no necesita sesenta sitios, y tres semanas no caben en sesenta.
 */
export const SITIOS_POR_NOCHE = 20;
export const SITIOS_PARA_ELEGIR = { minimo: 20, maximo: 120 };

/**
 * De cuánto se tiene que hablar de un sitio para traerlo: en cuántos idiomas tiene artículo. Se empieza pidiendo
 * mucho; si el destino es pequeño y no salen bastantes sitios, se pide menos, hasta lo que tenga un solo artículo.
 */
export const ESCALERA_DE_ENLACES = [5, 2, 1];
export const SITIOS_QUE_BASTAN = 25;

/** Lo que cabe en un día entero, en minutos, contando las visitas y lo que se anda entre ellas. */
export const DIA_ENTERO = 600;

/**
 * Lo más que se anda de una parada a la siguiente, en metros. Más allá no se manda a nadie a pie: ese trayecto se
 * hace con lo que haya que coger. Es el mismo tope que el de andar en `moverse.ts`.
 */
export const SALTO_MAXIMO = 3500;

/** Cuántas paradas caben en un día, y cuántos minutos de visita, con cada ritmo. Son de partida. */
export const CABE = {
  calm: { paradas: 3, minutos: 240 },
  normal: { paradas: 5, minutos: 360 },
  full: { paradas: 7, minutos: 480 },
};

/**
 * Lo cerca que tiene que estar una parada, en línea recta, del centro de un día para juntarse con él. Es más corto
 * que el salto máximo: junta lo que está al lado, y el salto máximo es lo que no se pasa nunca.
 */
export const CERCA_DE_UN_DIA = 2000;

/**
 * Si más de esta parte de lo elegido se queda fuera por lejos, es que desde una sola base no se llega, ni cogiendo
 * algo: el viaje pide dormir en más de un sitio.
 */
export const DEMASIADO_LEJOS = 0.5;

/**
 * Por qué una parada no está en ningún día: el viajero la quitó, queda lejos de las demás, no cabe en los días, o
 * cierra los días en los que cabría (lo dicen sus entradas, 14.4).
 */
export const MOTIVOS_DE_FUERA = ["removed", "far", "full", "closed"] as const;

/**
 * Los viajes de varias bases (15.5): alrededor de cada base se piden sus sitios en este radio, en metros, desde su
 * centro y desde el borde de cada una de sus zonas: lo que se alcanza en una excursión de un día. De partida, a la
 * vista del PM, que no lo ha firmado.
 */
export const ALREDEDOR_DE_UNA_BASE = 30_000;

/**
 * Y nunca más lejos que esto del centro de la base, en metros, por grandes que sean sus zonas: lo que se pide a los
 * datos abiertos tiene tope. Una caja de este lado cabe en un solo trozo de los que se piden de una vez. De partida,
 * a la vista del PM, que no lo ha firmado.
 */
export const ALREDEDOR_COMO_MUCHO = 60_000;
