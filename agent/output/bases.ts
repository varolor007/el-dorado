// La forma del viaje con bases (15.1): las bases del viaje, cada una con sus fechas, sus zonas y sus días; los
// traslados de una a otra; llegar a la primera y volver desde la última; y, en cada manera, un alojamiento por base y
// su total partido. Es parte del contrato entre la casa y la web, como `viaje.ts`, que lo vuelve a exportar. Aquí va
// la forma, las cuentas de fechas que la sostienen (funciones puras) y lo que el código comprueba de ella.
//
// Un viaje de una base es el caso de una sola base de esta misma forma. Un viaje guardado antes de que hubiera bases,
// o uno de una base, no lleva `porBases`: se lee como de una sola base con `porBasesDe` y `maneraPorBasesDe`, que son
// el único sitio donde se leen las dos formas. Lo que necesite las bases de un viaje las pide ahí, y no a `porBases`.
//
// La receta, para los puntos que rellenan esta forma (cada uno en su sesión, y a la vez sin pisarse):
//
// - 15.2, los traslados: rellena `modos` de cada traslado (lo que tarda, lo que cuesta para el grupo y su fuente, o
//   «no se sabe» con los tres en null), midiéndolos en código, en un paso nuevo de `agent/scripts/` y su llamada en
//   la investigación; y la puerta 3 (`agent/gates/puerta_ruta.ts`), con los traslados de verdad en su material. Su
//   número de medio día va en `agent/data/bases.ts`.
// - 15.3, llegar y volver: rellena `llegar.transportes` y `volver.transportes` con dos vuelos de ida (en
//   `transportes`, con `vuelve: null`) y sus palancas (`agent/tools/palancas.ts`, `agent/scripts/transporte.ts`).
// - 15.4, dónde dormir por base: una búsqueda por base, con las fechas y las zonas de esa base
//   (`fechasDeLasBases`, `BaseDelViaje.zonas`), en `agent/launcher/alojamiento.ts` y la búsqueda; el tope de miradas,
//   `MIRADOS_POR_BASE` y `MIRADOS_EN_EL_VIAJE`, en `agent/data/bases.ts`. Cada alojamiento va a `alojamientos` del
//   viaje, como hoy, y en qué base está lo dice la manera.
// - 15.5, qué ver y los días por base: los sitios alrededor de cada base y el reparto por base, con los días que da
//   `diasDeLasBases` y el día del traslado (`esDiaDeTraslado`), en `agent/scripts/ritmo.ts`, `dias.ts` y la
//   investigación. Los días siguen en `dias` del viaje; a qué base es cada uno lo dice `baseDelDia`.
// - 15.6, las tres maneras: arma `porBases` de cada manera (un alojamiento por base, el billete de volver, el modo de
//   cada traslado y sus partes) en `agent/scripts/tabla.ts` y `monta_viaje.ts`, con `partesDeLaManera` y
//   `totalDeLasPartes`; y escribe `porBases` en el viaje con `basesDeLaRuta` (`agent/scripts/bases.ts`).
// - 15.7, lo demás por base: las capas, el presupuesto, cerrar y la guía leen las bases con `porBasesDe` y
//   `maneraPorBasesDe`, en sus archivos de siempre. Y `deLaCasa` (opcional): de qué base es cada parada y cada
//   alojamiento, y lo que tarda cada traslado, para que la web reparta los días como la casa
//   (`repartirElViaje`, en `agent/scripts/ritmo_por_base.ts`) y cambie el alojamiento de la base que le toca.
// - 15.8, la web: pinta con `porBasesDe` (desde `web/src/lib/bases.ts`), sin leer `porBases` a mano.
//
// La parada de la investigación ante un viaje de varias bases ya no está (15.6): un viaje así sigue por sus pasos, en
// `agent/launcher/varias_bases.ts`, hasta el viaje montado.

import { MODOS_DE_TRASLADO, type ModoDeTraslado } from "../data/bases.ts";
import { esNombre } from "../gates/textos.ts";
import { enLineaRecta } from "../tools/distancias.ts";
import { enlaceQueVale } from "../tools/enlaces.ts";
import type { Manera, Origen, Pega, Punto, Viaje } from "./viaje.ts";

