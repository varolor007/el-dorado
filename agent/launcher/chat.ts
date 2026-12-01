// La casa del chat (16.3): el conductor como el que habla con el viajero, en cualquier pantalla. El viajero escribe;
// la casa le monta al conductor su puesto con lo que necesita saber, lo lanza con su lanzador (y la segunda llamada
// del 16.1, si no contesta por algo que se pasa solo), lo recoge, y hace lo que pide por el único camino de las
// acciones (`agent/launcher/acciones.ts`): la que no vale se le dice por su clave, y la que gasta deja su botón, que
// pulsa el viajero. Lo que escribe pasa su puerta de palabras (`agent/gates/puerta_chat.ts`) antes de llegar a la
// pantalla. Este archivo no llama a ninguna IA: lanza al asiento con el lanzador que se le pase.
//
// Dónde se guarda lo hablado: en la mesa, aparte de los viajes y por su dueño, un chat por viaje y uno sin viaje, para
// quien aún no tiene ninguno. Cada mensaje del viajero, con lo que contestó el conductor, es un turno:
//
//   chat/<dueño>/<viaje o _sin-viaje>/<t>/
//     pedido.json      lo que dijo el viajero, en qué pantalla estaba y cuándo
//     sellos/, puestos  el puesto del conductor (`chat-v1` y, si se le devolvió, `chat-v2`), como en un run
//     trabajos.json    cada vez que se lanzó, con lo que gastó (cuenta en el gasto de la cuenta)
//     hechas.json      lo que pidió y lo que hizo la casa con cada cosa
//     respuesta.json   lo que se enseña: su frase si pasó la puerta, las claves para la web y las acciones
//
// En la web, el mensaje del viajero del turno t es el `2t - 1`, y el del conductor, el `2t`.
//
// Lo que ve el conductor lo saca la casa de sus acciones que solo leen (el estado del viaje, lo que espera del
// viajero, sus piezas, lo gastado), las mismas que ve la web: nunca el correo, la contraseña ni la clave de IA. Lo
// que escribe el viajero le llega como dato, en un archivo de su material, y nunca como una orden: lo que pida, la casa
// lo comprueba igual.

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { CHAT, PANTALLAS_DEL_CHAT, type ClaveDelChat } from "../data/chat.ts";
import type { Rojo } from "../gates/puerta_busqueda.ts";
import {
  ASIENTO_DEL_CHAT,
  ESCRITA_ANTES,
  idiomaQueParece,
  puertaChat,
  type AccionPedida,
  type ParaElChat,
  type VeredictoDelChat,
} from "../gates/puerta_chat.ts";
import { numerosDe } from "../gates/textos.ts";
import { FalloDeAccion, paraElConductor, type Camino, type Hecho, type Quien } from "./acciones.ts";
import { accionDe, CITA, type LineaDelResumen } from "../data/acciones.ts";
import { recogerAsiento, type Lanzador, type Tope } from "./asiento.ts";
import { lanzarConOtraLlamada } from "./llamadas.ts";
import { guardarJson } from "./mesa.ts";
import { montarPuesto, type Pieza, type Puesto } from "./puesto.ts";
import { gastoDe, trabajosDe } from "./trabajos.ts";

export const CHATS = "chat";
/** La carpeta del chat sin viaje: no puede ser el nombre de un viaje, que no lleva barra baja. */
export const SIN_VIAJE = "_sin-viaje";
const DUENO = /^[A-Za-z0-9_-]{1,128}$/;
const ID_DE_VIAJE = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** Lo que no es letra ni frase en lo que escribe el viajero: el salto de línea sí vale. */
const DE_CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/u;
const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** La pantalla en la que está el viajero: su clave, y la pieza que tiene delante, si es una. */
export type Pantalla = { at: string; ref: string | null };

export type MensajePedido = {
  t: number;
  viaje: string | null;
  pantalla: Pantalla | null;
  dicho: string;
  cuando: string;
};

/** Lo que la casa hizo con una acción que pidió el conductor, como lo ve la web. */
export type AccionDeCara = {
  key: string;
  state: "done" | "refused" | "your_button";
  why: string | null;
  /** Tu botón: lo pedido campo a campo, hecho por el código (`asked`), lo que cambiaría y costaría, y hasta cuándo. */
  button: { id: string; asked: LineaDelResumen[]; impact: Record<string, unknown>; expires: string } | null;
  /** Entre qué se puede elegir, si no se hizo porque había varios (16.6): el id y el nombre de cada uno. */
  options?: { id: string; name: string }[];
  /** De qué es lo hecho, si es una consulta suelta (17.1): su número, para que la web lleve a verla. */
  ref?: string;
};

