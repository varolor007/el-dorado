// El motor de los requisitos, suelto (16.2): mirar los papeles para entrar en unos países con unos pasaportes y unas
// fechas, sin un viaje entero. Es el mismo asiento (el de los papeles), con el mismo material, la misma puerta 2 y las
// mismas cuentas de plazos que en la investigación (`papeles.ts`); solo cambia de dónde sale lo que se le da (lo
// pedido, en vez de lo entendido de un viaje) y dónde se guarda.
//
// Dónde se guarda: en la mesa, aparte de los viajes y por su dueño, una carpeta por consulta:
//
//   consultas/<dueño>/requisitos/<n>/
//     pedida.json      lo pedido (pasaportes, edades de los niños, países y fechas) y cuándo
//     adelante.json    el botón del viajero, con su techo
//     sellos/, puestos  el puesto del de los papeles, una vuelta por puesto, como en un run
//     trabajos.json    cada vez que se lanzó, con lo que gastó (cuenta en el gasto de la cuenta)
//     papeles.json     la tabla, con las cuentas del código y si algo bloquea; o por qué falta
//     parada.json      si se paró sin tabla (sin adelante, el techo o la casa)
//
// Cómo pasa a ser parte de un viaje: la tabla tiene la misma forma que la de un run (`papeles.json`). Si un viaje del
// mismo dueño pide lo mismo (las mismas filas de pasaporte y edad, los mismos países y las mismas fechas) y la
// consulta es reciente, se copia a su run antes de lanzar nada, y la investigación no vuelve a lanzar al de los
// papeles: es lo que ya hace con un run que conserva sus papeles (`deLosPapeles`, en `investigar.ts`). Si cambia algo,
// no vale, y se mira otra vez. Copiarla al empezar un viaje (`llevarAlRun`) todavía no se hace sola: es del PM.
//
// Este archivo no llama a ninguna IA: lanza al asiento con el lanzador que se le pase.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { REQUISITOS } from "../data/acciones.ts";
import { TOPE_DE_UN_ASIENTO, topeDe } from "../data/pasos.ts";
import type { Rojo } from "../gates/puerta_busqueda.ts";
import { puertaPapeles } from "../gates/puerta_papeles.ts";
import type { DeLosPapeles } from "../output/viaje.ts";
import type { Entendido, EntregaDeLosPapeles } from "../scripts/formas.ts";
import { lanzarAsiento, ordenDeApertura, recogerAsiento, type Lanzador, type Tope } from "./asiento.ts";
import { diasEntre } from "./calendario.ts";
import { adelanteDe, darElAdelante } from "./casa.ts";
import { VUELTAS } from "./investigar.ts";
import { guardarJson } from "./mesa.ts";
import {
  celdasDe,
  filasDe,
  PAPELES,
  paraEnsenarPapeles,
  paisesDe,
  piezasDeLosPapeles,
  sinPapeles,
  type DeLosPapelesGuardado,
} from "./papeles.ts";
import { montarPuesto, puestosDe, type Pieza, type Puesto } from "./puesto.ts";
import { acaboSinEntregar, apuntarTrabajo, gastoDe, trabajosDe } from "./trabajos.ts";

/** Lo que pide el motor: lo mínimo para llenar la tabla de los papeles. */
export type PedidoDeRequisitos = {
  /** El pasaporte de cada viajero, en dos letras: primero los adultos y luego los niños. */
  passports: string[];
  /** La edad de cada niño, en el orden de los últimos pasaportes. */
  children: number[];
  /** Los países, en dos letras: el primero es el destino. */
  countries: string[];
  dates: { check_in: string; check_out: string };
};

export type ConsultaPedida = { n: number; pedido: PedidoDeRequisitos; cuando: string };

/** Por qué no vale lo pedido, o por qué no se puede ahora, por su clave. */
export class FalloDeLosRequisitos extends Error {}

/** El dueño, como entra en una ruta del disco: sin puntos ni barras. */
const DUENO = /^[A-Za-z0-9_-]{1,128}$/;
const PAIS = /^[A-Za-z]{2}$/;
const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const esFecha = (v: unknown): v is string =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

/**
 * Lo pedido, mirado campo a campo. Lo que no vale lanza `FalloDeLosRequisitos` con la clave de su campo, y fuera de
 * estos campos (y del techo) no se acepta nada.
 */
