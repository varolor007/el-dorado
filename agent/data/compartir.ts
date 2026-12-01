// Compartir un viaje (11.5), en números y en listas: lo que dura un enlace, lo largo que es su secreto y lo que sale,
// y lo que no sale nunca, en un viaje compartido. Sin nada de Node: la web y las pruebas lo leen igual.
//
// Los números son de partida, a la vista del PM: los treinta días los pidió el encargo del punto como del PM, y se
// cambian aquí. El freno de quien abre enlaces va con los demás de la puerta, en `frenos.ts` (`compartidos`).

/** Lo que vale un enlace desde que se crea: después deja de abrir, igual que uno quitado. */
export const DIAS_DE_UN_ENLACE = 30;

/**
 * Los bytes al azar del secreto de un enlace, del generador seguro del sistema: 32 bytes son 256 bits, que no se
 * adivinan ni se recorren. Escrito en base64url, sin relleno, son 43 letras, como la llave de una sesión.
 */
export const BYTES_DEL_SECRETO = 32;
export const FORMA_DEL_SECRETO = /^[A-Za-z0-9_-]{43}$/;

/** Cuántas fotos de cada alojamiento salen, como mucho: las primeras, que son las de la habitación de ese precio. */
export const FOTOS_DE_UN_ALOJAMIENTO = 6;

/**
 * Lo que sale en un viaje compartido, campo a campo: la foto la arma la casa con esta lista (`fotoCompartida`, en
 * `agent/output/compartido.ts`), nunca copiando el viaje entero. Solo datos: nombres, números, fechas, puntos, fotos
 * con su autor y claves; ninguna frase escrita para el dueño.
 */
export const LO_QUE_SALE = [
  "destination: name, country, point and map box",
  "dates: check-in and check-out",
  "how many travel: adults and how many children (never their ages), and rooms",
  "the pace and the days, each with its stops in order",
  "each stop: name, kind, point, minutes, must-see, best time, booking needed, photo with author and licence",
  "the walking table between points (distances and minutes), and the days a sight closes",
  "where you sleep: the lodgings of the three ways and the one chosen; name, point, stars, score, reviews, room, " +
    "price with its date, up to six photos and the zone",
  "how you get there: the transports of the three ways; kind, from, to, dates, stops and price with its date",
  "the three ways: their lodging, their transport and their total; with several bases, each base and its part",
  "the bases, their nights and the transfers between them, with what each mode takes and costs, and which base " +
    "each stop and lodging belongs to, so the days are shared out as the owner sees them",
  "for a transfer by car or public transport, the Google Maps link from one base to the next, built from their " +
    "two points; never the link of a plane or a ferry",
  "what the owner chose: the way, the lodging, the transport, the pace and the stops removed, added or moved",
  "a closed trip: with which way, its total and the day it was closed",
  "until when the link works",
] as const;

/** Lo que no sale nunca, se arme como se arme la foto. Las pruebas buscan cada cosa en la respuesta, como texto. */
export const LO_QUE_NO_SALE = [
  "the owner's email and account, and their password",
  "the owner's AI key and what the AI has spent",
  "the chat with the conductor",
  "the owner's written words: quotes, messages and what was understood",
  "any sentence written by an AI for the owner: why a stop, what a way wins or loses, the levers, the doubts",
  "the travellers' passports, the children's ages and the papers table",
  "the flight screenshot and what was read from it, and the mark that a lodging or a flight is the owner's own, " +
    "with what it does not meet; the chosen lodging and flight still show, without that mark",
  "the internal warnings, the research record and its events",
  "the date warnings and their pages",
  "the booking links and the prices of the closing day, one by one",
  "any identifier of the house: the trip number, its folder, its version, its owner",
] as const;
