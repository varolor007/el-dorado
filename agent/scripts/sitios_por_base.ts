// Qué ver en un viaje de varias bases (15.5), sin IA: dónde se piden los sitios alrededor de cada base, cómo se juntan
// con los de la caja del destino sin repetir ninguno, de qué base queda más cerca cada uno y cuántos de cada base se
// dan a elegir. Son cuentas puras: lo que sale a los datos abiertos lo hace `agent/launcher/dias_por_base.ts`, con la
// misma manera de traer sitios de siempre, y repartirlos por días, `ritmo_por_base.ts`.

import { ALREDEDOR_COMO_MUCHO, ALREDEDOR_DE_UNA_BASE, SITIOS_PARA_ELEGIR } from "../data/dias.ts";
import type { BaseDelViaje, Encuadre, Punto } from "../output/viaje.ts";
import { enLineaRecta } from "../tools/distancias.ts";
import type { Sitio } from "../tools/sitios.ts";
import { cuantosSitios } from "./dias.ts";
import type { Lugar, ZonaResuelta } from "./formas.ts";
import { lugarDe } from "./ruta.ts";

/** Los metros de un grado de latitud. */
const METROS_POR_GRADO = 111_320;

/** Lo que cuenta de una base para saber qué tiene cerca: su id, su centro y sus zonas. */
export type BaseConZonas = Pick<BaseDelViaje, "id" | "punto" | "zonas">;

/** Un sitio que se le da a elegir al del día a día en un viaje de varias bases: con la base de la que queda cerca. */
export type LugarDeUnaBase = Lugar & { base: string };

const entre = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));

/** Los círculos desde los que se mide lo que una base tiene cerca: su centro y cada una de sus zonas, con su radio. */
function circulosDe(base: BaseConZonas, zonas: readonly ZonaResuelta[]): { centro: Punto; radio: number }[] {
  const suyas = zonas.filter((z) => base.zonas.includes(z.id));
  return [
    { centro: base.punto, radio: 0 },
    ...suyas.map((z) => ({ centro: z.centre, radio: Math.max(0, z.radius_m) })),
  ];
}

/**
 * La caja que se pide alrededor de una base: lo que queda a `radio` metros de su centro o del borde de cualquiera de
 * sus zonas. Nunca pasa de `ALREDEDOR_COMO_MUCHO` del centro de la base, por grandes que sean el radio o las zonas.
 */
export function cajaAlrededor(
  base: BaseConZonas,
  zonas: readonly ZonaResuelta[],
  radio: number = ALREDEDOR_DE_UNA_BASE,
): Encuadre {
  const r = entre(Number.isFinite(radio) ? radio : 0, 0, ALREDEDOR_COMO_MUCHO);
  const lado = (lat: number): number => METROS_POR_GRADO * Math.max(0.01, Math.cos((lat * Math.PI) / 180));
  let { oeste, sur, este, norte } = { oeste: Infinity, sur: Infinity, este: -Infinity, norte: -Infinity };
  for (const c of circulosDe(base, zonas)) {
    const m = Math.min(r + c.radio, ALREDEDOR_COMO_MUCHO);
    sur = Math.min(sur, c.centro.lat - m / METROS_POR_GRADO);
    norte = Math.max(norte, c.centro.lat + m / METROS_POR_GRADO);
    oeste = Math.min(oeste, c.centro.lon - m / lado(c.centro.lat));
    este = Math.max(este, c.centro.lon + m / lado(c.centro.lat));
  }
  // El tope, desde el centro de la base: una zona lejos de él no estira la caja más allá.
  const t = { lat: ALREDEDOR_COMO_MUCHO / METROS_POR_GRADO, lon: ALREDEDOR_COMO_MUCHO / lado(base.punto.lat) };
  const redondo = (n: number): number => Number(n.toFixed(6));
  return {
    oeste: redondo(entre(oeste, Math.max(-180, base.punto.lon - t.lon), base.punto.lon)),
    sur: redondo(entre(sur, Math.max(-90, base.punto.lat - t.lat), base.punto.lat)),
    este: redondo(entre(este, base.punto.lon, Math.min(180, base.punto.lon + t.lon))),
    norte: redondo(entre(norte, base.punto.lat, Math.min(90, base.punto.lat + t.lat))),
  };
}

/**
 * La base de la que queda más cerca un punto, y a cuántos metros del borde de lo suyo: de su centro, o del borde de la
 * zona más cercana. A igualdad, la primera en el orden del viaje.
 */
