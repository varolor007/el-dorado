// El ritmo de un viaje de varias bases (15.5), sin IA: los días de cada base se reparten entre los sitios de esa base,
// desde su centro, con el mismo ritmo de siempre (`repartir`, de `ritmo.ts`). El día del traslado es de la base a la
// que se llega, con medio día menos: la mitad de lo que cabe en un día de ese ritmo; y si ya se sabe lo que tarda el
// traslado (lo mide el 15.2), lo que deja libre. La misma entrada da siempre los mismos días.
//
// Lo usan la casa, al montar el viaje, y la web y el cierre con tus elecciones (`repartirElViaje`, 15.7), para que tus
// días salgan igual en los tres sitios. Lo que mueves a mano a un día de otra base se respeta si desde esa base se
// llega dentro de un día; si no, se queda en su base, y se dice (`noSeMueven`).

import { CABE, DIA_ENTERO } from "../data/dias.ts";
import {
  baseDelDia,
  esDiaDeTraslado,
  idDelTraslado,
  porBasesDe,
  type BaseDelViaje,
  type Parada,
  type Punto,
  type Ritmo,
  type Viaje,
} from "../output/viaje.ts";
import { caminosDe, type TablaDeCaminos } from "../tools/caminos.ts";
import { enLineaRecta } from "../tools/distancias.ts";
import { cierraEnElViaje } from "./capa_entradas.ts";
import { alAlcance, repartir, type Cambios, type Motivo, type Reparto, type TopeDelDia } from "./ritmo.ts";

/** Lo que reparte el ritmo en un viaje de varias bases: los días de siempre, y de qué base es cada parada. */
export type RepartoPorBases = Reparto & {
  /** La base de cada parada, por su id: la de los días en los que puede caer. */
  deQueBase: Record<string, string>;
  /** Lo que cabe en cada día del traslado, por su fecha: el día que se llega a cada base menos la primera. */
  topes: Record<string, TopeDelDia>;
  /**
   * Lo que moviste a un día de otra base y no se movió, por su id, con la fecha a la que lo movías: desde donde se
   * duerme ese día no se llega dentro de un día. Se queda en su base, como lo puso la casa, y se dice.
   */
  noSeMueven: Record<string, string>;
};

/**
 * Lo que cabe el día del traslado con ese ritmo. Sin saber lo que tarda, medio día menos: la mitad de las paradas y de
 * los minutos de un día de ese ritmo, y medio día entero. Con lo que tarda, en minutos, lo que deja libre del día
 * entero, en la misma proporción; y nunca más que un día normal ni menos que nada.
 */
export function topeDelDiaDeTraslado(ritmo: Ritmo, minutosDelTraslado: number | null = null): TopeDelDia {
  const cabe = CABE[ritmo];
  const tarda =
    minutosDelTraslado !== null && Number.isFinite(minutosDelTraslado) && minutosDelTraslado >= 0
      ? Math.min(minutosDelTraslado, DIA_ENTERO)
      : DIA_ENTERO / 2;
  const queda = (DIA_ENTERO - tarda) / DIA_ENTERO;
  return {
    paradas: Math.floor(cabe.paradas * queda),
    minutos: Math.floor(cabe.minutos * queda),
    entero: Math.floor(DIA_ENTERO - tarda),
  };
}

/** La base más cercana a un punto, por su centro; a igualdad, la primera. */
function laMasCercana(punto: Punto, bases: readonly Pick<BaseDelViaje, "id" | "punto">[]): string {
  let mejor = bases[0].id;
  let menos = Infinity;
  for (const b of bases) {
    const metros = enLineaRecta(b.punto, punto);
    if (metros < menos) {
      menos = metros;
      mejor = b.id;
    }
  }
  return mejor;
}

/** Lo que se le da al reparto por bases, además de las paradas, las bases y el ritmo. Todo, opcional. */
export type ConLasBases = {
  /** De qué base es cada parada, por su id: la de los sitios por base. La que no lo dice, de la base más cercana. */
  deQueBase?: Readonly<Record<string, string>>;
  /** Lo que el viajero cambió a mano; `fijadas` va por el número del día en todo el viaje, como siempre. */
  cambios?: Cambios;
  tabla?: TablaDeCaminos | null;
  cierra?: Readonly<Record<string, readonly string[]>>;
  /** Lo que tarda cada traslado, en minutos, por su id (`idDelTraslado`), si ya se midió (15.2); si no, medio día. */
  minutosDeLosTraslados?: Readonly<Record<string, number | null>>;
};

/**
 * Reparte las paradas de un viaje de varias bases: las de cada base, en los días de esa base y desde su centro, con el
 * ritmo de siempre. El día del traslado lleva lo que cabe en él (`topeDelDiaDeTraslado`). Las paradas llegan por orden
 * de importancia, y ese orden se guarda dentro de cada base. Con una sola base, es `repartir` tal cual.
 */
