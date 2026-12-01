// El recorrido de un viaje de varias bases en la investigación (15.6): engancha las piezas del 15.2 al 15.5 en el
// orden de la hoja y deja en el run lo que leen la tabla, el cruce, el que explica y el viaje montado. Lo llama
// `investigar.ts` solo cuando la ruta tiene más de una base; un viaje de una base no pasa por aquí.
//
// En orden, tras la ruta (ya medida con sus traslados, 15.2):
//
//   1. llegar y volver (15.3)                     llegar_y_volver.json
//   2. los sitios de alrededor de cada base (15.5) sitios.json, con `porBase`
//   3. dónde dormir, por base (15.4)              dormir_por_base.json y busqueda.json, la búsqueda junta
//   4. los mirados, con sus dos topes (15.4)      mirar.json y mirados_por_base.json
//   5. el del día a día y los días por base (15.5) dias.json, con `porBase`
//   6. la tabla de las tres maneras (15.6)        por_bases.json (las bases, sus traslados con el ferri si ya lo
//                                                 trajo el de moverse, y los billetes) y tabla-1.json
//
// Lo de detrás de la tabla (el cruce, el que explica y el viaje montado) es lo de siempre, con lo de varias bases en
// `deVariasBasesDelRun`. El ferri que el de moverse entrega después de la primera tabla entra al montar el viaje
// (`conElFerriDeAhora`, 15.7): donde una manera no tenía modo para ese traslado, va en ferri y su precio suma, y se
// dice. Este archivo no llama a ninguna IA.

