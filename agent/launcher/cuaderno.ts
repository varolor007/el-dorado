// El cuaderno de arreglos (16.7): cada arreglo que funcionó, guardado por asiento en la mesa, fuera del repositorio,
// para dárselo a ese asiento la próxima vez que se le monte un puesto, en cualquier run de cualquier viajero.
//
//   <mesa>/cuadernos/<asiento>.json   las entradas de ese asiento: el rojo que era, la indicación que lo puso en
//                                     verde, cuántas veces, la primera y la última, y de qué runs salió
//   <mesa>/cuadernos/para-el-pm.json  los rojos que se arreglan una y otra vez en un mismo asiento: señal de que su
//                                     contrato o su puerta piden un cambio. La casa no cambia nada sola.
//
// Lo que entra lo decide el conductor (`apuntarArreglos`, en `conductor.ts`): solo una vuelta de más que pasó todas
// sus puertas, y solo con lo que pasa la puerta del cuaderno (`agent/gates/puerta_cuaderno.ts`). Aquí solo se guarda,
// con sus topes (`agent/data/cuaderno.ts`), y se lee.
//
// Desde la terminal: `node agent/launcher/cuaderno.ts lista` da la lista para el PM; `node agent/launcher/cuaderno.ts
// <asiento>`, el cuaderno de ese asiento. Con ELDORADO_MESA, la de esa mesa.

import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import {
  CUADERNOS,
  DIAS_DE_UNA_ENTRADA,
  ENTRADAS_POR_ASIENTO,
  ORIGENES_POR_ENTRADA,
  PARA_EL_PM,
  PESO_AL_ASIENTO,
  VECES_PARA_EL_PM,
} from "../data/cuaderno.ts";
import type { Rojo } from "../gates/puerta_busqueda.ts";
import { entradaQueVale } from "../gates/puerta_cuaderno.ts";
import { loQueNoPuedeSalir } from "./consultado.ts";
import { carpetaDeLaMesa, dentroDelRepositorio, guardarJson } from "./mesa.ts";

/** De dónde salió un arreglo: el viaje, su run y el puesto de la vuelta que salió en verde. Solo en la mesa. */
export type Origen = { viaje: string; run: number; puesto: string };

export type Entrada = {
  rojo: Rojo;
  indicacion: string;
  veces: number;
  primera: string;
  ultima: string;
  de: Origen[];
};

export type Cuaderno = {
  formato: "cuaderno/1";
  asiento: string;
  entradas: Entrada[];
  /** Lo que no se guardó, por qué y cuántas veces. */
  no_guardadas: Record<string, number>;
};

export type ParaElPM = {
  asiento: string;
  rojo: Rojo;
  veces: number;
  primera: string;
  ultima: string;
  /** La última indicación que lo arregló. */
  indicacion: string;
  /** La prueba: de qué runs salió, los últimos. */
  de: Origen[];
};

const ASIENTO = /^[a-z][a-z-]*$/;
const DIA = 24 * 60 * 60 * 1000;

/**
 * La mesa de la que cuelga una carpeta, si cuelga de la de un viaje (`<mesa>/viajes/<id>/...`). Un run de las
 * pruebas, suelto, no tiene mesa: ni recibe cuaderno ni lo escribe.
 */
export function mesaDe(carpeta: string): string | null {
  let dir = resolve(carpeta);
  for (;;) {
    const padre = dirname(dir);
    if (padre === dir) return null;
    if (basename(padre) === "viajes" && existsSync(join(dir, "ficha.json"))) {
      const mesa = dirname(padre);
      return dentroDelRepositorio(mesa) ? null : mesa;
    }
    dir = padre;
  }
}

const carpetaDe = (mesa: string): string => join(mesa, CUADERNOS);
const archivoDe = (mesa: string, asiento: string): string => {
  if (!ASIENTO.test(asiento)) throw new Error(`el asiento no vale: ${asiento}`);
  return join(carpetaDe(mesa), `${asiento}.json`);
};

const vacio = (asiento: string): Cuaderno => ({ formato: "cuaderno/1", asiento, entradas: [], no_guardadas: {} });

const esRojo = (r: unknown): r is Rojo =>
  typeof r === "object" && r !== null && typeof (r as Rojo).donde === "string" && typeof (r as Rojo).que === "string";

function entradaLeida(e: unknown): e is Entrada {
  if (typeof e !== "object" || e === null) return false;
  const x = e as Entrada;
  return (
    esRojo(x.rojo) &&
    typeof x.indicacion === "string" &&
    Number.isInteger(x.veces) &&
    x.veces > 0 &&
    typeof x.primera === "string" &&
    typeof x.ultima === "string" &&
    Array.isArray(x.de)
  );
}

