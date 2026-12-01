// La ruta y los sitios, con un mensaje (16.6), en la casa. Se piden hablando, desde cualquier pantalla, o desde la web.
//
// - Cambiar la ruta con tus palabras («no quiero pasar por», «quiero dormir también en», «menos traslados»): abre
//   una investigación que parte de la versión que ves (`rehacer`) con la clase «route». Se rehace la ruta y lo que
//   sale de ella; nunca los sitios de los datos abiertos, ni los papeles ni el calendario. Tus palabras le llegan al
//   de la ruta, y solo a él, como lo que dijiste tú, con tu cita, junto a la ruta que tenías (`in/request.json`): son
//   un dato, no una orden, y su puerta 3 mira lo mismo que siempre. Lo que dijiste de la ruta sigue valiendo en las
//   versiones que vengan. Si lo que pides lleva a más de una base, se para tras la ruta como cualquier viaje de varias
//   bases, con su salida de siempre (dormir en un solo sitio).
// - Añadir un sitio que has visto, por su nombre: se busca en tu viaje, en los datos abiertos que ya trajo y, si no
//   está, en los datos abiertos, cerca del destino. Si es una de tus paradas, es tu elección de siempre (como el mando
//   de la web: no gasta ni deja versión). Si no lo era, entra como elegido por ti en una versión nueva, que el código
//   hace sin IA: se queda en tus días en las versiones que vengan, y sus entradas se miran con tu botón. Si hay varios
//   con ese nombre se enseñan para elegir; si no hay ninguno, se dice.
// - Quitar uno de tus sitios: tu elección de siempre, como el mando de la web. Lo que quitas no vuelve solo.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { TOPE_DE_CAMBIOS } from "../data/momentos.ts";
import {
  FRASES_DE_ANTES,
  SITIOS_PARA_ELEGIR_UNO,
  SITIOS_TUYOS,
  UN_CAMBIO_DE_RUTA,
  UN_SITIO_TUYO,
} from "../data/ruta_y_sitios.ts";
import type { Viaje } from "../output/viaje.ts";
import { comprobarMensaje } from "../scripts/dia_a_dia.ts";
import type { Elecciones } from "../scripts/elecciones.ts";
import type { EntregaDeRuta, Entendido } from "../scripts/formas.ts";
import {
  esUnCambioDeRuta,
  nombreQueVale,
  paraElegir,
  porNombre,
  rutaDeAntes,
  type PedidoDeRuta,
  type PedidoDeUnSitio,
  type SitioParaElegir,
} from "../scripts/ruta_y_sitios.ts";
import type { Sitio } from "../tools/sitios.ts";
import { apuntar, guardarJson, leerDiario, leerVersion, type ViajeEnLaMesa } from "./mesa.ts";
import { guardarElecciones, leerElecciones, viajeDeLaVersion } from "./momentos.ts";
import { loPedidoDe, rehacer, rehechoDe } from "./rehacer.ts";

/** Por qué no se hace lo que pides de la ruta o de un sitio, por su clave. */
export class FalloDeLaRuta extends Error {}

/** Lo que guarda la mesa de los sitios que se buscaron por su nombre en los datos abiertos, para elegir después. */
const BUSCADOS = "sitios_buscados.json";
const GUARDADOS_DE_BUSCADOS = 30;

const leer = <T>(ruta: string): T | null => {
  try {
    return JSON.parse(readFileSync(ruta, "utf8")) as T;
  } catch {
    return null;
  }
};

/** El run de la versión que se enseña. */
function runDeLaVersion(v: ViajeEnLaMesa): string | null {
  const x = v.ficha.versiones.find((y) => y.n === v.ficha.version);
  return x === undefined ? null : join(v.carpeta, "runs", String(x.run));
}

const enSuVersion = (v: ViajeEnLaMesa): boolean => v.ficha.estado === "on_map" || v.ficha.estado === "closed";

function apuntadoDesde(v: ViajeEnLaMesa, que: string, horas: number, cuando: Date): number {
  const desde = cuando.getTime() - horas * 3_600_000;
  return leerDiario(v).filter((a) => a.que === que && Date.parse(a.cuando) >= desde).length;
}

// ---------- la ruta

/** Lo que dijiste de la ruta en un run, de la frase más vieja a la de ahora: lo suyo o lo heredado. */
export function frasesDeLaRuta(run: string): string[] {
  const p = loPedidoDe(run, "route") as { said?: unknown } | null;
  return Array.isArray(p?.said) ? p.said.filter((x): x is string => typeof x === "string") : [];
}

export type AlCambiarLaRuta = { said: unknown; cuando?: Date };

