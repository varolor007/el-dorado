// El alojamiento, a ratos (8.2), en código y sin IA: lo que el viajero pide desde la ficha de un alojamiento (otra
// zona, otros mínimos, otro tope de gasto, sus gustos), mirado antes de que llegue a la casa; la manera con el
// alojamiento que eligió en lugar del suyo, con su total; y los gustos con los que se cruza la ficha de cada uno. Sin
// nada de Node: la web lo usa igual.

import { MINIMOS_QUE_SE_PIDEN, ZONA_QUE_SE_PIDE } from "../data/alojamiento.ts";
import { COSAS } from "../data/gustos.ts";
import { INSTALACIONES } from "../data/niveles.ts";
import { baseDeUnAlojamiento, conOtrasPiezas, type Manera, type Punto, type Viaje } from "../output/viaje.ts";
import { enLineaRecta } from "../tools/distancias.ts";
import { PESOS_DE_GUSTO, type Gusto } from "./formas.ts";

export type PesoDeGusto = (typeof PESOS_DE_GUSTO)[number];
/** Un gusto marcado por el viajero en la web, de una cosa del alojamiento: sin palabras, solo su cosa y su peso. */
export type GustoMarcado = { thing: string; weight: PesoDeGusto };

/** Lo que pide el viajero desde la ficha de un alojamiento. Lo que no pide va en null: se queda como estaba. */
export type PedidoDeAlojamiento = {
  /** Otra zona: un centro y un radio en metros. */
  zone: { lat: number; lon: number; radius_m: number } | null;
  /** Otros mínimos: la nota, las opiniones y las estrellas. Se buscan tal cual, sin bajarlos. */
  minimums: { score: number; reviews: number; stars: number } | null;
  /** Otro tope de gasto: lo más que se paga por el alojamiento entero, en la moneda del viaje. */
  max_price: number | null;
  /** Sus gustos de las cosas del alojamiento, si los cambió. */
  tastes: GustoMarcado[] | null;
  /**
   * Con varias bases (15.7): la base de la que es lo que se busca otra vez (la zona, los mínimos y el tope), la única
   * que se busca y se mira otra vez. Sin ella, o en un viaje de una base, lo pedido es del viaje entero.
   */
  base?: string | null;
  /**
   * Con varias bases, en todas a la vez (arreglo del bloque 15): solo otros mínimos o tus gustos, que valen en cada
   * base; una zona o un tope son de una base. Solo lo pide el viajero con sus palabras.
   */
  todas?: true;
  /**
   * Con varias bases: lo pedido en cada base que sigue valiendo, por su id, con lo de `base` dentro. Lo junta la casa
   * con lo de las versiones de antes (`conLoPedidoDeAntes`), y lo lee la búsqueda de cada base.
   */
  porBase?: Record<string, LoPedidoDeUnaBase>;
};

/** Lo que se pide para una base: otra zona, otros mínimos u otro tope, como en un viaje de una base. */
export type LoPedidoDeUnaBase = Pick<PedidoDeAlojamiento, "zone" | "minimums" | "max_price">;

/** Lo que no vale de un pedido, por su campo. */
export class PedidoQueNoVale extends Error {}

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const numero = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Unos gustos marcados, con su forma: cada cosa, de la lista y una vez. Lanza `PedidoQueNoVale` si no. */
export function comprobarGustos(crudo: unknown): GustoMarcado[] {
  if (!Array.isArray(crudo) || crudo.length > Object.keys(COSAS).length) throw new PedidoQueNoVale("tastes");
  const vistas = new Set<string>();
  return crudo.map((g: unknown) => {
    if (!objeto(g) || typeof g.thing !== "string" || !Object.hasOwn(COSAS, g.thing) || vistas.has(g.thing))
      throw new PedidoQueNoVale("tastes");
    if (!PESOS_DE_GUSTO.includes(g.weight as PesoDeGusto)) throw new PedidoQueNoVale("tastes");
    vistas.add(g.thing);
    return { thing: g.thing, weight: g.weight as PesoDeGusto };
  });
}

/**
 * Mira un pedido contra el viaje: la zona, cerca de su destino y con un radio que se puede buscar; los mínimos,
 * dentro de sus topes; el tope de gasto, un importe. Tiene que pedir algo. Lo que no vale lanza `PedidoQueNoVale`
 * con su campo, y no llega a ninguna fuente.
 */
