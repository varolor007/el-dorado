// El motor de las actividades, suelto (17.4, sobre la forma común del 17.1): qué ver y qué hacer en un sitio, sin un
// viaje entero. Es lo que ya hace la investigación con los sitios, sin lo demás: trae los sitios de los datos abiertos,
// el del día a día elige los que merecen tu tiempo y dice los que no y por qué (puerta 9), el de las entradas mira lo
// que cuesta entrar y cuándo abre cada uno en tus fechas, por tandas y con sus topes (puerta 13), y el código reparte
// los días a tu ritmo. Las mismas funciones que en un viaje (`investigar.ts`, `capa_entradas.ts`, `ritmo.ts`); solo
// cambia de dónde sale lo que se les da (lo pedido, en vez de lo entendido de un viaje) y dónde se guarda.
//
// Lo común a los motores sueltos (dónde vive una consulta, su estado, su tope, su botón y cómo pasa a un viaje) está en
// `motor.ts`, con su receta. Aquí va solo lo suyo, en `MOTOR_DE_LAS_ACTIVIDADES`:
//
//   consultas/<dueño>/actividades/<n>/
//     pedida.json       lo pedido (fechas, quiénes, qué buscas, tu ritmo, idioma y moneda), el sitio del mapa y cuándo
//     sitios.json       los sitios de los datos abiertos, como en un run
//     ruta.json         una sola zona, la del sitio que elegiste: la escribe la casa, no un asiento (abajo, por qué)
//     sitios-v<n>/      el puesto del del día a día; eleccion.json, lo que eligió y pasó la puerta 9
//     abiertos.json     lo que dicen los datos abiertos de lo elegido; entradas-*/ y entradas.json, el de las entradas
//     fotos.json        las fotos de lo elegido; dias.json, los días repartidos y su puerta 9
//     actividades.json  el resultado, con la forma de su parte de un viaje entero
//
// Sin ruta, sin alojamiento y sin el que cruza. Lo que decide este motor, por no haberlas:
//
// - **Lo que ve el del día a día en lugar de la ruta.** Su contrato lee dónde duermes (`route.json`: las bases y sus
//   zonas). Suelto no se sabe: se le da una sola base y una sola zona, la del sitio que elegiste, con su centro y el
//   radio de su caja. Su contrato no cambia.
// - **Desde dónde se reparten los días.** Desde el centro del sitio elegido, como en un viaje antes de saber dónde
//   duermes: lo que se anda cada día se cuenta desde ahí, y se dice (`desdeElCentro`).
// - **Cuándo pasa a un viaje.** Lo elegido no pasa: en un viaje, el del día a día lee la ruta de verdad (`LEE` de
//   `pick`, en `agent/data/momentos.ts`), y la de la consulta no es esa; además, en un viaje lee tus gustos y tus
//   límites, que aquí no hay. Se le vuelve a lanzar, que es una llamada. Lo que pasa son las entradas que se miraron
//   de verdad, por sitio: lo que cuesta y cuándo abre un sitio en unas fechas, para un grupo, no depende de la ruta, y
//   así lo reutiliza ya un run que rehace otro (14.7). Solo si el viaje pide lo mismo: el mismo sitio, las mismas
//   fechas, lo mismo que buscas, el mismo grupo y el mismo idioma, y la consulta tiene menos de los días de su tope.
//   Los días se reparten otra vez, desde donde duermes.
//
// Las fuentes (los sitios, sus datos abiertos y sus fotos) se traen fuera del paso (`traerLoQueFalta`), porque un paso
// de la forma común no espera a nada: cuando le falta algo de fuera, se queda en `working` sin puesto, y quien lleva la
// consulta (`llevarLasActividades`) lo trae y vuelve a llevarla. Este archivo no llama a ninguna IA: lanza a los
// asientos con el lanzador que se le pase.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { SITIOS_EN_TOTAL, SITIOS_POR_LLAMADA } from "../data/capa_entradas.ts";
import { FRASE_DEL_VIAJERO, FRASES_DEL_VIAJERO, NOCHES_DE_UN_VIAJE, VIAJEROS } from "../data/viaje.ts";
import { puertaSitios } from "../gates/puerta_dias.ts";
import type { DeLasEntradas } from "../output/capas.ts";
import { RITMOS, type Dia, type Encuadre, type Foto, type Parada, type Punto, type Ritmo } from "../output/viaje.ts";
import { cuantosSitios } from "../scripts/dias.ts";
import { CAJA_DE_PARTIDA, cajaAlrededor, enUnaLinea } from "../scripts/empezar.ts";
import type { Entendido, EntregaDeSitios } from "../scripts/formas.ts";
import { enLineaRecta } from "../tools/distancias.ts";
import type { Sitio } from "../tools/sitios.ts";
import type { Lanzador } from "./asiento.ts";
import { ABIERTOS, ENTRADAS, ENTRADAS_DE_UNA_CONSULTA, traerLosAbiertos } from "./capa_entradas.ts";
import { capaDelRun } from "./capas.ts";
import { sitiosQueSeDan } from "./dia_a_dia.ts";
import {
  fotosDeLosDias,
  lasEntradasConLosAbiertos,
  losElegidos,
  piezasDeLosSitios,
  recoger,
  repartirLosDiasConFotos,
  traerSitios,
  VUELTAS,
  type Fuentes,
} from "./investigar.ts";
import { guardarJson } from "./mesa.ts";
import {
  datosDelMotor,
  FalloDelMotor,
  leer,
  llevarConsulta,
  pararConsulta,
  type AlLlevarUnaConsulta,
  type ConsultaPedida as ConsultaPedidaComun,
  type Lugar,
  type MotorSuelto,
  type Paso,
} from "./motor.ts";
import { puestosDe } from "./puesto.ts";
import { acaboSinEntregar } from "./trabajos.ts";