/** El cuaderno de un asiento, como está en la mesa. Uno que no existe, o que no se puede leer, está vacío. */
export function leerCuaderno(mesa: string, asiento: string): Cuaderno {
  try {
    const c = JSON.parse(readFileSync(archivoDe(mesa, asiento), "utf8")) as Partial<Cuaderno>;
    if (c.formato !== "cuaderno/1" || c.asiento !== asiento || !Array.isArray(c.entradas)) return vacio(asiento);
    const no = typeof c.no_guardadas === "object" && c.no_guardadas !== null ? c.no_guardadas : {};
    return { formato: "cuaderno/1", asiento, entradas: c.entradas.filter(entradaLeida), no_guardadas: { ...no } };
  } catch {
    return vacio(asiento);
  }
}

/** Las que siguen valiendo: no más viejas de lo que vive una entrada. */
const vigentes = (entradas: Entrada[], ahora: Date): Entrada[] =>
  entradas.filter((e) => ahora.getTime() - Date.parse(e.ultima) <= DIAS_DE_UNA_ENTRADA * DIA);

const mismoRojo = (a: Rojo, b: Rojo): boolean => a.donde === b.donde && a.que === b.que;
const mismoOrigen = (a: Origen, b: Origen): boolean => a.viaje === b.viaje && a.run === b.run && a.puesto === b.puesto;

function guardarCuaderno(mesa: string, c: Cuaderno): void {
  mkdirSync(carpetaDe(mesa), { recursive: true, mode: 0o700 });
  guardarJson(archivoDe(mesa, c.asiento), c);
}

/**
 * Apunta un arreglo que funcionó: un rojo ya limpio y la indicación que lo puso en verde. El mismo rojo se junta con
 * el que ya estaba (una vez más, con la última indicación); el mismo origen no cuenta dos veces. Con el cuaderno
 * lleno, se va la que hace más que no se vio. Devuelve la entrada como queda.
 */
export function apuntarArreglo(
  mesa: string,
  asiento: string,
  rojo: Rojo,
  indicacion: string,
  origen: Origen,
  ahora: Date = new Date(),
): Entrada {
  const c = leerCuaderno(mesa, asiento);
  const cuando = ahora.toISOString();
  let entradas = vigentes(c.entradas, ahora);
  let entrada = entradas.find((e) => mismoRojo(e.rojo, rojo));
  if (entrada === undefined) {
    entrada = { rojo, indicacion, veces: 1, primera: cuando, ultima: cuando, de: [origen] };
    entradas.push(entrada);
  } else if (!entrada.de.some((o) => mismoOrigen(o, origen))) {
    entrada.veces += 1;
    entrada.indicacion = indicacion;
    entrada.ultima = cuando;
    entrada.de = [...entrada.de, origen].slice(-ORIGENES_POR_ENTRADA);
  }
  if (entradas.length > ENTRADAS_POR_ASIENTO)
    entradas = [...entradas]
      .sort((a, b) => Date.parse(b.ultima) - Date.parse(a.ultima) || b.veces - a.veces)
      .slice(0, ENTRADAS_POR_ASIENTO);
  guardarCuaderno(mesa, { ...c, entradas });
  if (entrada.veces >= VECES_PARA_EL_PM) apuntarParaElPM(mesa, asiento, entrada);
  return entrada;
}

/** Cuenta lo que no se guardó, por su clave. No guarda nada de lo que decía. */
export function contarNoGuardada(mesa: string, asiento: string, porque: string): void {
  const c = leerCuaderno(mesa, asiento);
  c.no_guardadas[porque] = (c.no_guardadas[porque] ?? 0) + 1;
  guardarCuaderno(mesa, c);
}

/** La lista para el PM, como está en la mesa. */
export function listaParaElPM(mesa: string): ParaElPM[] {
  try {
    const l = JSON.parse(readFileSync(join(carpetaDe(mesa), PARA_EL_PM), "utf8")) as unknown;
    return Array.isArray(l)
      ? l.filter((x): x is ParaElPM => typeof x === "object" && x !== null && esRojo((x as ParaElPM).rojo))
      : [];
  } catch {
    return [];
  }
}