/**
 * Lo que pediría un cambio de la ruta con tus palabras, sobre la versión que ves, sin abrir nada. Lanza
 * `MensajeQueNoVale` si tus palabras no valen, y `FalloDeLaRuta` si no es el momento o pasa del tope de cambios, que
 * es el de cambiar lo que pediste (8.5): cambiar la ruta es un cambio más.
 */
export function prepararLaRuta(v: ViajeEnLaMesa, o: AlCambiarLaRuta): PedidoDeRuta {
  const cuando = o.cuando ?? new Date();
  if (!enSuVersion(v)) throw new FalloDeLaRuta("not_now");
  const said = comprobarMensaje(o.said);
  const desde = runDeLaVersion(v);
  if (desde === null || !existsSync(join(desde, "ruta.json"))) throw new FalloDeLaRuta("not_now");
  if (apuntadoDesde(v, "change", TOPE_DE_CAMBIOS.horas, cuando) >= TOPE_DE_CAMBIOS.deUnViaje)
    throw new FalloDeLaRuta("too_many_changes");
  return {
    kind: UN_CAMBIO_DE_RUTA,
    said,
    before: frasesDeLaRuta(desde).slice(-FRASES_DE_ANTES),
    choices: leerElecciones(v),
  };
}

/**
 * Tu cambio de la ruta, mandado: abre la investigación que lo rehace (sin lanzar nada ni gastar: la lleva quien lo
 * pida, tras tu botón) y lo apunta como un cambio, con su tope.
 */
export function pedirLaRuta(v: ViajeEnLaMesa, o: AlCambiarLaRuta): { run: string; n: number; pedido: PedidoDeRuta } {
  const cuando = o.cuando ?? new Date();
  const pedido = prepararLaRuta(v, { ...o, cuando });
  const { run, n } = rehacer(v, { clases: ["route"], pedido, cuando });
  apuntar(v, "change", { modo: "route", cambio: ["route"], run: n }, cuando);
  return { run, n, pedido };
}

/**
 * Lo que ve el de la ruta de lo que dijiste (`in/request.json`): tus frases sobre la ruta, cada una tal cual, de la
 * más vieja a la de ahora, y la ruta que tenías, de la versión de la que parte. Null si no dijiste nada de la ruta.
 * Nadie más lo ve: a los demás asientos solo les llega lo que sale de la ruta.
 */
export function pedidoALaRuta(run: string): Record<string, unknown> | null {
  const frases = frasesDeLaRuta(run);
  if (frases.length === 0) return null;
  const r = rehechoDe(run);
  const ahora = r !== null && esUnCambioDeRuta(r.pedido) ? r.pedido.said : null;
  const antes = r === null ? null : leer<{ entrega: EntregaDeRuta }>(join(dirname(run), String(r.de), "ruta.json"));
  return {
    traveller_said: frases.map((text, i) => ({ text, now: ahora !== null && i === frases.length - 1 })),
    route_before: antes === null ? null : rutaDeAntes(antes.entrega),
  };
}

// ---------- los sitios

/** Tus sitios en un run: los que añadiste y no estaban entre tus paradas, lo suyo o lo heredado. */
export function tusSitiosDelRun(run: string): Sitio[] {
  const p = loPedidoDe(run, "sights") as { added?: unknown } | null;
  if (!Array.isArray(p?.added)) return [];
  return p.added.filter(
    (s): s is Sitio =>
      typeof s === "object" &&
      s !== null &&
      typeof (s as Sitio).id === "string" &&
      typeof (s as Sitio).nombre === "string" &&
      typeof (s as Sitio).punto?.lat === "number" &&
      typeof (s as Sitio).punto?.lon === "number",
  );
}

/** Los sitios de los datos abiertos que ya conoce el viaje: los que trajo, los tuyos y los buscados por nombre. */
function sitiosConocidos(v: ViajeEnLaMesa, run: string): Sitio[] {
  const traidos = leer<{ sitios?: Sitio[] }>(join(run, "sitios.json"))?.sitios ?? [];
  const buscados = leer<{ sitios?: Sitio[] }>(join(v.carpeta, BUSCADOS))?.sitios ?? [];
  const vistos = new Set<string>();
  return [...tusSitiosDelRun(run), ...traidos, ...buscados].filter((s) => !vistos.has(s.id) && vistos.add(s.id));
}

/** Lo que se encontró con un nombre: una de tus paradas, un sitio de los datos que no lo era, varios, o ninguno. */
export type Encontrado =
  | { tipo: "parada"; id: string }
  | { tipo: "nuevo"; sitio: Sitio }
  | { tipo: "varios"; candidatos: SitioParaElegir[] }
  | { tipo: "ninguno" };

/** Busca en los datos abiertos, cerca del destino, por un nombre. Sin ella, solo en lo que ya trajo el viaje. */
export type BuscarPorNombre = (viaje: Entendido, nombre: string) => Promise<Sitio[]>;