export function comprobarPedido(
  crudo: unknown,
  destino: Punto,
  bases: readonly { id: string; punto: Punto }[] = [],
): PedidoDeAlojamiento {
  if (!objeto(crudo)) throw new PedidoQueNoVale("search");
  const fuera = Object.keys(crudo).filter((k) => !["zone", "minimums", "max_price", "tastes", "base"].includes(k));
  if (fuera.length > 0) throw new PedidoQueNoVale(fuera[0]);
  const p: PedidoDeAlojamiento = { zone: null, minimums: null, max_price: null, tastes: null };
  // Con varias bases (15.7), lo que se busca otra vez es de una base: la que se dice, de las del viaje. Su zona se mide
  // desde esa base, y no desde el centro del destino. En un viaje de una base no se dice ninguna.
  const base = crudo.base == null ? null : bases.length > 1 ? bases.find((b) => b.id === crudo.base) : undefined;
  if (base === undefined) throw new PedidoQueNoVale("base");
  if (base !== null) {
    p.base = base.id;
    destino = base.punto;
  }
  if (crudo.zone != null) {
    const z = crudo.zone;
    const zq = ZONA_QUE_SE_PIDE;
    if (!objeto(z) || !numero(z.lat) || !numero(z.lon) || !numero(z.radius_m)) throw new PedidoQueNoVale("zone");
    if (Math.abs(z.lat) > 90 || Math.abs(z.lon) > 180) throw new PedidoQueNoVale("zone");
    if (z.radius_m < zq.radioMinimo || z.radius_m > zq.radioMaximo) throw new PedidoQueNoVale("zone");
    if (enLineaRecta({ lat: z.lat, lon: z.lon }, destino) > zq.lejosDelDestino) throw new PedidoQueNoVale("zone");
    p.zone = { lat: z.lat, lon: z.lon, radius_m: Math.round(z.radius_m) };
  }
  if (crudo.minimums != null) {
    const m = crudo.minimums;
    const t = MINIMOS_QUE_SE_PIDEN;
    const entre = (v: unknown, [a, b]: readonly [number, number], entero: boolean): v is number =>
      numero(v) && v >= a && v <= b && (!entero || Number.isInteger(v));
    if (
      !objeto(m) ||
      !entre(m.score, t.nota, false) ||
      !entre(m.reviews, t.opiniones, true) ||
      !entre(m.stars, t.estrellas, true)
    )
      throw new PedidoQueNoVale("minimums");
    p.minimums = { score: Math.round(m.score * 10) / 10, reviews: m.reviews, stars: m.stars };
  }
  if (crudo.max_price != null) {
    if (!numero(crudo.max_price) || crudo.max_price <= 0 || crudo.max_price > 10_000_000)
      throw new PedidoQueNoVale("max_price");
    p.max_price = Math.round(crudo.max_price * 100) / 100;
  }
  if (crudo.tastes != null) p.tastes = comprobarGustos(crudo.tastes);
  if (p.zone === null && p.minimums === null && p.max_price === null && p.tastes === null)
    throw new PedidoQueNoVale("search");
  // Con varias bases, buscar otra vez sin decir en qué base no se sabe hacer: se pide la base.
  if (bases.length > 1 && pideBuscar(p) && p.base == null) throw new PedidoQueNoVale("base");
  return p;
}

/**
 * Lo pedido en todas las bases a la vez (arreglo del bloque 15): otros mínimos o tus gustos, que valen en cada base.
 * Una zona o un tope son de una base, y no valen aquí. Lo que no vale lanza `PedidoQueNoVale` con su campo.
 */
export function comprobarPedidoEnTodas(crudo: unknown): PedidoDeAlojamiento {
  if (!objeto(crudo)) throw new PedidoQueNoVale("search");
  for (const campo of ["zone", "max_price"]) if (crudo[campo] != null) throw new PedidoQueNoVale(campo);
  const { base: _base, ...resto } = crudo;
  const p = comprobarPedido(resto, { lat: 0, lon: 0 });
  return { ...p, todas: true };
}

/**
 * Lo pedido desde la ficha en un viaje de varias bases, con lo de antes (15.7): lo que se pide ahora para su base
 * pisa lo que se pidió antes para ella, y lo de las demás bases sigue. Los gustos son del viaje entero: los de ahora,
 * como en un viaje de una base. Sin base (solo tus gustos), lo de cada base sigue tal cual. En todas a la vez (sus
 * `ids`), sus mínimos en cada una, con la zona y el tope que cada una tenía. En un viaje de una base, lo pedido tal
 * cual.
 */
export function conLoPedidoDeAntes(
  ahora: PedidoDeAlojamiento,
  antes: PedidoDeAlojamiento | null,
  variasBases: boolean,
  ids: readonly string[] = [],
): PedidoDeAlojamiento {
  if (!variasBases) return ahora;
  const porBase: Record<string, LoPedidoDeUnaBase> = { ...(antes?.porBase ?? {}) };
  if (ahora.todas === true && ahora.minimums !== null)
    for (const id of ids)
      porBase[id] = {
        zone: porBase[id]?.zone ?? null,
        minimums: ahora.minimums,
        max_price: porBase[id]?.max_price ?? null,
      };
  if (ahora.base != null)
    porBase[ahora.base] = { zone: ahora.zone, minimums: ahora.minimums, max_price: ahora.max_price };
  return { zone: null, minimums: null, max_price: null, tastes: ahora.tastes, base: ahora.base ?? null, porBase };
}

/** Si el pedido pide buscar otra vez (otra zona, otros mínimos u otro tope), y no solo cruzar otros gustos. */
export const pideBuscar = (p: PedidoDeAlojamiento): boolean =>
  p.zone !== null || p.minimums !== null || p.max_price !== null;