/** Lo que pide el motor: lo mínimo para elegir qué ver, mirar sus entradas y repartirlo en tus días. */
export type PedidoDeActividades = {
  dates: { check_in: string; check_out: string };
  /** Quiénes van: para lo que cuesta cada entrada (los niños, por su edad). Sin nombres ni pasaportes. */
  travellers: { adults: number; children: number[] };
  /** Lo que buscas, con tus palabras o de los toques. Puede ir vacío. */
  looking_for: string[];
  pace: Ritmo;
  /** El idioma en que lees y la moneda en que ves los precios: los del viaje entero. */
  language: string;
  currency: string;
};

export type ConsultaPedida = ConsultaPedidaComun<PedidoDeActividades>;

/** Lo que sale, con la forma de su parte de un viaje entero (`Viaje`): sus paradas, sus días y sus entradas. */
export type DeLasActividades = {
  idioma: string;
  destino: { nombre: string; pais: string; punto: Punto; encuadre: Encuadre };
  entrada: string;
  salida: string;
  adultos: number;
  ninos: number[];
  ritmo: Ritmo;
  paradas: Parada[];
  dias: Dia[];
  fuera: string[];
  porQueFuera: Record<string, string>;
  entradas: DeLasEntradas;
  /** Lo que no merece tu tiempo, con su porqué, en tu idioma. */
  noVan: { id: string; nombre: string; porQue: string }[];
  /** Lo que echa en falta el del día a día para lo que buscas: no se ha buscado en otra parte. */
  echaEnFalta: { what: string; why: string }[];
  /** Lo que se anda cada día se cuenta desde el centro del sitio elegido: sin saber dónde duermes. */
  desdeElCentro: true;
  /** Por qué no hay nada: los datos abiertos no tienen ningún sitio que ver en ese sitio. Null si lo hay. */
  falta: "no_sights" | null;
  /** Si los días salieron sin fotos de los sitios, porque su fuente no contestó. */
  sinFotos: boolean;
};

export const ACTIVIDADES = "actividades.json";
const ELECCION = "eleccion.json";
const FOTOS = "fotos.json";

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const esFecha = (v: unknown): v is string =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
const entero = (v: unknown, de: number, a: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= de && v <= a;
const nochesEntre = (desde: string, hasta: string): number =>
  Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000);