export function repartirPorBases(
  paradas: Parada[],
  bases: readonly BaseDelViaje[],
  ritmo: Ritmo,
  o: ConLasBases = {},
): RepartoPorBases {
  if (bases.length === 0) throw new Error("no hay ninguna base en la que repartir");
  const deQueBase: Record<string, string> = {};
  for (const p of paradas) {
    const dicha = o.deQueBase?.[p.id];
    deQueBase[p.id] = dicha !== undefined && bases.some((b) => b.id === dicha) ? dicha : laMasCercana(p.punto, bases);
  }
  // Lo movido a mano a un día de otra base (15.7): pasa a esa base si desde ella se llega dentro de un día, contando
  // el camino desde donde se duerme en ella; si no, se queda en la suya, y se dice. Nunca se pierde en silencio.
  const todas = bases.flatMap((b) => b.dias);
  const c = caminosDe(o.tabla);
  const noSeMueven: Record<string, string> = {};
  for (const [id, i] of Object.entries(o.cambios?.fijadas ?? {})) {
    const p = paradas.find((x) => x.id === id);
    const fecha = Number.isInteger(i) ? todas[i] : undefined;
    const alli = fecha === undefined ? undefined : bases.find((b) => b.id === baseDelDia([...bases], fecha));
    if (p === undefined || alli === undefined || alli.id === deQueBase[id]) continue;
    if (alAlcance(alli.punto, p, c)) deQueBase[id] = alli.id;
    else noSeMueven[id] = fecha!;
  }
  const topes: Record<string, TopeDelDia> = {};
  bases.forEach((b, i) => {
    const dia = b.dias[0];
    if (i === 0 || dia === undefined || !esDiaDeTraslado([...bases], dia)) return;
    const medido = o.minutosDeLosTraslados?.[idDelTraslado(bases[i - 1].id, b.id)] ?? null;
    topes[dia] = topeDelDiaDeTraslado(ritmo, medido);
  });

  const dias: Reparto["dias"] = [];
  const fuera: string[] = [];
  const porQue: Record<string, Motivo> = {};
  const cambios = o.cambios ?? {};
  let antes = 0;
  for (const b of bases) {
    const suyas = paradas.filter((p) => deQueBase[p.id] === b.id);
    const ids = new Set(suyas.map((p) => p.id));
    // Lo movido a un día se queda en ese día, si es de esta base; el número del día pasa a ser el de dentro de ella.
    const fijadas = Object.fromEntries(
      Object.entries(cambios.fijadas ?? {}).flatMap(([id, i]) =>
        ids.has(id) && i >= antes && i < antes + b.dias.length ? [[id, i - antes]] : [],
      ),
    );
    const suyos: Cambios = {
      quitadas: (cambios.quitadas ?? []).filter((id) => ids.has(id)),
      anadidas: (cambios.anadidas ?? []).filter((id) => ids.has(id)),
      fijadas,
    };
    const r = repartir(suyas, b.dias, ritmo, b.punto, suyos, o.tabla, o.cierra ?? {}, topes);
    dias.push(...r.dias);
    fuera.push(...r.fuera);
    Object.assign(porQue, r.porQue);
    antes += b.dias.length;
  }
  return { dias, fuera, porQue, deQueBase, topes, noSeMueven };
}

/**
 * Los días de un viaje ya montado con tus cambios y tu ritmo, repartidos como los repartió la casa: cada parada en su
 * base (la que dice `deLaCasa`; en un viaje de antes, la del día en que la puso la casa, o la de centro más cercano),
 * desde el centro de cada base, con el día del traslado a medias o con lo que deja libre lo que tarda, y sin poner un
 * sitio el día que se sabe que cierra. Es lo que usan la web y el cierre en un viaje de varias bases.
 */
export function repartirElViaje(v: Viaje, ritmo: Ritmo, cambios: Cambios = {}): RepartoPorBases {
  const { bases, deLaCasa } = porBasesDe(v);
  let deQueBase: Record<string, string> | undefined = deLaCasa?.paradas;
  if (deQueBase === undefined) {
    deQueBase = {};
    for (const d of v.dias) {
      const base = baseDelDia(bases, d.fecha);
      if (base !== null) for (const id of d.paradas) deQueBase[id] = base;
    }
  }
  return repartirPorBases(v.paradas, bases, ritmo, {
    deQueBase,
    cambios,
    tabla: v.caminos,
    cierra: cierraEnElViaje(v),
    minutosDeLosTraslados: deLaCasa?.minutos ?? {},
  });
}