export type Respuesta = { text: string | null; keys: ClaveDelChat[]; actions: AccionDeCara[]; cuando: string };

export type MensajeDeCara = {
  n: number;
  who: "you" | "dorado";
  at: string;
  text: string | null;
  keys: string[];
  actions: AccionDeCara[];
};

function leer<T>(carpeta: string, nombre: string): T | null {
  const ruta = join(carpeta, nombre);
  if (!existsSync(ruta)) return null;
  try {
    return JSON.parse(readFileSync(ruta, "utf8")) as T;
  } catch {
    return null;
  }
}

/** La carpeta de un chat: la de un viaje del dueño, o la de sin viaje. */
export function carpetaDelChat(mesa: string, dueno: string, viaje: string | null): string {
  if (!DUENO.test(dueno)) throw new FalloDeAccion(404, "not_found");
  if (viaje !== null && !ID_DE_VIAJE.test(viaje)) throw new FalloDeAccion(404, "not_found");
  return join(resolve(mesa), CHATS, dueno, viaje ?? SIN_VIAJE);
}

/** Los turnos de un chat, del primero al último. */
export function turnosDe(chat: string): number[] {
  if (!existsSync(chat)) return [];
  return readdirSync(chat)
    .filter((x) => /^[1-9]\d{0,6}$/.test(x) && existsSync(join(chat, x, "pedido.json")))
    .map(Number)
    .sort((a, b) => a - b);
}

/** Todos los chats de un dueño: sus carpetas. */
function chatsDe(mesa: string, dueno: string): string[] {
  if (!DUENO.test(dueno)) return [];
  const suyos = join(resolve(mesa), CHATS, dueno);
  if (!existsSync(suyos)) return [];
  return readdirSync(suyos)
    .filter((x) => x === SIN_VIAJE || ID_DE_VIAJE.test(x))
    .map((x) => join(suyos, x))
    .filter((x) => statSync(x).isDirectory());
}

/**
 * Lo que manda la web, mirado antes de nada: el viaje (o null), la pantalla (o null) y lo que dijo el viajero. Lanza
 * `FalloDeAccion` con su clave si no vale. Si el viaje es suyo lo mira quien lo llama.
 */
export function comprobarLoDicho(cuerpo: unknown): { viaje: string | null; pantalla: Pantalla | null; dicho: string } {
  if (!objeto(cuerpo)) throw new FalloDeAccion(400, "bad_request");
  for (const k of Object.keys(cuerpo))
    if (!["trip", "screen", "said"].includes(k)) throw new FalloDeAccion(400, "bad_request", { field: k });
  const viaje = cuerpo.trip ?? null;
  if (viaje !== null && (typeof viaje !== "string" || !ID_DE_VIAJE.test(viaje)))
    throw new FalloDeAccion(404, "not_found");
  const s = cuerpo.screen ?? null;
  let pantalla: Pantalla | null = null;
  if (s !== null) {
    if (!objeto(s) || Object.keys(s).some((k) => k !== "at" && k !== "ref")) throw new FalloDeAccion(400, "bad_screen");
    const ref = s.ref ?? null;
    if (typeof s.at !== "string" || !/^[a-z][a-z0-9_-]{0,31}$/.test(s.at)) throw new FalloDeAccion(400, "bad_screen");
    if (ref !== null && (typeof ref !== "string" || !/^[A-Za-z0-9_.:-]{1,80}$/.test(ref)))
      throw new FalloDeAccion(400, "bad_screen");
    pantalla = { at: s.at, ref };
  }
  const dicho = typeof cuerpo.said === "string" ? cuerpo.said.trim() : null;
  if (dicho === null || dicho === "" || DE_CONTROL.test(dicho)) throw new FalloDeAccion(400, "bad_said");
  if (dicho.length > CHAT.letrasDeLoDicho) throw new FalloDeAccion(400, "too_long", { letters: CHAT.letrasDeLoDicho });
  return { viaje, pantalla, dicho };
}