/**
 * Un sitio por su nombre (o por su identificador, si lo eliges de entre varios): primero entre tus paradas, después
 * entre lo que ya trajo el viaje de los datos abiertos y, si no está, en los datos abiertos cerca del destino. Lo que
 * se trae así se guarda en la mesa, con el viaje, para poder elegirlo después.
 */
export async function buscarElSitio(v: ViajeEnLaMesa, crudo: unknown, buscar?: BuscarPorNombre): Promise<Encontrado> {
  const nombre = nombreQueVale(crudo);
  const viaje = viajeDeLaVersion(v);
  const run = runDeLaVersion(v);
  if (viaje === null || run === null) throw new FalloDeLaRuta("not_now");
  const paradas = porNombre(nombre, viaje.paradas);
  if (paradas.length === 1) return { tipo: "parada", id: paradas[0].id };
  if (paradas.length > 1)
    return {
      tipo: "varios",
      candidatos: paradas
        .slice(0, SITIOS_PARA_ELEGIR_UNO)
        .map((p) => ({ id: p.id, name: p.nombre, kind: p.clase, about: null })),
    };
  const deLosDatos = (todos: Sitio[]): Encontrado | null => {
    const hallados = porNombre(nombre, todos);
    if (hallados.length === 1) return { tipo: "nuevo", sitio: hallados[0] };
    if (hallados.length > 1)
      return { tipo: "varios", candidatos: hallados.slice(0, SITIOS_PARA_ELEGIR_UNO).map(paraElegir) };
    return null;
  };
  const conocido = deLosDatos(sitiosConocidos(v, run));
  if (conocido !== null) return conocido;
  // Un identificador que no está en nada de lo que conoce el viaje no se busca por su nombre: no lo es.
  if (buscar === undefined || /^Q\d+$/.test(nombre)) return { tipo: "ninguno" };
  const entendido = leerVersion(v)?.entendido as Entendido | undefined;
  if (entendido === undefined) throw new FalloDeLaRuta("not_now");
  let traidos: Sitio[];
  try {
    traidos = await buscar(entendido, nombre);
  } catch {
    throw new FalloDeLaRuta("source_failed");
  }
  const antes = leer<{ sitios?: Sitio[] }>(join(v.carpeta, BUSCADOS))?.sitios ?? [];
  const nuevos = traidos.filter((s) => !antes.some((x) => x.id === s.id));
  guardarJson(join(v.carpeta, BUSCADOS), { sitios: [...antes, ...nuevos].slice(-GUARDADOS_DE_BUSCADOS) });
  // La fuente busca también por otros nombres del sitio: si ninguno se llama así, vale lo que trajo.
  return (
    deLosDatos(traidos) ??
    (traidos.length === 1
      ? { tipo: "nuevo", sitio: traidos[0] }
      : traidos.length > 1
        ? { tipo: "varios", candidatos: traidos.slice(0, SITIOS_PARA_ELEGIR_UNO).map(paraElegir) }
        : { tipo: "ninguno" })
  );
}

/** El día que dices, si lo dices: un número de día del viaje, desde el cero. Null si no lo dices. */
function diaQueVale(viaje: Viaje, dia: unknown): number | null {
  if (dia === undefined || dia === null) return null;
  if (typeof dia === "number" && Number.isInteger(dia) && dia >= 0 && dia < viaje.dias.length) return dia;
  throw new FalloDeLaRuta("bad_day");
}

/** Lo que pasó al añadir un sitio: ya estaba, entró en tus días, hay que elegir, o abre una versión nueva. */
export type AlAnadir =
  | { estado: "already"; sight: string }
  | { estado: "in_your_days"; sight: string; choices: Elecciones }
  | { estado: "choose"; candidates: SitioParaElegir[] }
  | { estado: "new_version"; sight: string; run: string; n: number; pedido: PedidoDeUnSitio };

const sin = <T>(lista: readonly T[], x: T): T[] => lista.filter((y) => y !== x);

/**
 * Añade un sitio a tus días. Si es una de tus paradas, es tu elección de siempre, la misma que el mando de la web:
 * vuelve si la quitaste, entra si se quedó fuera y, si dices el día, va a ese día. Si no lo era, abre la versión nueva
 * que lo pone en tus días, sin lanzar nada: la lleva quien lo pida, que no gasta (el código, sin IA). Lanza
 * `FalloDeLaRuta` si no se encuentra (`no_such_sight`), si el día no es del viaje o si pasa de sus topes.
 */
