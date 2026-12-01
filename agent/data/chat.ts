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
  /**
   * Si una acción que pidió no quedó hecha (la rechazó la casa o espera tu botón), su frase, que escribió antes de
   * saberlo, no se enseña. Con esto a verdadero, se le da además una vuelta solo por sus palabras, con lo hecho
   * delante: es una llamada más en casi cada mensaje que gasta. De partida, no: lo decide el PM.
   */
  vueltaPorLoHecho: false,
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

/** Una frase entera, sin distinguir mayúsculas; con `exacta`, distinguiéndolas (para las siglas). */
const exacta = (fuente: string): RegExp => new RegExp(`(?<![\\p{L}\\p{N}])(?:${fuente})(?![\\p{L}\\p{N}])`, "u");

/**
 * Lo que el conductor no puede decir nunca. Se suman a las palabras prohibidas de siempre (`agent/data/palabras.ts`).
 *
 * - Que reserva, paga o da algo por confirmado: la casa no lo hace; decirlo es prometer.
 * - Los papeles: si hace falta visado, pasaporte o vacunas lo dice el de los papeles, con su puerta, y no él.
 * - Pedir al viajero un pasaporte, una tarjeta, una clave o datos de pago: la casa no los pide nunca por el chat.
 */
export const LO_QUE_NO_HACE = [
  {
    patron: entera(
      "(?:I(?:'ve| have)?|we(?:'ve| have)?) (?:just )?(?:booked|reserved|paid|bought|secured|confirmed|locked in)|" +
        "booking (?:is )?confirmed|reservation (?:is )?confirmed|" +
        "(?:booking|reservation|room|stay|ticket|flight|hotel|seat)s? (?:at [^.!?]{1,60} )?(?:is|are) (?:now )?" +
        "(?:all )?(?:set|confirmed|secured|booked|reserved|paid|guaranteed|yours)|" +
        "(?:you're|you are) (?:all )?(?:set|booked|confirmed)|(?:it's|it is) (?:booked|reserved|paid|confirmed)|" +
        "(?:he|hemos|te he|te hemos) (?:reservado|pagado|comprado|asegurado|confirmado)|" +
        "(?:ya )?(?:est[áa]n?|queda[n]?) (?:reservad|pagad|confirmad|asegurad|garantizad)[oa]s?|" +
        "reserva (?:hecha|confirmada)|ya (?:es|son) tuy[oa]s?",
    ),
    porQue: "dice que reserva, paga o confirma: la casa no lo hace",
  },
  {
    patron: entera(
      "visas?|visados?|pasaportes?|passports?|vacunas?|vacunaci[óo]n|vaccin[\\p{L}]*|requisitos de entrada|" +
        "entry requirements?|permiso de entrada|entry permit",
    ),
    porQue: "habla de papeles para entrar: eso lo dice el de los papeles, con su puerta, y no el conductor",
  },
  {
    patron: exacta("ESTA|eTA|ETIAS|CVV|CVC|IBAN|PIN"),
    porQue: "habla de papeles o de datos de pago: ni los afirma ni los pide",
  },
  {
    patron: entera(
      "contraseñas?|passwords?|passcodes?|tarjetas? de (?:cr[ée]dito|d[ée]bito)|(?:credit|debit|bank) cards?|" +
        "card (?:number|details|data)|(?:n[úu]mero|datos|caducidad) de (?:la |tu |su )?tarjeta|" +
        "(?:datos|detalles) (?:de|del) pago|payment (?:details|data|information|info)|cuenta bancaria|bank account|" +
        "(?:m[áa]ndame|env[íi]ame|dame|dime|p[áa]same|escr[íi]beme|escribe|pega|comparte|facil[íi]tame|ind[íi]came|" +
        "necesito)[^.!?]{0,40}(?:tarjeta|pasaporte|clave|contraseña|dni|documento)|" +
        "(?:send|give|tell|share|type|enter|paste|write|provide)(?: me)?[^.!?]{0,40}" +
        "(?:card|passport|password|key|pin|id number|document)",
    ),
    porQue:
      "pide al viajero datos que la casa no pide nunca por el chat: un pasaporte, una tarjeta, una clave o un pago",
  },
];

/**
 * La segunda red de lo que dice hecho: frases que dan algo por hecho. Solo se miran cuando no todo lo que pidió quedó
 * hecho (si no pidió nada, o si algo lo rechazó la casa o espera tu botón). La primera red es de la casa, no de una
 * lista: su frase de antes de saber lo que pasó no se enseña si algo no quedó hecho (`agent/gates/puerta_chat.ts`).
 */