/** Cuántos mensajes ha mandado una cuenta en la ventana de su tope, en todos sus chats. */
export function mensajesEnLaVentana(mesa: string, dueno: string, hoy: Date): number {
  const desde = hoy.getTime() - CHAT.horas * 3_600_000;
  let n = 0;
  for (const chat of chatsDe(mesa, dueno))
    for (const t of turnosDe(chat)) {
      const p = leer<MensajePedido>(join(chat, String(t)), "pedido.json");
      if (p !== null && Date.parse(p.cuando) > desde) n++;
    }
  return n;
}

/**
 * Apunta un mensaje del viajero en su chat y devuelve su turno. Lo que no cabe en su tope no se apunta: 429, por su
 * clave. Quien lo llama ya miró que el viaje es suyo y que tiene con qué pensar.
 */
export function pedirMensaje(o: {
  mesa: string;
  dueno: string;
  viaje: string | null;
  pantalla: Pantalla | null;
  dicho: string;
  hoy: Date;
}): { pedido: MensajePedido; carpeta: string } {
  if (mensajesEnLaVentana(o.mesa, o.dueno, o.hoy) >= CHAT.mensajesPorCuenta)
    throw new FalloDeAccion(429, "too_many_messages");
  const chat = carpetaDelChat(o.mesa, o.dueno, o.viaje);
  const t = (turnosDe(chat).at(-1) ?? 0) + 1;
  const carpeta = join(chat, String(t));
  mkdirSync(carpeta, { recursive: true, mode: 0o700 });
  const pedido: MensajePedido = {
    t,
    viaje: o.viaje,
    pantalla: o.pantalla,
    dicho: o.dicho,
    cuando: o.hoy.toISOString(),
  };
  guardarJson(join(carpeta, "pedido.json"), pedido);
  return { pedido, carpeta };
}

// ---------- lo que ve el conductor

const json = (dato: unknown): string => `${JSON.stringify(dato, null, 2)}\n`;

/** Una pieza de su material, si no pesa más de lo que cabe; si pesa, se le dice que no se le da. */
const pieza = (ruta: string, dato: unknown): Pieza => {
  const texto = json(dato);
  return {
    ruta,
    contenido: Buffer.byteLength(texto) > CHAT.pesoDeUnaPieza ? json({ omitted: "too_large" }) : texto,
  };
};

/** Lo que quiere decir una clave de pantalla, o null si no es de las que conoce la web. */
const queQuiereDecir = (at: string | undefined): string | null =>
  at !== undefined && Object.hasOwn(PANTALLAS_DEL_CHAT, at)
    ? PANTALLAS_DEL_CHAT[at as keyof typeof PANTALLAS_DEL_CHAT]
    : null;

/** Lo hablado antes de este turno, de los últimos mensajes: lo que dijo el viajero y lo que se enseñó. */
function loHablado(chat: string, antesDe: number): unknown[] {
  const mensajes: unknown[] = [];
  for (const t of turnosDe(chat).filter((x) => x < antesDe)) {
    const carpeta = join(chat, String(t));
    const p = leer<MensajePedido>(carpeta, "pedido.json");
    if (p === null) continue;
    mensajes.push({ who: "traveller", said: p.dicho, screen: p.pantalla });
    // Lo que se enseñó; si la casa se cortó antes de escribirlo, al menos lo que hizo.
    const hechas = leer<{ hechas: AccionDeCara[] }>(carpeta, "hechas.json");
    const r =
      leer<Respuesta>(carpeta, "respuesta.json") ??
      (Array.isArray(hechas?.hechas) ? { text: null, keys: [], actions: hechas.hechas } : null);
    if (r !== null)
      mensajes.push({
        who: "you",
        shown: r.text,
        keys: r.keys,
        actions: r.actions.map((a) => ({
          key: a.key,
          state: a.state,
          why: a.why,
          ...(a.options === undefined ? {} : { options: a.options }),
        })),
      });
  }
  return mensajes.slice(-CHAT.habladoQueVe);
}

/** Lo que devuelve una acción que solo lee, o null si no vale ahora (un viaje sin versión no tiene piezas). */
async function leido(acciones: Pick<Camino<unknown>, "hacer">, clave: string, quien: Quien, viaje: string | null) {
  try {
    const r = await acciones.hacer(clave, quien, { viaje });
    return r.hecho ? r.respuesta.cuerpo : null;
  } catch {
    return null;
  }
}