/**
 * Una base del viaje: donde se duerme unas noches. Sus fechas salen de las noches y del orden (las cuenta
 * `fechasDeLasBases`); sus días, de sus fechas (`diasDeLasBases`): el del traslado es de la base a la que se llega.
 */
export type BaseDelViaje = {
  /** El de la ruta. */
  id: string;
  /** Su nombre, el que dio la ruta y pasó la puerta 3: corto, en una línea y sin direcciones. */
  nombre: string;
  /** En medio de sus zonas: para el mapa y para la línea de cada traslado. */
  punto: Punto;
  noches: number;
  /** El día que se llega a dormir, y el día que se va. */
  entrada: string;
  salida: string;
  /** Las zonas donde se busca alojamiento en ella: ids de `zonasDeLaRuta` del viaje. */
  zonas: string[];
  /** Los días del viaje que son suyos, en orden. */
  dias: string[];
};

/**
 * Lo que se sabe de un modo de ir de una base a otra: lo que tarda, lo que cuesta para todo el grupo y de dónde sale.
 * «No se sabe» son los tres en null; si se sabe algo, dice de dónde sale.
 */
export type ModoMedido = {
  modo: ModoDeTraslado;
  minutos: number | null;
  /** Un precio de verdad, para todo el grupo. Solo esto suma en un total. */
  coste: { importe: number; moneda: string } | null;
  origen: Origen | null;
  /**
   * En avión sin precio guardado el día del cambio: la media de los días de alrededor, para todo el grupo. Es una
   * cuenta y no un precio: no suma en ningún total (el traslado sale entre los no sumados) y se dice como cuenta.
   */
  media?: { importe: number; moneda: string } | null;
};

/** Un traslado: de una base a la siguiente, el día del cambio, con lo que se sabe de cada modo. */
export type Traslado = {
  id: string;
  de: string;
  a: string;
  /** El día del cambio: la salida de una y la entrada de la otra. */
  fecha: string;
  /** Vacío mientras no se mide (15.2). */
  modos: ModoMedido[];
};

/** Llegar a la primera base, o volver desde la última: qué base, qué día y los billetes que sirven. */
export type Extremo = {
  base: string;
  fecha: string;
  /**
   * Ids de `transportes` del viaje: de solo ida, o uno de ida y vuelta que está en llegar y en volver (un viaje de
   * una base). Vacío mientras no se buscan (15.3).
   */
  transportes: string[];
};

/**
 * Lo que sabe la casa de cada base al montar el viaje (15.7), para que la web y el cierre repartan y sumen igual que
 * ella: de qué base es cada parada (la de los sitios por base, que no siempre es la de centro más cercano), de qué
 * base es cada alojamiento (el de la búsqueda de esa base) y lo que tarda cada traslado con lo que se le quitó a su
 * día (null, medio día). Lo que cabe en el día del traslado sale de esos minutos con el ritmo que elijas.
 */
export type DeLaCasa = {
  paradas: Record<string, string>;
  alojamientos: Record<string, string>;
  minutos: Record<string, number | null>;
};

/** Lo de varias bases de un viaje: las bases en su orden, los traslados entre ellas, y llegar y volver. */
export type PorBases = {
  bases: BaseDelViaje[];
  traslados: Traslado[];
  llegar: Extremo;
  volver: Extremo;
  /** Opcional: un viaje montado antes del 15.7 no lo lleva, y la web reparte entonces con lo que dicen sus días. */
  deLaCasa?: DeLaCasa;
};

/**
 * El total de una manera, por partes: dormir en cada base, llegar, volver y los traslados. Lo que no se sabe va en
 * null y no suma: el total es la suma de lo que se sabe, y la web dice lo que falta. Si llegar y volver van en el
 * mismo billete de ida y vuelta (un viaje de una base), su precio va entero en `llegar` y `volver` es 0. Los traslados
 * siguen la regla de `cuentaDeLosTraslados`: lo que se sabe suma, y los que no, van en `trasladosSinSumar`.
 */
