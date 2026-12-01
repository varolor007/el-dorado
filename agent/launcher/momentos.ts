// El viaje a ratos, en la mesa: tus elecciones sobre cada versión, la lista de las versiones que ha tenido el viaje
// (cuándo y por qué) y lo que está por rehacer porque un cambio aún no ha dado su versión. Las cuentas, sin Node, en
// `agent/scripts/elecciones.ts`, `estado.ts` e `impacto.ts`.
//
//   elecciones/<n>.json   lo que elegiste sobre la versión n; se guarda encima, y la versión no se toca
//
// Y la huella del viaje (`huellaDelViaje`): lo que mira un botón del chat para saber si sigue valiendo.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { PiezaDelViaje } from "../data/momentos.ts";
import { PARADO } from "../data/pasos.ts";
import { baseDeUnAlojamiento, maneraPorBasesDe, porBasesDe, type Viaje } from "../output/viaje.ts";
import { comprobarElecciones, maneraDe, SIN_ELEGIR, type Elecciones } from "../scripts/elecciones.ts";
import { estadoDe, type EstadoDelViaje } from "../scripts/estado.ts";
import { impactoDe } from "../scripts/impacto.ts";
import { apuntar, guardarJson, leerVersion, ultimoRun, type ViajeEnLaMesa } from "./mesa.ts";
import { rehechoDe } from "./rehacer.ts";

const deLaVersion = (v: ViajeEnLaMesa, n: number): string => join(v.carpeta, "elecciones", `${n}.json`);

/** El viaje de una versión, o null si no la tiene. */
export function viajeDeLaVersion(v: ViajeEnLaMesa, n: number | null = v.ficha.version): Viaje | null {
  return (leerVersion(v, n)?.viaje as Viaje | undefined) ?? null;
}

/**
 * La versión de la que salen las elecciones de otra que aún no tiene las suyas: la de un cierre sale de la versión que
 * se cerró; la de un cambio, de la versión de la que partió. Null si es la primera.
 */
function deDondeSale(v: ViajeEnLaMesa, n: number): number | null {
  const version = v.ficha.versiones.find((x) => x.n === n);
  if (version === undefined) return null;
  const de =
    version.cierre !== undefined
      ? v.ficha.versiones.find((x) => x.run === version.run && x.cierre === undefined)?.n
      : (version.de ?? rehechoDe(join(v.carpeta, "runs", String(version.run)))?.version);
  return de !== undefined && de < n ? de : null;
}

/**
 * Lo que traen las elecciones de una versión nueva de la versión de la que salen, sea cual sea el cambio: lo que
 * quitaste no vuelve solo, y el cierre y la guía salen de ella. Si el momento que la hizo pasó las suyas en lo que
 * pide (`pedido.choices`, como un mensaje para un día, 8.6), mandan esas. Se queda solo lo que sigue siendo del viaje
 * nuevo; si con ello los días no valen, solo lo que quitaste y el ritmo.
 */
function heredadas(v: ViajeEnLaMesa, n: number, viaje: Viaje): Elecciones {
  const version = v.ficha.versiones.find((x) => x.n === n);
  const pedido =
    version === undefined || version.cierre !== undefined
      ? null
      : rehechoDe(join(v.carpeta, "runs", String(version.run)))?.pedido;
  const pasadas = (pedido as { choices?: Partial<Elecciones> } | null)?.choices;
  const origen = deDondeSale(v, n);
  const crudo: Partial<Elecciones> | null =
    pasadas !== undefined && pasadas !== null && typeof pasadas === "object"
      ? pasadas
      : origen === null
        ? null
        : leerElecciones(v, origen);
  if (crudo === null) return SIN_ELEGIR;
  const suyas = new Set(viaje.paradas.map((p) => p.id));
  const dias = viaje.dias.length;
  const de = <T>(x: T | undefined, validos: readonly T[]): T | null =>
    x !== undefined && validos.includes(x) ? x : null;
  // Lo que quitaste en una versión de antes no vuelve solo, aunque alguna de en medio no lo trajera (16.6).
  const quitadasAntes = origen === null ? [] : quitadasEnLaCadena(v, origen);
  const removed = [...new Set([...(crudo.removed ?? []), ...quitadasAntes])].filter(
    (id) => suyas.has(id) && !(crudo.added ?? []).includes(id),
  );
  const entera = {
    way: de(
      crudo.way ?? undefined,
      viaje.maneras.map((m) => m.id),
    ),
    lodging: de(
      crudo.lodging ?? undefined,
      viaje.alojamientos.filter((a) => a.descartado == null).map((a) => a.id),
    ),
    transport: de(
      crudo.transport ?? undefined,
      viaje.transportes.map((t) => t.id),
    ),
    pace: crudo.pace ?? null,
    removed,
    added: (crudo.added ?? []).filter((id) => suyas.has(id) && !removed.includes(id)),
    moved: Object.fromEntries(
      Object.entries(crudo.moved ?? {}).filter(([id, d]) => suyas.has(id) && !removed.includes(id) && d < dias),
    ),
    tastes: crudo.tastes ?? null,
  };
  for (const e of [entera, { ...SIN_ELEGIR, removed, pace: entera.pace }]) {
    try {
      return comprobarElecciones(viaje, e);
    } catch {
      // Si no vale entera, se prueba con menos.
    }
  }
  return SIN_ELEGIR;
}

