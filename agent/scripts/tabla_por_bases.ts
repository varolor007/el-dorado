// La tabla del cruce de un viaje de varias bases (15.6): código, sin IA. Cada fila es una manera entera, con un
// alojamiento por base, y su total por partes: dormir en cada base, llegar, volver y los traslados. El código arma las
// filas y marca las tres maneras; el que cruza elige entre ellas con su puerta 6, y no puede mezclar un alojamiento de
// una base con otra, porque las filas ya vienen hechas.
//
// Las reglas, todas aquí:
//
// - En cada base, sus alojamientos se criban con las paradas de esa base (`cribarPorBase`), y valen los que no
//   descarta ninguna criba y tienen nota.
// - La más barata: el más barato de cada base que pasa de la nota mínima (`laMasBarata`, base a base). Como llegar,
//   volver y los traslados son los mismos en todas las filas, es también la fila de menor total.
// - La mejor por lo que cuesta: el mejor por lo que cuesta de cada base (`laMejorPorLoQueCuesta`, base a base, con el
//   gasto del viajero).
// - Las de una base cambiada: la mejor por lo que cuesta con el alojamiento de una sola base cambiado por otro que
//   vale de esa misma base. Una fila por cada uno.
// - La distinta (`one_base_changed`): de las de una base cambiada, la que gana más nota en su base por cada unidad de
//   dinero de más (si no cuesta más, gana a todas); a igual, la que más nota gana, y después la base que va antes.
//   Solo cuenta un cambio que sube la nota de su base: si no hay ninguno, no hay manera distinta.
// - Cada traslado va por el modo más rápido que se sabe. Suman como en todos los sitios (`cuentaDeLosTraslados`, en
//   `agent/output/bases.ts`): lo que se sabe suma, y uno del que no se sabe lo que cuesta (el coche y el transporte
//   no llevan precio) no suma, se dice en las notas y va en `transfers_not_added` de las partes de cada fila.
// - Las palancas, sobre la mejor por lo que cuesta: otro alojamiento (cada otra fila), otra zona (la más barata de
//   cada zona de una base que no es la suya), y entrar por un sitio y salir por otro y cambiar el orden de la ruta,
//   con los billetes que contó llegar y volver (`filaDePalanca`). Mover las fechas no se pide en un viaje de varias.

import { NOTA_MINIMA } from "../data/cribas.ts";
import {
  cuentaDeLosTraslados,
  totalDeLasPartes,
  type BaseDelViaje,
  type ManeraPorBases,
  type PartesDelTotal,
  type PorBases,
  type Transporte,
} from "../output/viaje.ts";
import type { TablaDeCaminos } from "../tools/caminos.ts";
import type { Punto } from "../tools/distancias.ts";
import type { Busqueda } from "./busqueda_alojamiento.ts";
import { imprescindiblesSinSaber, laMasBarata, laMejorPorLoQueCuesta, quejasSinConfirmar } from "./cribas.ts";
import { cribarPorBase } from "./dormir_por_base.ts";
import {
  SIN_SABER,
  type BaseDeLaFila,
  type Entendido,
  type EntregaDeMirar,
  type FilaDelCruce,
  type FilaDePalanca,
  type Tabla,
  type ZonaResuelta,
} from "./formas.ts";
import { filaDePalanca, type CualPunta, type LlegarYVolver, type PalancaDeLlegarYVolver } from "./llegar_y_volver.ts";
import { zonaDe } from "./tabla.ts";
import { elMasRapido } from "./traslados.ts";

export type PiezasDeLaTablaPorBases = {
  viaje: Entendido;
  /** La búsqueda de cada base, en el orden de las bases. */
  bases: { base: BaseDelViaje; busqueda: Busqueda }[];
  zonas: ZonaResuelta[];
  mirados: Record<string, EntregaDeMirar | null>;
  /** Las paradas de cada base, por su id. */
  paradas: Record<string, Punto[]>;
  caminos?: TablaDeCaminos | null;
  /** Lo de varias bases del viaje: sus traslados ya medidos y sus billetes de llegar y volver. */
  porBases: PorBases;
  /** Los billetes de llegar y volver, como los lleva el viaje. */
  transportes: Transporte[];
  /** Las palancas de llegar y volver, contadas por el código (15.3). */
  palancas: PalancaDeLlegarYVolver[];
  /** Las puntas que se quedaron sin billete porque la fuente de vuelos no contestó (`puntasSinContestar`). */
  sinContestar?: CualPunta[];
  ronda: number;
  notas: string[];
};