export type PartesDelTotal = {
  dormir: { base: string; total: number }[];
  llegar: number | null;
  volver: number | null;
  /** Lo que suman los traslados que se saben; null si hay traslados y no se sabe ninguno. */
  traslados: number | null;
  /**
   * Los ids de los traslados que no suman, en su orden. Un viaje montado antes de esta regla no lo lleva: se lee como
   * ninguno, y sus partes no pasan la comprobación si algún traslado faltaba.
   */
  trasladosSinSumar?: string[];
};

/** Lo de varias bases de una manera: su alojamiento en cada base, el billete de volver y cómo va en cada traslado. */
export type ManeraPorBases = {
  /** Uno por base, en el orden de las bases. El de la primera es también `alojamiento` de la manera. */
  alojamientos: { base: string; alojamiento: string }[];
  /** El billete de llegar es `transporte` de la manera; este, el de volver. */
  vuelta: string | null;
  /** Uno por traslado, en su orden: el modo que cuenta en el total, o null si no hay ninguno que se sepa. */
  traslados: { traslado: string; modo: ModoDeTraslado | null }[];
  partes: PartesDelTotal;
};

/** El id de la base de un viaje que no dice sus bases: el de una sola base. */
export const BASE_UNICA = "b1";

const DIA = 86_400_000;
const esFecha = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const enElMapa = (p: Punto | undefined): boolean =>
  p !== undefined &&
  Number.isFinite(p.lat) &&
  Number.isFinite(p.lon) &&
  Math.abs(p.lat) <= 90 &&
  Math.abs(p.lon) <= 180;
const dinero = (n: number): number => Math.round(n * 100) / 100;

/** La fecha de tantos días después (o antes, si es negativo). */
export function masDias(fecha: string, dias: number): string {
  return new Date(Date.parse(fecha + "T00:00:00Z") + dias * DIA).toISOString().slice(0, 10);
}

/** Las noches de una fecha a otra. */
export function nochesEntre(entrada: string, salida: string): number {
  return Math.round((Date.parse(salida + "T00:00:00Z") - Date.parse(entrada + "T00:00:00Z")) / DIA);
}

/** Las fechas de cada base, de sus noches y su orden: cada una entra el día que sale la anterior, sin huecos. */
export function fechasDeLasBases(entrada: string, noches: number[]): { entrada: string; salida: string }[] {
  let dia = entrada;
  return noches.map((n) => {
    const fechas = { entrada: dia, salida: masDias(dia, n) };
    dia = fechas.salida;
    return fechas;
  });
}

/**
 * Los días de cada base: los de sus noches y, en la última, también el de volver. El día del traslado es de la base
 * a la que se llega. Cada día del viaje cae en una sola base, y entre todas suman las noches del viaje más uno.
 */
export function diasDeLasBases(entrada: string, noches: number[]): string[][] {
  return fechasDeLasBases(entrada, noches).map((f, i) => {
    const ultima = i === noches.length - 1;
    const cuantos = nochesEntre(f.entrada, f.salida) + (ultima ? 1 : 0);
    return Array.from({ length: Math.max(0, cuantos) }, (_, k) => masDias(f.entrada, k));
  });
}

/** A qué base es un día del viaje, por su id; null si no es de ninguna. */
export function baseDelDia(bases: Pick<BaseDelViaje, "id" | "dias">[], fecha: string): string | null {
  return bases.find((b) => b.dias.includes(fecha))?.id ?? null;
}

/** Si ese día se cambia de base: el primero de cada base menos la primera. Ese día lleva medio día menos. */
export function esDiaDeTraslado(bases: Pick<BaseDelViaje, "dias">[], fecha: string): boolean {
  return bases.some((b, i) => i > 0 && b.dias[0] === fecha);
}

/** Las parejas de bases seguidas, en su orden: de cada una a la siguiente. Una base sola no tiene ninguna. */
export function basesSeguidas<T>(bases: T[]): [T, T][] {
  return bases.slice(1).map((b, i) => [bases[i], b]);
}

/** El id de un traslado, de sus dos bases. */
export const idDelTraslado = (de: string, a: string): string => `${de}>${a}`;

