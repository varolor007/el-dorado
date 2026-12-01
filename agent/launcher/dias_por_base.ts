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
import { basename, join } from "node:path";
import { SITIOS_DE_UNA_CLASE } from "../data/dia_a_dia.ts";
import { ALREDEDOR_DE_UNA_BASE } from "../data/dias.ts";
import { puertaDias, type MaterialDeSitios } from "../gates/puerta_dias.ts";
import type { Rojo } from "../gates/puerta_busqueda.ts";
import { idDelTraslado, type BaseDelViaje, type Encuadre, type Foto, type Punto } from "../output/viaje.ts";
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
import { materialDelMensaje, mensajeDelRun, mensajeParaElegir, type DeLosSitios } from "./dia_a_dia.ts";
import { caminosDelRun, type Fuentes } from "./investigar.ts";
import { guardarJson } from "./mesa.ts";
import type { Pieza } from "./puesto.ts";
import { tusSitiosDelRun } from "./ruta_y_sitios.ts";

/** Lo de varias bases que guarda `sitios.json`. */
export type SitiosDeLasBases = {
  radio: number;
  cajas: { base: string; caja: Encuadre }[];
  /**
   * Con qué bases se trajeron (15.7): su id y su punto. Un cambio que rehace la ruta conserva los sitios, y con ellos
   * esto: si no casa con las bases de la ruta de ahora, se vuelven a traer. Un run de antes no lo lleva: entonces
   * casan si casan sus cajas.
   */
  bases?: { id: string; punto: Punto }[];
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
  /** Lo que tarda cada traslado, por su id, con lo que se repartieron los días (15.7); null, medio día. */
  minutos?: Record<string, number | null>;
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
  const cajas = bases.map((b) => ({ base: b.id, caja: cajaAlrededor(b, ruta.zonas, radio) }));
  const deLasBases = bases.map((b) => ({ id: b.id, punto: b.punto }));
  const antes = d.porBase;
  if (antes !== undefined && casanLasBases(antes, { radio, cajas, bases: deLasBases })) return [];
  const avisos: string[] = [];
  const traidos: { base: string; sitios: Sitio[] }[] = [];
  // De una en una: los datos abiertos son de todos, y no se les pide a la vez. Si los sitios son de otra ruta (un
  // cambio que la rehace los conserva, 15.7), la base que está donde estaba una de antes, con la misma caja, se queda
  // con los suyos sin volver a pedirlos; las demás se piden.
  for (const [i, { base, caja }] of cajas.entries()) {
    const yaTraida = antes === undefined ? undefined : laMismaDeAntes(antes, caja, bases[i].punto);
    if (yaTraida !== undefined) {
      traidos.push({ base, sitios: d.sitios.filter((s) => dentro(s.punto, yaTraida)) });
      continue;
    }
    try {
      traidos.push({ base, sitios: await f.sitios(conLaCaja(viaje, caja)) });
    } catch (error) {
      avisos.push(`sin los sitios de alrededor de ${bases[i].nombre}: ${fallo(error)}`);
    }
  }
  // Los de la caja del destino: todos, si es la primera vez; si son de otra ruta, los que caen en ella, sin los de
  // alrededor de una base que ya no está.
  const delDestino = antes === undefined ? d.sitios : d.sitios.filter((s) => dentro(s.punto, cajaDelDestino(viaje)));
  const juntos = juntarPorBase(delDestino, traidos, bases, ruta.zonas, radio);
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
    porBase: { radio, cajas, bases: deLasBases, deQueBase: juntos.deQueBase, lejos: juntos.lejos },
  } satisfies DeLosSitiosPorBase);
  return avisos;
}

/** Si un punto cae en una caja. */
const dentro = (p: Punto, c: Encuadre): boolean =>
  p.lat >= c.sur && p.lat <= c.norte && p.lon >= c.oeste && p.lon <= c.este;

const mismaCaja = (a: Encuadre, b: Encuadre): boolean =>
  a.oeste === b.oeste && a.sur === b.sur && a.este === b.este && a.norte === b.norte;
const mismoPunto = (a: Punto, b: Punto): boolean => a.lat === b.lat && a.lon === b.lon;

/** La caja del destino de lo entendido, como un encuadre. */
function cajaDelDestino(viaje: Entendido): Encuadre {
  const b = viaje.destination.box;
  return { oeste: b.west, sur: b.south, este: b.east, norte: b.north };
}

/**
 * Si los sitios por base se trajeron con las bases de ahora (15.7): las mismas, en el mismo orden, con el mismo punto
 * y la misma caja, y con el mismo radio. Un run de antes, sin sus bases guardadas, casa si casan sus cajas.
 */
function casanLasBases(antes: SitiosDeLasBases, ahora: Required<Pick<SitiosDeLasBases, "radio" | "cajas" | "bases">>) {
  if (antes.radio !== ahora.radio || antes.cajas.length !== ahora.cajas.length) return false;
  const cajas = ahora.cajas.every((c, i) => c.base === antes.cajas[i].base && mismaCaja(c.caja, antes.cajas[i].caja));
  if (!cajas) return false;
  if (antes.bases === undefined) return true;
  return (
    antes.bases.length === ahora.bases.length &&
    ahora.bases.every((b, i) => b.id === antes.bases![i].id && mismoPunto(b.punto, antes.bases![i].punto))
  );
}

