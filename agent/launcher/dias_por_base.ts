// Qué ver y tus días en un viaje de varias bases (15.5), en el run: los sitios alrededor de cada base, lo que se le da
// al del día a día para elegir por base, y el reparto de los días por base con el día del traslado y su puerta 9. Son
// los mismos pasos de un viaje de una base (`traerSitios`, `piezasDeLosSitios` y `repartirLosDiasConFotos`, en
// `investigar.ts`), con las bases; y dejan en el run lo mismo, para que lo de después (las fotos, las entradas, la
// tabla de caminos, montar el viaje) siga igual.
//
// En el run:
//     sitios.json   los de la caja del destino y, detrás, los de alrededor de cada base, sin repetir; con `porBase`:
//                   el radio, la caja pedida por cada base, de qué base es cada sitio y los que quedan lejos de todas
//     dias.json     como siempre, y con `porBase`: de qué base es cada día y lo que cabe en cada día del traslado
//
// Un viaje de una base no pasa por aquí: sus pasos son los de siempre. Y si llega una sola base, no se pide nada.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ALREDEDOR_DE_UNA_BASE } from "../data/dias.ts";
import { puertaDias, type MaterialDeSitios } from "../gates/puerta_dias.ts";
import type { Rojo } from "../gates/puerta_busqueda.ts";
import type { BaseDelViaje, Encuadre, Foto } from "../output/viaje.ts";
import { basesDeLaRuta } from "../scripts/bases.ts";
import { paradasDe } from "../scripts/dias.ts";
import type { Entendido, EntregaDeSitios, Ruta } from "../scripts/formas.ts";
import { fechasDe } from "../scripts/ritmo.ts";
import { repartirPorBases } from "../scripts/ritmo_por_base.ts";
import { diasDe } from "../scripts/ruta.ts";
import { paradaTuya } from "../scripts/ruta_y_sitios.ts";
import {
  baseMasCercana,
  cajaAlrededor,
  juntarPorBase,
  sitiosParaElegirPorBase,
  type LugarDeUnaBase,
} from "../scripts/sitios_por_base.ts";
import type { Sitio } from "../tools/sitios.ts";
import { cierraEnElRun } from "./capa_entradas.ts";
import { materialDelMensaje, mensajeParaElegir, type DeLosSitios } from "./dia_a_dia.ts";
import { caminosDelRun, type Fuentes } from "./investigar.ts";
import { guardarJson } from "./mesa.ts";
import type { Pieza } from "./puesto.ts";
import { tusSitiosDelRun } from "./ruta_y_sitios.ts";

/** Lo de varias bases que guarda `sitios.json`. */
export type SitiosDeLasBases = {
  radio: number;
  cajas: { base: string; caja: Encuadre }[];
  deQueBase: Record<string, string>;
  lejos: string[];
};

/** Lo que guarda `sitios.json` en un viaje de varias bases: lo de siempre y, con `porBase`, lo de cada base. */
export type DeLosSitiosPorBase = DeLosSitios & { porBase?: SitiosDeLasBases };

/** Lo de varias bases de `dias.json`: de qué base es cada día, por su fecha, y lo que cabe en el del traslado. */
export type DiasDeLasBases = {
  delDia: Record<string, string>;
  deQueBase: Record<string, string>;
  topes: Record<string, { paradas: number; minutos: number; entero: number }>;
};

const leer = <T>(run: string, nombre: string): T => JSON.parse(readFileSync(join(run, nombre), "utf8")) as T;
const json = (dato: unknown): string => JSON.stringify(dato, null, 2);
const fallo = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Las bases del run, de su ruta (`ruta.json`) y de las fechas del viaje, como las cuenta `basesDeLaRuta`. */
export function basesDelRun(run: string, viaje: Entendido): { ruta: Ruta; bases: BaseDelViaje[] } {
  const ruta = leer<Ruta>(run, "ruta.json");
  return { ruta, bases: basesDeLaRuta(ruta, viaje.dates.check_in).bases };
}

/** Lo entendido con otra caja de destino: así se piden los sitios de alrededor de una base con la manera de siempre. */
function conLaCaja(viaje: Entendido, c: Encuadre): Entendido {
  return {
    ...viaje,
    destination: { ...viaje.destination, box: { west: c.oeste, south: c.sur, east: c.este, north: c.norte } },
  };
}