/** Un identificador de viaje, como los de la mesa: el conductor lo da para que el sitio salga de ese viaje. */
export const ID_DE_VIAJE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/**
 * Lo pedido, mirado campo a campo, con los mismos topes que un viaje (`agent/data/viaje.ts`). Lo que no vale lanza
 * `FalloDelMotor` con la clave de su campo, y fuera de estos campos (y del techo y del sitio, que mira lo común) no se
 * acepta nada. `trip` solo lo usa la puerta, para sacar el sitio de un viaje tuyo cuando lo pide el conductor: aquí se
 * mira su forma y no se guarda.
 */
export function comprobarPedidoDeActividades(crudo: unknown, hoy: string): PedidoDeActividades {
  if (!objeto(crudo)) throw new FalloDelMotor("bad_request");
  const conocidos = new Set(["dates", "travellers", "looking_for", "pace", "language", "currency", "trip", "ceiling"]);
  if (Object.keys(crudo).some((k) => !conocidos.has(k))) throw new FalloDelMotor("bad_request");
  const { dates, travellers, looking_for = [], pace, language, currency, trip } = crudo;
  if (trip !== undefined && trip !== null && !(typeof trip === "string" && ID_DE_VIAJE.test(trip)))
    throw new FalloDelMotor("bad_trip");
  if (!objeto(dates) || !esFecha(dates.check_in) || !esFecha(dates.check_out)) throw new FalloDelMotor("bad_dates");
  const noches = nochesEntre(dates.check_in, dates.check_out);
  if (dates.check_in < hoy || noches < 1 || noches > NOCHES_DE_UN_VIAJE) throw new FalloDelMotor("bad_dates");
  if (!objeto(travellers) || !entero(travellers.adults, 1, VIAJEROS.adultos)) throw new FalloDelMotor("bad_travellers");
  const ninos = travellers.children ?? [];
  if (
    !Array.isArray(ninos) ||
    ninos.length > VIAJEROS.ninos ||
    !ninos.every((e) => entero(e, 0, VIAJEROS.edadDeNino)) ||
    Object.keys(travellers).some((k) => k !== "adults" && k !== "children")
  )
    throw new FalloDelMotor("bad_travellers");
  if (
    !Array.isArray(looking_for) ||
    looking_for.length > FRASES_DEL_VIAJERO ||
    !looking_for.every((f) => typeof f === "string" && f.length <= FRASE_DEL_VIAJERO)
  )
    throw new FalloDelMotor("bad_looking_for");
  if (!(RITMOS as readonly unknown[]).includes(pace)) throw new FalloDelMotor("bad_pace");
  if (!(typeof language === "string" && /^[A-Za-z]{2}$/.test(language))) throw new FalloDelMotor("bad_language");
  if (!(typeof currency === "string" && /^[A-Za-z]{3}$/.test(currency))) throw new FalloDelMotor("bad_currency");
  const frases = [...new Set((looking_for as string[]).map((f) => enUnaLinea(f)).filter((f) => f !== ""))];
  return {
    dates: { check_in: dates.check_in, check_out: dates.check_out },
    travellers: { adults: travellers.adults as number, children: [...(ninos as number[])] },
    looking_for: frases,
    pace: pace as Ritmo,
    language: language.toLowerCase(),
    currency: currency.toUpperCase(),
  };
}

/**
 * Lo entendido que necesitan los sitios, el del día a día, el de las entradas y el ritmo, sacado de lo pedido y del
 * sitio del mapa. Lo demás de un viaje (de dónde sales, el alojamiento, el presupuesto, tus gustos) no hace falta y no
 * se inventa: no va, o va vacío. Sin caja, la de partida de su clase, como al empezar un viaje.
 */
export function entendidoDeLasActividades(p: PedidoDeActividades, lugar: Lugar): Entendido {
  return {
    language: p.language,
    currency: p.currency,
    destination: {
      name: lugar.name,
      country: lugar.country ?? "",
      kind: lugar.kind,
      centre: { lat: lugar.centre.lat, lon: lugar.centre.lon },
      box: lugar.box ?? cajaAlrededor(lugar.centre, CAJA_DE_PARTIDA[lugar.kind]),
      airport: null,
    },
    origin: null,
    dates: { check_in: p.dates.check_in, check_out: p.dates.check_out, flexible: false },
    travellers: { adults: p.travellers.adults, children: [...p.travellers.children], rooms: 1, passports: [] },
    looking_for: [...p.looking_for],
    pace: p.pace,
    tastes: [],
    limits: [],
    booked: [],
  } as unknown as Entendido;
}