export function comprobarPedidoDeRequisitos(crudo: unknown, hoy: string): PedidoDeRequisitos {
  if (!objeto(crudo)) throw new FalloDeLosRequisitos("bad_request");
  const conocidos = new Set(["passports", "children", "countries", "dates", "ceiling"]);
  if (Object.keys(crudo).some((k) => !conocidos.has(k))) throw new FalloDeLosRequisitos("bad_request");
  const { passports, children = [], countries, dates } = crudo;
  if (
    !Array.isArray(passports) ||
    passports.length === 0 ||
    passports.length > REQUISITOS.viajeros ||
    !passports.every((p) => typeof p === "string" && PAIS.test(p))
  )
    throw new FalloDeLosRequisitos("bad_passports");
  if (
    !Array.isArray(children) ||
    children.length >= passports.length ||
    !children.every((e) => typeof e === "number" && Number.isInteger(e) && e >= 0 && e <= 17)
  )
    throw new FalloDeLosRequisitos("bad_children");
  if (
    !Array.isArray(countries) ||
    countries.length === 0 ||
    countries.length > REQUISITOS.paises ||
    !countries.every((p) => typeof p === "string" && PAIS.test(p)) ||
    new Set(countries.map((p) => (p as string).toUpperCase())).size !== countries.length
  )
    throw new FalloDeLosRequisitos("bad_countries");
  if (!objeto(dates) || !esFecha(dates.check_in) || !esFecha(dates.check_out))
    throw new FalloDeLosRequisitos("bad_dates");
  const dias = diasEntre(dates.check_in, dates.check_out);
  if (dates.check_in < hoy || dias < 1 || dias > REQUISITOS.diasDeViaje) throw new FalloDeLosRequisitos("bad_dates");
  return {
    passports: passports.map((p) => (p as string).toUpperCase()),
    children: children as number[],
    countries: countries.map((p) => (p as string).toUpperCase()),
    dates: { check_in: dates.check_in, check_out: dates.check_out },
  };
}

/**
 * Lo entendido que necesitan los papeles, sacado de lo pedido: el destino (el primer país), las fechas y quién viaja.
 * El de los papeles, su material, su puerta y sus cuentas leen solo eso (una prueba lo mira); lo demás de un viaje no
 * hace falta y no se inventa: va vacío.
 */
export function entendidoDeLosRequisitos(p: PedidoDeRequisitos): Entendido {
  const [destino] = p.countries;
  return {
    destination: { name: destino, country: destino },
    origin: null,
    dates: { check_in: p.dates.check_in, check_out: p.dates.check_out, flexible: false },
    travellers: {
      adults: p.passports.length - p.children.length,
      children: [...p.children],
      rooms: 1,
      passports: [...p.passports],
    },
  } as unknown as Entendido;
}

/** Los países de más que se miran, además del destino: los demás de lo pedido. */
const deMasDe = (p: PedidoDeRequisitos): string[] => p.countries.slice(1);

export function carpetaDeConsultas(mesa: string, dueno: string): string {
  if (!DUENO.test(dueno)) throw new FalloDeLosRequisitos("not_found");
  return join(resolve(mesa), "consultas", dueno, "requisitos");
}

export function carpetaDeLaConsulta(mesa: string, dueno: string, n: number): string {
  if (!Number.isInteger(n) || n < 1) throw new FalloDeLosRequisitos("not_found");
  return join(carpetaDeConsultas(mesa, dueno), String(n));
}

function leer<T>(carpeta: string, nombre: string): T | null {
  try {
    return JSON.parse(readFileSync(join(carpeta, nombre), "utf8")) as T;
  } catch {
    return null;
  }
}

/** Las consultas de un dueño, de la primera a la última. */
export function consultasDe(mesa: string, dueno: string): number[] {
  const carpeta = carpetaDeConsultas(mesa, dueno);
  if (!existsSync(carpeta)) return [];
  return readdirSync(carpeta)
    .filter((x) => /^[1-9]\d*$/.test(x) && existsSync(join(carpeta, x, "pedida.json")))
    .map(Number)
    .sort((a, b) => a - b);
}

/**
 * Abre una consulta con el adelante del viajero: mira lo pedido y su tope al día, guarda lo pedido y el botón con su
 * techo, y devuelve su número. No lanza nada: eso es `llevarRequisitos`.
 */