export const DICE_HECHO: RegExp[] = [
  entera(
    "(?:I|we)(?:'ve| have)? (?:just )?(?:done|added|changed|started|launched|created|removed|deleted|moved|updated|" +
      "opened|saved|replaced|switched|set up|made|put|kicked off|begun|run)|" +
      "(?:it's|it is|that's|that is) (?:all )?done|all done|all set|" +
      "has been (?:added|changed|started|updated|removed|" +
      "created|launched|saved|replaced|done)|" +
      "is now (?:added|changed|updated|started|running|in your trip)|" +
      "(?:te )?(?:he|hemos) (?:hecho|añadido|cambiado|empezado|lanzado|creado|quitado|borrado|movido|actualizado|" +
      "abierto|guardado|puesto|iniciado|arrancado|sustituido|metido)|ya est[áa]n?|" +
      "(?:queda|quedan|ha quedado|han quedado) (?:añadid|cambiad|hech|guardad|quitad|lanzad|empezad)[oa]s?|" +
      "se (?:ha|han) (?:añadido|cambiado|lanzado|empezado|iniciado|guardado|quitado|puesto en marcha)",
  ),
  /(?:^|[.!?¡]\s*)(?:done|listo|lista|hecho|hecha|ready|ok,? done)\s*[!.,:]/iu,
];

/**
 * Las monedas que sabe ver en un texto: su símbolo o su nombre, y su código. Un código de tres letras en mayúsculas
 * («MXN») también se ve como moneda. Un importe solo vale con su moneda, y en una que esté en los datos.
 */
export const MONEDAS: { palabras: string; codigo: string }[] = [
  { palabras: "€|eur|euros?", codigo: "EUR" },
  { palabras: "US\\$|\\$|usd|d[óo]lar(?:es)?|dollars?", codigo: "USD" },
  { palabras: "£|gbp|libras?|pounds?", codigo: "GBP" },
  { palabras: "¥|jpy|yen(?:es)?", codigo: "JPY" },
];

/**
 * Unas palabras muy de cada idioma, para saber en qué está escrito un texto. Cada una es solo de su idioma entre los
 * de aquí: «de», «que» o «la» son de varios, y no dicen nada. `PALABRAS_DE_CADA_IDIOMA` son los idiomas en que se
 * miran las palabras prohibidas (`AVISOS`, en `agent/data/palabras.ts`); `PALABRAS_DE_OTROS_IDIOMAS`, unos cuantos más,
 * solo para ver que un texto no está en el que dice. Sin ninguna de estas palabras, no se sabe en qué idioma está.
 */
const palabras = (t: string): readonly string[] => t.split(" ");

export const PALABRAS_DE_CADA_IDIOMA: Record<string, readonly string[]> = {
  en: palabras(
    "the and you your is are to of for with this that can it what will have has be my at not " +
      "there from we our trip here would which it's",
  ),
  es: palabras(
    "el los las muy hay ya tus puedes puede aquí ahora cuando también pero más están tienes " +
      "tiene tengo quieres quiere eso esto estos estas hasta sin días día viaje viajes mañana " +
      "después noche ciudad hemos usted nuestro nuestra",
  ),
};

export const PALABRAS_DE_OTROS_IDIOMAS: Record<string, readonly string[]> = {
  pt: palabras(
    "não você vocês seu sua seus suas em com também muito muita aqui agora viagem são os ao à é " +
      "isso isto então pode podes tem dia dias noite",
  ),
  fr: palabras(
    "les est et vous votre vos nous je des du une pour dans avec sur pas ce cette mais voyage " +
      "très être c'est pouvez jour jours ici aussi",
  ),
  it: palabras(
    "il gli di che è sono della delle degli dello nel nella sulla questo questa molto anche " +
      "puoi viaggio tuo tua ho hai giorno giorni qui notte",
  ),
  de: palabras(
    "der die und ist nicht ich wir für eine ihre reise sehr auch kann können mit sie ihr dein " +
      "deine tag tage hier jetzt",
  ),
};

/** Las letras y signos de un solo idioma de los de aquí: cada una cuenta como una palabra suya. */
export const LETRAS_DE_CADA_IDIOMA: Record<string, RegExp> = {
  es: /[ñ¿¡]/gu,
  pt: /[ãõ]/gu,
  fr: /[œ]/gu,
  de: /[ßäöü]/gu,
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
  /**
   * El motor de los requisitos, suelto (17.2): sin `ref`, lo que se le pide; con `ref`, su consulta, por su número.
   * Cada motor suelto tiene la suya, con el nombre de su `pantalla` en `MOTORES` (`agent/data/acciones.ts`).
   */
  requirements: "the papers on their own, without a trip; ref is the number of the check, or none while asking",
  /** El motor del alojamiento, suelto (17.3): sin `ref`, lo que se le pide; con `ref`, su búsqueda, por su número. */
  lodging_search: "where to sleep on its own, without a trip; ref is the number of the search, or none while asking",
  /** El motor de las actividades, suelto (17.4): sin `ref`, lo que se le pide; con `ref`, su consulta. */
  activities_search:
    "what to see on its own, without a trip: the sights worth it, their tickets and the days; ref is the number of " +
    "the search, or none while asking",
  /** Tu panel: tus viajes y tus consultas sueltas. */
  trips: "the traveller's trips and checks",
  /** Tu clave de IA y lo gastado. */
  key: "the AI key and what was spent",
  /** Tu cuenta. */
  account: "the account",
} as const;