/**
 * Los sitios de alrededor de cada base, con la misma fuente y la misma escalera que los del destino (`f.sitios`), en
 * una caja alrededor de cada una (`cajaAlrededor`, con su tope); juntos con los de la caja del destino que ya trajo
 * `traerSitios`, sin repetir ninguno, cada uno con la base de la que queda más cerca. Lo que dicen los artículos se
 * pide solo de los que se dan a elegir y aún no lo tienen. Una base que no contesta no para nada: se dice. Guarda
 * `sitios.json` con `porBase`, una vez por run; con una sola base, no pide nada ni toca nada. Devuelve sus avisos.
 */
export async function traerSitiosPorBase(
  run: string,
  viaje: Entendido,
  f: Pick<Fuentes, "sitios" | "resumenes">,
  radio: number = ALREDEDOR_DE_UNA_BASE,
): Promise<string[]> {
  const { ruta, bases } = basesDelRun(run, viaje);
  if (bases.length <= 1) return [];
  const d = leer<DeLosSitiosPorBase>(run, "sitios.json");
  if (d.porBase !== undefined) return [];
  const avisos: string[] = [];
  const cajas = bases.map((b) => ({ base: b.id, caja: cajaAlrededor(b, ruta.zonas, radio) }));
  const traidos: { base: string; sitios: Sitio[] }[] = [];
  // De una en una: los datos abiertos son de todos, y no se les pide a la vez.
  for (const [i, { base, caja }] of cajas.entries()) {
    try {
      traidos.push({ base, sitios: await f.sitios(conLaCaja(viaje, caja)) });
    } catch (error) {
      avisos.push(`sin los sitios de alrededor de ${bases[i].nombre}: ${fallo(error)}`);
    }
  }
  const juntos = juntarPorBase(d.sitios, traidos, bases, ruta.zonas, radio);
  let resumenes = { ...d.resumenes };
  const dados = sitiosParaElegirPorBase(juntos, bases, new Map(Object.entries(resumenes)), d.anadidos ?? []);
  const sinResumen = juntos.sitios.filter((s) => dados.some((x) => x.id === s.id) && resumenes[s.id] === undefined);
  try {
    if (sinResumen.length > 0) resumenes = { ...resumenes, ...Object.fromEntries(await f.resumenes(sinResumen)) };
  } catch (error) {
    avisos.push(`sin lo que dicen los artículos de los sitios de alrededor de las bases: ${fallo(error)}`);
  }
  guardarJson(join(run, "sitios.json"), {
    ...d,
    sitios: juntos.sitios,
    resumenes,
    avisos: [...new Set([...(d.avisos ?? []), ...avisos])],
    porBase: { radio, cajas, deQueBase: juntos.deQueBase, lejos: juntos.lejos },
  } satisfies DeLosSitiosPorBase);
  return avisos;
}

/** Lo de varias bases de `sitios.json`; un error si aún no se trajeron los sitios por base. */
function porBaseDe(d: DeLosSitiosPorBase): SitiosDeLasBases {
  if (d.porBase === undefined) throw new Error("los sitios de este run no se trajeron por base");
  return d.porBase;
}

/** Los sitios que se le dan a elegir al del día a día en un viaje de varias bases: de cada base, con su base. */
export function sitiosQueSeDanPorBase(run: string, viaje: Entendido): LugarDeUnaBase[] {
  const d = leer<DeLosSitiosPorBase>(run, "sitios.json");
  const p = porBaseDe(d);
  const { bases } = basesDelRun(run, viaje);
  return sitiosParaElegirPorBase(
    { sitios: d.sitios, deQueBase: p.deQueBase, lejos: p.lejos },
    bases,
    new Map(Object.entries(d.resumenes ?? {})),
    d.anadidos ?? [],
  );
}

/**
 * Lo que se le da al del día a día en un viaje de varias bases: lo mismo que en uno de una base, con las bases de la
 * ruta con sus días y su día del traslado, y cada sitio con su base. Una sola llamada para todo el viaje.
 */
export function piezasDeLosSitiosPorBase(run: string, viaje: Entendido): Pieza[] {
  const { ruta, bases } = basesDelRun(run, viaje);
  const route = {
    shape: ruta.entrega.shape,
    bases: bases.map((b, i) => ({
      id: b.id,
      name: b.nombre,
      nights: b.noches,
      days: b.dias,
      transfer_day: i === 0 ? null : (b.dias[0] ?? null),
    })),
    zones: ruta.zonas,
  };
  const mensaje = mensajeParaElegir(run);
  return [
    { ruta: "trip.json", contenido: json(viaje) },
    { ruta: "route.json", contenido: json(route) },
    { ruta: "days.json", contenido: json(diasDe(viaje.dates.check_in, viaje.dates.check_out)) },
    { ruta: "sights.json", contenido: json(sitiosQueSeDanPorBase(run, viaje)) },
    { ruta: "warnings.json", contenido: "[]" },
    ...(mensaje === null ? [] : [{ ruta: "message.json", contenido: json(mensaje) }]),
  ];
}

