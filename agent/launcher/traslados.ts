// Los traslados en la investigación (15.2): cuando el de la ruta entrega una ruta de más de una base, y antes de que su
// puerta la dé por buena, la casa mide cada traslado entre dos bases seguidas con sus fuentes (`scripts/traslados.ts`)
// y lo guarda en el run (`traslados.json`). La puerta 3 lo mira con el tope de medio día; si no cabe, la ruta vuelve a
// su asiento con los tiempos medidos en `in/transfers.json`. Lo ya medido no se vuelve a pedir en la vuelta siguiente.
//
// Un viaje de una base no pasa por aquí: no se mide nada ni se pide nada a ninguna fuente.
//
// Para el 15.6: `trasladosDeLaRuta(run, ruta, entrada)` da los traslados de la ruta ya aceptada, con sus cuatro modos,
// listos para `porBases.traslados`; y `conLosFerris` (en el script) les pone el ferri cuando entrega el de moverse.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { MODOS_DE_TRASLADO, type ModoDeTraslado } from "../data/bases.ts";
import type { TrasladoMedido } from "../gates/puerta_ruta.ts";
import type { Traslado } from "../output/bases.ts";
import { basesDeLaRuta } from "../scripts/bases.ts";
import type { Entendido, EntregaDeRuta, Lugar, Ruta } from "../scripts/formas.ts";
import { resolverZonas } from "../scripts/ruta.ts";
import {
  claveDelTraslado,
  elMasRapido,
  medirTraslados,
  sinSaber,
  type FuentesDeTraslados,
  type YaMedidos,
} from "../scripts/traslados.ts";
import { recogerAsiento } from "./asiento.ts";
import { guardarJson } from "./mesa.ts";
import { puestosDe, type Puesto } from "./puesto.ts";

/** Dónde se guarda en el run lo medido. */
export const TRASLADOS = "traslados.json";

/** Un extremo de un traslado, como lo reconoce el de la ruta: el nombre de su base y las anclas de sus zonas. */
export type ExtremoDeTraslado = { name: string; anchors: string[] };

/** Una referencia que ve el de la ruta en `in/transfers.json`: un modo que se sabe de un traslado medido. */
export type Referencia = {
  ref: string;
  clave: string;
  from: ExtremoDeTraslado;
  to: ExtremoDeTraslado;
  date: string;
  by: ModoDeTraslado;
  minutes: number;
  source: string;
};

/** Lo que queda en el run: lo medido por clave, sus referencias, la última ruta medida y lo que se dijo. */
export type DeLosTraslados = {
  medidos: YaMedidos;
  refs: Referencia[];
  /** El puesto de la última ruta medida, y sus traslados en su orden. */
  puesto: string;
  traslados: Traslado[];
  pedidos: { rutas: number; vuelos: number };
  avisos: string[];
};

const leerSiHay = (run: string): DeLosTraslados | null =>
  existsSync(join(run, TRASLADOS)) ? (JSON.parse(readFileSync(join(run, TRASLADOS), "utf8")) as DeLosTraslados) : null;

/** El puesto del de la ruta, el de la última vuelta. */
function puestoDeLaRuta(run: string): Puesto | null {
  const suyos = puestosDe(run).filter((p) => /^ruta-v\d+$/.test(p.id));
  return suyos.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })).pop() ?? null;
}

/** La ruta de una entrega, con sus bases en el mapa; null si no tiene la forma para medirla (la puerta lo dirá). */
function rutaMedible(entrega: unknown, lugares: Lugar[]): Ruta | null {
  try {
    const e = entrega as EntregaDeRuta;
    if (!Array.isArray(e.bases) || e.bases.length < 2) return null;
    const ids = e.bases.map((b) => b.id);
    if (ids.some((id) => typeof id !== "string") || new Set(ids).size !== ids.length) return null;
    if (e.bases.some((b) => !Array.isArray(b.zones) || b.zones.length === 0)) return null;
    if (e.bases.some((b) => !Number.isInteger(b.nights) || b.nights < 1)) return null;
    return { entrega: e, zonas: resolverZonas(e, lugares) };
  } catch {
    return null;
  }
}

/** Cómo reconoce el de la ruta una base: su nombre y las anclas de sus zonas. */
const extremo = (e: EntregaDeRuta, base: string): ExtremoDeTraslado => {
  const b = e.bases.find((x) => x.id === base)!;
  return { name: b.name, anchors: [...new Set(b.zones.flatMap((z) => z.anchors))] };
};

/**
 * Mide los traslados de la ruta que acaba de entregar su asiento, si es de más de una base y su método pasó, y los
 * guarda en el run. Devuelve lo que necesita la puerta 3 y los avisos nuevos; null si no hay nada que medir (una base,
 * nada entregado o una entrega sin forma). Sin una fuente, sus modos quedan sin saber.
 */