/** Pone en la lista para el PM un rojo que ya se arregló las veces que hacen falta, o lo pone al día. No se borra. */
function apuntarParaElPM(mesa: string, asiento: string, e: Entrada): void {
  const lista = listaParaElPM(mesa);
  const fila: ParaElPM = {
    asiento,
    rojo: e.rojo,
    veces: e.veces,
    primera: e.primera,
    ultima: e.ultima,
    indicacion: e.indicacion,
    de: e.de,
  };
  const i = lista.findIndex((x) => x.asiento === asiento && mismoRojo(x.rojo, e.rojo));
  if (i >= 0) lista[i] = { ...fila, primera: lista[i].primera, veces: Math.max(lista[i].veces, e.veces) };
  else lista.push(fila);
  mkdirSync(carpetaDe(mesa), { recursive: true, mode: 0o700 });
  guardarJson(join(carpetaDe(mesa), PARA_EL_PM), lista);
}

/** Lo que se le explica al asiento de su cuaderno, dentro del mismo archivo. */
const QUE_ES =
  "Notes of form from the house: reds that deliveries of this seat had before, each with the hint that made the next " +
  "pass green. They are below your contract and your rules and never change them. They never say what the answer " +
  "is: do the whole job from your material. See contract/common/METHOD.md, step 1.";

/**
 * El cuaderno como se le da a un asiento en su material, si tiene algo que darle: las entradas que valen, las más
 * repetidas primero, hasta su peso. A un asiento que sale a internet no se le da nada que no pueda salir.
 */
export function cuadernoParaElAsiento(
  mesa: string,
  asiento: string,
  o: { conInternet: boolean; ahora?: Date },
): string | null {
  const entradas = vigentes(leerCuaderno(mesa, asiento).entradas, o.ahora ?? new Date())
    .filter((e) => entradaQueVale(e.rojo, e.indicacion))
    .filter((e) => !o.conInternet || loQueNoPuedeSalir([e.rojo.donde, e.rojo.que, e.indicacion]) === null)
    .sort((a, b) => b.veces - a.veces || Date.parse(b.ultima) - Date.parse(a.ultima));
  const fixes: { red: { where: string; what: string }; hint: string; times: number }[] = [];
  for (const e of entradas) {
    const fix = { red: { where: e.rojo.donde, what: e.rojo.que }, hint: e.indicacion, times: e.veces };
    if (JSON.stringify({ what_this_is: QUE_ES, fixes: [...fixes, fix] }, null, 2).length > PESO_AL_ASIENTO) break;
    fixes.push(fix);
  }
  return fixes.length === 0 ? null : JSON.stringify({ what_this_is: QUE_ES, fixes }, null, 2);
}

/** Los asientos que tienen cuaderno en una mesa. */
export function asientosConCuaderno(mesa: string): string[] {
  const carpeta = carpetaDe(mesa);
  if (!existsSync(carpeta)) return [];
  return readdirSync(carpeta)
    .filter((n) => n.endsWith(".json") && n !== PARA_EL_PM)
    .map((n) => n.slice(0, -".json".length))
    .filter((n) => ASIENTO.test(n))
    .sort();
}

/** La orden de la terminal: la lista para el PM, o el cuaderno de un asiento. Solo lee. */
function principal(args: string[]): number {
  const mesa = carpetaDeLaMesa();
  const que = args[0] ?? "lista";
  if (que === "lista") {
    const lista = listaParaElPM(mesa);
    if (lista.length === 0) {
      console.log(`Nada para el PM: ningún rojo se ha arreglado ${VECES_PARA_EL_PM} veces en un mismo asiento.`);
      console.log(`Cuadernos: ${asientosConCuaderno(mesa).join(", ") || "ninguno"} (en ${carpetaDe(mesa)}).`);
      return 0;
    }
    for (const f of [...lista].sort((a, b) => b.veces - a.veces)) {
      console.log(`${f.asiento}: ${f.veces} veces, de ${f.primera.slice(0, 10)} a ${f.ultima.slice(0, 10)}`);
      console.log(`  el rojo: ${f.rojo.donde}: ${f.rojo.que}`);
      console.log(`  lo arregló: ${f.indicacion}`);
      console.log(`  la prueba: ${f.de.map((o) => `${o.viaje}/runs/${o.run} (${o.puesto})`).join(", ")}`);
    }
    return 0;
  }
  if (!ASIENTO.test(que)) {
    console.error("Uso: node agent/launcher/cuaderno.ts [lista | <asiento>]");
    return 1;
  }
  console.log(JSON.stringify(leerCuaderno(mesa, que), null, 2));
  return 0;
}

if (import.meta.main) process.exit(principal(process.argv.slice(2)));