export function pedirRequisitos(o: {
  mesa: string;
  dueno: string;
  pedido: unknown;
  techo: number | null;
  hoy: Date;
}): ConsultaPedida {
  const pedido = comprobarPedidoDeRequisitos(o.pedido, o.hoy.toISOString().slice(0, 10));
  const desde = o.hoy.getTime() - REQUISITOS.horas * 3_600_000;
  const hechas = consultasDe(o.mesa, o.dueno).map((n) =>
    leer<ConsultaPedida>(carpetaDeLaConsulta(o.mesa, o.dueno, n), "pedida.json"),
  );
  if (hechas.filter((c) => c !== null && Date.parse(c.cuando) >= desde).length >= REQUISITOS.deUnaCuenta)
    throw new FalloDeLosRequisitos("too_many_checks");
  const n = (consultasDe(o.mesa, o.dueno).at(-1) ?? 0) + 1;
  const carpeta = carpetaDeLaConsulta(o.mesa, o.dueno, n);
  mkdirSync(carpeta, { recursive: true, mode: 0o700 });
  const pedida: ConsultaPedida = { n, pedido, cuando: o.hoy.toISOString() };
  darElAdelante(carpeta, o.techo, o.hoy);
  guardarJson(join(carpeta, "pedida.json"), pedida);
  return pedida;
}

export type EstadoDeLaConsulta =
  { estado: "working"; espera: string | null } | { estado: "ready" } | { estado: "stopped"; rojos: Rojo[] };

const ID_DEL_PUESTO = /^papeles-v\d+$/;

function puestoDe(carpeta: string): Puesto | null {
  const suyos = puestosDe(carpeta).filter((p) => ID_DEL_PUESTO.test(p.id));
  return suyos.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })).pop() ?? null;
}

function montar(carpeta: string, piezas: Pieza[], vuelta: number): Puesto {
  const puesto = montarPuesto(carpeta, `papeles-v${vuelta}`, "papers", piezas);
  mkdirSync(join(carpeta, "ordenes"), { recursive: true });
  writeFileSync(join(carpeta, "ordenes", `${puesto.id}.txt`), ordenDeApertura());
  return puesto;
}

function parar(carpeta: string, rojos: Rojo[]): EstadoDeLaConsulta {
  guardarJson(join(carpeta, "parada.json"), { rojos });
  return { estado: "stopped", rojos };
}

const json = (dato: unknown): string => JSON.stringify(dato, null, 2);

/**
 * Un paso de la consulta, desde lo que hay en el disco, como en la investigación: sin nada que preguntar (todos
 * viajan por el país de su pasaporte), la tabla vacía; si no, el puesto del de los papeles, su entrega por la puerta
 * de todos y la puerta 2, y de vuelta a su asiento con lo que estaba mal, dos veces como mucho. Si no entrega, o no
 * pasa tras sus vueltas, se guarda que falta: sin saber, no se dice que nada bloquee.
 */
export function sigueRequisitos(carpeta: string, hoy: Date): EstadoDeLaConsulta {
  const parada = leer<{ rojos: Rojo[] }>(carpeta, "parada.json");
  if (parada !== null) return { estado: "stopped", rojos: parada.rojos };
  if (existsSync(join(carpeta, PAPELES))) return { estado: "ready" };
  const pedida = leer<ConsultaPedida>(carpeta, "pedida.json");
  if (pedida === null) return parar(carpeta, [{ donde: "house", que: "falta lo pedido" }]);
  const viaje = entendidoDeLosRequisitos(pedida.pedido);
  const deMas = deMasDe(pedida.pedido);
  const dia = hoy.toISOString().slice(0, 10);
  const guardar = (tabla: DeLosPapelesGuardado): EstadoDeLaConsulta => {
    guardarJson(join(carpeta, PAPELES), tabla);
    return { estado: "ready" };
  };
  if (celdasDe(viaje, deMas).length === 0)
    return guardar({
      ...paraEnsenarPapeles({ seat: "papers", cells: [], unknowns: [] }, viaje, dia, deMas),
      entrega: null,
      cuando: hoy.toISOString(),
    });
  const piezas = piezasDeLosPapeles(viaje, dia, deMas);
  const puesto = puestoDe(carpeta);
  if (puesto === null) return { estado: "working", espera: montar(carpeta, piezas, 1).id };
  if (!existsSync(join(puesto.carpeta, "out", "delivery.json"))) {
    if (acaboSinEntregar(carpeta, puesto.id)) return guardar(sinPapeles(viaje, "failed", hoy));
    return { estado: "working", espera: puesto.id };
  }
  const metodo = recogerAsiento(puesto);
  let rojos: Rojo[] = [...metodo.rojos];
  if (metodo.entrega !== null) {
    try {
      rojos.push(...puertaPapeles(metodo.entrega, { viaje, paises: deMas }).rojos);
    } catch {
      rojos.push({ donde: "delivery", que: "la entrega no tiene la forma de su contrato: la puerta no la pudo leer" });
    }
  }
  guardarJson(join(carpeta, `${puesto.id}.puertas.json`), { verde: rojos.length === 0, rojos });
  if (rojos.length === 0)
    return guardar({
      ...paraEnsenarPapeles(metodo.entrega as EntregaDeLosPapeles, viaje, dia, deMas),
      entrega: metodo.entrega as EntregaDeLosPapeles,
      cuando: hoy.toISOString(),
    });
  const vuelta = Number(/-v(\d+)$/.exec(puesto.id)?.[1] ?? 1);
  if (vuelta > VUELTAS) return guardar(sinPapeles(viaje, "rejected", hoy));
  rojos = rojos.slice(0, 40);
  const devuelto: Pieza = {
    ruta: "returned.json",
    contenido: json({ what_was_wrong: rojos, delivery: metodo.entrega }),
  };
  return { estado: "working", espera: montar(carpeta, [...piezas, devuelto], vuelta + 1).id };
}