export async function medirLosTrasladosDeLaRuta(
  run: string,
  viaje: Entendido,
  lugares: Lugar[],
  f: FuentesDeTraslados,
): Promise<{ medidos: TrasladoMedido[]; avisos: string[] } | null> {
  const puesto = puestoDeLaRuta(run);
  if (puesto === null || !existsSync(join(puesto.carpeta, "out", "delivery.json"))) return null;
  const metodo = recogerAsiento(puesto);
  if (metodo.entrega === null || metodo.rojos.length > 0) return null;
  const ruta = rutaMedible(metodo.entrega, lugares);
  if (ruta === null) return null;
  const antes = leerSiHay(run);
  const { bases } = basesDeLaRuta(ruta, viaje.dates.check_in);

  let hecho = antes;
  let avisos: string[] = [];
  if (antes?.puesto !== puesto.id) {
    const m = await medirTraslados(bases, viaje, f, { yaMedidos: antes?.medidos ?? {} });
    avisos = m.avisos;
    // Cada modo que se sabe lo que tarda lleva su referencia para el de la ruta, la misma en todas las vueltas.
    const refs = [...(antes?.refs ?? [])];
    m.traslados.forEach((t, i) => {
      const clave = claveDelTraslado(bases[i].punto, bases[i + 1].punto, t.fecha);
      for (const x of t.modos) {
        if (x.minutos === null || x.origen === null || refs.some((r) => r.clave === clave && r.by === x.modo)) continue;
        refs.push({
          ref: `t${refs.length + 1}`,
          clave,
          from: extremo(ruta.entrega, t.de),
          to: extremo(ruta.entrega, t.a),
          date: t.fecha,
          by: x.modo,
          minutes: x.minutos,
          source: x.origen.fuente,
        });
      }
    });
    const pedidos = {
      rutas: (antes?.pedidos.rutas ?? 0) + m.pedidos.rutas,
      vuelos: (antes?.pedidos.vuelos ?? 0) + m.pedidos.vuelos,
    };
    hecho = {
      medidos: m.medidos,
      refs,
      puesto: puesto.id,
      traslados: m.traslados,
      pedidos,
      avisos: [...(antes?.avisos ?? []), ...m.avisos],
    };
    guardarJson(join(run, TRASLADOS), hecho);
  }
  const medidos = hecho!.traslados.map((t, i): TrasladoMedido => {
    const clave = claveDelTraslado(bases[i].punto, bases[i + 1].punto, t.fecha);
    const rapido = elMasRapido(t);
    return {
      de: t.de,
      a: t.a,
      minutos: rapido?.minutos ?? null,
      modo: rapido?.modo ?? null,
      refs: hecho!.refs.filter((r) => r.clave === clave).map((r) => r.ref),
    };
  });
  return { medidos, avisos };
}

/** Lo que ve el de la ruta en `in/transfers.json`: cada traslado medido, por su referencia. Vacío si no hay. */
export function trasladosParaLaRuta(run: string): Omit<Referencia, "clave">[] {
  return (leerSiHay(run)?.refs ?? []).map(({ clave: _, ...r }) => r);
}

/** Los traslados que vio la última vuelta del de la ruta en su material: para que la puerta mire lo que cita. */
export function trasladosQueVio(run: string): { ref: string; minutes: number; by: string }[] {
  const puesto = puestoDeLaRuta(run);
  const ruta = puesto === null ? null : join(puesto.carpeta, "in", "transfers.json");
  if (ruta === null || !existsSync(ruta)) return [];
  try {
    const vistos = JSON.parse(readFileSync(ruta, "utf8")) as unknown;
    if (!Array.isArray(vistos)) return [];
    return vistos.map((r: Referencia) => ({ ref: r.ref, minutes: r.minutes, by: r.by }));
  } catch {
    return [];
  }
}

/**
 * Los traslados de una ruta ya aceptada, con sus cuatro modos como se midieron, para escribir `porBases.traslados`
 * (15.6). Lo que no se midió (un run de antes, o una ruta de una base) va sin saber. El ferri, con `conLosFerris`.
 */
export function trasladosDeLaRuta(run: string, ruta: Ruta, entrada: string): Traslado[] {
  const medidos = leerSiHay(run)?.medidos ?? {};
  const { bases, traslados } = basesDeLaRuta(ruta, entrada);
  return traslados.map((t, i) => {
    const modos = medidos[claveDelTraslado(bases[i].punto, bases[i + 1].punto, t.fecha)];
    return { ...t, modos: modos ?? MODOS_DE_TRASLADO.map(sinSaber) };
  });
}
