// El chat con el conductor (16.4), sin pantalla: lo que la web le dice de lo que tienes delante, cómo lee lo hablado
// que le da la casa, dónde se ve lo que hizo cada acción y si cambia tu viaje. Sin React y sin nada de Node: lo usan
// la pieza del chat (`piezas/Chat.tsx`), sus ganchos (`lib/usarChat.ts`) y sus pruebas.
//
// La casa del chat (16.3) contesta con esta forma:
// - `POST /chat` con `{ trip, screen: { at, ref }, said }`: 202 con `{ n }`, o un error con su clave.
// - `GET /chat?trip=<id>` (sin `trip`, lo hablado sin viaje): `{ messages, working, spent, each, alive }`, con `each`
//   lo que costó de media un mensaje tuyo (`{ usd, from }`, `usd` null si aún no se sabe) y `alive` los botones tuyos
//   que aún se pueden pulsar.
// - `POST /chat/botones/<id>` con `{ ceiling }`: pulsa tu botón. 202 con `{ key, response }`, o un error con su clave.
//   Con lo que es tuyo decir: para cuántos es el precio de tu vuelo (`price_for`) o, de un motor suelto que el
//   conductor pidió con el nombre de un sitio, el sitio que eliges con ese nombre (`place`).

import { ACCIONES, MOTORES } from "../../../agent/data/acciones.ts";
import { CHAT, PANTALLAS_DEL_CHAT } from "../../../agent/data/chat.ts";
import { CLASES_DE_DESTINO } from "../../../agent/scripts/formas.ts";
import { sitioDe } from "./empezar.ts";
import type { Lugar } from "./lugares.ts";
import { lugarDe, type LugarDeLaConsulta } from "./motores.ts";

/**
 * Las claves de las pantallas, en un solo sitio: es lo que la web le dice al conductor de lo que tienes delante
 * (`screen.at`). Viven con los datos del chat (`agent/data/chat.ts`), porque la casa le da al conductor lo que quiere
 * decir cada una.
 */
export const PANTALLAS = PANTALLAS_DEL_CHAT;
export type ClaveDePantalla = keyof typeof PANTALLAS;
export const CLAVES_DE_PANTALLA = Object.keys(PANTALLAS) as ClaveDePantalla[];

/** Las pantallas que no van sobre el mapa: en el móvil, el chat se pone donde no tape lo que miras. */
const SIN_MAPA: ReadonlySet<ClaveDePantalla> = new Set(["guide", "trips", "key", "account"]);
export const conMapa = (at: ClaveDePantalla | null): boolean => at !== null && !SIN_MAPA.has(at);

/** Lo que tienes delante: tu viaje (si lo hay), la pantalla y la pieza abierta. */
export type LoQueTienesDelante = { trip: string | null; at: ClaveDePantalla; ref: string | null };