/**
 * Lo que quitaste en una versión y en las de antes de ella, de la más nueva a la más vieja: de cada parada manda la
 * versión más nueva que la tenía (si allí estaba quitada, sigue quitada; si allí la tenías, no). Así, lo que quitaste
 * no vuelve solo aunque una versión de en medio no lo trajera y otra de después lo vuelva a traer.
 */
function quitadasEnLaCadena(v: ViajeEnLaMesa, desde: number): string[] {
  const decidida = new Map<string, boolean>();
  const vistas = new Set<number>();
  for (let n: number | null = desde; n !== null && !vistas.has(n); n = deDondeSale(v, n)) {
    vistas.add(n);
    const viaje = viajeDeLaVersion(v, n);
    if (viaje === null) break;
    const quitadas = new Set(leerElecciones(v, n).removed);
    for (const p of viaje.paradas) if (!decidida.has(p.id)) decidida.set(p.id, quitadas.has(p.id));
  }
  return [...decidida].filter(([, quitada]) => quitada).map(([id]) => id);
}

/** Lo que elegiste sobre una versión; lo propuesto si no elegiste nada, o si lo guardado ya no es de ella. */
export function leerElecciones(v: ViajeEnLaMesa, n: number | null = v.ficha.version): Elecciones {
  const viaje = viajeDeLaVersion(v, n);
  if (n === null || viaje === null) return SIN_ELEGIR;
  if (!existsSync(deLaVersion(v, n))) return heredadas(v, n, viaje);
  try {
    const guardado = JSON.parse(readFileSync(deLaVersion(v, n), "utf8")) as { elecciones?: unknown };
    return comprobarElecciones(viaje, guardado.elecciones);
  } catch {
    return SIN_ELEGIR;
  }
}

/**
 * Guarda tus elecciones sobre la versión que se enseña, encima de las de antes: elegir no gasta ni deja versión. Solo
 * con el viaje en el mapa. Se miran contra el viaje: lo que no es suyo lanza `EleccionQueNoVale`, y no se guarda.
 */
export function guardarElecciones(v: ViajeEnLaMesa, crudo: unknown, cuando = new Date()): Elecciones {
  if (v.ficha.estado !== "on_map" || v.ficha.version === null) throw new Error("solo se elige en un viaje en el mapa");
  const viaje = viajeDeLaVersion(v);
  if (viaje === null) throw new Error("el viaje no tiene versión");
  const e = comprobarElecciones(viaje, crudo);
  mkdirSync(join(v.carpeta, "elecciones"), { recursive: true, mode: 0o700 });
  guardarJson(deLaVersion(v, v.ficha.version), {
    version: v.ficha.version,
    cuando: cuando.toISOString(),
    elecciones: e,
  });
  apuntar(v, "choice", { version: v.ficha.version, campos: Object.keys(crudo as object) }, cuando);
  return e;
}

/** Por qué tiene el viaje cada versión, por su clave: la primera, un cambio o el cierre. */
export type VersionDeCara = {
  n: number;
  when: string;
  why: "first" | "change" | "closed";
  /** La de un cambio: de qué versión partió y con qué clases. */
  from: number | null;
  changes: string[];
  shown: boolean;
};

/** Las versiones del viaje, de la primera a la última, para el viajero. */
export function versionesDe(v: ViajeEnLaMesa): VersionDeCara[] {
  return v.ficha.versiones.map((x) => ({
    n: x.n,
    when: x.cuando,
    why: x.cierre !== undefined || x.motivo === "closed" ? "closed" : x.motivo === "first" ? "first" : "change",
    from: x.de ?? null,
    changes: x.cambio ?? [],
    shown: x.n === v.ficha.version,
  }));
}

/**
 * Lo que está por rehacer: las piezas que dejó sin valer un cambio de la versión que se enseña que aún no ha dado su
 * versión (porque corre o espera el adelante). Sale del último run; si no rehace nada, no hay nada. Un cambio que se
 * paró no ha cambiado nada: la versión sigue valiendo entera, y se dice aparte que se paró.
 */
