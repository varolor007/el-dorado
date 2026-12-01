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
