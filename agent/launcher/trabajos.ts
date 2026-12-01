// Los trabajos de la IA en un run: cada asiento que se lanzó, cómo está y lo que gastó de la clave del viajero.
// Quedan en la carpeta del run, y de ahí salen lo que ve el viajero de cada trabajo y lo que lleva gastado.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ESTADOS_DE_UN_TRABAJO, type EstadoDeUnTrabajo } from "../data/pasos.ts";
import { gastoQueVale, type Gasto } from "./asiento.ts";
import { guardarJson } from "./mesa.ts";

export const TRABAJOS = "trabajos.json";

export type Trabajo = {
  puesto: string;
  asiento: string;
  estado: EstadoDeUnTrabajo;
  desde: string | null;
  hasta: string | null;
  /** Lo que gastó; null si no se sabe. Si lleva `cortado`, es lo contado hasta que se le cortó (14.7). */
  gasto: Gasto | null;
  /** Por qué no acabó bien, si no acabó bien. Es para quien lleva el run: no viaja a la web. */
  fallo: string | null;
  /**
   * Solo de una capa del destino que se cortó (14.7): lo más que pudo gastar sin que se contara, en dólares. Si dijo
   * lo gastado hasta el corte, es lo que pudo quedar fuera (la vuelta que estaba en marcha); si no dijo nada, lo más
   * que pudo gastar entero. Cuenta para el techo del viajero, nunca como lo gastado.
   */
  cota?: number | null;
  /**
   * Qué llamada es a su puesto (16.1): la segunda, si la primera acabó sin entregar por algo que se pasa solo y la casa
   * le volvió a llamar. Sin ella, la primera. La llamada apartada queda como otro trabajo, `<puesto>-llamada-<n>`,
   * con lo que gastó, que sigue contando.
   */
  llamada?: number;
};

function trabajoQueVale(t: unknown): t is Trabajo {
  if (typeof t !== "object" || t === null) return false;
  const x = t as Record<string, unknown>;
  return (
    typeof x.puesto === "string" &&
    typeof x.asiento === "string" &&
    ESTADOS_DE_UN_TRABAJO.includes(x.estado as EstadoDeUnTrabajo) &&
    (x.gasto === null || gastoQueVale(x.gasto)) &&
    (x.cota === undefined ||
      x.cota === null ||
      (typeof x.cota === "number" && Number.isFinite(x.cota) && x.cota >= 0)) &&
    (x.llamada === undefined || (typeof x.llamada === "number" && Number.isInteger(x.llamada) && x.llamada >= 1))
  );
}

/** Los trabajos de un run, en el orden en que se lanzaron. */
export function trabajosDe(run: string): Trabajo[] {
  const ruta = join(run, TRABAJOS);
  if (!existsSync(ruta)) return [];
  try {
    const leido: unknown = JSON.parse(readFileSync(ruta, "utf8"));
    return Array.isArray(leido) ? leido.filter(trabajoQueVale) : [];
  } catch {
    return [];
  }
}

/** Apunta cómo está un trabajo: si ya estaba, lo pone al día; si no, lo añade al final. */
export function apuntarTrabajo(run: string, t: Trabajo): void {
  const todos = trabajosDe(run);
  const i = todos.findIndex((x) => x.puesto === t.puesto);
  if (i < 0) todos.push(t);
  else todos[i] = t;
  guardarJson(join(run, TRABAJOS), todos);
}

/** Quita el trabajo de un puesto que no llegó a arrancar: su puesto queda como sin lanzar. */
export function quitarTrabajo(run: string, puesto: string): void {
  guardarJson(
    join(run, TRABAJOS),
    trabajosDe(run).filter((x) => x.puesto !== puesto),
  );
}

/**
 * Aparta el trabajo de una llamada que no entregó (16.1): queda en su sitio con otro nombre, el de su llamada
 * apartada, y con lo que gastó, que sigue contando para el techo y para lo gastado. Su puesto queda libre.
 */
export function apartarTrabajo(run: string, t: Trabajo, apartado: string): void {
  const todos = trabajosDe(run).filter((x) => x.puesto !== apartado);
  const i = todos.findIndex((x) => x.puesto === t.puesto);
  const suyo = { ...t, puesto: apartado };
  if (i < 0) todos.push(suyo);
  else todos[i] = suyo;
  guardarJson(join(run, TRABAJOS), todos);
}

/** Verdadero si ese puesto ya trabajó y acabó sin entregar: se le acabó el tope o falló. No se le espera más. */
export function acaboSinEntregar(run: string, puesto: string): boolean {
  const t = trabajosDe(run).find((x) => x.puesto === puesto);
  return t !== undefined && (t.estado === "stopped" || t.estado === "failed");
}

/**
 * Lo que lleva gastado un run; `sabido` es falso si de algún trabajo acabado no se sabe lo que gastó, o si de uno
 * cortado solo se sabe lo que gastó hasta el corte. `deCortados` es la parte de lo gastado que es de asientos cortados,
 * que ya va dentro de `usd`. Lo que aún trabaja no cuenta como no sabido; lo que se quedó trabajando porque la casa se
 * cortó deja de estarlo al cerrarse (`cerrarLoCortado`), y entonces sí.
 */
export function gastoDe(run: string): Gasto & { sabido: boolean; deCortados: number } {
  const total = { turnos: 0, entrada: 0, salida: 0, usd: 0, sabido: true, deCortados: 0 };
  for (const t of trabajosDe(run)) {
    if (t.gasto === null) {
      if (t.estado !== "queued" && t.estado !== "working") total.sabido = false;
      continue;
    }
    if (t.gasto.cortado === true) {
      total.sabido = false;
      total.deCortados += t.gasto.usd;
    }
    total.turnos += t.gasto.turnos;
    total.entrada += t.gasto.entrada;
    total.salida += t.gasto.salida;
    total.usd += t.gasto.usd;
  }
  return total;
}