export function porRehacer(v: ViajeEnLaMesa): PiezaDelViaje[] {
  const run = ultimoRun(v);
  if (run === null || existsSync(join(run, PARADO))) return [];
  const r = rehechoDe(run);
  if (r === null || r.version !== v.ficha.version) return [];
  if (v.ficha.versiones.some((x) => x.run === v.ficha.runs.length)) return [];
  return impactoDe(r.cambio).pieces;
}

/** El estado de cada pieza de la versión que se enseña, con tus elecciones; null si no hay versión. */
export function estadoDelViaje(v: ViajeEnLaMesa, cuando = new Date()): EstadoDelViaje | null {
  const viaje = viajeDeLaVersion(v);
  if (viaje === null) return null;
  return estadoDe(viaje, leerElecciones(v), cuando.toISOString(), porRehacer(v));
}

// ---------- la huella del viaje, para los botones del chat (16.2)

/**
 * La huella de todo lo que una acción de un viaje lee para hacerse: su ficha (su momento, la versión que se enseña,
 * sus versiones y sus runs), lo entendido, lo elegido sobre la versión que se enseña y el largo de su diario, que solo
 * crece y apunta cada cambio (un sitio tuyo, una búsqueda, una captura, un botón pulsado). Un botón guardado con otra
 * huella ya no vale: algo de lo que depende cambió desde que se pidió. Se lee de la mesa, no de la ficha en memoria.
 */
export function huellaDelViaje(v: ViajeEnLaMesa): string {
  const h = createHash("sha256");
  const parte = (nombre: string, ruta: string): void => {
    h.update(`${nombre}\0`);
    h.update(existsSync(ruta) ? readFileSync(ruta) : Buffer.alloc(0));
    h.update("\0");
  };
  const ficha = join(v.carpeta, "ficha.json");
  parte("ficha", ficha);
  parte("entendido", join(v.carpeta, "entendido.json"));
  const version = existsSync(ficha) ? (JSON.parse(readFileSync(ficha, "utf8")) as { version?: unknown }).version : null;
  if (typeof version === "number") parte("elecciones", deLaVersion(v, version));
  const diario = join(v.carpeta, "diario.jsonl");
  h.update(`diario\0${existsSync(diario) ? statSync(diario).size : 0}`);
  return h.digest("hex").slice(0, 32);
}

/** Una base de un viaje de varias bases, como la ve el conductor: en datos, sin frases. */
export type BaseParaElConductor = {
  id: string;
  name: string;
  check_in: string;
  check_out: string;
  nights: number;
  /** Su alojamiento en la manera elegida (o el que elegiste para ella), por su id y su nombre del viaje. */
  lodging: { id: string; name: string } | null;
  /** Los alojamientos del viaje que son de esta base, por su id: así sabe de qué base es una ficha. */
  lodgings: string[];
};

/**
 * Las bases de la versión que se enseña, para el conductor (arreglo del bloque 15): cada una con su id, su nombre, sus
 * fechas, sus noches y su alojamiento en la manera elegida. Vacío en un viaje de una base, que sigue como estaba.
 */
export function basesParaElConductor(v: ViajeEnLaMesa): BaseParaElConductor[] {
  const viaje = viajeDeLaVersion(v);
  if (viaje === null) return [];
  const { bases } = porBasesDe(viaje);
  if (bases.length <= 1) return [];
  const e = leerElecciones(v);
  const manera = maneraDe(viaje, e);
  const enLaManera = manera === null ? [] : maneraPorBasesDe(viaje, manera).alojamientos;
  const tuyo = e.lodging === null ? null : baseDeUnAlojamiento(viaje, e.lodging);
  const nombre = (id: string | null | undefined): { id: string; name: string } | null => {
    const a = viaje.alojamientos.find((x) => x.id === id);
    return a === undefined ? null : { id: a.id, name: a.nombre };
  };
  return bases.map((b) => ({
    id: b.id,
    name: b.nombre,
    check_in: b.entrada,
    check_out: b.salida,
    nights: b.noches,
    lodging: nombre(tuyo === b.id ? e.lodging : enLaManera.find((x) => x.base === b.id)?.alojamiento),
    lodgings: viaje.alojamientos.map((a) => a.id).filter((id) => baseDeUnAlojamiento(viaje, id) === b.id),
  }));
}

/** Los nombres de los alojamientos y los sitios de la versión que se enseña, por su identificador: para un botón. */
export function nombresDelViaje(v: ViajeEnLaMesa): Record<string, string> {
  const viaje = viajeDeLaVersion(v);
  if (viaje === null) return {};
  const nombres: Record<string, string> = {};
  for (const x of [...viaje.alojamientos, ...viaje.paradas])
    if (typeof x.id === "string" && typeof x.nombre === "string") nombres[x.id] = x.nombre;
  return nombres;
}