/** Lo que dice la pantalla del mapa de dónde estás, para sacar de ahí su clave. */
export type EnElPlan = {
  etapa: "mundo" | "vistazo" | "vivo" | "viaje" | "preguntas" | "casa" | "motor";
  pestana: "days" | "stay" | "money" | "there" | "notes" | "book";
  /** El día abierto, desde 0; null si se ven todos. */
  dia: number | null;
  parada: string | null;
  /** El alojamiento cuya ficha está abierta. */
  ficha: string | null;
  transporte: boolean;
  cambios: boolean;
  /** Un motor suelto abierto (17.1): cuál y su consulta, si ya la pediste. */
  motor?: { clave: string; n: number | null } | null;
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
  // Un motor suelto, por la pantalla de su fila; `ref`, el número de su consulta.
  if (p.etapa === "motor" && p.motor != null) {
    const suya = MOTORES.find((m) => m.clave === p.motor?.clave)?.pantalla;
    if (suya !== undefined && suya in PANTALLAS)
      return { at: suya as ClaveDePantalla, ref: p.motor.n === null ? null : String(p.motor.n) };
    return { at: "world", ref: null };
  }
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
/**
 * Una línea de lo que va a hacer tu botón, como la hace la casa con lo pedido: su campo (con su camino si va dentro de
 * otro, `dates.check_in`), su valor, su nombre si se sabe y si son tus palabras (`quote`).
 */
export type LineaPedida = {
  field: string;
  value: string | number | boolean | (string | number | boolean)[];
  name?: string;
  quote?: true;
};
export type BotonDelChat = { id: string; asked: LineaPedida[]; impact: Record<string, unknown>; expires: string };
export type AccionDelChat = {
  key: string;
  state: EstadoDeAccion;
  why: string | null;
  button: BotonDelChat | null;
  /** Entre qué se puede elegir, si no se hizo porque había varios con el mismo nombre (16.6). */
  options?: { id: string; name: string }[];
  /** De qué es lo hecho, si se sabe: el número de una consulta suelta (17.1), para ir a verla. */
  ref?: string;
};
export type Mensaje = {
  n: number;
  who: "you" | "dorado";
  at: string;
  text: string | null;
  keys: string[];
  actions: AccionDelChat[];
};
/** Lo que costó de media un mensaje tuyo, de cuántos; `usd` null si aún no se sabe. */
export type CadaMensaje = { usd: number | null; from: number };
export type LoHablado = {
  messages: Mensaje[];
  working: boolean;
  spent: { usd: number; known: boolean };
  each: CadaMensaje;
  /** Tus botones que aún se pueden pulsar; null si la casa no lo dice (una de antes). */
  alive: ReadonlySet<string> | null;
};

const objeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const texto = (x: unknown): x is string => typeof x === "string";
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const escalar = (x: unknown): x is string | number | boolean =>
  typeof x === "string" || typeof x === "boolean" || (typeof x === "number" && Number.isFinite(x));
/** Lo más que se lee de lo pedido: líneas, letras y elementos de una lista, lo mismo que pone la casa. */
const PEDIDO = { lineas: 16, letras: 400, elementos: 12 };

/** Lo pedido de un botón, comprobado: cada línea con su forma; lo que no la tiene se queda fuera. */
function pedidoQueVale(x: unknown): LineaPedida[] {
  if (!Array.isArray(x)) return [];
  return x.slice(0, PEDIDO.lineas).flatMap((l): LineaPedida[] => {
    if (!objeto(l) || !texto(l.field) || !/^[a-z_]+(\.[a-z0-9_]+)*$/.test(l.field) || l.field.length > 80) return [];
    const corto = (v: string | number | boolean) => (typeof v === "string" ? v.slice(0, PEDIDO.letras) : v);
    const v = l.value;
    const value = escalar(v)
      ? corto(v)
      : Array.isArray(v) && v.every(escalar)
        ? v.slice(0, PEDIDO.elementos).map(corto)
        : null;
    if (value === null) return [];
    return [
      {
        field: l.field,
        value,
        ...(texto(l.name) && l.name.trim() !== "" ? { name: l.name.slice(0, PEDIDO.letras) } : {}),
        ...(l.quote === true ? { quote: true as const } : {}),
      },
    ];
  });
}

function accionQueVale(x: unknown): AccionDelChat | null {
  if (!objeto(x) || !texto(x.key) || !["done", "refused", "your_button"].includes(x.state as string)) return null;
  let button: BotonDelChat | null = null;
  const b = x.button;
  if (objeto(b) && texto(b.id) && ID.test(b.id) && texto(b.expires) && !Number.isNaN(Date.parse(b.expires)))
    button = { id: b.id, asked: pedidoQueVale(b.asked), impact: objeto(b.impact) ? b.impact : {}, expires: b.expires };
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
    ...(texto(x.ref) && /^[1-9][0-9]{0,5}$/.test(x.ref) ? { ref: x.ref } : {}),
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
  const e = objeto(cuerpo.each) ? cuerpo.each : {};
  const cada = typeof e.usd === "number" && Number.isFinite(e.usd) && e.usd >= 0 ? e.usd : null;
  const de = typeof e.from === "number" && Number.isInteger(e.from) && e.from > 0 ? e.from : 0;
  return {
    messages,
    working: cuerpo.working === true,
    spent: { usd, known: s.known !== false },
    each: { usd: de > 0 ? cada : null, from: de > 0 && cada !== null ? de : 0 },
    alive: Array.isArray(cuerpo.alive) ? new Set(cuerpo.alive.filter(texto)) : null,
  };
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

/**
 * Cómo está tu botón: pulsado ahora, caducado, ya usado (o no está en la casa) o que aún vale. Sin la lista de la casa,
 * solo se sabe por su hora.
 */
export function comoEstaElBoton(
  b: BotonDelChat | null,
  ahora: number,
  vivos: ReadonlySet<string> | null,
  pulsado: boolean,
): "pulsado" | "caducado" | "usado" | "vale" {
  if (pulsado) return "pulsado";
  if (b === null || caducado(b.expires, ahora)) return "caducado";
  if (vivos !== null && !vivos.has(b.id)) return "usado";
  return "vale";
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
export function dondeSeVe(
  clave: string,
  trip: string | null,
  lang: string | null = null,
  ref: string | null = null,
): string | null {
  const conIdioma = (ruta: string): string =>
    lang === null ? ruta : `${ruta}${ruta.includes("?") ? "&" : "?"}lang=${encodeURIComponent(lang)}`;
  if (clave === "list_trips" || clave === "list_checks") return conIdioma("/trips");
  if (clave === "spent") return conIdioma("/key");
  const a = ACCIONES.find((x) => x.clave === clave);
  // Una consulta de un motor suelto (17.1), por su número: su pantalla, sobre el mapa.
  if (a?.motor !== undefined) {
    if (ref === null || !/^[1-9][0-9]{0,5}$/.test(ref)) return null;
    return conIdioma(`/plan?engine=${a.motor}&check=${ref}`);
  }
  if (a === undefined || a.necesita !== "trip" || trip === null || !ID.test(trip)) return null;
  if (clave === "guide" || clave === "guide_state" || clave === "guide_document")
    return conIdioma(`/guide?trip=${trip}`);
  if (AL_TRANSPORTE.has(clave)) return conIdioma(`/plan?trip=${trip}&at=transport`);
  if (clave === "change_form") return conIdioma(`/plan?trip=${trip}&at=change`);
  const pestana = PESTANA_DE[clave];
  if (pestana !== undefined) return conIdioma(`/plan?trip=${trip}&at=trip&tab=${pestana}`);
  return conIdioma(`/plan?trip=${trip}&at=trip`);
}

/** Lo más largo que se manda en un mensaje, lo mismo que admite la casa: lo demás se corta en la caja. */
export const LETRAS_DE_UN_MENSAJE = CHAT.letrasDeLoDicho;

/**
 * Lo que la casa no admite en lo que escribes (`bad_said`): lo que no es letra ni frase, como un tabulador pegado o un
 * carácter invisible. El salto de línea sí vale. El tabulador se manda como un espacio; lo demás, no se manda.
 */
const DE_CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu;
export const limpio = (said: string): string => said.replace(/\t/g, " ").replace(DE_CONTROL, "");

/** Lo que se le manda a la casa con tu mensaje. */
export function loQueMandas(
  said: string,
  delante: LoQueTienesDelante | null,
): { trip: string | null; screen: { at: ClaveDePantalla; ref: string | null } | null; said: string } {
  return {
    trip: delante?.trip ?? null,
    screen: delante === null ? null : { at: delante.at, ref: delante.ref },
    said: limpio(said).trim().slice(0, LETRAS_DE_UN_MENSAJE).trim(),
  };
}

/** La ruta de lo hablado en la casa: con tu viaje, o sin él. */
export const rutaDeLoHablado = (trip: string | null): string =>
  trip === null ? "chat" : `chat?trip=${encodeURIComponent(trip)}`;

// ---------- lo que costaría lo que espera tu botón

/**
 * Lo que costaría lo que espera tu botón, leído del impacto que deja la casa (`acciones.ts`, en `impacto` de la
 * puerta), que lleva siempre `action`, `spends` y `cost_from`, y encima lo de cada acción:
 * - un cambio (`change_request`, `choose_transport`, `other_lodging`, `day_message`, `look_tickets`): `impact`, con
 *   lo que se rehace y lo que costaría; `day_message` añade lo que se buscará (`look_for`);
 * - un asiento (`close`, `close_go_on`, `guide`, `check_requirements`): `seat`, con `{ usd, from }`;
 * - cada pregunta (`ask_lodging`): `each_usd`;
 * - seguir la investigación (`confirm_understood`, `papers_go_on`, `retry_step`): `spent` y `ceiling`;
 * - empezar (`start`): `{ usd, from }`, lo que costó de media una investigación;
 * - lo que cambia tu viaje sin gastar (`sleep_here`, `remove_sight`, `back_to_version`...): `spends: false`.
 */
export type CosteDelBoton =
  | { como: "gratis" }
  | { como: "cambio"; impacto: Record<string, unknown>; buscara: string[] }
  | { como: "asiento"; usd: number | null }
  | { como: "cada_pregunta"; usd: number | null }
  | { como: "sigue" }
  | { como: "suelto"; usd: number | null };

const usdQueVale = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);
const esImpacto = (x: unknown): x is Record<string, unknown> =>
  objeto(x) && Array.isArray(x.redo) && typeof x.spends === "boolean";

export function costeDelBoton(impacto: Record<string, unknown>): CosteDelBoton {
  const dentro = esImpacto(impacto.impact) ? impacto.impact : esImpacto(impacto) ? impacto : null;
  // Lo que cambia tu viaje sin gastar (elegir dónde dormir, quitar un sitio): no cuesta, y se dice.
  if (dentro === null && impacto.spends === false) return { como: "gratis" };
  if (dentro !== null)
    return {
      como: "cambio",
      impacto: dentro,
      buscara: Array.isArray(impacto.look_for) ? impacto.look_for.filter(texto) : [],
    };
  if (objeto(impacto.seat)) return { como: "asiento", usd: usdQueVale(impacto.seat.usd) };
  if ("each_usd" in impacto) return { como: "cada_pregunta", usd: usdQueVale(impacto.each_usd) };
  if ("spent" in impacto || "ceiling" in impacto) return { como: "sigue" };
  return { como: "suelto", usd: usdQueVale(impacto.usd) };
}

/** De qué bases es lo que espera tu botón, en un viaje de varias: la única que cambia, por su nombre, o todas. */
export type BasesDelBoton = { de: number; sola: { id: string; nombre: string } } | { de: number; todas: true };

/**
 * Lo que dice el botón de las bases (arreglo del bloque 15): la casa deja `bases` en el impacto de lo que es de una
 * base, con cuántas tiene el viaje y la única que se toca (`only`, por su id y su nombre) o que es en todas (`all`).
 * Null si no lo lleva (un viaje de una base) o no tiene su forma.
 */
export function basesDelBoton(impacto: Record<string, unknown>): BasesDelBoton | null {
  const b = impacto.bases;
  if (!objeto(b) || typeof b.of !== "number" || !Number.isInteger(b.of) || b.of < 2) return null;
  if (b.all === true) return { de: b.of, todas: true };
  const o = b.only;
  if (!objeto(o) || !texto(o.id) || !texto(o.name)) return null;
  return { de: b.of, sola: { id: o.id, nombre: o.name } };
}

/**
 * Lo que se manda al leer la captura de tu vuelo: su número y para cuántos es el precio si lo has dicho tú. Sin nada
 * elegido, nada: si la captura no lo dice, la casa contesta que no lo sabe, y lo dices (1-dic).
 */
export function cuerpoDeLaLectura(
  screenshot: number,
  paraCuantos: number | null,
): { screenshot: number; price_for: number | null } {
  return { screenshot, price_for: paraCuantos };
}

/**
 * Las claves de un mensaje sin texto, como se dicen (16.4, 1-dic). Desde el arreglo de las palabras, la frase que el
 * conductor escribió antes de hacer sus acciones no se enseña si alguna no quedó hecha, y la casa manda
 * `words_not_shown`: eso pasa en casi cada mensaje que gasta o que cambia tu viaje, y es lo normal. La web lo
 * distingue por el estado de las acciones del mensaje: si alguna espera tu botón, que lo necesita (`needs_button`);
 * si ninguna lo espera y alguna no se hizo, que no se hizo y por qué (`refused`); y solo sin ninguna de las dos, que lo
 * escrito no pasó su comprobación. Las demás claves, tal cual.
 */
export function clavesDeCara(m: Pick<Mensaje, "text" | "keys" | "actions">): string[] {
  if (m.text !== null) return [];
  const espera = m.actions.some((a) => a.state === "your_button");
  const rechazada = m.actions.some((a) => a.state === "refused");
  const claves = m.keys.map((k) =>
    k !== "words_not_shown" ? k : espera ? "needs_button" : rechazada ? "refused" : "words_not_shown",
  );
  return claves.filter((k, i) => claves.indexOf(k) === i);
}

/** Por qué una captura leída y que casaba no entró en tu viaje (`not_in`, de la casa). */
export const NO_ENTRO_EN_LA_WEB = [
  "trip_changed",
  "not_on_map",
  "too_many_versions",
  "nothing_to_redo",
  "unclear",
  "house",
] as const;

/** Lo que la web lee de la última captura de tu vuelo (`GET viajes/<id>/transporte/tuyo`, su `reading`). */
export type LecturaEnLaWeb = {
  screenshot: number;
  state: "uploaded" | "working" | "stopped" | "no_fit" | "in_trip" | "not_in_trip";
  read: { text_asks_something: boolean } | null;
  why_not: string[];
  not_in?: string | null;
  can_ask_again?: boolean;
};

/**
 * Qué se enseña de la lectura de tu captura (16.5): su frase, por su estado (y, si casó y no entró, por su `not_in`), y
 * si va el botón de pedirla otra vez, que solo va cuando la casa dice que se puede (`can_ask_again`). Al abrir la
 * pieza (`alAbrir`), solo lo que aún te toca: lo que se está leyendo, lo que se paró y lo que no entró; lo que entró ya
 * está en tu viaje, y lo que no casaba se dijo al leerlo.
 */
export function comoQuedaLaLectura(
  l: LecturaEnLaWeb | null,
  alAbrir: boolean,
): { frase: "leida" | "no_casa" | "paro" | "no_entro" | "leyendo" | null; noEntro: string | null; otraVez: boolean } {
  const nada = { frase: null, noEntro: null, otraVez: false } as const;
  if (l === null || l.state === "uploaded") return nada;
  if (alAbrir && (l.state === "in_trip" || l.state === "no_fit")) return nada;
  const otraVez = l.can_ask_again === true;
  if (l.state === "working") return { frase: "leyendo", noEntro: null, otraVez: false };
  if (l.state === "in_trip") return { frase: "leida", noEntro: null, otraVez: false };
  if (l.state === "no_fit") return { frase: "no_casa", noEntro: null, otraVez };
  if (l.state === "not_in_trip") return { frase: "no_entro", noEntro: l.not_in ?? "house", otraVez };
  return { frase: "paro", noEntro: null, otraVez };
}

/**
 * Si el último mensaje de El Dorado tiene un botón tuyo que aún vale (16.4, 1-dic). En el móvil, mientras espera, la
 * hoja del chat crece hasta abajo: el mensaje y su botón caben sin buscarlos; al pulsarlo o caducar, vuelve a su sitio.
 */
export function esperaTuBoton(
  h: Pick<LoHablado, "messages" | "alive"> | null | undefined,
  ahora: number,
  pulsados: ReadonlySet<string>,
): boolean {
  const ultimo = h?.messages.at(-1);
  if (ultimo === undefined || ultimo.who !== "dorado") return false;
  return ultimo.actions.some(
    (a) =>
      a.state === "your_button" &&
      comoEstaElBoton(a.button, ahora, h?.alive ?? null, a.button !== null && pulsados.has(a.button.id)) === "vale",
  );
}

// ---------- el sitio de un motor suelto, por su nombre (arreglo del bloque 17)

/** Lo que mandas con tu botón, además del techo: para cuántos es el precio de tu vuelo, o el sitio que eliges. */
export type LoTuyoAlPulsar = { price_for?: number | null; place?: LugarDeLaConsulta };

/**
 * El nombre del sitio que dio el conductor para un motor suelto, como lo enseña el botón: la web lo busca en el
 * buscador de lugares y tú eliges el sitio; null si el botón no lo lleva (con un viaje detrás, el sitio es el suyo).
 */
export function nombreDelSitio(b: Pick<BotonDelChat, "asked"> | null): string | null {
  const l = b?.asked.find((x) => x.field === "place_name");
  return l !== undefined && typeof l.value === "string" && l.value.trim() !== "" ? l.value.trim().slice(0, 80) : null;
}

/** Cuántos sitios se ofrecen, como mucho, de los que salen con ese nombre. */
export const SITIOS_QUE_SE_OFRECEN = 5;

const enElMapa = (x: unknown, tope: number): x is number =>
  typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= tope;

/**
 * Los sitios que devuelve el buscador con ese nombre, comprobados, que valen para esa acción: dónde dormir, solo un
 * sitio con su país (la casa lo pide). En el orden del buscador.
 */
export function sitiosQueValen(clave: string, crudo: unknown): Lugar[] {
  if (!Array.isArray(crudo)) return [];
  const valen = crudo.filter(
    (l): l is Lugar =>
      objeto(l) &&
      texto(l.nombre) &&
      l.nombre.trim() !== "" &&
      texto(l.donde) &&
      (l.pais === null || (texto(l.pais) && /^[A-Z]{2}$/.test(l.pais))) &&
      (CLASES_DE_DESTINO as readonly unknown[]).includes(l.clase) &&
      enElMapa(l.lat, 90) &&
      enElMapa(l.lon, 180) &&
      (l.caja === null || (Array.isArray(l.caja) && l.caja.length === 4 && l.caja.every((v) => enElMapa(v, 180)))),
  );
  return valen.filter((l) => clave !== "search_lodging" || l.pais !== null).slice(0, SITIOS_QUE_SE_OFRECEN);
}

/** El sitio que eliges, como lo guarda la casa con tu consulta: lo mismo que manda la pantalla del motor. */
export const sitioParaLaCasa = (l: Lugar): LugarDeLaConsulta => lugarDe(sitioDe(l));