export async function anadirUnSitio(
  v: ViajeEnLaMesa,
  o: { sight: unknown; day?: unknown; cuando?: Date; buscar?: BuscarPorNombre },
): Promise<AlAnadir> {
  const cuando = o.cuando ?? new Date();
  if (v.ficha.estado !== "on_map") throw new FalloDeLaRuta("not_now");
  const viaje = viajeDeLaVersion(v);
  const run = runDeLaVersion(v);
  if (viaje === null || run === null) throw new FalloDeLaRuta("not_now");
  const dia = diaQueVale(viaje, o.day);
  const hallado = await buscarElSitio(v, o.sight, o.buscar);
  if (hallado.tipo === "ninguno") throw new FalloDeLaRuta("no_such_sight");
  if (hallado.tipo === "varios") return { estado: "choose", candidates: hallado.candidatos };
  const e = leerElecciones(v);
  if (hallado.tipo === "parada") {
    const id = hallado.id;
    const propuesta = viaje.dias.some((d) => d.paradas.includes(id));
    const quitada = e.removed.includes(id);
    const moved = { ...e.moved };
    if (dia !== null) moved[id] = dia;
    const enTusDias = (propuesta || e.added.includes(id)) && !quitada;
    if (enTusDias && (dia === null || e.moved[id] === dia)) return { estado: "already", sight: id };
    const choices: Elecciones = {
      ...e,
      removed: sin(e.removed, id),
      added: propuesta || e.added.includes(id) ? e.added : [...e.added, id],
      moved,
    };
    return { estado: "in_your_days", sight: id, choices: guardarSinSalirse(v, choices, cuando) };
  }
  const sitio = hallado.sitio;
  const tuyos = tusSitiosDelRun(run);
  if (tuyos.length >= SITIOS_TUYOS.deUnViaje) throw new FalloDeLaRuta("too_many_sights");
  if (apuntadoDesde(v, UN_SITIO_TUYO, SITIOS_TUYOS.horas, cuando) >= SITIOS_TUYOS.alDia)
    throw new FalloDeLaRuta("too_many_sights");
  const pedido: PedidoDeUnSitio = {
    kind: UN_SITIO_TUYO,
    sights: [...tuyos, sitio],
    sight: sitio.id,
    day: dia,
    choices: {
      ...e,
      removed: sin(e.removed, sitio.id),
      added: [...sin(e.added, sitio.id), sitio.id],
      moved: dia === null ? e.moved : { ...e.moved, [sitio.id]: dia },
    },
  };
  const { run: nuevo, n } = rehacer(v, { clases: ["sight"], pedido, cuando });
  apuntar(v, UN_SITIO_TUYO, { run: n, sitio: sitio.id }, cuando);
  return { estado: "new_version", sight: sitio.id, run: nuevo, n, pedido };
}

/** Guarda tus elecciones; si con ellas tus días no son del viaje, se dice, y no se guarda nada. */
function guardarSinSalirse(v: ViajeEnLaMesa, e: Elecciones, cuando: Date): Elecciones {
  try {
    return guardarElecciones(v, e, cuando);
  } catch {
    throw new FalloDeLaRuta("bad_choice");
  }
}

/** Lo que pasó al quitar un sitio: ya no estaba en tus días, salió de ellos, o hay que elegir. */
export type AlQuitar =
  | { estado: "already"; sight: string }
  | { estado: "out_of_your_days"; sight: string; choices: Elecciones }
  | { estado: "choose"; candidates: SitioParaElegir[] };

/**
 * Quita un sitio de tus días: tu elección de siempre, la misma que el mando de la web. Sale de tus días, deja de estar
 * añadido o movido, y no vuelve solo. Solo uno de tus sitios: lo demás no está en tu viaje (`not_in_your_trip`).
 */
export function quitarUnSitio(v: ViajeEnLaMesa, o: { sight: unknown; cuando?: Date }): AlQuitar {
  const cuando = o.cuando ?? new Date();
  if (v.ficha.estado !== "on_map") throw new FalloDeLaRuta("not_now");
  const viaje = viajeDeLaVersion(v);
  if (viaje === null) throw new FalloDeLaRuta("not_now");
  const hallados = porNombre(nombreQueVale(o.sight), viaje.paradas);
  if (hallados.length === 0) throw new FalloDeLaRuta("not_in_your_trip");
  if (hallados.length > 1)
    return {
      estado: "choose",
      candidates: hallados
        .slice(0, SITIOS_PARA_ELEGIR_UNO)
        .map((p) => ({ id: p.id, name: p.nombre, kind: p.clase, about: null })),
    };
  const id = hallados[0].id;
  const e = leerElecciones(v);
  if (e.removed.includes(id)) return { estado: "already", sight: id };
  const moved = { ...e.moved };
  delete moved[id];
  const choices: Elecciones = { ...e, removed: [...e.removed, id], added: sin(e.added, id), moved };
  return { estado: "out_of_your_days", sight: id, choices: guardarSinSalirse(v, choices, cuando) };
}
