// Dónde dormir en un viaje de varias bases (15.4), lo que es cuenta y no busca: con lo que encontró la búsqueda de
// cada base, quién se mira de cerca con sus dos topes, la nota de la zona de cada alojamiento con las paradas de su
// base, juntar lo de todas las bases en una sola búsqueda (la que leen mirar, la tabla y el viaje) y decir qué base se
// queda sin cama. Funciones puras: la misma entrada da siempre lo mismo. La búsqueda de cada base, con su fuente y su
// puerta 4, y lo que se guarda en el run, en `agent/launcher/dormir_por_base.ts`.

import { MIRADOS_EN_EL_VIAJE, MIRADOS_POR_BASE } from "../data/bases.ts";
import type { Busqueda, Ficha } from "./busqueda_alojamiento.ts";
import { cribar, type Candidato, type Contexto, type Cribado } from "./cribas.ts";
import { completo, valor } from "./finalistas.ts";
import type { Punto } from "../tools/distancias.ts";

/** Lo que se encontró en una base: su búsqueda entera, con sus fechas, y el veredicto de su puerta 4. */
export type BusquedaDeUnaBase = {
  base: string;
  nombre: string;
  noches: number;
  entrada: string;
  salida: string;
  /** Las zonas de la ruta donde se buscó: las de la base. */
  zonas: string[];
  busqueda: Busqueda;
  puerta: { verde: boolean; rojos: { donde: string; que: string }[] };
  avisos: string[];
};

/** Un alojamiento que se mira de cerca: de qué base es y por qué se le mira. */
export type Mirado = { base: string; alojamiento: string; motivo: "best_value" | "cheapest" };

/** El suelo de nota con que se cuenta el valor de un finalista: el de la búsqueda, como al elegirlos. */
const sueloDe = (b: Busqueda): number => b.minimos.nota - 0.5;

/**
 * Los dos de una base que se mirarían, en su orden: primero el mejor por lo que cuesta, después el más barato (las
 * cuentas de los finalistas: `valor` y `completo`). Si son el mismo, el segundo es el siguiente por lo que cuesta.
 * Los tuyos (16.5) no cuentan aquí: se miran siempre. Sin precio que valga, ninguno.
 */
export function losDosDeLaBase(b: Busqueda): { alojamiento: string; motivo: Mirado["motivo"] }[] {
  const suelo = sueloDe(b);
  const validos = b.finalistas.filter((f) => f.tuyo === undefined && completo(f.precio) > 0);
  const porId = (x: Ficha, y: Ficha): number => x.alojamiento.id.localeCompare(y.alojamiento.id);
  const deValor = [...validos].sort((x, y) => valor(y, suelo) - valor(x, suelo) || porId(x, y));
  const baratos = [...validos].sort((x, y) => completo(x.precio) - completo(y.precio) || porId(x, y));
  const dos: { alojamiento: string; motivo: Mirado["motivo"] }[] = [];
  const fuera = (f: Ficha): boolean => !dos.some((d) => d.alojamiento === f.alojamiento.id);
  if (deValor[0] !== undefined) dos.push({ alojamiento: deValor[0].alojamiento.id, motivo: "best_value" });
  const barato = baratos.find(fuera);
  const otro = deValor.find(fuera);
  // El más barato, si no es ya el mejor por lo que cuesta; si lo es, el siguiente mejor por lo que cuesta.
  if (barato !== undefined && barato === baratos[0])
    dos.push({ alojamiento: barato.alojamiento.id, motivo: "cheapest" });
  else if (otro !== undefined) dos.push({ alojamiento: otro.alojamiento.id, motivo: "best_value" });
  return dos.slice(0, MIRADOS_POR_BASE);
}

/**
 * Quién se mira de cerca en un viaje de varias bases: dos por base (`MIRADOS_POR_BASE`) y, en todo el viaje, no más
 * de `MIRADOS_EN_EL_VIAJE`, porque mirar es lo que más gasta. Si no caben dos en cada base, la regla, de partida:
 * primero uno por base, el mejor por lo que cuesta; y los que queden, el segundo de las bases con más noches (a igual
 * noches, la que va antes). Con más bases que el tope, el primero de las bases con más noches, y las demás sin mirar.
 * Los mirados van en el orden de las bases. Los tuyos (16.5) no cuentan para el tope: se miran siempre.
 */