/** El radio de la zona del sitio elegido: hasta la esquina de su caja, en metros. */
function radioDe(viaje: Entendido): number {
  const c = viaje.destination.box;
  return Math.round(enLineaRecta(viaje.destination.centre, { lat: c.north, lon: c.east }));
}

/**
 * Lo que ve el del día a día en lugar de la ruta: una sola base, la del sitio elegido, con todas las noches, y una sola
 * zona, su centro con el radio de su caja. La escribe la casa con lo pedido; no sale de ningún asiento.
 */
function rutaDelSitio(viaje: Entendido): unknown {
  const noches = nochesEntre(viaje.dates.check_in, viaje.dates.check_out);
  const nombre = viaje.destination.name;
  return {
    entrega: { shape: "single_base", bases: [{ id: "b1", name: nombre, nights: noches }] },
    zonas: [
      {
        id: "z1",
        base: "b1",
        name: "the place picked",
        label: nombre,
        centre: viaje.destination.centre,
        radius_m: radioDe(viaje),
        why: "",
        near: [],
      },
    ],
  };
}

type DeLosSitios = { sitios: Sitio[]; resumenes: Record<string, string> };

const ID_DE_LA_ELECCION = /^sitios-v\d+$/;

/** El último puesto del del día a día, si se montó. */
function puestoDeLaEleccion(carpeta: string) {
  const suyos = puestosDe(carpeta).filter((p) => ID_DE_LA_ELECCION.test(p.id));
  return suyos.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })).pop() ?? null;
}

const FALTA_ALGO_DE_FUERA: Paso = { estado: "working", espera: null };

/** Un resultado sin nada que ver: los datos abiertos no tienen ningún sitio en ese sitio. No se lanza a nadie. */
function sinSitios(viaje: Entendido, p: PedidoDeActividades): DeLasActividades {
  return { ...comunDelResultado(viaje, p), entradas: { sitios: [], falta: null }, falta: "no_sights", sinFotos: false };
}

function comunDelResultado(viaje: Entendido, p: PedidoDeActividades) {
  const c = viaje.destination.box;
  return {
    idioma: p.language,
    destino: {
      nombre: viaje.destination.name,
      pais: viaje.destination.country,
      punto: viaje.destination.centre,
      encuadre: { oeste: c.west, sur: c.south, este: c.east, norte: c.north },
    },
    entrada: p.dates.check_in,
    salida: p.dates.check_out,
    adultos: p.travellers.adults,
    ninos: [...p.travellers.children],
    ritmo: p.pace,
    paradas: [] as Parada[],
    dias: [] as Dia[],
    fuera: [] as string[],
    porQueFuera: {} as Record<string, string>,
    noVan: [] as DeLasActividades["noVan"],
    echaEnFalta: [] as DeLasActividades["echaEnFalta"],
    desdeElCentro: true as const,
  };
}

/**
 * Un paso de la consulta, desde lo que hay en el disco, en el orden de la investigación: los sitios; si no hay
 * ninguno, se dice y no se lanza a nadie; el del día a día, con la puerta de todos y la 9, y de vuelta a su asiento
 * con lo que estaba mal, dos veces como mucho; el de las entradas de lo elegido, por tandas, con la 13 (si falla o
 * tarda más que su tope, los días salen sin sus horarios, y se dice); y los días, que reparte el código desde el
 * centro, con la puerta 9. Lo que hay que traer de fuera lo trae `traerLoQueFalta`: hasta entonces, `working` sin
 * puesto.
 */