import { cpSync, existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { palancasDelViaje } from "../data/palancas.ts";
import type { Rojo } from "../gates/puerta_busqueda.ts";
import type { PorBases } from "../output/viaje.ts";
import { basesDeLaRuta } from "../scripts/bases.ts";
import type { EntregaDeMoverse } from "../scripts/capa_moverse.ts";
import type { Entendido, EntregaDeMirar, EntregaDeSitios, Ruta, Tabla } from "../scripts/formas.ts";
import { transporteDe, type DeVariasBases } from "../scripts/monta_viaje.ts";
import {
  conLlegarYVolver,
  ID_DE_IDA_Y_VUELTA,
  ID_DE_LLEGAR,
  ID_DE_VOLVER,
  mediaParaTodos,
  type CualPunta,
  type LlegarYVolver,
} from "../scripts/llegar_y_volver.ts";
import type { LugarDeVuelo } from "../scripts/transporte.ts";
import type { Vuelo } from "../tools/fuentes/tipos.ts";
import { pedidoDelTransporte } from "../scripts/otro_transporte.ts";
import { montarTablaPorBases, puntasSinContestar } from "../scripts/tabla_por_bases.ts";
import { conLosFerris, elMasRapido } from "../scripts/traslados.ts";
import type { Punto } from "../tools/distancias.ts";
import { MOVERSE } from "./capa_moverse.ts";
import { repartirLosDiasPorBase, traerSitiosPorBase, type DiasDeLasBases } from "./dias_por_base.ts";
import { basesDelRun as busquedasDelRun, busquedaDelViaje, dormirPorBase } from "./dormir_por_base.ts";
import { caminosDelRun, fotosDeLosDias, type Fuentes } from "./investigar.ts";
import {
  ARCHIVO_DE_LLEGAR_Y_VOLVER,
  llegarYVolverDe,
  llegarYVolverDelRun,
  type DeLlegarYVolver,
} from "./llegar_y_volver.ts";
import { loPedidoDe, rehechoDe } from "./rehacer.ts";
import { guardarJson } from "./mesa.ts";
import { trasladosDeLaRuta } from "./traslados.ts";
import { losTuyosPorBase, tuyosDe } from "./tuyo.ts";
import { contar } from "./vivo.ts";

/** Lo de varias bases del viaje que leen la tabla y el viaje montado, una vez decidido. */
export const POR_BASES = "por_bases.json";

const hay = (run: string, nombre: string): boolean => existsSync(join(run, nombre));
const leer = <T>(run: string, nombre: string): T => JSON.parse(readFileSync(join(run, nombre), "utf8")) as T;
function guardar(run: string, nombre: string, dato: unknown): void {
  guardarJson(join(run, nombre), dato);
  contar(run);
}

/** La ruta del run. */
const rutaDelRun = (run: string): Ruta => leer<Ruta>(run, "ruta.json");

/** Si la ruta del run duerme en más de un sitio. */
export function esDeVariasBases(run: string): boolean {
  return hay(run, "ruta.json") && rutaDelRun(run).entrega.bases.length > 1;
}

/** El punto de cada base de la ruta del run: para pedir la tabla de caminos desde donde se duerme en cada una. */
export function puntosDeLasBases(run: string, viaje: Entendido): Punto[] {
  return basesDeLaRuta(rutaDelRun(run), viaje.dates.check_in).bases.map((b) => b.punto);
}

/** Lo que dice un paso: si para, en qué paso y por qué; y sus avisos. */
export type DelPaso = { para: { en: string; paso: string; rojos: Rojo[] } | null; avisos: string[] };

/**
 * Los pasos 1 a 3: llegar y volver, los sitios de alrededor de cada base y la búsqueda por base, cada uno una vez por
 * run. Si la puerta 4 de una base sale en rojo o una base se queda sin cama, para, con su base dicha. Si no, guarda
 * `busqueda.json` con la búsqueda junta de todas (la que leen mirar, la tabla y el viaje) y de qué base es cada uno.
 */
export async function hastaLaBusqueda(run: string, viaje: Entendido, f: Fuentes): Promise<DelPaso> {
  const avisos: string[] = [];
  if (!hay(run, ARCHIVO_DE_LLEGAR_Y_VOLVER)) {
    // Un cambio de alojamiento no toca los billetes (15.7): se copian de la versión de la que se parte, sin volver a
    // preguntar a la fuente. Con cualquier otro cambio que rehaga la búsqueda, se buscan otra vez.
    if (!copiarDeLaDeAntes(run, ARCHIVO_DE_LLEGAR_Y_VOLVER, NO_TOCAN_LOS_BILLETES)) {
      const lyv = await llegarYVolverDelRun(run, viaje, f.transporte, { desde: f.desde });
      avisos.push(...(lyv?.avisos ?? []));
    }
    contar(run);
  }
  // Tu vuelo, en su punta (16.5 y 15.7), también si los billetes se copiaron de la versión de antes: cambiar llegar no
  // toca volver ni las bases.
  avisos.push(...conTuVuelo(run, viaje));
  avisos.push(...(await traerSitiosPorBase(run, viaje, f)));
  contar(run);
  if (hay(run, "busqueda.json")) return { para: null, avisos };
  const ruta = rutaDelRun(run);
  const pb = basesDeLaRuta(ruta, viaje.dates.check_in);
  const dicho = await dormirPorBase(run, viaje, ruta, pb, f);
  if (dicho.puerta.length > 0)
    return { para: { en: "search", paso: "la búsqueda (puerta 4)", rojos: dicho.puerta }, avisos };
  if (dicho.sinCama.length > 0)
    return { para: { en: "search", paso: "la búsqueda de alojamiento", rojos: dicho.sinCama }, avisos };
  const { busqueda, deLaBase } = busquedaDelViaje(run, viaje);
  const deLasBases = busquedasDelRun(run).flatMap((b) => b.avisos.map((a) => `${b.nombre}: ${a}`));
  // Los tuyos que cambian de base o se quedan fuera con la ruta de ahora, dichos (15.7).
  avisos.push(...losTuyosPorBase(tuyosDe(run), pb.bases, ruta.zonas).avisos);
  guardar(run, "busqueda.json", {
    busqueda,
    deLaBase,
    vuelos: [],
    transporte: null,
    puerta: { verde: true, rojos: [] },
    avisos: [...deLasBases, ...avisos],
  });
  return { para: null, avisos };
}

/**
 * Los días de un viaje de varias bases, con las fotos y los minutos del modo más rápido que se sabe de cada traslado
 * (sin ninguno, medio día): `repartirLosDiasPorBase`, y lo cuenta. Devuelve los rojos de su puerta 9.
 */
export async function losDiasPorBase(
  run: string,
  viaje: Entendido,
  entrega: EntregaDeSitios,
  f: Pick<Fuentes, "fotos">,
  avisos: string[],
): Promise<Rojo[]> {
  const { fotos, avisos: deLasFotos } = await fotosDeLosDias(run, entrega, f);
  const traslados = trasladosDeLaRuta(run, rutaDelRun(run), viaje.dates.check_in);
  const minutos = Object.fromEntries(traslados.map((t) => [t.id, elMasRapido(t)?.minutos ?? null]));
  const rojos = repartirLosDiasPorBase(run, viaje, entrega, fotos, [...avisos, ...deLasFotos], minutos);
  contar(run);
  return rojos;
}

/** Las clases de cambio con que los billetes de llegar y volver siguen valiendo: las del alojamiento. */
const NO_TOCAN_LOS_BILLETES: readonly string[] = ["lodging", "lodging_taste", "own_lodging"];

/**
 * Copia un archivo de la investigación de la que parte este run, si la hay, lo tiene y el cambio es solo de las clases
 * dadas. Devuelve si lo copió.
 */
function copiarDeLaDeAntes(run: string, nombre: string, clases: readonly string[]): boolean {
  const r = rehechoDe(run);
  if (r === null || !r.cambio.every((c) => clases.includes(c))) return false;
  const desde = join(dirname(resolve(run)), String(r.de), nombre);
  if (!existsSync(desde)) return false;
  cpSync(desde, join(run, nombre), { preserveTimestamps: true });
  return true;
}

/**
 * Si este run rehace el viaje por tu vuelo (una captura que casó con una punta, 16.5 y 15.6), tu vuelo va en su punta:
 * de ida, en llegar o en volver; de ida y vuelta, en las dos. Lo de la otra punta sigue; si era una ida y vuelta, que
 * no sirve con tu ida, va con la ida que se vio para esa punta y, si no se vio ninguna, sin billete, con su media de
 * alrededor como cuenta (3.7), y se dice (15.7). Las palancas de llegar y volver se contaron con los billetes de antes:
 * no valen, y se dice. Se pone una vez por run (`tuVueloEn`), con los billetes que haya: los buscados o los copiados
 * de la versión de antes. Tu vuelo de una versión de antes (lo heredado) entra solo si casa con la punta de la ruta de
 * ahora, como una captura (`casaConUnaPunta`): de donde sales a un aeropuerto de cerca de su base, o al revés. Si no
 * casa, no entra, y se dice.
 */
export function conTuVuelo(run: string, viaje: Entendido): string[] {
  const vuelo = pedidoDelTransporte(loPedidoDe(run, "transport"))?.flight ?? null;
  const lyv = llegarYVolverDe(run);
  if (vuelo === null || lyv === null || lyv.tuVueloEn === basename(run)) return [];
  const pb = lyv.porBases;
  const dia = (x: string | null): string => (x ?? "").slice(0, 10);
  const punta =
    vuelo.vuelve !== null
      ? dia(vuelo.sale) === pb.llegar.fecha && dia(vuelo.vuelve) === pb.volver.fecha
        ? "both"
        : null
      : dia(vuelo.sale) === pb.llegar.fecha
        ? "llegar"
        : dia(vuelo.sale) === pb.volver.fecha
          ? "volver"
          : null;
  if (punta === null || vuelo.moneda !== viaje.currency.toUpperCase())
    return ["tu vuelo no es de ninguna de las dos puntas del viaje, en su moneda: no entra"];
  const b = lyv.busqueda;
  if (b === null || !casaConSuPunta(vuelo, punta, b, viaje))
    return ["tu vuelo no casa con la punta de la ruta de ahora (sus aeropuertos no son los de su base): no entra"];
  const viajeros = viaje.travellers.adults + viaje.travellers.children.length;
  const id = punta === "both" ? ID_DE_IDA_Y_VUELTA : punta === "llegar" ? ID_DE_LLEGAR : ID_DE_VOLVER;
  const tuyo = transporteDe(id, vuelo, viajeros);
  const antes = lyv.billetes;
  const deIdaYVuelta = antes?.como === "round_trip";
  const otros = (antes?.transportes ?? []).filter((t) => t.id !== id && !(deIdaYVuelta || punta === "both"));
  let llegar = punta === "volver" ? (deIdaYVuelta ? [] : (antes?.llegar ?? [])) : [id];
  let volver = punta === "llegar" ? (deIdaYVuelta ? [] : (antes?.volver ?? [])) : [id];
  const media = {
    llegar: llegar.length > 0 ? null : (antes?.media.llegar ?? null),
    volver: volver.length > 0 ? null : (antes?.media.volver ?? null),
  };
  const dicho = [
    `tu vuelo, de tu captura, va en ${punta === "both" ? "llegar y volver" : punta}`,
    "las palancas de llegar y volver no se cuentan con tu vuelo: se contaron con los billetes de antes",
  ];
  // La ida y vuelta de antes no sirve con tu ida: la otra punta, con la ida que se vio para ella; si no hay ninguna,
  // con su media como cuenta, fuera de todo total. Nunca baja el total sin decirlo.
  if (deIdaYVuelta && punta !== "both") {
    const otra: CualPunta = punta === "llegar" ? "volver" : "llegar";
    const suIda = b[otra].elegido;
    if (suIda !== null) {
      const t = transporteDe(otra === "llegar" ? ID_DE_LLEGAR : ID_DE_VOLVER, suIda, viajeros);
      otros.push(t);
      if (otra === "llegar") llegar = [t.id];
      else volver = [t.id];
      dicho.push(`${otra} va con la ida que se vio para ella: la ida y vuelta de antes no sirve con tu vuelo`);
    } else {
      media[otra] = mediaParaTodos(b[otra].media, viajeros);
      const cuenta =
        media[otra] === null ? "" : `; su media de alrededor, ${media[otra]!.total} ${b.moneda}, es una cuenta`;
      dicho.push(
        `${otra} se queda sin billete con precio, y no está en ningún total: ` +
          `la ida y vuelta de antes no sirve con tu vuelo, y no se vio ninguna ida para ${otra}${cuenta}`,
      );
    }
  }
  const billetes = {
    transportes: [...otros.filter((t) => llegar.includes(t.id) || volver.includes(t.id)), tuyo],
    llegar,
    volver,
    como: punta === "both" ? ("round_trip" as const) : ("one_ways" as const),
    media,
    verificar: antes?.verificar ?? { llegar: null, volver: null },
  };
  guardarJson(join(run, ARCHIVO_DE_LLEGAR_Y_VOLVER), {
    ...lyv,
    porBases: conLlegarYVolver(pb, billetes),
    billetes,
    palancas: [],
    avisos: [...new Set([...lyv.avisos, ...dicho])],
    tuVueloEn: basename(run),
  } satisfies DeLlegarYVolver);
  return dicho;
}

/**
 * Si tu vuelo casa con su punta en lo que se buscó para ella: sale de donde se sale y llega a un sitio de cerca de su
 * base (llegar), o al revés (volver); una ida y vuelta, las dos. Por el código de cada sitio o de un aeropuerto suyo;
 * donde sales, también por el aeropuerto que dijiste.
 */
function casaConSuPunta(vuelo: Vuelo, punta: "llegar" | "volver" | "both", b: LlegarYVolver, viaje: Entendido) {
  const codigos = (l: LugarDeVuelo[]): Set<string> =>
    new Set(l.flatMap((x) => [x.codigo, ...x.aeropuertos]).map((c) => c.toUpperCase()));
  const tuSitio = (viaje.origin?.airport ?? "").toUpperCase();
  const llegar = { de: codigos(b.llegar.de), a: codigos(b.llegar.a) };
  const volver = { de: codigos(b.volver.de), a: codigos(b.volver.a) };
  if (tuSitio !== "") {
    llegar.de.add(tuSitio);
    volver.a.add(tuSitio);
  }
  const de = vuelo.origen.toUpperCase();
  const a = vuelo.destino.toUpperCase();
  const enLlegar = de !== "" && a !== "" && llegar.de.has(de) && llegar.a.has(a);
  const enVolver = (x: string, y: string): boolean => x !== "" && y !== "" && volver.de.has(x) && volver.a.has(y);
  if (punta === "llegar") return enLlegar;
  if (punta === "volver") return enVolver(de, a);
  return enLlegar && enVolver(a, de);
}

/** Lo que guarda `por_bases.json`: las bases del viaje, ya con sus traslados y sus billetes, y los billetes. */
type DelViajePorBases = { porBases: PorBases; transportes: DeVariasBases["transportes"] };

/**
 * Lo de varias bases del viaje, decidido una vez, al montar la primera tabla: las bases de la ruta, los traslados
 * medidos (con el ferri, si el de moverse ya entregó su página: `conLosFerris`) y los billetes de llegar y volver. Lo
 * mismo leen después todas las rondas, el cruce y el viaje montado, para que el total de cada manera no cambie.
 */
export function porBasesDelRun(run: string, viaje: Entendido): DelViajePorBases {
  if (hay(run, POR_BASES)) return leer<DelViajePorBases>(run, POR_BASES);
  const ruta = rutaDelRun(run);
  const lyv = llegarYVolverDe(run);
  const pb = lyv?.porBases ?? basesDeLaRuta(ruta, viaje.dates.check_in);
  const moverse = entregaDeMoverse(run);
  const grupo = { adultos: viaje.travellers.adults, ninos: [...viaje.travellers.children] };
  const traslados = conLosFerris(
    trasladosDeLaRuta(run, ruta, viaje.dates.check_in),
    moverse,
    grupo,
    viaje.currency.toUpperCase(),
  );
  // Cada billete, con un enlace para verificarlo: el suyo, o el de verificar de su punta, con su día y cuántos viajan.
  const b = lyv?.billetes ?? null;
  const transportes = (b?.transportes ?? []).map((t) => {
    const verificar = b!.llegar.includes(t.id) ? b!.verificar.llegar : b!.verificar.volver;
    return t.precio.enlace !== null || verificar === null ? t : { ...t, precio: { ...t.precio, enlace: verificar } };
  });
  const dato: DelViajePorBases = { porBases: { ...pb, traslados }, transportes };
  guardar(run, POR_BASES, dato);
  return dato;
}

/** De qué base es cada parada que cuenta en la nota, de `dias.json`. */
function paradasPorBase(run: string): { deQueBase: Record<string, string>; porBase: Record<string, Punto[]> } {
  const d = leer<{
    paradas: { id: string; punto: Punto }[];
    tuyas?: string[];
    porBase?: DiasDeLasBases;
  }>(run, "dias.json");
  const deQueBase = d.porBase?.deQueBase ?? {};
  const porBase: Record<string, Punto[]> = {};
  for (const p of d.paradas.filter((x) => !(d.tuyas ?? []).includes(x.id)))
    (porBase[deQueBase[p.id] ?? ""] ??= []).push(p.punto);
  return { deQueBase, porBase };
}

/** La tabla de las tres maneras de un viaje de varias bases, para una ronda, y la guarda (`tabla-<ronda>.json`). */
export function montarLaTablaPorBases(
  run: string,
  viaje: Entendido,
  mirados: Record<string, EntregaDeMirar | null>,
  ronda: number,
): Tabla {
  const { porBases, transportes } = porBasesDelRun(run, viaje);
  const busquedas = busquedasDelRun(run);
  const lyv = llegarYVolverDe(run);
  const notas = palancasDelViaje(true)
    .filter((p) => !p.laPideElCodigo)
    .map((p) => `${p.id}: not priced, it waits for ${p.espera}`);
  notas.push("requests: in a trip of several bases the house cannot price anything more, so there is one round");
  // Una punta sin billete con precio no suma en ningún total (15.7): se le dice al que cruza y al que explica, con su
  // media de alrededor si la hay, para que lo diga al viajero.
  const b = lyv?.billetes ?? null;
  for (const cual of ["llegar", "volver"] as const)
    if (b !== null && b[cual].length === 0) {
      const m = b.media[cual];
      const media = m === null ? "" : `; the average of the days around it is ${m.total} ${m.moneda}, an estimate`;
      notas.push(
        `${cual === "llegar" ? "getting_there" : "getting_back"}: no ticket with a price, so it is in no total${media}`,
      );
    }
  const tabla = montarTablaPorBases({
    viaje,
    bases: porBases.bases.map((base) => ({
      base,
      busqueda: busquedas.find((b) => b.base === base.id)!.busqueda,
    })),
    zonas: rutaDelRun(run).zonas,
    mirados,
    paradas: paradasPorBase(run).porBase,
    caminos: caminosDelRun(run),
    porBases,
    transportes,
    palancas: lyv?.palancas ?? [],
    sinContestar: puntasSinContestar(lyv?.busqueda ?? null, porBases),
    ronda,
    notas,
  });
  guardar(run, `tabla-${ronda}.json`, tabla);
  return tabla;
}

/** Lo que entregó el de moverse, si ya entregó. */
function entregaDeMoverse(run: string): EntregaDeMoverse | null {
  if (!hay(run, MOVERSE)) return null;
  return (leer<{ entregas?: (EntregaDeMoverse | null)[] }>(run, MOVERSE).entregas ?? [])[0] ?? null;
}

/**
 * El ferri que llegó después de la primera tabla (15.7): el de moverse corre por detrás y puede entregar cuando las
 * maneras ya están contadas. Su ferri con página entra en el traslado, para enseñarlo con su enlace, sin volver a
 * pedir nada a nadie; solo donde el ferri seguía sin saberse. El modo de cada manera es el que vio el que cruza; donde
 * no tenía ninguno, pasa a ir en ese ferri, en todas por igual, y su precio suma (`modosConLaTabla`, al montar el
 * viaje), y el viaje lo dice.
 */
export function conElFerriDeAhora(run: string, viaje: Entendido, porBases: PorBases): PorBases {
  const moverse = entregaDeMoverse(run);
  if (moverse === null) return porBases;
  const grupo = { adultos: viaje.travellers.adults, ninos: [...viaje.travellers.children] };
  const conFerri = conLosFerris(porBases.traslados, moverse, grupo, viaje.currency.toUpperCase());
  const sinSaber = (t: PorBases["traslados"][number]): boolean =>
    t.modos.some((m) => m.modo === "ferry" && m.minutos === null && m.coste === null);
  return { ...porBases, traslados: porBases.traslados.map((t, i) => (sinSaber(t) ? conFerri[i] : t)) };
}

/** Lo de varias bases con lo que se monta el viaje (`Hecho.porBases`), o undefined en un viaje de una base. */
export function deVariasBasesDelRun(run: string, viaje: Entendido): DeVariasBases | undefined {
  if (!esDeVariasBases(run)) return undefined;
  const delRun = porBasesDelRun(run, viaje);
  const transportes = delRun.transportes;
  const porBases = conElFerriDeAhora(run, viaje, delRun.porBases);
  const d = leer<{ reparto: DeVariasBases["reparto"]; porBase?: DiasDeLasBases }>(run, "dias.json");
  const deLaBase = leer<{ deLaBase?: Record<string, string> }>(run, "busqueda.json").deLaBase ?? {};
  const paradas = paradasPorBase(run).deQueBase;
  // Lo que tarda cada traslado con lo que se repartieron los días: lo de `dias.json` o, en un run de antes, lo que se
  // midió (sin ninguno, medio día). Con ello la web reparte como la casa (15.7).
  const medidos = trasladosDeLaRuta(run, rutaDelRun(run), viaje.dates.check_in);
  const minutos = d.porBase?.minutos ?? Object.fromEntries(medidos.map((t) => [t.id, elMasRapido(t)?.minutos ?? null]));
  return {
    porBases: { ...porBases, deLaCasa: { paradas, alojamientos: deLaBase, minutos } },
    transportes,
    deLaBase,
    paradas,
    reparto: { dias: d.reparto.dias, fuera: d.reparto.fuera, porQue: d.reparto.porQue },
    sinContestar: puntasSinContestar(llegarYVolverDe(run)?.busqueda ?? null, porBases),
  };
}