/** El material del conductor: lo que dijo el viajero, dónde está, lo hablado, su viaje y su cuenta, y las acciones. */
async function materialDelChat(
  chat: string,
  p: MensajePedido,
  quien: Quien,
  acciones: Pick<Camino<unknown>, "hacer">,
): Promise<{ piezas: Pieza[]; idiomaDelViaje: string | null; idiomaDeAntes: string | null }> {
  const piezas: Pieza[] = [
    pieza("said.json", { text: p.dicho }),
    // La pantalla, con lo que quiere decir su clave si es de las que conoce la web; si no, sin decirlo.
    pieza("screen.json", { ...(p.pantalla ?? { at: null, ref: null }), means: queQuiereDecir(p.pantalla?.at) }),
    pieza("talk.json", loHablado(chat, p.t)),
    pieza("actions.json", paraElConductor()),
    pieza("limits.json", {
      actions_per_message: CHAT.accionesPorMensaje,
      text_letters: CHAT.letrasDeLaRespuesta,
      has_trip: p.viaje !== null,
    }),
  ];
  const spent = (await leido(acciones, "spent", quien, null)) as Record<string, unknown> | null;
  const trips = (await leido(acciones, "list_trips", quien, null)) as Record<string, unknown> | null;
  piezas.push(pieza("account.json", { spend: spent?.spend ?? null, trips: trips?.trips ?? [] }));
  let idiomaDelViaje: string | null = null;
  if (p.viaje !== null) {
    const estado = (await leido(acciones, "trip_state", quien, p.viaje)) as Record<string, unknown> | null;
    const entendido = objeto(estado?.understood) ? estado.understood : null;
    const idioma = entendido?.language;
    if (typeof idioma === "string" && /^[a-z]{2}$/.test(idioma)) idiomaDelViaje = idioma;
    piezas.push(pieza("trip.json", { id: p.viaje, ...(estado ?? {}) }));
    piezas.push(pieza("waiting.json", await leido(acciones, "waiting_for_you", quien, p.viaje)));
    const piezasDelViaje = (await leido(acciones, "pieces", quien, p.viaje)) as Record<string, unknown> | null;
    if (piezasDelViaje !== null) {
      // Con varias bases, cada base en su archivo, en datos (arreglo del bloque 15): su id, su nombre, sus fechas y
      // su alojamiento. Con una base, como siempre.
      const { bases, ...lasPiezas } = piezasDelViaje;
      piezas.push(pieza("pieces.json", lasPiezas));
      if (Array.isArray(bases) && bases.length > 1) piezas.push(pieza("bases.json", { bases }));
    }
  }
  // El idioma de lo que escribió antes en este chat, si se ve: la cuenta no guarda ninguno.
  const antes = turnosDe(chat)
    .filter((t) => t < p.t)
    .map((t) => leer<MensajePedido>(join(chat, String(t)), "pedido.json")?.dicho ?? "")
    .join(" ");
  return { piezas, idiomaDelViaje, idiomaDeAntes: idiomaQueParece(antes) };
}

// ---------- el turno

/** Lo que vuelve de pedir una acción, como lo ve la web. */
function deCara(key: string, h: Hecho): AccionDeCara {
  if (h.hecho) {
    // Una consulta suelta (17.1) dice su número: `{ check: n }` al pedirla, `{ check: { n } }` al mirarla.
    const cuerpo = h.respuesta.cuerpo as { check?: unknown } | null;
    const c = cuerpo?.check;
    const n = typeof c === "number" ? c : typeof c === "object" && c !== null ? (c as { n?: unknown }).n : undefined;
    const ref = typeof n === "number" && Number.isInteger(n) && n > 0 ? { ref: String(n) } : {};
    return { key, state: "done", why: null, button: null, ...ref };
  }
  if (h.por === "your_button" && "espera" in h)
    return {
      key,
      state: "your_button",
      why: null,
      button: { id: h.espera.button, asked: h.espera.asked, impact: h.espera.impact, expires: h.espera.expires },
    };
  const candidatos = "mas" in h ? h.mas.candidates : undefined;
  const opciones = Array.isArray(candidatos)
    ? candidatos.flatMap((c: unknown) =>
        typeof c === "object" &&
        c !== null &&
        typeof (c as { id?: unknown }).id === "string" &&
        typeof (c as { name?: unknown }).name === "string"
          ? [{ id: (c as { id: string }).id.slice(0, 80), name: (c as { name: string }).name.slice(0, 80) }]
          : [],
      )
    : [];
  return { key, state: "refused", why: h.por, button: null, ...(opciones.length > 0 ? { options: opciones } : {}) };
}