export function losMirados(bases: Pick<BusquedaDeUnaBase, "base" | "noches" | "busqueda">[]): Mirado[] {
  const dos = bases.map((b) => losDosDeLaBase(b.busqueda));
  const cuantos = bases.map(() => 0);
  // El orden en que se reparte: por noches, de más a menos, y a igual noches, el de la ruta.
  const orden = bases.map((_, i) => i).sort((i, j) => bases[j].noches - bases[i].noches || i - j);
  let quedan = MIRADOS_EN_EL_VIAJE;
  for (let ronda = 0; ronda < MIRADOS_POR_BASE && quedan > 0; ronda++)
    for (const i of orden) {
      if (quedan === 0) break;
      if (dos[i][ronda] === undefined) continue;
      cuantos[i]++;
      quedan--;
    }
  return bases.flatMap((b, i) => dos[i].slice(0, cuantos[i]).map((d) => ({ base: b.base, ...d })));
}

/**
 * Las tres cribas de cada base, con las paradas de esa base: la nota de la zona de un alojamiento sale de lo que se
 * tarda hasta los sitios que se ven desde su base, no hasta los de todo el viaje. Si el viaje se anda se decide
 * también por base. Una base sin paradas se criba sin la nota de la zona, que entonces no cuenta, y se dice.
 */
export function cribarPorBase(
  bases: { base: string; candidatos: Candidato[] }[],
  paradas: Record<string, Punto[]>,
  ctx: Omit<Contexto, "paradas">,
): { base: string; cribados: Cribado[] }[] {
  return bases.map((b) => ({
    base: b.base,
    cribados: cribar(b.candidatos, { ...ctx, paradas: paradas[b.base] ?? [] }),
  }));
}

/**
 * Lo de todas las bases en una sola búsqueda: la que leen mirar, la tabla y el viaje, que cuentan los alojamientos
 * del viaje en una sola lista. Los finalistas van base a base, en su orden; las cuentas (lo devuelto, lo de dentro,
 * lo de fuera y lo que tiene precio) son las de todas; la estancia y los mínimos, los del viaje y los más bajos que
 * hicieron falta. De qué base es cada alojamiento lo dice `deLaBase`. Con una sola base, su búsqueda, tal cual.
 */
export function juntarLasBusquedas(
  bases: Pick<BusquedaDeUnaBase, "base" | "busqueda">[],
  estancia: Busqueda["estancia"],
): { busqueda: Busqueda; deLaBase: Record<string, string> } {
  const deLaBase: Record<string, string> = {};
  for (const b of bases) for (const f of b.busqueda.finalistas) deLaBase[f.alojamiento.id] ??= b.base;
  if (bases.length === 1) return { busqueda: bases[0].busqueda, deLaBase };
  const todas = bases.map((b) => b.busqueda);
  const minimos = [...todas.map((b) => b.minimos)].sort((x, y) => x.nota - y.nota)[0];
  const sinPedir = todas.reduce((s, b) => s + (b.sinPedir ?? 0), 0);
  return {
    busqueda: {
      estancia,
      minimos,
      fuente: todas[0].fuente,
      zonas: todas.flatMap((b) => b.zonas ?? []),
      devueltos: todas.reduce((s, b) => s + b.devueltos, 0),
      dentro: todas.flatMap((b) => b.dentro),
      fuera: todas.flatMap((b) => b.fuera),
      conPrecio: todas.flatMap((b) => b.conPrecio),
      // Un alojamiento va una vez en el viaje: si saliera en dos bases, en la primera (la búsqueda ya lo evita).
      finalistas: bases.flatMap((b) => b.busqueda.finalistas.filter((f) => deLaBase[f.alojamiento.id] === b.base)),
      avisos: bases.flatMap((b) => b.busqueda.avisos.map((a) => `${b.base}: ${a}`)),
      pasos: todas.flatMap((b) => b.pasos ?? []),
      ...(sinPedir > 0 ? { sinPedir } : {}),
    },
    deLaBase,
  };
}

/** Las bases que se quedan sin ningún alojamiento con precio: con ellas no se monta el viaje. */
export function basesSinCama<T extends Pick<BusquedaDeUnaBase, "busqueda">>(bases: T[]): T[] {
  return bases.filter((b) => b.busqueda.finalistas.length === 0);
}