/** Un traslado sin medir: de una base a la siguiente, el día del cambio, sin ningún modo todavía. */
export function trasladoSinMedir(de: BaseDelViaje, a: BaseDelViaje): Traslado {
  return { id: idDelTraslado(de.id, a.id), de: de.id, a: a.id, fecha: de.salida, modos: [] };
}

/** La suma de lo que se sabe de las partes de una manera. */
export function totalDeLasPartes(p: PartesDelTotal): number {
  const dormir = p.dormir.reduce((s, d) => s + d.total, 0);
  return dinero(dormir + (p.llegar ?? 0) + (p.volver ?? 0) + (p.traslados ?? 0));
}

/** Lo que suman los traslados de una manera, con lo de cada uno: su modo elegido y lo que suma, o null si no suma. */
export type CuentaDeLosTraslados = {
  /** Lo que suman los que se saben; null si hay traslados y no se sabe ninguno; 0 si no hay traslados. */
  total: number | null;
  /** Los ids de los que no suman, en su orden. */
  sinSumar: string[];
  cada: { traslado: Traslado; modo: ModoMedido | null; suma: number | null }[];
};

/**
 * Lo que cuestan los traslados de una manera, con una sola regla para todos (la manera, la tabla, el presupuesto, el
 * cierre y la web): el coste del modo elegido en cada uno suma si se sabe y va en la moneda de la manera; uno sin
 * modo, sin coste o en otra moneda no suma, y se dice cuál. El total es lo que se sabe; si no se sabe ninguno, null.
 */
export function cuentaDeLosTraslados(
  traslados: Traslado[],
  elegidos: ManeraPorBases["traslados"],
  moneda: string,
): CuentaDeLosTraslados {
  const cada = traslados.map((traslado) => {
    const elegido = elegidos.find((e) => e.traslado === traslado.id)?.modo ?? null;
    const modo = elegido === null ? null : (traslado.modos.find((m) => m.modo === elegido) ?? null);
    const suma = modo?.coste != null && modo.coste.moneda === moneda ? modo.coste.importe : null;
    return { traslado, modo, suma };
  });
  const sabidos = cada.filter((x) => x.suma !== null);
  return {
    total: cada.length > 0 && sabidos.length === 0 ? null : dinero(sabidos.reduce((s, x) => s + x.suma!, 0)),
    sinSumar: cada.filter((x) => x.suma === null).map((x) => x.traslado.id),
    cada,
  };
}

/** La cuenta de los traslados de una manera de un viaje, lea la forma que lea (`cuentaDeLosTraslados`). */
export function cuentaDeLosTrasladosDe(v: Viaje, m: Manera): CuentaDeLosTraslados {
  return cuentaDeLosTraslados(porBasesDe(v).traslados, maneraPorBasesDe(v, m).traslados, m.moneda);
}

/**
 * Lo de varias bases de un viaje, lea la forma que lea: el suyo, si lo lleva; si no, el de una sola base, con las
 * fechas, las zonas y los billetes del viaje. Es el único sitio donde se leen las dos formas.
 */
export function porBasesDe(v: Viaje): PorBases {
  if (v.porBases !== undefined) return v.porBases;
  const noches = nochesEntre(v.entrada, v.salida);
  const base: BaseDelViaje = {
    id: BASE_UNICA,
    nombre: v.destino.nombre,
    punto: v.destino.punto,
    noches,
    entrada: v.entrada,
    salida: v.salida,
    zonas: (v.zonasDeLaRuta ?? []).map((z) => z.id),
    dias: diasDeLasBases(v.entrada, [noches])[0],
  };
  const billetes = v.transportes.map((t) => t.id);
  return {
    bases: [base],
    traslados: [],
    llegar: { base: BASE_UNICA, fecha: v.entrada, transportes: billetes },
    volver: { base: BASE_UNICA, fecha: v.salida, transportes: billetes },
  };
}

/**
 * Lo de varias bases de una manera, lea la forma que lea. En un viaje de una base: su alojamiento, el mismo billete
 * de ida y vuelta, y su total partido en dormir y llegar (que lleva la vuelta).
 */