export function baseMasCercana(
  punto: Punto,
  bases: readonly BaseConZonas[],
  zonas: readonly ZonaResuelta[] = [],
): { base: string; metros: number } {
  if (bases.length === 0) throw new Error("no hay ninguna base de la que quedar cerca");
  let mejor = { base: bases[0].id, metros: Infinity };
  for (const b of bases)
    for (const c of circulosDe(b, zonas)) {
      const metros = Math.max(0, enLineaRecta(c.centro, punto) - c.radio);
      if (metros < mejor.metros) mejor = { base: b.id, metros };
    }
  return mejor;
}

/** Los sitios de un viaje de varias bases: sin repetir, de qué base es cada uno y los que no quedan cerca. */
export type SitiosPorBase = {
  /** Los de la caja del destino primero, en su orden, y detrás los que trajo cada base, sin repetir ninguno. */
  sitios: Sitio[];
  /** De qué base queda más cerca cada sitio que queda cerca de alguna, por su id. */
  deQueBase: Record<string, string>;
  /** Los que no quedan a `radio` de ninguna base: no se dan a elegir, porque no se llega en una excursión de un día. */
  lejos: string[];
};

/**
 * Junta los sitios de la caja del destino con los que trajo cada base, sin repetir uno que sale por dos sitios, y dice
 * de cada uno de qué base queda más cerca. Lo que queda a más de `radio` del borde de lo de todas las bases (o del
 * tope, si el radio pasa de él) queda lejos.
 */
export function juntarPorBase(
  delDestino: readonly Sitio[],
  traidos: readonly { base: string; sitios: readonly Sitio[] }[],
  bases: readonly BaseConZonas[],
  zonas: readonly ZonaResuelta[],
  radio: number = ALREDEDOR_DE_UNA_BASE,
): SitiosPorBase {
  const alcance = entre(Number.isFinite(radio) ? radio : 0, 0, ALREDEDOR_COMO_MUCHO);
  const vistos = new Set<string>();
  const sitios = [...delDestino, ...traidos.flatMap((t) => t.sitios)].filter(
    (s) => !vistos.has(s.id) && vistos.add(s.id),
  );
  const deQueBase: Record<string, string> = {};
  const lejos: string[] = [];
  for (const s of sitios) {
    const cerca = baseMasCercana(s.punto, bases, zonas);
    if (cerca.metros <= alcance) deQueBase[s.id] = cerca.base;
    else lejos.push(s.id);
  }
  return { sitios, deQueBase, lejos };
}

/**
 * Cuántos sitios se dan a elegir de cada base: los mismos que a un viaje de sus noches; y si entre todas pasan del
 * techo de un viaje, se recortan a la par, para que el del día a día lea lo mismo que lee hoy como mucho.
 */
export function cuantosPorBase(bases: readonly Pick<BaseDelViaje, "id" | "noches">[]): Record<string, number> {
  const cada = bases.map((b) => cuantosSitios(b.noches));
  const total = cada.reduce((s, n) => s + n, 0);
  const techo = SITIOS_PARA_ELEGIR.maximo;
  return Object.fromEntries(
    bases.map((b, i) => [b.id, total <= techo ? cada[i] : Math.max(1, Math.floor((techo * cada[i]) / total))]),
  );
}

/**
 * Los sitios que se le dan a elegir al del día a día en un viaje de varias bases: de cada base, en su orden, los más
 * conocidos de los suyos, tantos como le tocan, cada uno con su base. Y, detrás, los de `tambien` que no estuvieran
 * y queden cerca de alguna base: los que pidió el viajero en un mensaje (8.6).
 */
export function sitiosParaElegirPorBase(
  p: SitiosPorBase,
  bases: readonly Pick<BaseDelViaje, "id" | "noches">[],
  resumenes: ReadonlyMap<string, string> = new Map(),
  tambien: readonly string[] = [],
): LugarDeUnaBase[] {
  const cuantos = cuantosPorBase(bases);
  const conFama = [...p.sitios].sort((a, b) => b.enlaces - a.enlaces);
  const dados = bases.flatMap((b) => conFama.filter((s) => p.deQueBase[s.id] === b.id).slice(0, cuantos[b.id]));
  const ya = new Set(dados.map((s) => s.id));
  const mas = p.sitios.filter((s) => tambien.includes(s.id) && !ya.has(s.id) && p.deQueBase[s.id] !== undefined);
  return [...dados, ...mas].map((s) => ({ ...lugarDe(s, resumenes.get(s.id)), base: p.deQueBase[s.id] }));
}