/**
 * La caja de una base de antes que está donde está una de ahora: la misma caja y, si se guardó, el mismo punto, sea
 * cual sea su id (al quitar una base, las de detrás cambian de número). Undefined si ninguna.
 */
function laMismaDeAntes(antes: SitiosDeLasBases, caja: Encuadre, punto: Punto): Encuadre | undefined {
  return antes.cajas.find(
    (c) =>
      mismaCaja(c.caja, caja) &&
      (antes.bases === undefined || antes.bases.some((b) => b.id === c.base && mismoPunto(b.punto, punto))),
  )?.caja;
}

/**
 * Lo que pediste para un día y no estaba (8.6), en un viaje de varias bases (15.7): los sitios de esas clases
 * alrededor de cada base, con la misma caja que sus sitios, como hace un viaje de una base en la caja del destino.
 * Cada base trae como mucho los que trae un viaje de una base; cada sitio va con la base que tiene más cerca, y lo
 * que queda lejos de todas no se da a elegir. Se pide una vez por run. Sin fuente, o si falla, se sigue con lo que
 * había, y se dice. Devuelve sus avisos.
 */
export async function ampliarLosSitiosPorBase(
  run: string,
  viaje: Entendido,
  f: {
    sitiosDeClases?: (viaje: Entendido, clases: string[]) => Promise<Sitio[]>;
    resumenes: (s: Sitio[]) => Promise<Map<string, string>>;
  },
): Promise<string[]> {
  const pedido = mensajeDelRun(run);
  if (pedido === null || pedido.look_for.length === 0) return [];
  const d = leer<DeLosSitiosPorBase>(run, "sitios.json");
  if (d.buscadosEn === basename(run) || d.porBase === undefined) return [];
  const p = d.porBase;
  const { ruta, bases } = basesDelRun(run, viaje);
  const avisos: string[] = [];
  const traidos: { base: string; sitios: Sitio[] }[] = [];
  if (f.sitiosDeClases === undefined) avisos.push("sin datos abiertos para buscar lo que pidió el viajero");
  else
    for (const { base, caja } of p.cajas) {
      try {
        traidos.push({ base, sitios: await f.sitiosDeClases(conLaCaja(viaje, caja), pedido.look_for) });
      } catch (error) {
        const nombre = bases.find((b) => b.id === base)?.nombre ?? base;
        avisos.push(`sin lo que pidió el viajero alrededor de ${nombre}: ${fallo(error)}`);
      }
    }
  const antes = d.anadidos ?? [];
  const yaDados = new Set(
    sitiosParaElegirPorBase({ sitios: d.sitios, deQueBase: p.deQueBase, lejos: p.lejos }, bases, new Map(), antes).map(
      (s) => s.id,
    ),
  );
  const juntos = juntarPorBase(d.sitios, traidos, bases, ruta.zonas, p.radio);
  // De cada base, como mucho los de un viaje de una base, de los que quedan cerca de alguna y no se daban ya.
  const tope = SITIOS_DE_UNA_CLASE * pedido.look_for.length;
  const vistos = new Set<string>();
  const elegibles = traidos.flatMap((t) =>
    t.sitios
      .filter(
        (x) => !yaDados.has(x.id) && juntos.deQueBase[x.id] !== undefined && !vistos.has(x.id) && vistos.add(x.id),
      )
      .slice(0, tope),
  );
  const porId = new Set(d.sitios.map((x) => x.id));
  const nuevos = elegibles.filter((x) => !porId.has(x.id));
  let resumenes = { ...d.resumenes };
  try {
    if (nuevos.length > 0) resumenes = { ...resumenes, ...Object.fromEntries(await f.resumenes(nuevos)) };
  } catch {
    avisos.push("sin lo que dicen los artículos de lo que pidió el viajero");
  }
  guardarJson(join(run, "sitios.json"), {
    ...d,
    sitios: juntos.sitios,
    resumenes,
    avisos: [...new Set([...(d.avisos ?? []), ...avisos])],
    buscados: [...new Set([...(d.buscados ?? []), ...pedido.look_for])],
    buscadosEn: basename(run),
    anadidos: [...new Set([...antes, ...elegibles.map((x) => x.id)])],
    anadidosEn: elegibles.map((x) => x.id),
    porBase: { ...p, deQueBase: juntos.deQueBase, lejos: juntos.lejos },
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
  const minutos = Object.fromEntries(
    bases.slice(1).map((b, i) => {
      const id = idDelTraslado(bases[i].id, b.id);
      return [id, minutosDeLosTraslados[id] ?? null];
    }),
  );
  const porBase: DiasDeLasBases = { delDia, deQueBase: reparto.deQueBase, topes: reparto.topes, minutos };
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