function siguePaso(carpeta: string, pedida: ConsultaPedida): Paso {
  if (existsSync(join(carpeta, ACTIVIDADES))) return { estado: "ready" };
  if (pedida.lugar == null)
    return pararConsulta(carpeta, [{ donde: "place", que: "una consulta de actividades sin sitio" }], "house");
  const p = pedida.pedido;
  const viaje = entendidoDeLasActividades(p, pedida.lugar);
  const guardar = (r: DeLasActividades): Paso => {
    guardarJson(join(carpeta, ACTIVIDADES), r);
    return { estado: "ready" };
  };
  if (!existsSync(join(carpeta, "sitios.json"))) return FALTA_ALGO_DE_FUERA;
  const { sitios } = leer<DeLosSitios>(carpeta, "sitios.json") as DeLosSitios;
  if (sitios.length === 0) return guardar(sinSitios(viaje, p));
  if (!existsSync(join(carpeta, "ruta.json"))) guardarJson(join(carpeta, "ruta.json"), rutaDelSitio(viaje));

  // El del día a día, y su puerta 9.
  let eleccion = leer<{ entrega: EntregaDeSitios }>(carpeta, ELECCION)?.entrega ?? null;
  if (eleccion === null) {
    const puesto = puestoDeLaEleccion(carpeta);
    if (
      puesto !== null &&
      !existsSync(join(puesto.carpeta, "out", "delivery.json")) &&
      acaboSinEntregar(carpeta, puesto.id)
    )
      return pararConsulta(carpeta, [{ donde: "pick", que: "el del día a día no entregó" }], "house");
    const dados = sitiosQueSeDan(carpeta, viaje);
    const dicho = Object.fromEntries(dados.map((s) => [s.id, `${s.name} ${s.about}`]));
    const noches = nochesEntre(p.dates.check_in, p.dates.check_out);
    const r = recoger<EntregaDeSitios>(
      carpeta,
      "sitios",
      "sights-picker",
      piezasDeLosSitios(carpeta, viaje),
      (e) => puertaSitios(e, { sitios: dados.map((s) => s.id), noches, dicho }).rojos,
    );
    if ("espera" in r) return { estado: "working", espera: r.espera };
    if ("parado" in r) return pararConsulta(carpeta, r.parado, "house");
    eleccion = r.entrega;
    guardarJson(join(carpeta, ELECCION), { entrega: eleccion });
  }

  // El de las entradas de lo elegido, con lo que dicen de ello los datos abiertos.
  if (!existsSync(join(carpeta, ABIERTOS))) return FALTA_ALGO_DE_FUERA;
  if (!existsSync(join(carpeta, ENTRADAS))) {
    const { abiertos } = leer<{ abiertos: [] }>(carpeta, ABIERTOS) ?? { abiertos: [] };
    const esperan = lasEntradasConLosAbiertos(carpeta, viaje, eleccion, abiertos, {});
    if (esperan.length > 0) return { estado: "working", espera: esperan[0] };
  }

  // Los días, desde el centro del sitio, sin poner un sitio el día que se sabe que cierra.
  if (!existsSync(join(carpeta, FOTOS))) return FALTA_ALGO_DE_FUERA;
  if (!existsSync(join(carpeta, "dias.json"))) {
    const traidas = leer<{ fotos: Record<string, Foto>; avisos: string[] }>(carpeta, FOTOS);
    const fotos = new Map(Object.entries(traidas?.fotos ?? {}));
    const rojos = repartirLosDiasConFotos(carpeta, viaje, eleccion, fotos, traidas?.avisos ?? []);
    if (rojos.length > 0) return pararConsulta(carpeta, rojos, "house");
  }
  return guardar(resultadoDe(carpeta, viaje, p, eleccion));
}

/** El resultado, de lo que dejaron los pasos: los días, lo que no va con su porqué, lo que falta y las entradas. */
function resultadoDe(
  carpeta: string,
  viaje: Entendido,
  p: PedidoDeActividades,
  eleccion: EntregaDeSitios,
): DeLasActividades {
  const dias = leer<{
    paradas: Parada[];
    reparto: { dias: Dia[]; fuera: string[]; porQue: Record<string, string> };
    avisos?: string[];
  }>(carpeta, "dias.json");
  const { sitios } = leer<DeLosSitios>(carpeta, "sitios.json") as DeLosSitios;
  const nombre = new Map(sitios.map((s) => [s.id, s.nombre]));
  const entradas = capaDelRun<DeLasEntradas>(carpeta, ENTRADAS) ?? { sitios: [], falta: "failed" };
  const traidas = leer<{ avisos: string[] }>(carpeta, FOTOS);
  return {
    ...comunDelResultado(viaje, p),
    paradas: dias?.paradas ?? [],
    dias: dias?.reparto.dias ?? [],
    fuera: dias?.reparto.fuera ?? [],
    porQueFuera: dias?.reparto.porQue ?? {},
    entradas,
    noVan: eleccion.skip.map((s) => ({ id: s.id, nombre: nombre.get(s.id) ?? s.id, porQue: s.why })),
    echaEnFalta: eleccion.missing.map((m) => ({ what: m.what, why: m.why })),
    falta: null,
    sinFotos: (traidas?.avisos ?? []).length > 0,
  };
}