/** Lo que mira la puerta 9 de lo que elige el del día a día en un viaje de varias bases. */
export function materialDeLosSitiosPorBase(run: string, viaje: Entendido): MaterialDeSitios {
  const dados = sitiosQueSeDanPorBase(run, viaje);
  const { bases } = basesDelRun(run, viaje);
  const mensaje = materialDelMensaje(run);
  return {
    sitios: dados.map((s) => s.id),
    noches: diasDe(viaje.dates.check_in, viaje.dates.check_out).nights,
    dicho: Object.fromEntries(dados.map((s) => [s.id, `${s.name} ${s.about}`])),
    ...(mensaje === undefined ? {} : { mensaje }),
    bases: {
      deQueBase: Object.fromEntries(dados.map((s) => [s.id, s.base])),
      noches: Object.fromEntries(bases.map((b) => [b.id, b.noches])),
    },
  };
}

/**
 * Los días de un viaje de varias bases, con las fotos ya traídas: las paradas elegidas y las tuyas, cada una en los
 * días de su base y desde el centro de esa base, con el día del traslado a medias (o con lo que deja libre lo que
 * tarda, si ya se midió: `minutosDeLosTraslados`, por el id de cada traslado), sin ponerla el día que se sabe que
 * cierra; y su puerta 9, con las bases. Guarda `dias.json`, como siempre, con `porBase`. Devuelve sus rojos.
 */
export function repartirLosDiasPorBase(
  run: string,
  viaje: Entendido,
  entrega: EntregaDeSitios,
  fotos: Map<string, Foto>,
  avisos: string[],
  minutosDeLosTraslados: Readonly<Record<string, number | null>> = {},
): Rojo[] {
  const d = leer<DeLosSitiosPorBase>(run, "sitios.json");
  const p = porBaseDe(d);
  const { ruta, bases } = basesDelRun(run, viaje);
  const elegidos = new Set(entrega.go.map((x) => x.id));
  const tuyos = tusSitiosDelRun(run).filter((s) => !elegidos.has(s.id));
  const paradas = [
    ...paradasDe(entrega, d.sitios, fotos),
    ...tuyos.map((s) => paradaTuya(s, viaje.language, s.archivo === null ? null : (fotos.get(s.archivo) ?? null))),
  ];
  // Cada parada, de su base: la de los sitios por base; un sitio tuyo, de la base que tenga más cerca.
  const deQueBase: Record<string, string> = {};
  for (const x of paradas) deQueBase[x.id] = p.deQueBase[x.id] ?? baseMasCercana(x.punto, bases, ruta.zonas).base;
  const fechas = fechasDe(viaje.dates.check_in, viaje.dates.check_out);
  const caminos = caminosDelRun(run);
  const cierra = cierraEnElRun(run, fechas);
  const reparto = repartirPorBases(paradas, bases, viaje.pace, {
    deQueBase,
    tabla: caminos,
    cierra,
    minutosDeLosTraslados,
  });
  const delDia = Object.fromEntries(bases.flatMap((b) => b.dias.map((dia) => [dia, b.id])));
  const dados = [...sitiosQueSeDanPorBase(run, viaje).map((s) => s.id), ...tuyos.map((s) => s.id)];
  const puerta = puertaDias({
    paradas,
    dias: reparto.dias,
    fuera: reparto.fuera,
    porQue: reparto.porQue,
    sitios: dados,
    caminos,
    cierra,
    bases: {
      delDia,
      deQueBase: reparto.deQueBase,
      enteroDelTraslado: Object.fromEntries(Object.entries(reparto.topes).map(([dia, t]) => [dia, t.entero])),
    },
  });
  const porBase: DiasDeLasBases = { delDia, deQueBase: reparto.deQueBase, topes: reparto.topes };
  guardarJson(join(run, "dias.json"), {
    entrega,
    paradas,
    tuyas: tuyos.map((s) => s.id),
    reparto: { dias: reparto.dias, fuera: reparto.fuera, porQue: reparto.porQue },
    puerta,
    avisos,
    porBase,
  });
  return puerta.rojos;
}