export type AlLlevarLosRequisitos = { tope?: Tope; hoy?: () => Date };

/**
 * Lleva una consulta hasta su tabla o hasta que se para: lanza al de los papeles con el adelante del viajero, sin
 * pasar de su techo, y lo recoge. Se puede llamar las veces que haga falta: sigue desde lo que hay en el disco.
 */
export async function llevarRequisitos(
  carpeta: string,
  lanzador: Lanzador,
  o: AlLlevarLosRequisitos = {},
): Promise<EstadoDeLaConsulta> {
  const ahora = o.hoy ?? ((): Date => new Date());
  for (let vuelta = 0; vuelta <= VUELTAS + 1; vuelta++) {
    const e = sigueRequisitos(carpeta, ahora());
    if (e.estado !== "working" || e.espera === null) return e;
    // Nada que gaste arranca sin el botón del viajero, ni por encima de lo que aceptó gastar.
    const adelante = adelanteDe(carpeta);
    if (adelante === null) return parar(carpeta, [{ donde: "button", que: "no hay adelante del viajero" }]);
    const gastado = gastoDe(carpeta);
    if (adelante.techo !== null && (!gastado.sabido || gastado.usd >= adelante.techo))
      return parar(carpeta, [{ donde: "spend", que: "lo gastado llegó al techo que aceptó el viajero, o no se sabe" }]);
    const puesto = puestosDe(carpeta).find((p) => p.id === e.espera);
    if (puesto === undefined) throw new Error(`falta el puesto ${e.espera}`);
    const base = { puesto: puesto.id, asiento: puesto.asiento, desde: ahora().toISOString(), hasta: null, gasto: null };
    apuntarTrabajo(carpeta, { ...base, estado: "working", fallo: null });
    const r = await lanzarAsiento(puesto, lanzador, o.tope ?? topeDe("papers", TOPE_DE_UN_ASIENTO));
    const entregado = existsSync(join(puesto.carpeta, "out", "delivery.json"));
    const estado = r.fueraDeTope ? "stopped" : r.error !== null || !entregado ? "failed" : "done";
    const fallo = estado === "done" ? null : (r.error ?? "acabó sin dejar su entrega");
    apuntarTrabajo(carpeta, { ...base, estado, hasta: ahora().toISOString(), gasto: r.gasto, fallo });
  }
  const e = sigueRequisitos(carpeta, ahora());
  return e.estado === "working" ? parar(carpeta, [{ donde: "house", que: "la tabla no salió en sus vueltas" }]) : e;
}

/** Cómo está una consulta, para su dueño: lo pedido, por dónde va, su tabla y lo gastado. Ningún rojo ni frase. */
export type ConsultaDeCara = {
  n: number;
  asked: PedidoDeRequisitos;
  when: string;
  state: "working" | "ready" | "stopped";
  papers: DeLosPapeles | null;
  spent: { usd: number; known: boolean };
};