const dinero = (v: number): number => Math.round(v * 100) / 100;
const PARTE: Record<string, string> = {
  zona: "zone",
  comoEs: "what_it_is_like",
  opiniones: "reviews",
  encaje: "fit_with_the_group",
  condiciones: "conditions",
};

/** El modo de cada traslado que cuenta en una manera: el más rápido que se sabe; null si no se sabe ninguno. */
export function modosDeLosTraslados(pb: Pick<PorBases, "traslados">): ManeraPorBases["traslados"] {
  return pb.traslados.map((t) => ({ traslado: t.id, modo: elMasRapido(t)?.modo ?? null }));
}

/**
 * Las puntas que se quedan sin billete porque la fuente de vuelos no contestó: sin ninguno para llegar (o volver), y
 * con algún par de aeropuertos que falló para su día. Se dice al que cruza y al viajero, que así sabe que no es que
 * no haya vuelo. Sin búsqueda (no hay fuente de transporte), ninguna.
 */
export function puntasSinContestar(
  b: Pick<LlegarYVolver, "llegar" | "volver"> | null,
  pb: Pick<PorBases, "llegar" | "volver">,
): CualPunta[] {
  if (b === null) return [];
  return [b.llegar, b.volver]
    .filter((p) => pb[p.cual].transportes.length === 0 && p.pares.some((x) => x.fechas === "failed"))
    .map((p) => p.cual);
}

/**
 * El modo de cada traslado en las maneras del viaje montado: el que vio la tabla (`by_bases.transfers`), que es el que
 * vio el que cruza. Donde la tabla no tenía ninguno sabido y después llegó un ferri con su página (el de moverse corre
 * por detrás: `conElFerriDeAhora`), el ferri: igual en todas las maneras, así que no cambia cuál gana. Donde ya había
 * un modo, no cambia. Una tabla de antes, sin sus traslados, da el más rápido que se sabe.
 */
export function modosConLaTabla(
  pb: Pick<PorBases, "traslados">,
  tabla: Pick<Tabla, "by_bases">,
): ManeraPorBases["traslados"] {
  const vistos = tabla.by_bases?.transfers;
  if (vistos === undefined) return modosDeLosTraslados(pb);
  return pb.traslados.map((t) => {
    const visto = vistos.find((x) => x.id === t.id)?.mode;
    const sabido = t.modos.find((m) => m.modo === visto);
    if (sabido !== undefined) return { traslado: t.id, modo: sabido.modo };
    return { traslado: t.id, modo: ferriConPagina(t) ? "ferry" : null };
  });
}

/** Si un traslado tiene un ferri con su página y algo sabido de él. */
const ferriConPagina = (t: PorBases["traslados"][number]): boolean =>
  t.modos.some((m) => m.modo === "ferry" && m.origen?.enlace != null && (m.minutos !== null || m.coste !== null));

/** Los traslados que van en ferri porque el ferri llegó después de la tabla (`modosConLaTabla`), por su id. */
export function ferrisDeAhora(pb: Pick<PorBases, "traslados">, tabla: Pick<Tabla, "by_bases">): string[] {
  const vistos = tabla.by_bases?.transfers;
  if (vistos === undefined) return [];
  return modosConLaTabla(pb, tabla)
    .filter(
      (x, i) =>
        x.modo === "ferry" &&
        !pb.traslados[i].modos.some((m) => m.modo === vistos.find((v) => v.id === x.traslado)?.mode),
    )
    .map((x) => x.traslado);
}

/** El billete de llegar y el de volver de un viaje de varias bases: el primero de cada punta, o null. */
export function billetesDeLasPuntas(pb: Pick<PorBases, "llegar" | "volver">): {
  llegar: string | null;
  volver: string | null;
} {
  return { llegar: pb.llegar.transportes[0] ?? null, volver: pb.volver.transportes[0] ?? null };
}

