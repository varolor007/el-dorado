// Lo de varias bases de un viaje, para la web (15.1 y 15.8). La web lo pide aquí, y no a `porBases` del viaje: un
// viaje de una base, o de antes, no lo lleva, y se lee como de una sola base. Aquí van también las cuentas que la web
// necesita para pintarlas (15.8), sin navegador para que se prueben solas: los días repartidos base a base, el
// alojamiento de cada base en una manera, el traslado de un día y su modo más rápido, y el total de una manera por
// partes. Un viaje de una base sale igual que antes: el mismo reparto, con las mismas cuentas.

import type { Alojamiento, Manera, Parada, Punto, Ritmo, Viaje } from "../../../agent/output/viaje.ts";
import {
  baseDelDia,
  maneraPorBasesDe,
  porBasesDe,
  totalDeLasPartes,
  type BaseDelViaje,
  type ModoMedido,
  type Traslado,
} from "../../../agent/output/viaje.ts";
import { cierraEnElViaje } from "../../../agent/scripts/capa_entradas.ts";
import { fechasDe, repartir, type Cambios, type Reparto } from "../../../agent/scripts/ritmo.ts";
import { enLineaRecta } from "../../../agent/tools/distancias.ts";

export {
  baseDelDia,
  basesSeguidas,
  esDiaDeTraslado,
  maneraPorBasesDe,
  porBasesDe,
  totalDeLasPartes,
  type BaseDelViaje,
  type Extremo,
  type ManeraPorBases,
  type ModoMedido,
  type PartesDelTotal,
  type PorBases,
  type Traslado,
} from "../../../agent/output/viaje.ts";

/** Si el viaje duerme en más de un sitio. Un viaje de una base, o de antes de las bases, se pinta como siempre. */
export const esDeVariasBases = (v: Viaje): boolean => porBasesDe(v).bases.length > 1;

/** La base más cercana a un punto, en línea recta. */
function laMasCercana(bases: BaseDelViaje[], p: Punto): BaseDelViaje {
  return bases.reduce((mejor, b) => (enLineaRecta(b.punto, p) < enLineaRecta(mejor.punto, p) ? b : mejor));
}

/** El alojamiento de cada base en una manera, en el orden de las bases; null si la manera no dice ninguno. */
export function alojamientosPorBase(
  v: Viaje,
  m: Manera | undefined,
): { base: BaseDelViaje; alojamiento: Alojamiento | null }[] {
  const { bases } = porBasesDe(v);
  const suyos = m === undefined ? [] : maneraPorBasesDe(v, m).alojamientos;
  return bases.map((base) => {
    const id = suyos.find((x) => x.base === base.id)?.alojamiento;
    return { base, alojamiento: v.alojamientos.find((a) => a.id === id) ?? null };
  });
}

/** Donde se duerme un día, con una manera: el alojamiento de la base de ese día. */
export function camaDelDia(v: Viaje, m: Manera | undefined, fecha: string): Alojamiento | null {
  const base = baseDelDia(porBasesDe(v).bases, fecha);
  return alojamientosPorBase(v, m).find((x) => x.base.id === base)?.alojamiento ?? null;
}

/**
 * La base de un alojamiento: la que le da alguna manera; si no está en ninguna, la que tiene más cerca. En un viaje
 * de una base, esa base.
 */
export function baseDelAlojamiento(v: Viaje, id: string): BaseDelViaje | null {
  const { bases } = porBasesDe(v);
  const a = v.alojamientos.find((x) => x.id === id);
  if (a === undefined) return null;
  for (const m of v.maneras) {
    const suya = maneraPorBasesDe(v, m).alojamientos.find((x) => x.alojamiento === id);
    const base = bases.find((b) => b.id === suya?.base);
    if (base !== undefined) return base;
  }
  return laMasCercana(bases, a.punto);
}

/** El traslado de un día, si ese día se cambia de base, con las dos bases. */
export function trasladoDelDia(
  v: Viaje,
  fecha: string,
): { traslado: Traslado; de: BaseDelViaje; a: BaseDelViaje } | null {
  const { bases, traslados } = porBasesDe(v);
  const traslado = traslados.find((t) => t.fecha === fecha);
  const de = bases.find((b) => b.id === traslado?.de);
  const a = bases.find((b) => b.id === traslado?.a);
  return traslado === undefined || de === undefined || a === undefined ? null : { traslado, de, a };
}

/** El modo que menos tarda de los que se saben; null si de ninguno se sabe lo que tarda. No se inventa. */
export function modoMasRapido(t: Traslado): ModoMedido | null {
  const sabidos = t.modos.filter((m) => m.minutos !== null);
  return sabidos.reduce<ModoMedido | null>(
    (mejor, m) => (mejor === null || m.minutos! < mejor.minutos! ? m : mejor),
    null,
  );
}