export function maneraPorBasesDe(v: Viaje, m: Manera): ManeraPorBases {
  if (m.porBases !== undefined) return m.porBases;
  const billete = v.transportes.find((t) => t.id === m.transporte) ?? null;
  const llegar = billete === null ? null : billete.precio.total;
  return {
    alojamientos: [{ base: BASE_UNICA, alojamiento: m.alojamiento }],
    vuelta: m.transporte,
    traslados: [],
    partes: {
      dormir: [{ base: BASE_UNICA, total: dinero(m.total - (llegar ?? 0)) }],
      llegar,
      volver: billete === null ? null : 0,
      traslados: 0,
      trasladosSinSumar: [],
    },
  };
}

/**
 * Las partes que tiene que llevar una manera de un viaje con bases, contadas por el código: dormir en cada base con el
 * precio de su alojamiento, llegar y volver con el de su billete, y los traslados con el modo elegido en cada uno.
 */
export function partesDeLaManera(v: Viaje, m: Manera, pb: ManeraPorBases): PartesDelTotal {
  const { traslados } = porBasesDe(v);
  const precio = (id: string | null): number | null =>
    id === null ? null : (v.transportes.find((t) => t.id === id)?.precio.total ?? null);
  const cuenta = cuentaDeLosTraslados(traslados, pb.traslados, m.moneda);
  return {
    dormir: pb.alojamientos.map((x) => ({
      base: x.base,
      total: v.alojamientos.find((a) => a.id === x.alojamiento)?.precio.total ?? 0,
    })),
    llegar: precio(m.transporte),
    // Un billete de ida y vuelta lleva las dos cosas: su precio va entero en llegar.
    volver: pb.vuelta !== null && pb.vuelta === m.transporte && precio(pb.vuelta) !== null ? 0 : precio(pb.vuelta),
    traslados: cuenta.total,
    trasladosSinSumar: cuenta.sinSumar,
  };
}

/**
 * La base de un alojamiento del viaje: la de su búsqueda, como la dice la casa (`deLaCasa`); en un viaje de antes, la
 * que le da alguna manera, y si no está en ninguna, la de centro más cercano. Null si no es del viaje.
 */
export function baseDeUnAlojamiento(v: Viaje, id: string): string | null {
  const { bases, deLaCasa } = porBasesDe(v);
  const a = v.alojamientos.find((x) => x.id === id);
  if (a === undefined) return null;
  const dicha = deLaCasa?.alojamientos[id];
  if (dicha !== undefined && bases.some((b) => b.id === dicha)) return dicha;
  for (const m of v.maneras) {
    const suya = maneraPorBasesDe(v, m).alojamientos.find((x) => x.alojamiento === id)?.base;
    if (suya !== undefined && bases.some((b) => b.id === suya)) return suya;
  }
  return bases.reduce((mejor, b) => (enLineaRecta(b.punto, a.punto) < enLineaRecta(mejor.punto, a.punto) ? b : mejor))
    .id;
}

/**
 * Una manera de varias bases con otras piezas (15.7): su alojamiento en cada base, su billete de llegar y el de volver
 * como se le den, y sus partes y su total contados otra vez por el código (`partesDeLaManera`). El alojamiento de la
 * manera es el de la primera base, como siempre.
 */
export function conOtrasPiezas(
  v: Viaje,
  m: Manera,
  piezas: { alojamientos?: ManeraPorBases["alojamientos"]; llegar?: string | null; vuelta?: string | null },
): Manera {
  const antes = maneraPorBasesDe(v, m);
  const alojamientos = piezas.alojamientos ?? antes.alojamientos;
  const pb: ManeraPorBases = {
    ...antes,
    alojamientos,
    vuelta: piezas.vuelta === undefined ? antes.vuelta : piezas.vuelta,
  };
  const n: Manera = {
    ...m,
    alojamiento: alojamientos[0]?.alojamiento ?? m.alojamiento,
    transporte: piezas.llegar === undefined ? m.transporte : piezas.llegar,
  };
  pb.partes = partesDeLaManera(v, n, pb);
  return { ...n, total: totalDeLasPartes(pb.partes), porBases: pb };
}

/**
 * Lo que el código comprueba de un viaje con bases: las fechas sin huecos ni solapes y que sumen las del viaje, cada
 * día con su base, un traslado entre cada dos bases seguidas, llegar a la primera y volver desde la última con
 * sus billetes, y en cada manera un alojamiento por base y unos totales que suman. No mira si es buena.
 */