/**
 * Lo que cuenta para el techo del viajero: lo que se sabe que gastó el run y, de lo que no se sabe pero tiene su cota
 * (una capa del destino cortada), lo más que pudo gastar. De una capa cortada que dijo lo gastado hasta el corte, eso
 * más lo que pudo quedar fuera. Así el techo nunca se pasa por contar de menos. Null si de algún trabajo acabado no se
 * sabe lo que gastó ni se puede acotar, o si de uno cortado no se puede acotar lo que quedó fuera: entonces no se
 * sigue a ciegas. De lo que aún trabaja, lo que su lanzador dice que lleva (`enMarcha`, por puesto), si lo dice.
 */
export function gastoParaElTecho(run: string, enMarcha?: ReadonlyMap<string, EnMarcha>): number | null {
  let usd = 0;
  for (const t of trabajosDe(run)) {
    if (t.gasto !== null) {
      usd += t.gasto.usd;
      if (t.gasto.cortado !== true) continue;
      if (typeof t.cota !== "number") return null;
      usd += t.cota;
    } else if (t.estado === "queued" || t.estado === "working") {
      // Lo que trabaja aún: lo que su lanzador ha dicho que lleva, y lo más que puede estar gastando su vuelta en
      // marcha. Si no ha dicho nada, o lo de su vuelta no se acota, cuenta lo que se sabe (14.7).
      const va = enMarcha?.get(t.puesto);
      if (va !== undefined) usd += va.usd + (va.cota ?? 0);
    } else if (typeof t.cota === "number") usd += t.cota;
    else return null;
  }
  return usd;
}

/** Lo que dice que lleva gastado un asiento que aún trabaja, y lo más que puede estar gastando su vuelta en marcha. */
export type EnMarcha = { usd: number; cota: number | null };

/** Por qué acabó un trabajo que se quedó trabajando cuando la casa se cortó. */
export const CORTADO_CON_LA_CASA = "la casa se cortó mientras trabajaba";

/**
 * Cierra lo que se quedó trabajando en una carpeta que nadie lleva ya, porque la casa se cortó (16.1): el que llegó a
 * dejar su entrega queda hecho, y el que no, fallido. Lo que gastó no se sabe, y así se cuenta. Es la única manera de
 * cerrarlo fuera de un run: la usan el chat, las lecturas de una captura y las consultas sueltas, al arrancar la casa
 * (`cerrarLoCortadoDeLaMesa`) y al abrir su carpeta para seguir. Quien la llama sabe que nada trabaja en ella. Devuelve
 * los que cerró.
 */
export function cerrarLoCortado(carpeta: string, ahora: Date): Trabajo[] {
  const cerrados: Trabajo[] = [];
  for (const t of trabajosDe(carpeta)) {
    if (t.estado !== "queued" && t.estado !== "working") continue;
    const entregado = existsSync(join(carpeta, "puestos", t.puesto, "out", "delivery.json"));
    const cerrado: Trabajo = {
      ...t,
      // Lo que aún esperaba su turno no llegó a arrancar: no gastó nada.
      ...(t.estado === "queued" && t.gasto === null ? { gasto: { turnos: 0, entrada: 0, salida: 0, usd: 0 } } : {}),
      estado: entregado ? "done" : "failed",
      hasta: ahora.toISOString(),
      fallo: entregado ? null : CORTADO_CON_LA_CASA,
    };
    apuntarTrabajo(carpeta, cerrado);
    cerrados.push(cerrado);
  }
  return cerrados;
}

/** Las carpetas numeradas que tiene una carpeta, si la tiene. */
function numeradas(carpeta: string): string[] {
  if (!existsSync(carpeta)) return [];
  return readdirSync(carpeta)
    .filter((x) => /^[1-9]\d*$/.test(x))
    .map((x) => join(carpeta, x));
}

/** Las de dentro de una carpeta, sean cuales sean sus nombres. */
function dentro(carpeta: string): string[] {
  if (!existsSync(carpeta)) return [];
  return readdirSync(carpeta, { withFileTypes: true })
    .filter((x) => x.isDirectory())
    .map((x) => join(carpeta, x.name));
}

/**
 * Al arrancar la casa, nada suyo trabaja todavía: lo que se quedó trabajando en un turno del chat
 * (`chat/<dueño>/<viaje>/<turno>/`), en la lectura de una captura (`viajes/<id>/capturas/<n>/`) o en una consulta
 * suelta de un motor (`consultas/<dueño>/<motor>/<n>/`) se cortó, y se cierra (`cerrarLoCortado`). Los runs
 * no: los cierra la casa al llevarlos, y les da su otra llamada (`casa.ts`). Lo lanzado desde la terminal mientras
 * tanto, en otro proceso, no se distingue de lo cortado: no se llevan las dos a la vez sobre la misma mesa.
 */
export function cerrarLoCortadoDeLaMesa(mesa: string, ahora: Date): number {
  const carpetas = [
    ...dentro(join(mesa, "chat")).flatMap(dentro).flatMap(numeradas),
    ...dentro(join(mesa, "viajes")).flatMap((v) => numeradas(join(v, "capturas"))),
    // Las de todos los motores sueltos (17.1): `consultas/<dueño>/<motor>/<n>/`.
    ...dentro(join(mesa, "consultas")).flatMap(dentro).flatMap(numeradas),
  ];
  let n = 0;
  for (const carpeta of carpetas) if (existsSync(join(carpeta, TRABAJOS))) n += cerrarLoCortado(carpeta, ahora).length;
  return n;
}