/**
 * Los días, repartidos base a base: cada sitio va a la base del día en que lo pusiste o en que lo puso la casa; lo
 * que no está en ningún día, a la base que tiene más cerca. Cada base reparte sus días desde donde se duerme en ella,
 * con las mismas cuentas de siempre (`repartir`). Los días salen en el orden del viaje, y lo que mueves de día se
 * cuenta por el día del viaje. Con una sola base es el reparto de siempre, desde donde duermes.
 */
export function repartirPorBases(
  v: Viaje,
  ritmo: Ritmo,
  camaDe: (base: string) => Punto | null,
  cambios: Cambios = {},
): Reparto {
  const { bases } = porBasesDe(v);
  const cierra = cierraEnElViaje(v);
  if (bases.length === 1)
    return repartir(
      v.paradas,
      fechasDe(v.entrada, v.salida),
      ritmo,
      camaDe(bases[0].id) ?? v.destino.punto,
      cambios,
      v.caminos,
      cierra,
    );
  const fechas = bases.flatMap((b) => b.dias);
  const fijadas = cambios.fijadas ?? {};
  const deLaCasa = new Map(v.dias.flatMap((d) => d.paradas.map((id) => [id, d.fecha] as const)));
  const baseDe = (p: Parada): string => {
    const fijada = fijadas[p.id];
    const fecha = fijada !== undefined ? fechas[fijada] : deLaCasa.get(p.id);
    return (fecha === undefined ? null : baseDelDia(bases, fecha)) ?? laMasCercana(bases, p.punto).id;
  };
  const reparto: Reparto = { dias: [], fuera: [], porQue: {} };
  for (const b of bases) {
    const desde = fechas.indexOf(b.dias[0]);
    const suyas = v.paradas.filter((p) => baseDe(p) === b.id);
    const suyasFijadas = Object.fromEntries(
      Object.entries(fijadas)
        .filter(([id]) => suyas.some((p) => p.id === id))
        .map(([id, i]) => [id, i - desde]),
    );
    const r = repartir(
      suyas,
      b.dias,
      ritmo,
      camaDe(b.id) ?? b.punto,
      { ...cambios, fijadas: suyasFijadas },
      v.caminos,
      cierra,
    );
    reparto.dias.push(...r.dias);
    reparto.fuera.push(...r.fuera);
    Object.assign(reparto.porQue, r.porQue);
  }
  return reparto;
}

/** Una parte del total de una manera: lo que es, cuánto (null si no se sabe) y, si es dormir, en qué base. */
export type ParteDeLaCuenta =
  | { que: "dormir"; base: BaseDelViaje; alojamiento: Alojamiento | null; total: number }
  | { que: "llegar" | "volver" | "traslados"; total: number | null };

/**
 * Las cuentas de una manera, por partes y en su orden: dormir en cada base, llegar, los traslados y volver; el total,
 * que es la suma de lo que se sabe; y lo que no se sabe, aparte y sin sumar. Así lo deja la forma (`PartesDelTotal`).
 */
export function cuentasPorBase(
  v: Viaje,
  m: Manera,
): { partes: ParteDeLaCuenta[]; total: number; noSeSabe: ("llegar" | "volver" | "traslados")[] } {
  const { bases } = porBasesDe(v);
  const x = maneraPorBasesDe(v, m);
  const camas = alojamientosPorBase(v, m);
  const dormir: ParteDeLaCuenta[] = x.partes.dormir.flatMap((d) => {
    const base = bases.find((b) => b.id === d.base);
    if (base === undefined) return [];
    const alojamiento = camas.find((c) => c.base.id === d.base)?.alojamiento ?? null;
    return [{ que: "dormir" as const, base, alojamiento, total: d.total }];
  });
  const resto = (["llegar", "traslados", "volver"] as const).map((que) => ({ que, total: x.partes[que] }));
  return {
    partes: [...dormir, ...resto],
    total: totalDeLasPartes(x.partes),
    noSeSabe: resto.filter((p) => p.total === null).map((p) => p.que),
  };
}

/** Cómo va una manera en cada traslado: el modo que eligió y lo que se sabe de él, o null si no hay ninguno sabido. */
export function trasladosDeLaManera(
  v: Viaje,
  m: Manera,
): { traslado: Traslado; de: BaseDelViaje; a: BaseDelViaje; modo: ModoMedido | null }[] {
  const { bases, traslados } = porBasesDe(v);
  const elegidos = maneraPorBasesDe(v, m).traslados;
  return traslados.flatMap((t) => {
    const de = bases.find((b) => b.id === t.de);
    const a = bases.find((b) => b.id === t.a);
    if (de === undefined || a === undefined) return [];
    const modo = elegidos.find((e) => e.traslado === t.id)?.modo ?? null;
    return [{ traslado: t, de, a, modo: t.modos.find((x) => x.modo === modo) ?? null }];
  });
}
