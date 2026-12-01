// El chat con el conductor (16.4), sin pantalla: lo que la web le dice de lo que tienes delante, cómo lee lo hablado
// que le da la casa, dónde se ve lo que hizo cada acción y si cambia tu viaje. Sin React y sin nada de Node: lo usan
// la pieza del chat (`piezas/Chat.tsx`), sus ganchos (`lib/usarChat.ts`) y sus pruebas.
//
// La casa del chat (16.3) contesta con esta forma:
// - `POST /chat` con `{ trip, screen: { at, ref }, said }`: 202 con `{ n }`, o un error con su clave.
// - `GET /chat?trip=<id>` (sin `trip`, lo hablado sin viaje): `{ messages, working, spent }`.
// - `POST /chat/botones/<id>` con `{ ceiling }`: pulsa tu botón. 202, o un error con su clave.

import { ACCIONES } from "../../../agent/data/acciones.ts";

/**
 * Las claves de las pantallas, en un solo sitio: es lo que la web le dice al conductor de lo que tienes delante
 * (`screen.at`). Con una pieza abierta, va también su `ref`: el día (desde 1), la parada o el alojamiento, por su id.
 */
export const PANTALLAS = {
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
export type ClaveDePantalla = keyof typeof PANTALLAS;
export const CLAVES_DE_PANTALLA = Object.keys(PANTALLAS) as ClaveDePantalla[];

/** Las pantallas que no van sobre el mapa: en el móvil, el chat se pone donde no tape lo que miras. */
const SIN_MAPA: ReadonlySet<ClaveDePantalla> = new Set(["guide", "trips", "key", "account"]);
export const conMapa = (at: ClaveDePantalla | null): boolean => at !== null && !SIN_MAPA.has(at);

/** Lo que tienes delante: tu viaje (si lo hay), la pantalla y la pieza abierta. */
export type LoQueTienesDelante = { trip: string | null; at: ClaveDePantalla; ref: string | null };

/** Lo que dice la pantalla del mapa de dónde estás, para sacar de ahí su clave. */
export type EnElPlan = {
  etapa: "mundo" | "vistazo" | "vivo" | "viaje" | "preguntas" | "casa";
  pestana: "days" | "stay" | "money" | "there" | "notes" | "book";
  /** El día abierto, desde 0; null si se ven todos. */
  dia: number | null;
  parada: string | null;
  /** El alojamiento cuya ficha está abierta. */
  ficha: string | null;
  transporte: boolean;
  cambios: boolean;
};

const DE_LA_PESTANA: Record<EnElPlan["pestana"], ClaveDePantalla> = {
  days: "trip",
  stay: "stay",
  money: "money",
  there: "there",
  notes: "notes",
  book: "closing",
};

/** La clave de la pantalla del mapa, y su pieza abierta: lo más concreto que tienes delante gana. */
export function pantallaDelPlan(p: EnElPlan): { at: ClaveDePantalla; ref: string | null } {
  if (p.cambios) return { at: "change", ref: null };
  if (p.etapa === "mundo") return { at: "world", ref: null };
  if (p.etapa === "preguntas") return { at: "start", ref: null };
  if (p.etapa === "vistazo") return { at: "first_look", ref: null };
  if (p.etapa === "vivo" || p.etapa === "casa") return { at: "research", ref: null };
  if (p.ficha !== null) return { at: "lodging", ref: p.ficha };
  if (p.transporte) return { at: "transport", ref: null };
  if (p.parada !== null) return { at: "stop", ref: p.parada };
  if (p.dia !== null && p.pestana === "days") return { at: "day", ref: String(p.dia + 1) };
  return { at: DE_LA_PESTANA[p.pestana], ref: null };
}

// ---------- lo hablado, como lo da la casa

export type EstadoDeAccion = "done" | "refused" | "your_button";
export type BotonDelChat = { id: string; impact: Record<string, unknown>; expires: string };
export type AccionDelChat = {
  key: string;
  state: EstadoDeAccion;
  why: string | null;
  button: BotonDelChat | null;
  /** Entre qué se puede elegir, si no se hizo porque había varios con el mismo nombre (16.6). */
  options?: { id: string; name: string }[];
};
export type Mensaje = {
  n: number;
  who: "you" | "dorado";
  at: string;
  text: string | null;
  keys: string[];
  actions: AccionDelChat[];
};
export type LoHablado = { messages: Mensaje[]; working: boolean; spent: { usd: number; known: boolean } };

const objeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const texto = (x: unknown): x is string => typeof x === "string";
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

function accionQueVale(x: unknown): AccionDelChat | null {
  if (!objeto(x) || !texto(x.key) || !["done", "refused", "your_button"].includes(x.state as string)) return null;
  let button: BotonDelChat | null = null;
  const b = x.button;
  if (objeto(b) && texto(b.id) && ID.test(b.id) && texto(b.expires) && !Number.isNaN(Date.parse(b.expires)))
    button = { id: b.id, impact: objeto(b.impact) ? b.impact : {}, expires: b.expires };
  const options = Array.isArray(x.options)
    ? x.options
        .filter((o): o is { id: string; name: string } => objeto(o) && texto(o.id) && texto(o.name))
        .slice(0, 5)
        .map((o) => ({ id: o.id.slice(0, 80), name: o.name.slice(0, 80) }))
    : [];
  return {
    key: x.key,
    state: x.state as EstadoDeAccion,
    why: texto(x.why) ? x.why : null,
    button,
    ...(options.length > 0 ? { options } : {}),
  };
}

function mensajeQueVale(x: unknown): Mensaje | null {
  if (!objeto(x) || typeof x.n !== "number" || !Number.isInteger(x.n)) return null;
  if (x.who !== "you" && x.who !== "dorado") return null;
  const acciones = Array.isArray(x.actions) ? x.actions.map(accionQueVale) : [];
  return {
    n: x.n,
    who: x.who,
    at: texto(x.at) ? x.at : "",
    text: texto(x.text) && x.text.trim() !== "" ? x.text : null,
    keys: Array.isArray(x.keys) ? x.keys.filter(texto) : [],
    // Lo que tú dices no lleva acciones: solo las del conductor.
    actions: x.who === "you" ? [] : acciones.filter((a): a is AccionDelChat => a !== null),
  };
}

/**
 * Lo hablado, como lo da la casa, comprobado: lo que no tiene su forma se queda fuera, y si el todo no la tiene, null.
 * En el orden de sus números.
 */
export function loHabladoQueVale(cuerpo: unknown): LoHablado | null {
  if (!objeto(cuerpo) || !Array.isArray(cuerpo.messages)) return null;
  const messages = cuerpo.messages
    .map(mensajeQueVale)
    .filter((m): m is Mensaje => m !== null)
    .sort((a, b) => a.n - b.n);
  const s = objeto(cuerpo.spent) ? cuerpo.spent : {};
  const usd = typeof s.usd === "number" && Number.isFinite(s.usd) && s.usd >= 0 ? s.usd : 0;
  return { messages, working: cuerpo.working === true, spent: { usd, known: s.known !== false } };
}

/** Si una acción cambia tu viaje: las que no solo leen. Una clave que no está en la lista, por si acaso, también. */
export function cambiaElViaje(clave: string): boolean {
  const a = ACCIONES.find((x) => x.clave === clave);
  return a === undefined || !a.lee;
}

/** Las acciones hechas que cambian tu viaje, cada una por su mensaje y su sitio: para saber cuándo hay una nueva. */
export function hechasQueCambian(h: LoHablado): string[] {
  return h.messages.flatMap((m) =>
    m.actions.flatMap((a, i) => (a.state === "done" && cambiaElViaje(a.key) ? [`${m.n}:${i}`] : [])),
  );
}

/** Si tu botón ya no vale. */
export function caducado(expires: string, ahora: number): boolean {
  const hasta = Date.parse(expires);
  return Number.isNaN(hasta) || hasta <= ahora;
}

const PESTANA_DE: Record<string, string> = {
  day_message: "days",
  look_tickets: "days",
  change_route: "days",
  add_sight: "days",
  remove_sight: "days",
  sleep_here: "stay",
  cross_tastes: "stay",
  other_lodging: "stay",
  ask_lodging: "stay",
  find_own_lodging: "stay",
  add_own_lodging: "stay",
  close: "book",
  close_go_on: "book",
};
const AL_TRANSPORTE = new Set([
  "search_transport",
  "choose_transport",
  "flight_screenshot",
  "add_own_flight",
  "own_flight_state",
  "transport",
]);

/**
 * Dónde se ve lo que hizo una acción: la dirección de la pantalla que lo enseña, o null si no tiene ninguna todavía.
 * Con `lang`, la dirección lo lleva, para seguir en tu idioma.
 */
export function dondeSeVe(clave: string, trip: string | null, lang: string | null = null): string | null {
  const conIdioma = (ruta: string): string =>
    lang === null ? ruta : `${ruta}${ruta.includes("?") ? "&" : "?"}lang=${encodeURIComponent(lang)}`;
  if (clave === "list_trips") return conIdioma("/trips");
  if (clave === "spent") return conIdioma("/key");
  const a = ACCIONES.find((x) => x.clave === clave);
  // Un motor suelto aún no tiene su pantalla (bloque 17).
  if (a === undefined || a.necesita !== "trip" || trip === null || !ID.test(trip)) return null;
  if (clave === "guide" || clave === "guide_state" || clave === "guide_document")
    return conIdioma(`/guide?trip=${trip}`);
  if (AL_TRANSPORTE.has(clave)) return conIdioma(`/plan?trip=${trip}&at=transport`);
  if (clave === "change_form") return conIdioma(`/plan?trip=${trip}&at=change`);
  const pestana = PESTANA_DE[clave];
  if (pestana !== undefined) return conIdioma(`/plan?trip=${trip}&at=trip&tab=${pestana}`);
  return conIdioma(`/plan?trip=${trip}&at=trip`);
}

/** Lo más largo que se manda en un mensaje: lo demás se corta en la caja. */
export const LETRAS_DE_UN_MENSAJE = 2000;

/** Lo que se le manda a la casa con tu mensaje. */
export function loQueMandas(
  said: string,
  delante: LoQueTienesDelante | null,
): { trip: string | null; screen: { at: ClaveDePantalla; ref: string | null } | null; said: string } {
  return {
    trip: delante?.trip ?? null,
    screen: delante === null ? null : { at: delante.at, ref: delante.ref },
    said: said.trim().slice(0, LETRAS_DE_UN_MENSAJE),
  };
}

/** La ruta de lo hablado en la casa: con tu viaje, o sin él. */
export const rutaDeLoHablado = (trip: string | null): string =>
  trip === null ? "chat" : `chat?trip=${encodeURIComponent(trip)}`;