export function pegasDeLasBases(v: Viaje): Pega[] {
  const pegas: Pega[] = [];
  const pega = (donde: string, que: string): void => void pegas.push({ donde, que });
  const pb = v.porBases;
  if (pb === undefined) {
    for (const m of v.maneras)
      if (m.porBases !== undefined) pega(`maneras.${m.id}`, "la manera va por bases y el viaje no");
    return pegas;
  }
  if (!Array.isArray(pb.bases) || !Array.isArray(pb.traslados) || typeof pb.llegar !== "object")
    return [{ donde: "porBases", que: "no lleva sus bases, sus traslados, y llegar y volver" }];
  const { bases, traslados } = pb;
  if (bases.length === 0) return [{ donde: "porBases.bases", que: "no hay ninguna base" }];

  // 1. Las bases: cada una una vez, con su nombre, en el mapa, con sus noches y sus zonas del viaje.
  const ids = bases.map((b) => b.id);
  const deLaRuta = new Set((v.zonasDeLaRuta ?? []).map((z) => z.id));
  const zonasVistas = new Set<string>();
  bases.forEach((b, i) => {
    const donde = `porBases.bases[${i}]`;
    if (typeof b.id !== "string" || b.id.trim() === "") pega(donde, "no dice qué base es");
    if (ids.indexOf(b.id) !== i) pega(donde, `la base ${b.id} sale dos veces`);
    if (!esNombre(b.nombre)) pega(donde, "su nombre no es un nombre corto, de una línea y sin direcciones");
    if (!enElMapa(b.punto)) pega(donde, "no está en el mapa");
    if (!(Number.isInteger(b.noches) && b.noches >= 1)) pega(donde, "sus noches no son un número entero de noches");
    if (!Array.isArray(b.zonas) || b.zonas.length === 0) pega(donde, "no tiene ninguna zona donde dormir");
    else
      for (const z of b.zonas) {
        if (!deLaRuta.has(z)) pega(donde, `su zona ${z} no es de las zonas de la ruta`);
        if (zonasVistas.has(z)) pega(donde, `la zona ${z} es de dos bases`);
        zonasVistas.add(z);
      }
  });

  // 2. Las fechas y los días: las que salen de las noches y del orden, sin huecos, y que suman las del viaje.
  const noches = bases.map((b) => b.noches);
  const suma = noches.reduce((s, n) => s + (Number.isInteger(n) ? n : 0), 0);
  if (esFecha(v.entrada) && esFecha(v.salida) && suma !== nochesEntre(v.entrada, v.salida))
    pega("porBases.bases", `sus noches suman ${suma} y el viaje tiene ${nochesEntre(v.entrada, v.salida)}`);
  if (esFecha(v.entrada) && noches.every((n) => Number.isInteger(n) && n >= 1)) {
    const fechas = fechasDeLasBases(v.entrada, noches);
    const dias = diasDeLasBases(v.entrada, noches);
    bases.forEach((b, i) => {
      const donde = `porBases.bases[${i}]`;
      if (b.entrada !== fechas[i].entrada || b.salida !== fechas[i].salida)
        pega(donde, "sus fechas no son las de sus noches en su orden: hay un hueco o se pisan");
      const suyos = Array.isArray(b.dias) ? b.dias : [];
      if (suyos.length !== dias[i].length || suyos.some((d, k) => d !== dias[i][k]))
        pega(donde, "sus días no son los de sus fechas, con el del traslado en la base a la que se llega");
    });
  }
  for (const [i, d] of v.dias.entries())
    if (baseDelDia(bases, d.fecha) === null) pega(`dias[${i}]`, "el día no es de ninguna base");

  // 3. Los traslados: uno entre cada dos bases seguidas, el día del cambio, con lo que se sabe de cada modo.
  const pares = basesSeguidas(bases);
  if (traslados.length !== pares.length)
    pega("porBases.traslados", `hay ${traslados.length} traslados y ${pares.length} cambios de base`);
  pares.forEach(([de, a], i) => {
    const t = traslados[i];
    const donde = `porBases.traslados[${i}]`;
    if (t === undefined) return;
    if (t.de !== de.id || t.a !== a.id) return pega(donde, "no va de una base a la siguiente");
    if (t.id !== idDelTraslado(de.id, a.id)) pega(donde, "su id no es el de sus dos bases");
    if (t.fecha !== de.salida) pega(donde, "no es el día del cambio");
    if (!Array.isArray(t.modos)) return pega(donde, "sus modos no son una lista");
    const vistos = new Set<string>();
    t.modos.forEach((m, j) => {
      const aqui = `${donde}.modos[${j}]`;
      if (!(MODOS_DE_TRASLADO as readonly string[]).includes(m.modo)) pega(aqui, "el modo no es de su lista");
      if (vistos.has(m.modo)) pega(aqui, "el modo sale dos veces");
      vistos.add(m.modo);
      if (m.minutos !== null && !(Number.isFinite(m.minutos) && m.minutos > 0))
        pega(aqui, "lo que tarda no es un número");
      if (m.coste !== null && !(m.coste.importe >= 0 && /^[A-Z]{3}$/.test(m.coste.moneda)))
        pega(aqui, "lo que cuesta no es un importe con su moneda");
      if (m.media != null && !(m.media.importe >= 0 && /^[A-Z]{3}$/.test(m.media.moneda)))
        pega(aqui, "su media no es un importe con su moneda");
      if (m.media != null && m.coste !== null) pega(aqui, "lleva un precio y una media: la media es sin precio");
      const sabe = m.minutos !== null || m.coste !== null || m.media != null;
      const o = m.origen;
      if (sabe && o === null) pega(aqui, "dice lo que tarda o lo que cuesta, y no de dónde sale");
      if (!sabe && o !== null) pega(aqui, "dice de dónde sale, y no sabe nada");
      if (
        o !== null &&
        (typeof o.fuente !== "string" ||
          o.fuente.trim() === "" ||
          Number.isNaN(Date.parse(o.visto)) ||
          (o.enlace !== null && !enlaceQueVale(o.enlace)))
      )
        pega(aqui, "su fuente no dice cuál es, cuándo se vio y una dirección https");
    });
  });

  // 4. Llegar a la primera y volver desde la última, con billetes del viaje de solo ida; o con uno de ida y vuelta, que
  // entonces sirve para las dos (como en un viaje de una base).
  const billetes = new Map(v.transportes.map((t) => [t.id, t]));
  for (const [nombre, e, base, dia] of [
    ["llegar", pb.llegar, bases[0], bases[0].entrada],
    ["volver", pb.volver, bases[bases.length - 1], bases[bases.length - 1].salida],
  ] as const) {
    const donde = `porBases.${nombre}`;
    if (e === undefined || e === null || !Array.isArray(e.transportes)) {
      pega(donde, "falta");
      continue;
    }
    if (e.base !== base.id) pega(donde, "no es la base por la que empieza o acaba el viaje");
    if (e.fecha !== dia) pega(donde, "no es el día en que se llega o se vuelve");
    for (const id of e.transportes) {
      const t = billetes.get(id);
      if (t === undefined) pega(donde, `su billete ${id} no existe`);
      else if (t.vuelve !== null && !(pb.llegar.transportes.includes(id) && pb.volver?.transportes?.includes(id)))
        pega(donde, `su billete ${id} es de ida y vuelta, y no sirve para llegar y para volver`);
    }
  }

  // 5. Lo que sabe la casa de cada base (15.7), si lo lleva: cada parada y cada alojamiento, del viaje y de una base;
  // cada parada de los días, en un día de su base; y lo que tarda cada traslado, de uno que hay, o null.
  const dc = pb.deLaCasa;
  if (dc !== undefined) {
    const esBase = (x: unknown): boolean => typeof x === "string" && ids.includes(x);
    const objeto = (x: unknown): x is Record<string, unknown> =>
      typeof x === "object" && x !== null && !Array.isArray(x);
    if (!objeto(dc) || !objeto(dc.paradas) || !objeto(dc.alojamientos) || !objeto(dc.minutos))
      pega("porBases.deLaCasa", "no dice de qué base es cada parada y cada alojamiento, y lo que tarda cada traslado");
    else {
      const paradas = new Set(v.paradas.map((p) => p.id));
      for (const [id, base] of Object.entries(dc.paradas)) {
        if (!paradas.has(id)) pega("porBases.deLaCasa", `la parada ${id} no es del viaje`);
        else if (!esBase(base)) pega("porBases.deLaCasa", `la parada ${id} no es de ninguna base`);
      }
      for (const d of v.dias)
        for (const id of d.paradas)
          if (dc.paradas[id] !== undefined && dc.paradas[id] !== baseDelDia(bases, d.fecha))
            pega("porBases.deLaCasa", `la parada ${id} va un día que no es de su base`);
      const delViaje = new Set(v.alojamientos.map((a) => a.id));
      for (const [id, base] of Object.entries(dc.alojamientos)) {
        if (!delViaje.has(id)) pega("porBases.deLaCasa", `el alojamiento ${id} no es del viaje`);
        else if (!esBase(base)) pega("porBases.deLaCasa", `el alojamiento ${id} no es de ninguna base`);
      }
      const deTraslados = new Set(traslados.map((t) => t.id));
      for (const [id, m] of Object.entries(dc.minutos)) {
        if (!deTraslados.has(id)) pega("porBases.deLaCasa", `el traslado ${id} no es del viaje`);
        if (m !== null && !(typeof m === "number" && Number.isFinite(m) && m >= 0))
          pega("porBases.deLaCasa", `lo que tarda el traslado ${id} no es un número de minutos`);
      }
    }
  }

  // 6. Las maneras: todas con sus bases, un alojamiento por base, sus billetes y sus traslados, y un total que suma.
  const alojamientos = new Set(v.alojamientos.map((a) => a.id));
  for (const m of v.maneras) {
    const donde = `maneras.${m.id}`;
    const x = m.porBases;
    if (x === undefined) {
      pega(donde, "el viaje va por bases y la manera no");
      continue;
    }
    if (x.alojamientos.length !== bases.length || x.alojamientos.some((y, i) => y.base !== bases[i].id))
      pega(donde, "no lleva un alojamiento por base, en su orden");
    for (const y of x.alojamientos) {
      if (!alojamientos.has(y.alojamiento)) pega(donde, `su alojamiento ${y.alojamiento} no existe`);
      const suya = dc?.alojamientos?.[y.alojamiento];
      if (suya !== undefined && suya !== y.base) pega(donde, `su alojamiento ${y.alojamiento} es de otra base`);
    }
    if (x.alojamientos[0]?.alojamiento !== m.alojamiento) pega(donde, "su alojamiento no es el de la primera base");
    if (m.transporte !== null && !pb.llegar.transportes.includes(m.transporte))
      pega(donde, "su billete de llegar no es de los de llegar");
    if (x.vuelta !== null && !pb.volver.transportes.includes(x.vuelta))
      pega(donde, "su billete de volver no es de los de volver");
    if (x.traslados.length !== traslados.length || x.traslados.some((y, i) => y.traslado !== traslados[i]?.id))
      pega(donde, "no dice cómo va en cada traslado, en su orden");
    for (const y of x.traslados) {
      const t = traslados.find((z) => z.id === y.traslado);
      if (y.modo !== null && !t?.modos.some((z) => z.modo === y.modo))
        pega(donde, `en el traslado ${y.traslado} va de un modo que no se midió`);
    }
    const debe = partesDeLaManera(v, m, x);
    const p = x.partes;
    const mismas =
      p.dormir.length === debe.dormir.length &&
      p.dormir.every((d, i) => d.base === debe.dormir[i].base && dinero(d.total) === dinero(debe.dormir[i].total)) &&
      p.llegar === debe.llegar &&
      p.volver === debe.volver &&
      p.traslados === debe.traslados &&
      (p.trasladosSinSumar ?? []).join("|") === (debe.trasladosSinSumar ?? []).join("|");
    if (!mismas) pega(donde, "sus partes no son las de sus piezas");
    if (dinero(m.total) !== totalDeLasPartes(p)) pega(donde, "su total no es la suma de sus partes");
  }
  return pegas;
}