/**
 * Las partes de una manera de varias bases, con lo que cuesta dormir en cada base: las mismas cuentas que
 * `partesDeLaManera` hace sobre el viaje montado, para que la tabla y el viaje digan lo mismo. Los traslados, por el
 * modo de cada uno que se le dé (de partida, el más rápido que se sabe).
 */
export function partesDeUnaFila(
  dormir: { base: string; total: number }[],
  pb: PorBases,
  transportes: Transporte[],
  moneda: string,
  modos: ManeraPorBases["traslados"] = modosDeLosTraslados(pb),
): PartesDelTotal {
  const { llegar, volver } = billetesDeLasPuntas(pb);
  const precio = (id: string | null): number | null =>
    id === null ? null : (transportes.find((t) => t.id === id)?.precio.total ?? null);
  const traslados = cuentaDeLosTraslados(pb.traslados, modos, moneda);
  return {
    dormir: dormir.map((d) => ({ base: d.base, total: d.total })),
    llegar: precio(llegar),
    volver: volver !== null && volver === llegar && precio(volver) !== null ? 0 : precio(volver),
    traslados: traslados.total,
    trasladosSinSumar: traslados.sinSumar,
  };
}

type DeUnaBase = BaseDeLaFila & {
  unconfirmed: string[];
  discarded: string;
  aPie: boolean;
};