/**
 * Lo de fuera que le falta a una consulta, según lo que hay en el disco: los sitios del destino; lo que dicen los
 * datos abiertos de lo elegido; y las fotos de lo que va a los días. Son datos abiertos: no gastan. Lo que falla se
 * guarda como tal (sin datos abiertos, sin fotos) y la consulta sigue.
 */
export async function traerLoQueFalta(
  carpeta: string,
  f: Pick<Fuentes, "sitios" | "resumenes" | "fotos" | "abiertos">,
): Promise<void> {
  const pedida = leer<ConsultaPedida>(carpeta, "pedida.json");
  if (pedida === null || pedida.lugar == null || existsSync(join(carpeta, ACTIVIDADES))) return;
  const viaje = entendidoDeLasActividades(pedida.pedido, pedida.lugar);
  if (!existsSync(join(carpeta, "sitios.json"))) {
    try {
      await traerSitios(carpeta, viaje, f as Fuentes);
    } catch (error) {
      // Sin sitios no hay nada que elegir: se guarda vacío, y la consulta lo dice sin lanzar a nadie.
      void error;
      guardarJson(join(carpeta, "sitios.json"), { sitios: [], resumenes: {}, avisos: ["sin datos abiertos"] });
    }
  }
  const eleccion = leer<{ entrega: EntregaDeSitios }>(carpeta, ELECCION)?.entrega ?? null;
  if (eleccion === null) return;
  if (!existsSync(join(carpeta, ABIERTOS))) await traerLosAbiertos(carpeta, losElegidos(carpeta, eleccion), f.abiertos);
  if (existsSync(join(carpeta, ENTRADAS)) && !existsSync(join(carpeta, FOTOS))) {
    const { fotos, avisos } = await fotosDeLosDias(carpeta, eleccion, f);
    guardarJson(join(carpeta, FOTOS), { fotos: Object.fromEntries(fotos), avisos });
  }
}

/** Cuántas veces como mucho hay que traer algo de fuera: los sitios, los datos abiertos y las fotos. */
const TRAIDAS = 3;

/**
 * Lleva una consulta hasta su resultado o hasta que se para: trae lo de fuera que le falte y la lleva con lo común
 * (`llevarConsulta`, con el botón del viajero y su techo), las veces que haga falta. Sigue desde lo que hay en el
 * disco.
 */
export async function llevarLasActividades(
  carpeta: string,
  lanzador: Lanzador,
  f: Pick<Fuentes, "sitios" | "resumenes" | "fotos" | "abiertos">,
  o: AlLlevarUnaConsulta = {},
): Promise<Paso> {
  for (let vuelta = 0; vuelta <= TRAIDAS; vuelta++) {
    await traerLoQueFalta(carpeta, f);
    const e = await llevarConsulta(MOTOR_DE_LAS_ACTIVIDADES, carpeta, lanzador, o);
    if (e.estado !== "working") return e;
  }
  return pararConsulta(carpeta, [{ donde: "house", que: "no salió en sus vueltas" }], "house");
}

/** El resultado de una consulta, como lo enseña la web; null si aún no está. */
const resultadoDeCara = (carpeta: string): DeLasActividades | null => leer<DeLasActividades>(carpeta, ACTIVIDADES);

/**
 * Si una consulta pide lo mismo que un viaje que empieza: el mismo sitio (su nombre, su país y su centro), las mismas
 * fechas, lo mismo que buscas, el mismo grupo (cuántos adultos y las edades de los niños) y el mismo idioma. El ritmo
 * no cuenta: los días se reparten otra vez.
 */