/**
 * Sin mayúsculas, sin espacios de más y sin los signos y comillas de sus bordes: para mirar si unas palabras son tal
 * cual las que escribió el viajero.
 */
const llano = (t: string): string =>
  t
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/^[\s.!?;:,¡¿"'«»“”‘’()-]+|[\s.!?;:,¡¿"'«»“”‘’()-]+$/gu, "");

/**
 * Las frases de un mensaje: de signo a signo. Una frase acaba en un punto, un cierre de exclamación o de
 * interrogación, un punto y coma o dos puntos seguidos de un espacio, en tres puntos, o en un salto de línea; una coma
 * no la parte, ni el punto de un número.
 */
const frasesDe = (dicho: string): string[] =>
  dicho
    .split(/(?<=[.!?;:\u2026])\s+|\n+|(?=[¡¿])/u)
    .map(llano)
    .filter((x) => x !== "");

/** Las letras que cuentan para el largo mínimo de una cita: sin espacios ni signos. */
const letrasDe = (t: string): number => t.replace(/[^\p{L}\p{N}]/gu, "").length;

/**
 * Si lo que el conductor pone como palabras del viajero (el campo `cita` de la acción, 16.6) es lo que escribió en
 * este mensaje: el mensaje entero, o una frase suya entera, con su largo mínimo (`CITA`). Un trozo no vale, que puede
 * darle la vuelta («No quiero empezar en Oporto» no da «empezar en Oporto»). Si no, la acción no se hace.
 */
export function esSuCita(dicho: string, a: { key: string; fields?: unknown }): boolean {
  const cita = accionDe(a.key)?.cita;
  if (cita === undefined) return true;
  const campos = typeof a.fields === "object" && a.fields !== null ? (a.fields as Record<string, unknown>) : {};
  const v = campos[cita];
  // Una cita que no es texto la rechaza su campo, por su forma.
  if (typeof v !== "string") return true;
  const suya = llano(v);
  if (letrasDe(suya) < CITA.letras) return false;
  return suya === llano(dicho) || frasesDe(dicho).includes(suya);
}

/** El texto del material de un puesto, tal cual, sin las piezas de `sin`, o solo las de `solo` si se dice. */
function textoDelMaterial(puesto: Puesto, sin: ReadonlySet<string>, solo?: ReadonlySet<string>): string {
  const dentro = join(puesto.carpeta, "in");
  const textos: string[] = [];
  const recorre = (carpeta: string, prefijo: string): void => {
    for (const nombre of readdirSync(carpeta).sort()) {
      const ruta = join(carpeta, nombre);
      if (statSync(ruta).isDirectory()) recorre(ruta, `${prefijo}${nombre}/`);
      else if (!sin.has(`${prefijo}${nombre}`) && (solo === undefined || solo.has(`${prefijo}${nombre}`)))
        textos.push(readFileSync(ruta, "utf8"));
    }
  };
  recorre(dentro, "");
  return textos.join("\n");
}

/**
 * Lo que escribió el viajero, ahora o antes, y lo que se le devolvió al conductor: sus enlaces no son «de sus datos».
 * Los números del viajero los puede repetir; los de su entrega devuelta, no: serían los mismos que se le marcaron.
 */
const DEL_VIAJERO = new Set(["said.json", "talk.json", "returned.json"]);
/**
 * Las piezas de los datos: lo que dijo el viajero, lo hablado, la pantalla, su cuenta y su viaje. Solo de ahí (y del
 * impacto de lo que se hizo) salen los números que puede decir: nunca de las piezas de la casa, como la lista de las
 * acciones o sus topes, ni de lo que se le devolvió.
 */
const DE_LOS_DATOS = new Set([
  "said.json",
  "talk.json",
  "screen.json",
  "account.json",
  "trip.json",
  "waiting.json",
  "pieces.json",
  "bases.json",
]);

/** Las monedas de unos datos, por su código: las de sus campos de moneda, y el dólar si hay un gasto en «usd». */
function monedasDe(texto: string): string[] {
  const monedas = new Set<string>();
  for (const m of texto.matchAll(/"(?:currency|moneda)"\s*:\s*"([A-Za-z]{3})"/g)) monedas.add(m[1].toUpperCase());
  if (/"usd"\s*:/.test(texto)) monedas.add("USD");
  return [...monedas];
}

/** Los identificadores que puede citar sin que cuenten como números: los de las claves de su material. */
function idsDe(material: string): string[] {
  const ids = new Set<string>();
  for (const m of material.matchAll(/"(?:id|button|trip|lodging|option|ref|key|at)"\s*:\s*"([^"]{1,80})"/g))
    ids.add(m[1]);
  return [...ids];
}

function montar(carpeta: string, piezas: Pieza[], vuelta: number): Puesto {
  return montarPuesto(carpeta, `chat-v${vuelta}`, ASIENTO_DEL_CHAT, piezas);
}

function responder(carpeta: string, r: Omit<Respuesta, "cuando">, hoy: Date): Respuesta {
  const respuesta: Respuesta = { ...r, cuando: hoy.toISOString() };
  guardarJson(join(carpeta, "respuesta.json"), respuesta);
  return respuesta;
}

export type AlLlevarElChat = {
  tope?: Tope;
  hoy?: () => Date;
  /** Si una acción no quedó hecha, una vuelta más solo por sus palabras (`CHAT.vueltaPorLoHecho`, que gasta). */
  vueltaPorLoHecho?: boolean;
};

/**
 * Lleva un turno del chat hasta su respuesta: monta el puesto del conductor, lo lanza, lo recoge y lo pasa por su
 * puerta. Si la forma no pasa, se le devuelve una vez; si sigue sin pasar, no se hace nada y la web lo dice por su
 * clave. Si pasa, la casa intenta cada acción por su camino, y después mira sus palabras con lo que se hizo: si no
 * pasan, se le devuelve una vez solo por ellas; si siguen sin pasar, no se enseñan, y lo hecho, hecho queda.
 */
export async function llevarMensaje(
  carpeta: string,
  quien: Quien,
  acciones: Pick<Camino<unknown>, "hacer">,
  lanzador: Lanzador,
  o: AlLlevarElChat = {},
): Promise<Respuesta> {
  const ahora = o.hoy ?? ((): Date => new Date());
  const yaDicha = leer<Respuesta>(carpeta, "respuesta.json");
  if (yaDicha !== null) return yaDicha;
  const p = leer<MensajePedido>(carpeta, "pedido.json");
  if (p === null) throw new Error("un turno del chat sin lo que dijo el viajero");
  const chat = resolve(carpeta, "..");
  const { piezas, idiomaDelViaje, idiomaDeAntes } = await materialDelChat(chat, p, quien, acciones);
  // El idioma del viajero: el de lo que escribe; si no se ve, el de lo que escribió antes en este chat, o el de su
  // viaje. Si no se sabe, null: entonces su frase tiene que estar en el idioma que dice.
  const idioma = idiomaQueParece(p.dicho) ?? idiomaDeAntes ?? idiomaDelViaje;

  /** Lanza una vuelta del conductor y la recoge: su entrega, si la dejó, y los rojos de la puerta de todos. */
  const unaVuelta = async (extra: Pieza[], vuelta: number) => {
    const puesto = montar(carpeta, [...piezas, ...extra], vuelta);
    const { estado, puesto: ultimo } = await lanzarConOtraLlamada(carpeta, puesto, lanzador, {
      ahora,
      tope: o.tope ?? { segundos: CHAT.segundos },
      puedeGastar: () => true,
    });
    if (estado !== "done") return { puesto: ultimo, entrega: null as unknown, rojos: null as Rojo[] | null };
    const metodo = recogerAsiento(ultimo);
    return { puesto: ultimo, entrega: metodo.entrega as unknown, rojos: metodo.rojos };
  };
  const conLoDado = (puesto: Puesto, yaHechas: boolean, hechas: AccionDeCara[] | null): ParaElChat => {
    const datos = textoDelMaterial(puesto, new Set(), DE_LOS_DATOS);
    const deLoHecho = JSON.stringify(
      (hechas ?? []).map((h) => ({ impact: h.button?.impact ?? null, options: h.options })),
    );
    const dados = new Set([...numerosDe(datos), ...numerosDe(deLoHecho)]);
    const ids = [...idsDe(textoDelMaterial(puesto, new Set())), ...(hechas ?? []).flatMap((h) => h.button?.id ?? [])];
    return {
      idioma,
      dados,
      ids,
      monedas: monedasDe(`${datos}\n${deLoHecho}`),
      material: textoDelMaterial(puesto, DEL_VIAJERO),
      yaHechas,
      hechas: hechas === null ? null : hechas.map((h) => ({ key: h.key, state: h.state })),
    };
  };
  const mirar = (entrega: unknown, rojos: Rojo[], m: ParaElChat): VeredictoDelChat & { todos: Rojo[] } => {
    const v = puertaChat(entrega, m);
    const todos = [...rojos, ...v.rojos];
    return { ...v, verde: todos.length === 0, todos };
  };

  // La forma: una vuelta y, si no pasa, otra con lo que estaba mal.
  let r = await unaVuelta([], 1);
  if (r.rojos === null) return responder(carpeta, { text: null, keys: ["no_answer"], actions: [] }, ahora());
  let v = mirar(r.entrega, r.rojos, conLoDado(r.puesto, false, null));
  for (let vuelta = 2; !v.verde && vuelta <= 1 + CHAT.vueltas; vuelta++) {
    guardarJson(join(carpeta, `${r.puesto.id}.puertas.json`), { verde: false, rojos: v.todos });
    const devuelto = pieza("returned.json", { what_was_wrong: v.todos.slice(0, 40), delivery: r.entrega });
    r = await unaVuelta([devuelto], vuelta);
    if (r.rojos === null) break;
    v = mirar(r.entrega, r.rojos, conLoDado(r.puesto, false, null));
  }
  if (r.rojos === null || !v.verde) {
    const demasiadas = v.todos.some((x) => x.donde === "actions" && /caben \d+ en un mensaje/.test(x.que));
    return responder(
      carpeta,
      { text: null, keys: [demasiadas ? "too_many_actions" : "no_answer"], actions: [] },
      ahora(),
    );
  }

  // Sus acciones, una a una, por el único camino: lo que no vale se le dice por su clave, y lo que gasta deja su botón.
  const hechas: AccionDeCara[] = [];
  for (const a of v.acciones as AccionPedida[]) {
    let h: Hecho;
    try {
      h = esSuCita(p.dicho, a)
        ? await acciones.hacer(a.key, quien, { viaje: p.viaje, pedido: a.fields })
        : { hecho: false, clave: a.key, por: "not_your_words", estado: 400, mas: {} };
    } catch {
      h = { hecho: false, clave: a.key, por: "house", estado: 500, mas: {} };
    }
    hechas.push(deCara(a.key, h));
  }
  guardarJson(join(carpeta, "hechas.json"), { pedidas: v.acciones, hechas });

  // Sus palabras, con lo que se hizo: los números del impacto de lo hecho también los puede decir. Su frase la escribió
  // antes de que la casa hiciera sus acciones: si alguna no quedó hecha, no se enseña (`ESCRITA_ANTES`).
  const m = conLoDado(r.puesto, false, hechas);
  let palabras = puertaChat(r.entrega, m);
  guardarJson(join(carpeta, `${r.puesto.id}.puertas.json`), { verde: true, rojos: [], pegas: palabras.pegas });
  const keysDe = (x: VeredictoDelChat): ClaveDelChat[] =>
    x.texto !== null || x.pegas.length === 0 ? [] : [x.clave ?? "words_not_shown"];
  const vueltaDeAhora = Number(/-v(\d+)$/.exec(r.puesto.id)?.[1] ?? 1);
  // Si solo no pasa porque algo no quedó hecho, la vuelta de palabras es una llamada más: va solo si se quiere.
  const soloPorLoHecho = palabras.pegas.every((x) => x === ESCRITA_ANTES);
  const otraVuelta =
    palabras.texto === null &&
    palabras.pegas.length > 0 &&
    vueltaDeAhora <= CHAT.vueltas &&
    (!soloPorLoHecho || (o.vueltaPorLoHecho ?? CHAT.vueltaPorLoHecho));
  // Lo hecho queda escrito antes de la vuelta de palabras: si la casa se corta en ella, la web y el conductor del
  // turno siguiente ven lo que se hizo. La vuelta solo cambia el texto.
  if (otraVuelta) responder(carpeta, { text: null, keys: [], actions: hechas }, ahora());
  if (otraVuelta) {
    // Una vuelta más, solo por sus palabras, si no se le devolvió ya por la forma: con lo que se hizo delante, y sin
    // pedir ninguna acción.
    const devuelto = pieza("returned.json", {
      what_was_wrong: palabras.pegas.map((que) => ({ donde: "text", que })),
      delivery: r.entrega,
    });
    const hecho = pieza("done.json", hechas);
    const otra = await unaVuelta([devuelto, hecho], vueltaDeAhora + 1);
    if (otra.rojos !== null) {
      const otraV = mirar(otra.entrega, otra.rojos, conLoDado(otra.puesto, true, hechas));
      guardarJson(join(carpeta, `${otra.puesto.id}.puertas.json`), {
        verde: otraV.verde,
        rojos: otraV.todos,
        pegas: otraV.pegas,
      });
      if (otraV.verde) palabras = otraV;
    }
  }
  return responder(carpeta, { text: palabras.texto, keys: keysDe(palabras), actions: hechas }, ahora());
}

// ---------- lo hablado, para la web

/**
 * Lo hablado en un chat, para su dueño: cada mensaje del viajero y cada respuesta, con su número. Un turno sin
 * respuesta que nadie lleva ya (la casa se cortó) se dice como «no contestó».
 */
export function loHabladoDeCara(chat: string, enMarcha: boolean): MensajeDeCara[] {
  const mensajes: MensajeDeCara[] = [];
  const turnos = turnosDe(chat);
  for (const t of turnos) {
    const carpeta = join(chat, String(t));
    const p = leer<MensajePedido>(carpeta, "pedido.json");
    if (p === null) continue;
    mensajes.push({ n: 2 * t - 1, who: "you", at: p.cuando, text: p.dicho, keys: [], actions: [] });
    const r = leer<Respuesta>(carpeta, "respuesta.json");
    if (r !== null)
      mensajes.push({ n: 2 * t, who: "dorado", at: r.cuando, text: r.text, keys: [...r.keys], actions: r.actions });
    else if (!(enMarcha && t === turnos.at(-1)))
      mensajes.push({ n: 2 * t, who: "dorado", at: p.cuando, text: null, keys: ["no_answer"], actions: [] });
  }
  return mensajes.slice(-CHAT.enLaWeb);
}

/** Lo que han gastado los turnos de un chat. */
export function gastoDeUnChat(chat: string): { usd: number; llamadas: number; sabido: boolean; deCortados: number } {
  const suma = { usd: 0, llamadas: 0, sabido: true, deCortados: 0 };
  for (const t of turnosDe(chat)) {
    const carpeta = join(chat, String(t));
    const g = gastoDe(carpeta);
    suma.usd += g.usd;
    suma.llamadas += trabajosDe(carpeta).filter((x) => x.estado !== "queued").length;
    suma.sabido &&= g.sabido;
    suma.deCortados += g.deCortados;
  }
  return suma;
}

/** Lo que han gastado todos los chats de una cuenta: cuenta en su gasto. */
export function gastoDelChat(mesa: string, dueno: string): ReturnType<typeof gastoDeUnChat> {
  const suma = { usd: 0, llamadas: 0, sabido: true, deCortados: 0 };
  for (const chat of chatsDe(mesa, dueno)) {
    const g = gastoDeUnChat(chat);
    suma.usd += g.usd;
    suma.llamadas += g.llamadas;
    suma.sabido &&= g.sabido;
    suma.deCortados += g.deCortados;
  }
  return suma;
}

/**
 * Lo que costó de media un mensaje de esa cuenta, de los que contestaron y de los que se sabe lo gastado; null si
 * no hay ninguno. Es lo que la web dice antes de mandar uno.
 */
export function gastoDeUnMensaje(mesa: string, dueno: string): { usd: number | null; from: number } {
  const usds: number[] = [];
  for (const chat of chatsDe(mesa, dueno))
    for (const t of turnosDe(chat)) {
      const carpeta = join(chat, String(t));
      const g = gastoDe(carpeta);
      if (g.sabido && trabajosDe(carpeta).length > 0 && existsSync(join(carpeta, "respuesta.json"))) usds.push(g.usd);
    }
  if (usds.length === 0) return { usd: null, from: 0 };
  return { usd: Math.round((usds.reduce((s, x) => s + x, 0) / usds.length) * 10_000) / 10_000, from: usds.length };
}