export function montarTablaPorBases(p: PiezasDeLaTablaPorBases): Tabla {
  const moneda = p.viaje.currency.toUpperCase();
  const grupo = p.viaje.travellers;
  const ctx = { gustos: p.viaje.tastes, caminos: p.caminos };
  const candidatos = p.bases.map((b) => ({
    base: b.base.id,
    candidatos: b.busqueda.finalistas.map((ficha) => ({ ficha, mirado: p.mirados[ficha.alojamiento.id] ?? null })),
  }));
  const cribados = cribarPorBase(candidatos, p.paradas, ctx);

  // Cada alojamiento de cada base, con lo suyo de la tabla.
  const deCadaBase: DeUnaBase[][] = p.bases.map(({ base }, i) =>
    candidatos[i].candidatos.map((c, k) => {
      const cr = cribados[i].cribados[k];
      const f = c.ficha;
      const ctxDeLaBase = { ...ctx, paradas: p.paradas[base.id] ?? [] };
      return {
        base: base.id,
        base_name: base.nombre,
        lodging: f.alojamiento.id,
        lodging_label: f.alojamiento.nombre,
        zone:
          zonaDe(
            { lat: f.alojamiento.lat, lon: f.alojamiento.lon },
            p.zonas.filter((z) => z.base === base.id),
          )?.id ?? null,
        check_in: base.entrada,
        check_out: base.salida,
        nights: base.noches,
        lodging_total: cr.total,
        score: cr.nota.nota ?? SIN_SABER,
        minutes_to_sights: cr.minutos ?? SIN_SABER,
        cancellable: f.precio.cancelable ?? SIN_SABER,
        unconfirmed: [
          ...cr.nota.sinConfirmar.map((x) => PARTE[x] ?? x),
          ...imprescindiblesSinSaber(c, ctxDeLaBase).map((cosa) => `must:${cosa}`),
          ...quejasSinConfirmar(c).map((queja) => `serious:${queja}`),
        ],
        discarded: cr.descartado ?? "",
        aPie: cr.aPie,
      };
    }),
  );

  // Lo que marca el código en cada base: el más barato y el mejor por lo que cuesta.
  const elegibles = deCadaBase.map((xs) =>
    xs
      .filter((x) => x.discarded === "")
      .map((x) => ({ id: x.lodging, total: x.lodging_total, nota: typeof x.score === "number" ? x.score : null })),
  );
  const baratos = elegibles.map((xs) => laMasBarata(xs, NOTA_MINIMA));
  const mejores = elegibles.map((xs, i) => laMejorPorLoQueCuesta(xs, NOTA_MINIMA, p.viaje.budget) ?? baratos[i]);
  const notas = [...p.notas];
  notas.push(
    "bases: this trip sleeps in several bases; every row is a whole way, with one lodging per base, and its total " +
      "is lodging in each base, getting there, getting back and the transfers (see `parts`)",
  );

  // Las paradas que no son de ninguna base (un run de antes, sin de qué base es cada una) no cuentan en las cribas de
  // ninguna base: no se pierden en silencio, se dice.
  const sinBase = Object.entries(p.paradas)
    .filter(([base]) => !p.porBases.bases.some((b) => b.id === base))
    .reduce((s, [, xs]) => s + xs.length, 0);
  if (sinBase > 0)
    notas.push(
      `stops: ${sinBase} ${sinBase === 1 ? "stop is" : "stops are"} of no base, so no lodging is weighed by how far ` +
        `${sinBase === 1 ? "it is" : "they are"}`,
    );

  // Los traslados: cada uno por su modo más rápido. Lo que se sabe suma; del que no se sabe lo que cuesta, se dice
  // que no está en ningún total, y los demás sí.
  const modos = modosDeLosTraslados(p.porBases);
  const nombre = (id: string): string => p.porBases.bases.find((b) => b.id === id)?.nombre ?? id;
  const cuenta = cuentaDeLosTraslados(p.porBases.traslados, modos, moneda);
  const transfers = cuenta.cada.map(({ traslado: t, modo: m, suma }) => {
    if (m === null)
      notas.push(
        `transfers: from ${nombre(t.de)} to ${nombre(t.a)} nothing is known; this transfer is not added to any ` +
          "total, and the transfers that are known are added",
      );
    else if (suma === null && m.media != null)
      notas.push(
        `transfers: from ${nombre(t.de)} to ${nombre(t.a)} the fastest known way is by ${m.modo}, and there is no ` +
          "saved price for that day, only an average of nearby days, which is a calculation and not a price: this " +
          "transfer is not added to any total, and the transfers that are known are added",
      );
    else if (suma === null)
      notas.push(
        `transfers: from ${nombre(t.de)} to ${nombre(t.a)} the fastest known way is by ${m.modo}, and what it costs ` +
          "is not known: this transfer is not added to any total, and the transfers that are known are added",
      );
    return {
      id: t.id,
      from: t.de,
      to: t.a,
      date: t.fecha,
      mode: m?.modo ?? SIN_SABER,
      minutes: m?.minutos ?? SIN_SABER,
      cost: suma ?? SIN_SABER,
    };
  });
  const { llegar, volver } = billetesDeLasPuntas(p.porBases);
  const billete = (id: string | null) => {
    const t = id === null ? undefined : p.transportes.find((x) => x.id === id);
    return t === undefined
      ? null
      : { ticket: t.id, from: t.de, to: t.a, date: t.sale.slice(0, 10), total: t.precio.total };
  };
  const callada = (cual: CualPunta): boolean => (p.sinContestar ?? []).includes(cual);
  if (llegar === null)
    notas.push(
      callada("llegar")
        ? "getting there: the flight source did not answer, so its price is not known; it is in no total"
        : "getting there: no saved price for the day of arrival; it is in no total",
    );
  if (volver === null)
    notas.push(
      callada("volver")
        ? "getting back: the flight source did not answer, so its price is not known; it is in no total"
        : "getting back: no saved price for the day of return; it is in no total",
    );

  // Las filas: la más barata, la mejor por lo que cuesta y las de una base cambiada, sin repetir ninguna.
  const rows: FilaDelCruce[] = [];
  const claves = new Map<string, FilaDelCruce>();
  const valen = baratos.every((x) => x !== null);
  const filaCon = (ids: string[]): FilaDelCruce => {
    const clave = ids.join("|");
    const ya = claves.get(clave);
    if (ya !== undefined) return ya;
    const suyas = ids.map((id, i) => deCadaBase[i].find((x) => x.lodging === id)!);
    const partes = partesDeUnaFila(
      suyas.map((x) => ({ base: x.base, total: x.lodging_total })),
      p.porBases,
      p.transportes,
      moneda,
    );
    const noches = suyas.reduce((s, x) => s + x.nights, 0);
    const notasDeLasBases = suyas.map((x) => x.score);
    const score = notasDeLasBases.every((n) => typeof n === "number")
      ? Math.round((suyas.reduce((s, x) => s + (x.score as number) * x.nights, 0) / noches) * 10) / 10
      : SIN_SABER;
    const minutos = suyas.map((x) => x.minutes_to_sights);
    const cancelables = suyas.map((x) => x.cancellable);
    const fila: FilaDelCruce = {
      id: `r${rows.length + 1}`,
      lodging: suyas[0].lodging,
      lodging_label: suyas.map((x) => x.lodging_label).join(" + "),
      zone: suyas[0].zone,
      transport: llegar,
      check_in: p.viaje.dates.check_in,
      check_out: p.viaje.dates.check_out,
      adults: grupo.adults,
      children: grupo.children.length,
      rooms: grupo.rooms,
      lodging_total: dinero(partes.dormir.reduce((s, d) => s + d.total, 0)),
      transport_total: partes.llegar === null || partes.volver === null ? null : dinero(partes.llegar + partes.volver),
      total: totalDeLasPartes(partes),
      currency: moneda,
      score,
      unconfirmed: suyas.flatMap((x) => x.unconfirmed.map((u) => `${x.base}:${u}`)),
      minutes_to_sights: minutos.every((m) => typeof m === "number") ? Math.max(...(minutos as number[])) : SIN_SABER,
      cancellable: cancelables.every((c) => c === true)
        ? true
        : cancelables.some((c) => c === false)
          ? false
          : SIN_SABER,
      marks: [],
      discarded: "",
      bases: suyas.map(({ unconfirmed: _u, discarded: _d, aPie: _a, ...x }) => x),
      parts: {
        lodging: partes.dormir,
        getting_there: partes.llegar ?? SIN_SABER,
        getting_back: partes.volver ?? SIN_SABER,
        transfers: partes.traslados ?? SIN_SABER,
        transfers_not_added: partes.trasladosSinSumar ?? [],
      },
    };
    rows.push(fila);
    claves.set(clave, fila);
    return fila;
  };

  let barata: FilaDelCruce | null = null;
  let mejor: FilaDelCruce | null = null;
  const cambiadas: { fila: FilaDelCruce; base: number; ganaNota: number; cuestaMas: number }[] = [];
  if (valen) {
    barata = filaCon(baratos as string[]);
    mejor = filaCon(mejores as string[]);
    barata.marks.push("cheapest");
    mejor.marks.push("best_value");
    const deMejor = mejores as string[];
    deCadaBase.forEach((xs, i) => {
      const actual = xs.find((x) => x.lodging === deMejor[i])!;
      for (const x of xs) {
        if (x.lodging === deMejor[i] || x.discarded !== "") continue;
        if (!(typeof x.score === "number" && x.score >= NOTA_MINIMA)) continue;
        const ids = deMejor.map((id, k) => (k === i ? x.lodging : id));
        const fila = filaCon(ids);
        const ganaNota = typeof actual.score === "number" ? dinero(x.score - actual.score) : 0;
        cambiadas.push({ fila, base: i, ganaNota, cuestaMas: dinero(x.lodging_total - actual.lodging_total) });
      }
    });
  } else {
    const sin = p.bases.filter((_, i) => baratos[i] === null).map((b) => b.base.nombre);
    notas.push(
      `bases: in ${sin.join(", ")} no lodging passes the minimum score, so there is no way with one lodging per base`,
    );
  }

  // La distinta: la que más nota gana en su base por cada unidad de más, entre las que suben la nota.
  const porLoQueGana = (c: (typeof cambiadas)[number]): number =>
    c.cuestaMas <= 0 ? Infinity : c.ganaNota / c.cuestaMas;
  const distinta = cambiadas
    .filter((c) => c.ganaNota > 0 && c.fila !== barata && c.fila !== mejor)
    .sort(
      (a, b) =>
        porLoQueGana(b) - porLoQueGana(a) ||
        b.ganaNota - a.ganaNota ||
        a.base - b.base ||
        a.fila.id.localeCompare(b.fila.id),
    )[0];
  if (distinta !== undefined) distinta.fila.marks.push("one_base_changed");

  // Las palancas, sobre la mejor por lo que cuesta.
  const levers: FilaDePalanca[] = [];
  const palanca = (l: Omit<FilaDePalanca, "id">): void => void levers.push({ id: `l${levers.length + 1}`, ...l });
  const resta = (a: number | string, b: number | string): number | string =>
    typeof a === "number" && typeof b === "number" ? Math.round((a - b) * 10) / 10 : SIN_SABER;
  if (mejor !== null) {
    const partida = mejor;
    const cambioDe = (r: FilaDelCruce): Record<string, string | number> => {
      const c = cambiadas.find((x) => x.fila === r);
      if (c === undefined) return { row: r.id, lodging_label: r.lodging_label };
      const x = r.bases![c.base];
      return { row: r.id, base: x.base, lodging: x.lodging, lodging_label: x.lodging_label };
    };
    for (const r of rows.filter((x) => x !== partida))
      palanca({
        lever: "other_lodging",
        base_row: partida.id,
        change: cambioDe(r),
        status: "priced",
        total: r.total,
        saves: dinero(partida.total - r.total),
        minutes_change: resta(r.minutes_to_sights, partida.minutes_to_sights),
        score: r.score,
        note: "",
      });
    // Otra zona: en cada base, la más barata de cada zona que no es la de la mejor por lo que cuesta.
    const porZona = new Map<string, (typeof cambiadas)[number]>();
    for (const c of cambiadas) {
      const x = c.fila.bases![c.base];
      if (x.zone === null || x.zone === partida.bases![c.base].zone) continue;
      const clave = `${x.base}|${x.zone}`;
      const ya = porZona.get(clave);
      if (ya === undefined || c.fila.total < ya.fila.total) porZona.set(clave, c);
    }
    for (const c of [...porZona.values()].sort((a, b) => a.base - b.base || a.fila.id.localeCompare(b.fila.id))) {
      const x = c.fila.bases![c.base];
      palanca({
        lever: "other_zone",
        base_row: partida.id,
        change: { row: c.fila.id, base: x.base, zone: x.zone!, lodging: x.lodging, lodging_label: x.lodging_label },
        status: "priced",
        total: c.fila.total,
        saves: dinero(partida.total - c.fila.total),
        minutes_change: resta(c.fila.minutes_to_sights, partida.minutes_to_sights),
        score: c.fila.score,
        note: "",
      });
    }
    // Entrar por un sitio y salir por otro, y cambiar el orden de la ruta: los billetes que contó llegar y volver.
    for (const x of p.palancas) {
      const id = `l${levers.length + 1}`;
      levers.push(filaDePalanca(x, id, { id: partida.id, total: partida.total, score: partida.score }));
    }
  }

  const aPie = deCadaBase.flat().every((x) => x.aPie);
  if (!aPie)
    notas.push(
      "getting around: this trip is not walked from where one sleeps in every base; minutes_to_sights are by car or " +
        "public transport, an estimate from the distance and not a route",
    );
  return {
    currency: moneda,
    on_foot: aPie,
    minimum_score: NOTA_MINIMA,
    round: p.ronda,
    rows,
    levers,
    notes: notas,
    by_bases: {
      bases: p.porBases.bases.map((b) => ({
        id: b.id,
        name: b.nombre,
        nights: b.noches,
        check_in: b.entrada,
        check_out: b.salida,
      })),
      transfers,
      getting_there: billete(llegar),
      getting_back: billete(volver),
      lodgings: deCadaBase.flat().map((x) => ({
        lodging: x.lodging,
        base: x.base,
        lodging_label: x.lodging_label,
        lodging_total: x.lodging_total,
        score: x.score,
        discarded: x.discarded,
      })),
    },
  };
}

/**
 * De cada alojamiento de una tabla, su nota y su descarte: en un viaje de una base, de sus filas; en uno de varias, de
 * la lista de sus bases, que lleva también los descartados. Para cruzar el viaje montado con la tabla del cruce.
 */
export function alojamientosDeLaTabla(t: Tabla): { lodging: string; score: number | string; discarded: string }[] {
  if (t.by_bases !== undefined) return t.by_bases.lodgings;
  return t.rows.map((r) => ({ lodging: r.lodging, score: r.score, discarded: r.discarded }));
}