/**
 * Los imprescindibles que la búsqueda le pide a la fuente: los de las cosas que la fuente puede declarar (el
 * gimnasio, la piscina), por su campo y en orden. Son los mismos que lee la búsqueda.
 */
export function imprescindiblesDeLaFuente(gustos: { thing: string; weight: string }[]): string[] {
  const campos = gustos
    .filter((g) => g.weight === "must" && Object.hasOwn(COSAS, g.thing) && COSAS[g.thing].campo in INSTALACIONES)
    .map((g) => COSAS[g.thing].campo);
  return [...new Set(campos)].sort();
}

/**
 * Si el pedido pide buscar otra vez: por otra zona, otros mínimos u otro tope, o porque sus gustos cambian lo que
 * la búsqueda le pide a la fuente (un imprescindible que la fuente puede declarar, puesto o quitado). Con eso, los
 * finalistas de antes pueden quedar todos fuera, o faltar los que no lo tienen: la tabla sola no basta.
 */
export function pideBuscarConLosGustos(p: PedidoDeAlojamiento, dePartida: GustoMarcado[]): boolean {
  if (pideBuscar(p)) return true;
  if (p.tastes === null) return false;
  const tocadas = new Set(p.tastes.map((g) => g.thing));
  const despues = [...dePartida.filter((g) => !tocadas.has(g.thing)), ...p.tastes];
  return imprescindiblesDeLaFuente(dePartida).join() !== imprescindiblesDeLaFuente(despues).join();
}

/**
 * Los gustos con que se cruza la ficha de cada alojamiento: los de lo entendido, con los marcados por el viajero
 * encima. Lo que marcó de una cosa manda sobre lo que dijo de ella; lo que no es una cosa del alojamiento (un sitio
 * que ver, un plan) se queda como estaba. Lo marcado lleva su marca, y no unas palabras que el viajero no escribió.
 */
export function gustosConLosTuyos(deLoEntendido: Gusto[], marcados: GustoMarcado[] | null): Gusto[] {
  if (marcados === null) return deLoEntendido;
  const tocadas = new Set(marcados.map((g) => g.thing));
  return [
    ...deLoEntendido.filter((g) => !tocadas.has(g.thing)),
    ...marcados.map((g) => ({ ...g, quote: deLoEntendido.find((x) => x.thing === g.thing)?.quote ?? MARCADO })),
  ];
}

/** La marca de un gusto que el viajero tocó en la web y no escribió. */
export const MARCADO = "(marked on the lodging sheet)";

/**
 * La manera con el alojamiento que elegiste en lugar del suyo: el mismo transporte y su total, con el precio del
 * tuyo en lugar del de ella. Sin elegir otro, la manera tal cual. Lanza si el elegido no es del viaje, está
 * descartado o su precio va en otra moneda (no se pueden sumar).
 */
export function conTuAlojamiento(v: Viaje, m: Manera, id: string | null): Manera {
  if (id === null) return m;
  // Con varias bases (15.7), el tuyo entra en la base que le toca, la de su búsqueda, y no en la primera: cambian su
  // parte de dormir y el total, y las demás bases se quedan como estaban.
  if (m.porBases !== undefined) {
    const tuyo = v.alojamientos.find((a) => a.id === id);
    const base = baseDeUnAlojamiento(v, id);
    if (tuyo === undefined || base === null || tuyo.descartado != null || tuyo.precio.moneda !== m.moneda)
      throw new Error("bad_lodging");
    const { alojamientos } = m.porBases;
    if (!alojamientos.some((x) => x.base === base)) throw new Error("bad_lodging");
    if (alojamientos.some((x) => x.base === base && x.alojamiento === id)) return m;
    return conOtrasPiezas(v, m, {
      alojamientos: alojamientos.map((x) => (x.base === base ? { base, alojamiento: id } : x)),
    });
  }
  if (id === m.alojamiento) return m;
  const suyo = v.alojamientos.find((a) => a.id === m.alojamiento);
  const tuyo = v.alojamientos.find((a) => a.id === id);
  if (suyo === undefined || tuyo === undefined || tuyo.descartado != null) throw new Error("bad_lodging");
  if (tuyo.precio.moneda !== m.moneda || suyo.precio.moneda !== m.moneda) throw new Error("bad_lodging");
  const total = Math.round((m.total - suyo.precio.total + tuyo.precio.total) * 100) / 100;
  return { ...m, alojamiento: tuyo.id, total };
}

/**
 * El centro de lo que se va a ver: la media de las paradas de los días, o el centro del destino si no hay. Es una
 * zona que la web ofrece para buscar otra vez, «cerca de lo que vas a ver».
 */
export function centroDeLoQueVes(v: Viaje): Punto {
  const enLosDias = new Set(v.dias.flatMap((d) => d.paradas));
  const puntos = v.paradas.filter((p) => enLosDias.has(p.id)).map((p) => p.punto);
  if (puntos.length === 0) return v.destino.punto;
  const media = (xs: number[]): number => Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 1e6) / 1e6;
  return { lat: media(puntos.map((p) => p.lat)), lon: media(puntos.map((p) => p.lon)) };
}
