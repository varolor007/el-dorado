// El cuaderno de arreglos (16.7): cada arreglo que funcionó, guardado por asiento en la mesa, fuera del repositorio,
// para dárselo a ese asiento la próxima vez que se le monte un puesto, en cualquier run de cualquier viajero.
//
//   <mesa>/cuadernos/<asiento>.json   las entradas de ese asiento: qué regla de la lista de la casa se rompió y se
//                                     arregló, cuántas veces, la primera y la última, y de qué runs salió; y cuántos
//                                     rojos arreglados no tenían su regla en la lista, y dónde mirarlos
//   <mesa>/cuadernos/para-el-pm.json  las reglas que se arreglan una y otra vez en un mismo asiento: señal de que su
//                                     contrato o su puerta piden un cambio. La casa no cambia nada sola.
//
// En el cuaderno no hay texto: solo nombres de reglas de la lista cerrada (`REGLAS`, en `agent/data/cuaderno.ts`),
// números, fechas y de dónde salió cada una. Lo que recibe el asiento es la indicación de la casa para cada regla,
// sacada de esa lista al dárselo. Lo que entra lo decide el conductor (`apuntarArreglos`, en `conductor.ts`): solo
// una vuelta de más que pasó todas sus puertas, y solo las reglas que la puerta del cuaderno reconoce en sus rojos
// (`agent/gates/puerta_cuaderno.ts`). Un cuaderno con la forma de antes, con texto, no se le da a nadie.
//
// Desde la terminal: `node agent/launcher/cuaderno.ts lista` da la lista para el PM; `node agent/launcher/cuaderno.ts
// <asiento>`, el cuaderno de ese asiento. Con ELDORADO_MESA, la de esa mesa.

import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import {
  AL_CUADERNO,
  CUADERNOS,
  DIAS_DE_UNA_ENTRADA,
  ENTRADAS_POR_ASIENTO,
  ORIGENES_POR_ENTRADA,
  PARA_EL_PM,
  PESO_AL_ASIENTO,
  VECES_PARA_EL_PM,
  type AlCuaderno,
} from "../data/cuaderno.ts";
import { reglaPorId } from "../gates/puerta_cuaderno.ts";
import { loQueNoPuedeSalir } from "./consultado.ts";
import { carpetaDeLaMesa, dentroDelRepositorio, guardarJson } from "./mesa.ts";

/** De dónde salió un arreglo: el viaje, su run y el puesto. Solo en la mesa, para la prueba; al asiento no va. */
export type Origen = { viaje: string; run: number; puesto: string };

export type Entrada = {
  /** El nombre de una regla de la lista de la casa. Nada más dice qué se arregló. */
  regla: string;
  veces: number;
  primera: string;
  ultima: string;
  de: Origen[];
};

export type Cuaderno = {
  formato: "cuaderno/2";
  asiento: string;
  entradas: Entrada[];
  /** Lo que no se guardó, por su clave (las de `AL_CUADERNO`) y cuántas veces. */
  no_guardadas: Partial<Record<AlCuaderno, number>>;
  /** Los rojos arreglados sin su regla en la lista: cuántos, y dónde están, para escribir la que falta. */
  sin_regla: { veces: number; de: Origen[] };
};

export type ParaElPM = {
  asiento: string;
  regla: string;
  veces: number;
  primera: string;
  ultima: string;
  /** La prueba: de qué runs salió, los últimos. */
  de: Origen[];
};

const FORMATO = "cuaderno/2";
const ASIENTO = /^[a-z][a-z-]*$/;
/** Lo que puede ser un viaje o un puesto en un origen: lo que pone la casa. */
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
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

const vacio = (asiento: string): Cuaderno => ({
  formato: FORMATO,
  asiento,
  entradas: [],
  no_guardadas: {},
  sin_regla: { veces: 0, de: [] },
});

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
const esVeces = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) > 0;
const esFecha = (x: unknown): x is string =>
  typeof x === "string" && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(x) && !Number.isNaN(Date.parse(x));

/** Los orígenes que valen: lo que pone la casa, y nada más. */
function origenes(x: unknown): Origen[] {
  if (!Array.isArray(x)) return [];
  return x
    .filter(
      (o): o is Origen =>
        esObjeto(o) &&
        typeof o.viaje === "string" &&
        ID.test(o.viaje) &&
        Number.isSafeInteger(o.run) &&
        (o.run as number) >= 0 &&
        typeof o.puesto === "string" &&
        ID.test(o.puesto),
    )
    .map((o) => ({ viaje: o.viaje, run: o.run, puesto: o.puesto }))
    .slice(-ORIGENES_POR_ENTRADA);
}