export function consultaDeCara(mesa: string, dueno: string, n: number, enMarcha: boolean): ConsultaDeCara | null {
  if (!consultasDe(mesa, dueno).includes(n)) return null;
  const carpeta = carpetaDeLaConsulta(mesa, dueno, n);
  const pedida = leer<ConsultaPedida>(carpeta, "pedida.json") as ConsultaPedida;
  const tabla = leer<DeLosPapelesGuardado>(carpeta, PAPELES);
  const state =
    tabla !== null ? "ready" : existsSync(join(carpeta, "parada.json")) || !enMarcha ? "stopped" : "working";
  const gasto = gastoDe(carpeta);
  let papers: DeLosPapeles | null = null;
  if (tabla !== null) {
    const { entrega: _entrega, cuando: _cuando, ...suya } = tabla;
    papers = suya;
  }
  return {
    n,
    asked: pedida.pedido,
    when: pedida.cuando,
    state,
    papers,
    spent: { usd: gasto.usd, known: gasto.sabido },
  };
}

/** Lo que gastaron las consultas de un dueño: lo que apuntó cada trabajo, como en un run. */
export function gastoDeLasConsultas(
  mesa: string,
  dueno: string,
): { usd: number; llamadas: number; sabido: boolean; deCortados: number } {
  const suma = { usd: 0, llamadas: 0, sabido: true, deCortados: 0 };
  if (!DUENO.test(dueno)) return suma;
  for (const n of consultasDe(mesa, dueno)) {
    const carpeta = carpetaDeLaConsulta(mesa, dueno, n);
    const g = gastoDe(carpeta);
    suma.usd += g.usd;
    suma.llamadas += trabajosDe(carpeta).filter((t) => t.estado !== "queued").length;
    suma.sabido &&= g.sabido;
    suma.deCortados += g.deCortados;
  }
  return suma;
}

/**
 * La tabla de una consulta, si vale para un viaje: la consulta acabó con tabla (no falta), es de hace menos de
 * `REQUISITOS.diasQueVale` días, y pide lo mismo que ese viaje: las mismas filas de pasaporte y edad, los mismos países
 * y las mismas fechas. Si no, null, y el viaje mira los suyos.
 */
export function papelesParaElViaje(
  carpeta: string,
  viaje: Entendido,
  deMas: readonly string[],
  hoy: Date,
): DeLosPapelesGuardado | null {
  const pedida = leer<ConsultaPedida>(carpeta, "pedida.json");
  const tabla = leer<DeLosPapelesGuardado>(carpeta, PAPELES);
  if (pedida === null || tabla === null || tabla.falta !== null || tabla.entrega === null) return null;
  if (hoy.getTime() - Date.parse(tabla.cuando) > REQUISITOS.diasQueVale * 86_400_000) return null;
  const suyo = entendidoDeLosRequisitos(pedida.pedido);
  const mismo = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
  const filas = (e: Entendido) => filasDe(e).map((f) => [f.passport, f.age]);
  const fechas = (e: Entendido) => [e.dates.check_in, e.dates.check_out];
  const paises = (e: Entendido, mas: readonly string[]) => [...paisesDe(e, mas)].sort();
  if (!mismo(filas(suyo), filas(viaje)) || !mismo(fechas(suyo), fechas(viaje))) return null;
  if (!mismo(paises(suyo, deMasDe(pedida.pedido)), paises(viaje, deMas))) return null;
  // Cuántos viajan en cada fila es del viaje: se cuenta con el suyo, como cuando un run conserva sus papeles.
  const viajeros = filasDe(viaje).map((f) => ({
    pasaporte: f.passport,
    edad: f.age === "adult" ? null : f.age,
    cuantos: f.count,
  }));
  return { ...tabla, viajeros, sigue: false };
}

/**
 * Lleva la tabla de una consulta al run de un viaje, si vale para él (`papelesParaElViaje`) y el run no tiene ya la
 * suya: la investigación la encuentra hecha y no vuelve a lanzar al de los papeles. Devuelve si la llevó.
 */
export function llevarAlRun(
  carpeta: string,
  run: string,
  viaje: Entendido,
  deMas: readonly string[],
  hoy: Date,
): boolean {
  if (existsSync(join(run, PAPELES))) return false;
  const tabla = papelesParaElViaje(carpeta, viaje, deMas, hoy);
  if (tabla === null) return false;
  guardarJson(join(run, PAPELES), tabla);
  return true;
}
