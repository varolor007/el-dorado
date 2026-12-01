// Lo de varias bases de un viaje, para la web (15.1 y 15.8). La web lo pide aquí, y no a `porBases` del viaje: un
// viaje de una base, o de antes, no lo lleva, y se lee como de una sola base. Aquí van también las cuentas que la web
// necesita para pintarlas (15.8), sin navegador para que se prueben solas: los días repartidos base a base, el
// alojamiento de cada base en una manera, el traslado de un día y su modo más rápido, y el total de una manera por
// partes. Un viaje de una base sale igual que antes: el mismo reparto, con las mismas cuentas.

import type { Alojamiento, Manera, Punto, Ritmo, Viaje } from "../../../agent/output/viaje.ts";
import {
  baseDeUnAlojamiento,
  baseDelDia,
  cuentaDeLosTrasladosDe,
  maneraPorBasesDe,
  porBasesDe,
  totalDeLasPartes,
  type BaseDelViaje,
  type ModoMedido,
  type Traslado,
} from "../../../agent/output/viaje.ts";
import { DIA_ENTERO } from "../../../agent/data/dias.ts";
import { cierraEnElViaje } from "../../../agent/scripts/capa_entradas.ts";
import { fechasDe, repartir, type Cambios, type Reparto } from "../../../agent/scripts/ritmo.ts";
import { repartirElViaje } from "../../../agent/scripts/ritmo_por_base.ts";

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
 * La base de un alojamiento: la de su búsqueda, como la dice la casa (15.7); en un viaje de antes, la que le da alguna
 * manera, y si no está en ninguna, la que tiene más cerca. En un viaje de una base, esa base.
 */
export function baseDelAlojamiento(v: Viaje, id: string): BaseDelViaje | null {
  const base = baseDeUnAlojamiento(v, id);
  return porBasesDe(v).bases.find((b) => b.id === base) ?? null;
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
 * Los días, repartidos base a base como los reparte la casa (`repartirElViaje`, 15.7): cada sitio en su base (la que
 * dice la casa), desde el centro de cada una, con el día del traslado a medias o con lo que deja libre lo que tarda,
 * y lo que mueves de día contado por el día del viaje. Lo que mueves a un día de otra base va allí si desde ella se
 * llega dentro de un día; si no, se queda en la suya y sale en `noSeMueven`, con la fecha a la que lo movías. Con una
 * sola base es el reparto de siempre, desde donde duermes.
 */
export function repartirPorBases(
  v: Viaje,
  ritmo: Ritmo,
  camaDe: (base: string) => Punto | null,
  cambios: Cambios = {},
): Reparto & { noSeMueven: Record<string, string> } {
  const { bases } = porBasesDe(v);
  if (bases.length === 1)
    return {
      ...repartir(
        v.paradas,
        fechasDe(v.entrada, v.salida),
        ritmo,
        camaDe(bases[0].id) ?? v.destino.punto,
        cambios,
        v.caminos,
        cierraEnElViaje(v),
      ),
      noSeMueven: {},
    };
  const { dias, fuera, porQue, noSeMueven } = repartirElViaje(v, ritmo, cambios);
  return { dias, fuera, porQue, noSeMueven };
}

/** Una parte del total de una manera: lo que es, cuánto (null si no se sabe) y, si es dormir, en qué base. */
export type ParteDeLaCuenta =
  | { que: "dormir"; base: BaseDelViaje; alojamiento: Alojamiento | null; total: number }
  | { que: "llegar" | "volver" | "traslados"; total: number | null };

/**
 * Las cuentas de una manera, por partes y en su orden: dormir en cada base, llegar, los traslados y volver; el total,
 * que es la suma de lo que se sabe; lo que no se sabe, aparte y sin sumar; y cada traslado que no suma, con sus dos
 * bases. Los traslados suman con la regla de todos (`cuentaDeLosTraslados`): los que se saben, aunque falte alguno.
 */
export function cuentasPorBase(
  v: Viaje,
  m: Manera,
): {
  partes: ParteDeLaCuenta[];
  total: number;
  noSeSabe: ("llegar" | "volver" | "traslados")[];
  sinSumar: { traslado: Traslado; de: BaseDelViaje; a: BaseDelViaje }[];
} {
  const { bases } = porBasesDe(v);
  const x = maneraPorBasesDe(v, m);
  const camas = alojamientosPorBase(v, m);
  const dormir: ParteDeLaCuenta[] = x.partes.dormir.flatMap((d) => {
    const base = bases.find((b) => b.id === d.base);
    if (base === undefined) return [];
    const alojamiento = camas.find((c) => c.base.id === d.base)?.alojamiento ?? null;
    return [{ que: "dormir" as const, base, alojamiento, total: d.total }];
  });
  const traslados = cuentaDeLosTrasladosDe(v, m);
  const partes = { ...x.partes, traslados: traslados.total };
  const resto = (["llegar", "traslados", "volver"] as const).map((que) => ({ que, total: partes[que] }));
  const sinSumar = traslados.cada.flatMap(({ traslado, suma }) => {
    const de = bases.find((b) => b.id === traslado.de);
    const a = bases.find((b) => b.id === traslado.a);
    return suma !== null || de === undefined || a === undefined ? [] : [{ traslado, de, a }];
  });
  return {
    partes: [...dormir, ...resto],
    total: totalDeLasPartes(partes),
    noSeSabe: resto.filter((p) => p.total === null).map((p) => p.que),
    sinSumar,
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

/**
 * Lo que el traslado le quita a su día, en minutos, como lo reparte la casa (`topeDelDiaDeTraslado`): lo que tarda,
 * si la casa lo midió (`deLaCasa`), con un día entero como mucho; null si no se sabe, y entonces se le quita medio día.
 */
export function loQueQuitaElTraslado(v: Viaje, t: Traslado): number | null {
  const m = porBasesDe(v).deLaCasa?.minutos[t.id] ?? null;
  return m !== null && Number.isFinite(m) && m >= 0 ? Math.min(m, DIA_ENTERO) : null;
}

/**
 * Lo alta que va una base en el mapa, entre las marcas: con todos los días a la vista, por encima de las paradas (que
 * van chicas o tenues), para que su rótulo se lea; con un día abierto, por debajo de las paradas de ese día.
 */
export const ENCIMA_DE_LA_BASE = (conUnDiaAbierto: boolean): number => (conUnDiaAbierto ? 3 : 7);