/** Una entrada, si vale: su regla es de la lista, y lo demás, números, fechas y orígenes. Se rehace campo a campo. */
function entradaLeida(e: unknown): Entrada | null {
  if (!esObjeto(e) || reglaPorId(e.regla) === null) return null;
  if (!esVeces(e.veces) || !esFecha(e.primera) || !esFecha(e.ultima)) return null;
  return { regla: e.regla as string, veces: e.veces, primera: e.primera, ultima: e.ultima, de: origenes(e.de) };
}

/** El cuaderno de un asiento, como está en la mesa. Uno que no existe, que no se puede leer o de antes, está vacío. */
export function leerCuaderno(mesa: string, asiento: string): Cuaderno {
  try {
    const c = JSON.parse(readFileSync(archivoDe(mesa, asiento), "utf8")) as unknown;
    if (!esObjeto(c) || c.formato !== FORMATO || c.asiento !== asiento || !Array.isArray(c.entradas))
      return vacio(asiento);
    const no: Cuaderno["no_guardadas"] = {};
    if (esObjeto(c.no_guardadas))
      for (const k of AL_CUADERNO) if (esVeces(c.no_guardadas[k])) no[k] = c.no_guardadas[k] as number;
    const sin = esObjeto(c.sin_regla) ? c.sin_regla : {};
    const entradas = c.entradas.map(entradaLeida).filter((e): e is Entrada => e !== null);
    return {
      formato: FORMATO,
      asiento,
      entradas,
      no_guardadas: no,
      sin_regla: { veces: esVeces(sin.veces) ? sin.veces : 0, de: origenes(sin.de) },
    };
  } catch {
    return vacio(asiento);
  }
}

/** Las que siguen valiendo: no más viejas de lo que vive una entrada. */
const vigentes = (entradas: Entrada[], ahora: Date): Entrada[] =>
  entradas.filter((e) => ahora.getTime() - Date.parse(e.ultima) <= DIAS_DE_UNA_ENTRADA * DIA);

const mismoOrigen = (a: Origen, b: Origen): boolean => a.viaje === b.viaje && a.run === b.run && a.puesto === b.puesto;

function guardarCuaderno(mesa: string, c: Cuaderno): void {
  mkdirSync(carpetaDe(mesa), { recursive: true, mode: 0o700 });
  guardarJson(archivoDe(mesa, c.asiento), c);
}

/**
 * Apunta un arreglo que funcionó: la regla de la lista que se rompió y se arregló. La misma regla se junta con la
 * que ya estaba (una vez más); el mismo origen no cuenta dos veces. Con el cuaderno lleno, se va la que hace más que
 * no se vio. Una regla que no es de la lista no se apunta nunca. Devuelve la entrada como queda.
 */
