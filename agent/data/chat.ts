// El conductor en el chat (16.3), en datos: sus topes y lo que no puede decir. Son de partida: se ajustan con casos
// reales. Lo que hace la casa con ellos está en `agent/launcher/chat.ts`; su puerta de palabras, en
// `agent/gates/puerta_chat.ts`; su contrato, en `agent/contracts/conductor-chat/`.
//
// Sin nada de Node: la web lo puede leer igual.

import { entera } from "./palabras.ts";

export const CHAT = {
  /** Lo más largo que puede ser un mensaje del viajero, en letras. */
  letrasDeLoDicho: 1000,
  /** Cuántos mensajes puede mandar una cuenta en `horas`, contando todos sus chats: cada uno gasta de su IA. */
  mensajesPorCuenta: 50,
  horas: 24,
  /** Cuántas acciones puede pedir el conductor en un mensaje, como mucho. */
  accionesPorMensaje: 3,
  /** Cuántos mensajes de lo hablado ve el conductor, de los últimos: lo de antes no se le da. */
  habladoQueVe: 12,
  /** Lo más largo que puede ser lo que escribe el conductor, en letras: lo mismo que cualquier otro texto suyo. */
  letrasDeLaRespuesta: 500,
  /** Lo más largo que puede ser su porqué, que es para quien lleva la casa y no se enseña. */
  letrasDelPorque: 400,
  /** Cuántas veces se le devuelve lo que no pasa: una. Si sigue sin pasar, la web lo dice con sus palabras. */
  vueltas: 1,
  /** Lo que se espera al conductor en un mensaje: un turno de chat tiene que ser rápido. */
  segundos: 120,
  /** Cuántos mensajes devuelve la casa de un chat a la web, de los últimos. */
  enLaWeb: 200,
  /** Lo más que pesa una pieza de lo que ve el conductor (su viaje, sus piezas), en bytes: lo de más no se le da. */
  pesoDeUnaPieza: 48 * 1024,
} as const;

/**
 * Las claves que la web pone en palabras en lugar de, o además de, lo que escribe el conductor. Nunca un porqué de
 * dentro: la clave y nada más.
 *
 * - `words_not_shown`: lo que escribió no pasó su puerta de palabras ni a la segunda: no se enseña.
 * - `language_not_shown`: lo escribió en un idioma en el que la casa no sabe mirar las palabras: no se enseña.
 * - `no_answer`: el conductor no contestó, o lo que entregó no tenía forma ni a la segunda: no se hace nada.
 * - `too_many_actions`: pidió más acciones de las que caben en un mensaje: no se hace ninguna.
 */
export const CLAVES_DEL_CHAT = ["words_not_shown", "language_not_shown", "no_answer", "too_many_actions"] as const;
export type ClaveDelChat = (typeof CLAVES_DEL_CHAT)[number];

/**
 * Lo que el conductor no puede decir porque no lo hace: reservar, pagar o dar algo por confirmado. La casa no reserva
 * ni paga; decirlo es prometer. Se suman a las palabras prohibidas de siempre (`agent/data/palabras.ts`).
 */
export const LO_QUE_NO_HACE = [
  {
    patron: entera(
      "(?:I(?:'ve| have)?|we(?:'ve| have)?) (?:booked|reserved|paid|bought)|booking (?:is )?confirmed|" +
        "(?:he|hemos) (?:reservado|pagado|comprado)|(?:ya )?(?:est[áa]|queda) (?:reservad[oa]|pagad[oa])|" +
        "reserva confirmada",
    ),
    porQue: "dice que reserva o paga: la casa no lo hace",
  },
];

/**
 * Unas palabras muy de cada idioma, para saber si un texto está escrito en otro que el que dice. Solo de los idiomas
 * en que se miran las palabras prohibidas (`AVISOS`, en `agent/data/palabras.ts`): de los demás no se sabe.
 */
export const PALABRAS_DE_CADA_IDIOMA: Record<string, readonly string[]> = {
  en: ["the", "and", "you", "your", "is", "are", "to", "of", "for", "with", "this", "that", "can", "it", "what"],
  es: ["el", "la", "los", "las", "de", "que", "y", "en", "tu", "tus", "es", "para", "con", "por", "puedes", "una"],
};

/**
 * Las claves de las pantallas de la web, en un solo sitio: lo que la web dice de lo que tienes delante (`screen.at`),
 * y lo que quiere decir cada una, que la casa le da al conductor con la pantalla (`screen.json`, en `means`). Con una
 * pieza abierta, va también su `ref`: el día (desde 1), la parada o el alojamiento, por su id. La casa admite una
 * clave por su forma, sin lista cerrada: una que no esté aquí le llega sin lo que quiere decir.
 */
export const PANTALLAS_DEL_CHAT = {
  /** El mapa del mundo, con el buscador: aún no hay viaje. */
  world: "the world map, with the search bar: no trip yet",
  /** Empezar: las preguntas con toques y el primer vistazo de un viaje nuevo. */
  start: "starting a trip: the questions and the first look",
  /** El primer vistazo del viaje de ejemplo. */
  first_look: "the first look of the destination",
  /** La investigación, en vivo. */
  research: "the research, live",
  /** Tu viaje en el mapa, con la pestaña de los días y ningún día abierto. */
  trip: "the trip on the map, all its days",
  /** Un día de tu viaje: `ref` es el día, desde 1. */
  day: "one day of the trip; ref is the day, from 1",
  /** Una parada abierta: `ref` es su id. */
  stop: "one stop of the trip; ref is its id",
  /** La pestaña de dónde dormir. */
  stay: "where to sleep, with the three ways",
  /** La ficha de un alojamiento: `ref` es su id. */
  lodging: "the card of one lodging; ref is its id",
  /** La pestaña de tus cuentas, con las palancas. */
  money: "the trip's money, with its levers",
  /** La pestaña de allí: moverte y lo que conviene saber. */
  there: "getting there and around, and what to know",
  /** La pestaña de los avisos. */
  notes: "the trip's notes",
  /** Cerrar: la pestaña de reservar de un viaje cerrado. */
  closing: "closing the trip: today's prices and where to book",
  /** El transporte de tu viaje. */
  transport: "the trip's transport and its options",
  /** Cambiar lo que pediste. */
  change: "changing what was asked for",
  /** Tu guía. */
  guide: "the traveller's guide",
  /** Tu panel: tus viajes. */
  trips: "the traveller's trips",
  /** Tu clave de IA y lo gastado. */
  key: "the AI key and what was spent",
  /** Tu cuenta. */
  account: "the account",
} as const;