export function pideLoMismo(pedida: ConsultaPedida, viaje: Entendido): boolean {
  const p = pedida.pedido;
  const l = pedida.lugar;
  if (l == null) return false;
  const d = viaje.destination;
  const cerca = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
  const ordenadas = (xs: readonly (string | number)[]): string => JSON.stringify([...xs].map(String).sort());
  return (
    enUnaLinea(l.name) === enUnaLinea(d.name) &&
    (l.country ?? "") === d.country.toUpperCase() &&
    cerca(l.centre.lat, d.centre.lat) &&
    cerca(l.centre.lon, d.centre.lon) &&
    p.dates.check_in === viaje.dates.check_in &&
    p.dates.check_out === viaje.dates.check_out &&
    ordenadas(p.looking_for) === ordenadas(viaje.looking_for.map((f) => enUnaLinea(f))) &&
    p.travellers.adults === viaje.travellers.adults &&
    ordenadas(p.travellers.children) === ordenadas(viaje.travellers.children) &&
    p.language === viaje.language.toLowerCase()
  );
}

/**
 * Lleva al run de un viaje que empieza las entradas que miró de verdad una consulta que pide lo mismo
 * (`pideLoMismo`), si el run no tiene aún las suyas: la investigación no vuelve a mirar las de los sitios que se elijan
 * otra vez (`entradasDeUnaConsulta`, en `capa_entradas.ts`). Lo elegido no pasa: en un viaje se elige con su ruta.
 * Devuelve si las llevó.
 */
export function llevarAlRun(carpeta: string, pedida: ConsultaPedida, run: string, viaje: Entendido): boolean {
  if (existsSync(join(run, ENTRADAS)) || existsSync(join(run, ENTRADAS_DE_UNA_CONSULTA))) return false;
  const r = resultadoDeCara(carpeta);
  if (r === null || r.falta !== null || r.entradas.falta !== null || !pideLoMismo(pedida, viaje)) return false;
  const miradas = r.entradas.sitios.filter((e) => e.mirado);
  if (miradas.length === 0) return false;
  guardarJson(join(run, ENTRADAS_DE_UNA_CONSULTA), { sitios: miradas, consulta: pedida.n });
  return true;
}

/** Cuántas llamadas al de las entradas como mucho: una por tanda de sitios, hasta su tope por viaje. */
const TANDAS = Math.ceil(SITIOS_EN_TOTAL / SITIOS_POR_LLAMADA);

/** Lo que suelen costar dos asientos, juntos: sin saber uno, no se sabe. */
function juntos(
  a: { usd: number | null; from: number },
  b: { usd: number | null; from: number },
): { usd: number | null; from: number } {
  return { usd: a.usd === null || b.usd === null ? null : a.usd + b.usd, from: Math.min(a.from, b.from) };
}

/** El motor de las actividades, con la forma común de un motor suelto (`motor.ts`). */
export const MOTOR_DE_LAS_ACTIVIDADES: MotorSuelto<PedidoDeActividades> = {
  datos: datosDelMotor("activities"),
  comprobar: comprobarPedidoDeActividades,
  sigue: (carpeta, pedida) => siguePaso(carpeta, pedida),
  resultado: resultadoDeCara,
  // Lo que va a mirar, antes de tu botón: cuántos sitios se dan a elegir como mucho, cuántos se miran sus entradas y
  // en cuántas llamadas, y lo que suele costar cada asiento.
  impacto: (pedido, deUnAsiento) => ({
    // Lo que suele costar, junto, como el de un asiento: el del día a día y una llamada del de las entradas.
    seat: juntos(deUnAsiento("sights-picker"), deUnAsiento("tickets")),
    seats: { "sights-picker": deUnAsiento("sights-picker"), tickets: deUnAsiento("tickets") },
    sights_at_most: cuantosSitios(nochesEntre(pedido.dates.check_in, pedido.dates.check_out)),
    tickets_at_most: SITIOS_EN_TOTAL,
    ticket_calls_at_most: TANDAS,
    days: nochesEntre(pedido.dates.check_in, pedido.dates.check_out) + 1,
  }),
  // El del día a día y cada tanda de las entradas, cada uno con su vuelta y sus dos de vuelta, y uno más para recoger.
  pasos: (VUELTAS + 1) * (1 + TANDAS) + 1,
  alViaje: (carpeta, pedida, run, viaje) => llevarAlRun(carpeta, pedida, run, viaje),
};