export function apuntarArreglo(
  mesa: string,
  asiento: string,
  regla: string,
  origen: Origen,
  ahora: Date = new Date(),
): Entrada {
  if (reglaPorId(regla) === null) throw new Error("esa regla no es de la lista del cuaderno");
  const c = leerCuaderno(mesa, asiento);
  const cuando = ahora.toISOString();
  let entradas = vigentes(c.entradas, ahora);
  let entrada = entradas.find((e) => e.regla === regla);
  // Un origen que no tiene la forma de los de la casa no se guarda: la regla, sí.
  const de = origenes([origen]);
  if (entrada === undefined) {
    entrada = { regla, veces: 1, primera: cuando, ultima: cuando, de };
    entradas.push(entrada);
  } else if (!entrada.de.some((o) => de.some((x) => mismoOrigen(o, x)))) {
    entrada.veces += 1;
    entrada.ultima = cuando;
    entrada.de = [...entrada.de, ...de].slice(-ORIGENES_POR_ENTRADA);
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
export function contarNoGuardada(mesa: string, asiento: string, porque: AlCuaderno): void {
  const c = leerCuaderno(mesa, asiento);
  c.no_guardadas[porque] = (c.no_guardadas[porque] ?? 0) + 1;
  guardarCuaderno(mesa, c);
}

/**
 * Cuenta los rojos arreglados que no tenían su regla en la lista, con dónde están (el puesto que los tuvo), para
 * escribir la que falta. No guarda nada de lo que decían.
 */
export function contarSinRegla(mesa: string, asiento: string, cuantos: number, donde: Origen): void {
  if (cuantos <= 0) return;
  const c = leerCuaderno(mesa, asiento);
  const de = c.sin_regla.de.some((o) => mismoOrigen(o, donde)) ? c.sin_regla.de : [...c.sin_regla.de, donde];
  c.sin_regla = { veces: c.sin_regla.veces + cuantos, de: origenes(de) };
  guardarCuaderno(mesa, c);
}

/** La lista para el PM, como está en la mesa: solo las filas con una regla de la lista. */
export function listaParaElPM(mesa: string): ParaElPM[] {
  try {
    const l = JSON.parse(readFileSync(join(carpetaDe(mesa), PARA_EL_PM), "utf8")) as unknown;
    if (!Array.isArray(l)) return [];
    return l.flatMap((x): ParaElPM[] => {
      if (!esObjeto(x) || typeof x.asiento !== "string" || !ASIENTO.test(x.asiento)) return [];
      const e = entradaLeida(x);
      return e === null ? [] : [{ asiento: x.asiento, ...e }];
    });
  } catch {
    return [];
  }
}

/** Pone en la lista para el PM una regla que ya se arregló las veces que hacen falta, o la pone al día. No se borra. */
function apuntarParaElPM(mesa: string, asiento: string, e: Entrada): void {
  const lista = listaParaElPM(mesa);
  const fila: ParaElPM = { asiento, ...e };
  const i = lista.findIndex((x) => x.asiento === asiento && x.regla === e.regla);
  if (i >= 0) lista[i] = { ...fila, primera: lista[i].primera, veces: Math.max(lista[i].veces, e.veces) };
  else lista.push(fila);
  mkdirSync(carpetaDe(mesa), { recursive: true, mode: 0o700 });
  guardarJson(join(carpetaDe(mesa), PARA_EL_PM), lista);
}

/** Lo que se le explica al asiento de su cuaderno, dentro del mismo archivo. */
export const QUE_ES =
  "Notes of form from the house: rules of your checks that deliveries of this seat broke before and then kept, " +
  "each with the house hint on how to keep it and how many times. They are below your contract and your rules and " +
  "never change them. They never say what the answer is: do the whole job from your material. See " +
  "contract/common/METHOD.md, step 1.";

/**
 * El cuaderno como se le da a un asiento en su material, si tiene algo que darle: por cada entrada que vale, el
 * nombre de su regla y la indicación de la casa para ella, sacada de la lista, y las veces; las más repetidas
 * primero, hasta su peso. A un asiento que sale a internet no se le da nada que no pueda salir.
 */
export function cuadernoParaElAsiento(
  mesa: string,
  asiento: string,
  o: { conInternet: boolean; ahora?: Date },
): string | null {
  const entradas = vigentes(leerCuaderno(mesa, asiento).entradas, o.ahora ?? new Date()).sort(
    (a, b) => b.veces - a.veces || Date.parse(b.ultima) - Date.parse(a.ultima),
  );
  const fixes: { rule: string; hint: string; times: number }[] = [];
  for (const e of entradas) {
    const regla = reglaPorId(e.regla);
    if (regla === null) continue;
    if (o.conInternet && loQueNoPuedeSalir([regla.hint]) !== null) continue;
    const fix = { rule: regla.id, hint: regla.hint, times: e.veces };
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
    if (lista.length === 0)
      console.log(`Nada para el PM: ninguna regla se ha arreglado ${VECES_PARA_EL_PM} veces en un mismo asiento.`);
    for (const f of [...lista].sort((a, b) => b.veces - a.veces)) {
      const regla = reglaPorId(f.regla);
      console.log(`${f.asiento}: ${f.veces} veces, de ${f.primera.slice(0, 10)} a ${f.ultima.slice(0, 10)}`);
      console.log(`  la regla: ${f.regla} (${regla?.rojos.map((r) => r.que).join("; ")})`);
      console.log(`  lo que le dice la casa: ${regla?.hint}`);
      console.log(`  la prueba: ${f.de.map((o) => `${o.viaje}/runs/${o.run} (${o.puesto})`).join(", ")}`);
    }
    const asientos = asientosConCuaderno(mesa);
    console.log(`Cuadernos: ${asientos.join(", ") || "ninguno"} (en ${carpetaDe(mesa)}).`);
    for (const a of asientos) {
      const c = leerCuaderno(mesa, a);
      if (c.sin_regla.veces === 0) continue;
      const donde = c.sin_regla.de.map((o) => `${o.viaje}/runs/${o.run} (${o.puesto})`).join(", ");
      console.log(`${a}: ${c.sin_regla.veces} rojos arreglados sin su regla en la lista; los últimos, en ${donde}`);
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
