// El motor del alojamiento, suelto (17.3, sobre la forma común del 17.1): dónde dormir en un sitio, unas noches y un
// grupo, sin un viaje entero. Hace lo que ya hace una investigación, sin lo demás: la misma búsqueda con la misma
// escalera de mínimos y de radios (`buscarDondeHaya`), la puerta 4, el que mira a cada finalista con su puerta 5
// (`prepararMirar` y `recogerMirar`), y la ficha de cada uno con la forma de la de un viaje (`alojamientoParaLaWeb`).
// Lo de un viaje que aquí no hay, no se inventa: ni ruta, ni sitios elegidos, ni el que cruza, ni las maneras. Sin
// sitios que ver no hay nota de la zona por lo que se tarda en llegar a ellos: la nota de cada uno va sin esa parte, y
// se dice.
//
// Lo común a los motores sueltos (dónde vive una consulta, su estado, su tope, su botón y cómo pasa a un viaje) está en
// `motor.ts`, con su receta. Aquí va solo lo suyo, en `MOTOR_DEL_ALOJAMIENTO`:
//
//   consultas/<dueño>/alojamiento/<n>/
//     pedida.json        dónde, cuándo, quiénes y sus gustos; el sitio del mapa y cuándo
//     busqueda.json      la búsqueda, con su puerta 4, como en un run
//     mirar.json, puestos/, sellos/, fotos/, ordenes/, como_es.json   el que mira a cada finalista, como en un run
//     alojamientos.json  lo que sale: cada alojamiento con su ficha, y lo que se quedó fuera y por qué
//
// Dónde se busca. Alrededor de un punto, con su radio (o el de un viaje, si no se dice). Si lo pedido es una zona
// entera (una ciudad, con su caja), se parte como la parte el primer vistazo (`pedidosDe`, en `vistazo.ts`): si cabe
// en un círculo del radio más ancho que se busca, uno solo en su centro; si no, uno por trozo. Una caja más ancha que
// lo más lejos que se deja pedir una zona en un viaje no se busca: es una región o un país, no un sitio donde dormir.
//
// Buscar es código y no gasta IA, pero tarda y habla con las fuentes: lo hace `buscarParaLaConsulta`, que es lo que
// este motor hace con las fuentes (`conLasFuentes`, de la forma común): lo común lo llama cuando un paso se queda sin
// puesto que esperar, que aquí es antes de mirar a nadie. Cada paso (`sigue`) es desde el disco. A cuántos se pide
// precio tiene su tope (`ALOJAMIENTO_SUELTO.precios`, como el primer vistazo): con una ciudad grande, pasan el primer
// escalón cientos; se pide a los más opinados, y se dice a cuántos no.
//
// Cómo pasa a un viaje: si un viaje del mismo dueño empieza pidiendo lo mismo (el mismo sitio, las mismas fechas y el
// mismo grupo, comparados como en los otros motores; y las mismas habitaciones, el mismo pasaporte y la misma moneda;
// sus gustos no cuentan) y la consulta tiene menos de dos días, lo que miró
// se copia a su run (`de_una_consulta/`), y al mirar, a quien sale otra vez entre los finalistas no se le mira otra
// vez ni se paga (`miradasDeUnaConsulta`, en `alojamiento.ts`). La búsqueda del viaje sí se hace: sus zonas salen de la
// ruta, y los precios cambian.
//
// Este archivo no llama a ninguna IA: lanza al que mira con el lanzador que se le pase.

import { cpSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ALOJAMIENTO_SUELTO } from "../data/acciones.ts";
import {
  CANDIDATOS_QUE_BASTAN,
  ESCALERA_DE_MINIMOS,
  ESCALERA_DE_RADIO,
  FINALISTAS,
  MUCHOS_SIN_PRECIO,
  RADIO_MAXIMO,
} from "../data/cribas.ts";
import { ZONA_QUE_SE_PIDE } from "../data/alojamiento.ts";
import { NOCHES_DE_UN_VIAJE, VIAJEROS } from "../data/viaje.ts";
import { puertaBusqueda, type Veredicto } from "../gates/puerta_busqueda.ts";
import { esNombre } from "../gates/puerta_entendido.ts";
import type { DelAlojamiento, Fuera, FueraPor, SinMirarPor } from "../output/alojamiento_suelto.ts";
import {
  comprobarGustos,
  imprescindiblesDeLaFuente,
  MARCADO,
  PedidoQueNoVale,
  type GustoMarcado,
} from "../scripts/alojamiento.ts";
import { anadirOfertas, buscarDondeHaya, type Busqueda, type ZonaDeBusqueda } from "../scripts/busqueda_alojamiento.ts";
import { descarteDe, imprescindiblesSinSaber, notaDe, type Candidato } from "../scripts/cribas.ts";
import { completo } from "../scripts/finalistas.ts";
import type { Caja, Entendido, EntregaDeMirar, Gusto } from "../scripts/formas.ts";
import { alojamientoParaLaWeb, vistazoDe } from "../scripts/monta_viaje.ts";
import { diasDe } from "../scripts/ruta.ts";
import { mediaDiagonal, partir, pedidosDe } from "../scripts/vistazo.ts";
import type { Estancia } from "../tools/fuentes/tipos.ts";
import { DE_UNA_CONSULTA } from "./alojamiento.ts";
import { estanciaDe, type Fuentes } from "./investigar.ts";
import { guardarJson } from "./mesa.ts";
import { prepararMirar, recogerMirar, type Quien, type Recogido } from "./mirar.ts";
import {
  datosDelMotor,
  FalloDelMotor,
  leer,
  comoMuchoDe,
  loQueCostaria,
  mismasFechas,
  mismoGrupo,
  mismoSitio,
  pararConsulta,
  type ConsultaPedida as ConsultaPedidaComun,
  type MotorSuelto,
  type Paso,
} from "./motor.ts";
import { puestosDe } from "./puesto.ts";
import { acaboSinEntregar } from "./trabajos.ts";

/** Dónde se busca: un sitio con su nombre y su país, y un punto con su radio o una zona entera con su caja. */
export type DondeSeBusca = {
  name: string;
  country: string;
  centre: { lat: number; lon: number };
  /** El radio alrededor del punto, en metros; null, el de un viaje. Con caja, no cuenta. */
  radius_m: number | null;
  box: Caja | null;
};

/** Lo que pide el motor: lo mínimo para buscar dónde dormir. */
export type PedidoDeAlojamientoSuelto = {
  where: DondeSeBusca;
  dates: { check_in: string; check_out: string };
  who: { adults: number; children: number[]; rooms: number; passport: string; currency: string };
  /** Los gustos de las cosas del alojamiento, sin palabras: su cosa y su peso. */
  tastes: GustoMarcado[];
};

export type ConsultaPedida = ConsultaPedidaComun<PedidoDeAlojamientoSuelto>;

/** Por qué no vale lo pedido, o por qué no se puede ahora, por su clave. */
export class FalloDelAlojamiento extends FalloDelMotor {}

/** Lo que deja: los alojamientos, como en un viaje, y lo que se quedó fuera. */
export const LISTA = "alojamientos.json";

const PAIS = /^[A-Za-z]{2}$/;
const MONEDA = /^[A-Za-z]{3}$/;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e]/u;
const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const numero = (v: unknown, de: number, a: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= de && v <= a;
const entero = (v: unknown, de: number, a: number): v is number => numero(v, de, a) && Number.isInteger(v);
const esFecha = (v: unknown): v is string =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

/** Lo más ancho que se busca con una caja: del centro a una esquina, lo más lejos que se deja pedir una zona. */
const CAJA_MAS_ANCHA = ZONA_QUE_SE_PIDE.lejosDelDestino;

function dondeQueVale(crudo: unknown): DondeSeBusca {
  const falla = (): never => {
    throw new FalloDelAlojamiento("bad_where");
  };
  if (!objeto(crudo)) return falla();
  const conocidos = new Set(["name", "country", "centre", "radius_m", "box"]);
  if (Object.keys(crudo).some((k) => !conocidos.has(k))) falla();
  const { name, country, centre, radius_m = null, box = null } = crudo;
  const nombre = typeof name === "string" ? name.trim() : "";
  // Su nombre va a la búsqueda y a lo que lee el que mira: se mira como el de un viaje.
  if (!esNombre(nombre) || CONTROL.test(nombre)) falla();
  if (typeof country !== "string" || !PAIS.test(country)) falla();
  if (!objeto(centre) || !numero(centre.lat, -90, 90) || !numero(centre.lon, -180, 180)) falla();
  const c = centre as { lat: number; lon: number };
  if (radius_m !== null && !numero(radius_m, ZONA_QUE_SE_PIDE.radioMinimo, ZONA_QUE_SE_PIDE.radioMaximo)) falla();
  let caja: Caja | null = null;
  if (box !== null) {
    if (
      !objeto(box) ||
      !numero(box.west, -180, 180) ||
      !numero(box.east, -180, 180) ||
      !numero(box.south, -90, 90) ||
      !numero(box.north, -90, 90) ||
      !((box.south as number) < (box.north as number))
    )
      falla();
    const b = box as Record<string, number>;
    caja = { west: b.west, south: b.south, east: b.east, north: b.north };
    // Una caja más ancha que una zona que se deja pedir es una región o un país: ahí no se busca dónde dormir.
    if (mediaDiagonal(partir(caja, 1).caja) > CAJA_MAS_ANCHA) throw new FalloDelAlojamiento("too_wide");
  }
  return {
    name: nombre,
    country: (country as string).toUpperCase(),
    centre: { lat: c.lat, lon: c.lon },
    radius_m: radius_m === null ? null : Math.round(radius_m as number),
    box: caja,
  };
}

/**
 * Lo pedido, mirado campo a campo. Lo que no vale lanza `FalloDelAlojamiento` con la clave de su campo, y fuera de
 * estos campos (y del techo) no se acepta nada. El sitio del mapa lo mira lo común (`motor.ts`).
 */
export function comprobarPedidoDeAlojamiento(crudo: unknown, hoy: string): PedidoDeAlojamientoSuelto {
  if (!objeto(crudo)) throw new FalloDelAlojamiento("bad_request");
  const conocidos = new Set(["where", "dates", "who", "tastes", "ceiling"]);
  if (Object.keys(crudo).some((k) => !conocidos.has(k))) throw new FalloDelAlojamiento("bad_request");
  const where = dondeQueVale(crudo.where);
  const { dates, who, tastes = [] } = crudo;
  if (!objeto(dates) || !esFecha(dates.check_in) || !esFecha(dates.check_out))
    throw new FalloDelAlojamiento("bad_dates");
  if (dates.check_out <= dates.check_in) throw new FalloDelAlojamiento("bad_dates");
  const noches = diasDe(dates.check_in, dates.check_out).nights;
  if (dates.check_in < hoy || noches < 1 || noches > NOCHES_DE_UN_VIAJE) throw new FalloDelAlojamiento("bad_dates");
  if (!objeto(who)) throw new FalloDelAlojamiento("bad_who");
  const { adults, children = [], rooms = 1, passport, currency } = who;
  if (Object.keys(who).some((k) => !["adults", "children", "rooms", "passport", "currency"].includes(k)))
    throw new FalloDelAlojamiento("bad_who");
  if (!entero(adults, 1, VIAJEROS.adultos)) throw new FalloDelAlojamiento("bad_who");
  if (
    !Array.isArray(children) ||
    children.length > VIAJEROS.ninos ||
    !children.every((e) => entero(e, 0, VIAJEROS.edadDeNino))
  )
    throw new FalloDelAlojamiento("bad_children");
  if (!entero(rooms, 1, adults as number)) throw new FalloDelAlojamiento("bad_rooms");
  if (typeof passport !== "string" || !PAIS.test(passport)) throw new FalloDelAlojamiento("bad_passport");
  if (typeof currency !== "string" || !MONEDA.test(currency)) throw new FalloDelAlojamiento("bad_currency");
  let gustos: GustoMarcado[];
  try {
    gustos = comprobarGustos(tastes);
  } catch (error) {
    if (error instanceof PedidoQueNoVale) throw new FalloDelAlojamiento("bad_tastes");
    throw error;
  }
  return {
    where,
    dates: { check_in: dates.check_in, check_out: dates.check_out },
    who: {
      adults: adults as number,
      children: [...(children as number[])],
      rooms: rooms as number,
      passport: passport.toUpperCase(),
      currency: currency.toUpperCase(),
    },
    tastes: gustos,
  };
}

/** La estancia que se busca, de lo pedido: el centro, las noches, el grupo, su moneda y su pasaporte. */
export function estanciaDelPedido(p: PedidoDeAlojamientoSuelto): Estancia {
  return {
    lat: p.where.centre.lat,
    lon: p.where.centre.lon,
    radio: p.where.radius_m ?? ALOJAMIENTO_SUELTO.radioDePartida,
    entrada: p.dates.check_in,
    salida: p.dates.check_out,
    adultos: p.who.adults,
    ninos: [...p.who.children],
    habitaciones: p.who.rooms,
    moneda: p.who.currency,
    nacionalidad: p.who.passport,
    pais: p.where.country,
  };
}

/**
 * Dónde se busca: alrededor del punto, con su radio; o, con una zona entera, como la parte el primer vistazo (un
 * círculo que la encierra si cabe en el radio más ancho que se busca; si no, uno por trozo). Sin ruta, cada zona lleva
 * el nombre del sitio.
 */
export function zonasDelPedido(p: PedidoDeAlojamientoSuelto): ZonaDeBusqueda[] {
  const w = p.where;
  if (w.box === null)
    return [
      {
        id: "z1",
        nombre: w.name,
        lat: w.centre.lat,
        lon: w.centre.lon,
        radio: Math.min(w.radius_m ?? ALOJAMIENTO_SUELTO.radioDePartida, RADIO_MAXIMO),
      },
    ];
  return pedidosDe(partir(w.box)).map((x, i) => ({
    id: `z${i + 1}`,
    nombre: w.name,
    lat: x.centro.lat,
    lon: x.centro.lon,
    radio: Math.max(1, Math.min(x.radio, RADIO_MAXIMO)),
  }));
}

/** Los gustos marcados, como gustos de un viaje: con la marca de que se tocaron y no se escribieron. */
const gustosDe = (marcados: GustoMarcado[]): Gusto[] => marcados.map((g) => ({ ...g, quote: MARCADO }));

type Guardada = { busqueda: Busqueda; puerta: Veredicto; avisos: string[] };

/**
 * Lo que la consulta hace con las fuentes antes de lanzar a nadie, sin gastar IA: la búsqueda, con su puerta 4, y, si
 * hay finalistas con precio, sus fotos bajadas y el puesto del que mira montado para cada uno. Sigue desde lo que hay
 * en el disco. Si la fuente no contesta, la consulta se para, sin decir lo que contestó.
 */
export async function buscarParaLaConsulta(carpeta: string, f: Fuentes): Promise<void> {
  if (existsSync(join(carpeta, "parada.json")) || existsSync(join(carpeta, LISTA))) return;
  const pedida = leer<ConsultaPedida>(carpeta, "pedida.json");
  if (pedida === null) return;
  const p = pedida.pedido;
  if (!existsSync(join(carpeta, "busqueda.json"))) {
    const e = estanciaDelPedido(p);
    let busqueda: Busqueda;
    try {
      busqueda = await buscarDondeHaya(
        f.alojamiento,
        e,
        zonasDelPedido(p),
        {
          minimos: ESCALERA_DE_MINIMOS,
          bastan: CANDIDATOS_QUE_BASTAN,
          radios: ESCALERA_DE_RADIO,
          radioMaximo: RADIO_MAXIMO,
          muchosSinPrecio: MUCHOS_SIN_PRECIO,
        },
        {
          finalistas: FINALISTAS,
          imprescindibles: imprescindiblesDeLaFuente(p.tastes),
          precios: ALOJAMIENTO_SUELTO.precios,
        },
      );
    } catch {
      // El mensaje de un fallo trae un trozo de lo que contestó la fuente: no se guarda.
      pararConsulta(
        carpeta,
        [{ donde: "source", que: "la fuente de alojamiento no contesta" }],
        "house",
        "source_down",
      );
      return;
    }
    const avisos: string[] = [];
    if (f.ofertas !== undefined) {
      try {
        const casados = anadirOfertas(busqueda, await f.ofertas(p.where.name, e), p.where.name);
        avisos.push(`otras ofertas: casan ${casados}`);
      } catch {
        avisos.push("sin otras ofertas: la fuente no contesta");
      }
    }
    guardarJson(join(carpeta, "busqueda.json"), {
      busqueda,
      puerta: puertaBusqueda(busqueda, FINALISTAS),
      avisos,
    } satisfies Guardada);
  }
  const { busqueda, puerta } = leer<Guardada>(carpeta, "busqueda.json") as Guardada;
  // Sin finalistas con precio, o con la búsqueda en rojo, no se monta a nadie: no se gasta en mirar.
  if (!puerta.verde || busqueda.finalistas.length === 0 || existsSync(join(carpeta, "mirar.json"))) return;
  await prepararMirar(busqueda, carpeta, { pasadas: 1, fotos: f.bajarFotos });
}

// ---------- lo que sale (su forma, en `agent/output/alojamiento_suelto.ts`)

export type { DelAlojamiento };

/** Cuántos de los que se quedaron fuera se enseñan, uno a uno; de los demás, solo cuántos y por qué. */
export const FUERA_QUE_SE_ENSENAN = 60;

/** El motivo de un descarte de los mínimos (`minimos.ts`), por su clave y su dato. Lo mide el código, no una IA. */
export function fueraPor(motivo: string): { why: FueraPor; value: string } {
  const casos: [RegExp, FueraPor][] = [
    [/^sin nota$/, "no_score"],
    [/^nota ([\d.]+), por debajo de/, "score"],
    [/^sin número de opiniones$/, "no_reviews"],
    [/^(\d+) opiniones, menos de/, "reviews"],
    [/^(\d+) estrellas, menos de/, "stars"],
    [/^no declara (\w+), que es imprescindible$/, "must"],
  ];
  for (const [patron, why] of casos) {
    const m = patron.exec(motivo);
    if (m !== null) return { why, value: m[1] ?? "" };
  }
  return { why: "other", value: "" };
}

/** Lo que entregó el que mira de cada finalista: su primera pasada que pasó las dos puertas, o nada. */
function miradosDe(recogido: Recogido): Map<string, EntregaDeMirar | null> {
  const mirados = new Map<string, EntregaDeMirar | null>();
  for (const a of recogido.alojamientos) {
    const buena = a.pasadas.find((x) => x.entrega !== null && x.metodo.verde && x.comoEs.verde);
    mirados.set(a.alojamiento, (buena?.entrega as EntregaDeMirar | undefined) ?? null);
  }
  return mirados;
}

/** Monta lo que sale, desde la búsqueda guardada y lo que se miró (si se miró), con los gustos pedidos. */
export function loQueSale(b: Busqueda, recogido: Recogido | null, p: PedidoDeAlojamientoSuelto): DelAlojamiento {
  const mirados = recogido === null ? new Map<string, EntregaDeMirar | null>() : miradosDe(recogido);
  // Sin sitios que ver: la zona no cuenta en la nota, y no se inventa.
  const ctx = { gustos: gustosDe(p.tastes), paradas: [] };
  const lodgings = b.finalistas
    .map((f) => {
      const mirado = mirados.get(f.alojamiento.id) ?? null;
      const c: Candidato = { ficha: f, mirado };
      const descarte = descarteDe(c, ctx);
      return {
        ...alojamientoParaLaWeb(f, mirado as Record<string, unknown> | null),
        zona: null,
        andando: null,
        puntos: notaDe(c, ctx, null).nota,
        descartado: descarte,
        unknown_musts: imprescindiblesSinSaber(c, ctx),
      };
    })
    .sort(
      (a, x) =>
        Number(a.descartado !== null) - Number(x.descartado !== null) ||
        a.precio.total - x.precio.total ||
        a.id.localeCompare(x.id),
    );
  const by: Partial<Record<FueraPor, number>> = {};
  const some: Fuera[] = [];
  for (const d of b.fuera) {
    const { why, value } = fueraPor(d.motivo);
    by[why] = (by[why] ?? 0) + 1;
    if (some.length < FUERA_QUE_SE_ENSENAN)
      some.push({ id: d.id, name: d.nombre, point: { lat: d.lat, lon: d.lon }, why, value });
  }
  // Los que tienen precio y no son finalistas: no se miraron, y se dice por qué (`SIN_MIRAR_POR`).
  const finalistas = new Set(b.finalistas.map((f) => f.alojamiento.id));
  const sinMirar: Partial<Record<SinMirarPor, number>> = {};
  for (const c of b.conPrecio) {
    if (finalistas.has(c.alojamiento.id)) continue;
    const por: SinMirarPor = !(completo(c.precio) > 0)
      ? "no_valid_price"
      : b.finalistas.length >= FINALISTAS
        ? "finalists_cap"
        : "above_median";
    sinMirar[por] = (sinMirar[por] ?? 0) + 1;
  }
  const e = b.estancia;
  return {
    stay: {
      check_in: e.entrada,
      check_out: e.salida,
      nights: diasDe(e.entrada, e.salida).nights,
      adults: e.adultos,
      children: [...e.ninos],
      rooms: e.habitaciones,
    },
    currency: e.moneda,
    lodgings,
    looked: [...mirados.values()].filter((m) => m !== null).length,
    found: vistazoDe(b),
    none:
      b.finalistas.length > 0
        ? null
        : b.devueltos === 0
          ? "nothing"
          : b.dentro.length === 0
            ? "none_pass"
            : "none_priced",
    left_out: { total: b.fuera.length, by, some },
    without_price: Math.max(0, b.dentro.length - b.conPrecio.length - (b.sinPedir ?? 0)),
    not_asked: b.sinPedir ?? 0,
    priced_not_looked: { total: Object.values(sinMirar).reduce((t, x) => t + x, 0), by: sinMirar },
    no_zone_score: true,
  };
}

/**
 * Un paso de la consulta, desde lo que hay en el disco: con la búsqueda hecha y en verde, sin finalistas con precio,
 * lo que sale, sin mirar a nadie; con finalistas, el que mira a cada uno, de uno en uno, y lo que sale cuando han
 * entregado todos (el que no entrega se queda sin mirar, y se dice). Con la búsqueda en rojo, se para.
 */
const SIN_LO_DE_FUERA: Paso = { estado: "working", espera: null };

function siguePaso(carpeta: string, pedida: ConsultaPedida, _hoy: Date): Paso {
  if (existsSync(join(carpeta, LISTA))) return { estado: "ready" };
  const guardada = leer<Guardada>(carpeta, "busqueda.json");
  // Sin la búsqueda, le falta lo de fuera: lo trae su motor con las fuentes (`buscarParaLaConsulta`).
  if (guardada === null) return SIN_LO_DE_FUERA;
  const { busqueda, puerta } = guardada;
  if (!puerta.verde) {
    // Por qué, con una clave medida aquí, no con el texto de su rojo: si la fuente dio precios en otra moneda.
    const moneda = busqueda.estancia.moneda.toUpperCase();
    const enOtra = busqueda.conPrecio.some((c) => c.precio.moneda.toUpperCase() !== moneda);
    const clave = enOtra ? "currency_not_offered" : "lodging_search_rejected";
    return pararConsulta(carpeta, puerta.rojos.slice(0, 40), "house", clave);
  }
  const guardar = (recogido: Recogido | null): Paso => {
    guardarJson(join(carpeta, LISTA), loQueSale(busqueda, recogido, pedida.pedido));
    return { estado: "ready" };
  };
  if (busqueda.finalistas.length === 0) return guardar(null);
  const mirar = leer<{ quienes: Quien[] }>(carpeta, "mirar.json");
  if (mirar === null) return SIN_LO_DE_FUERA;
  const puestos = puestosDe(carpeta).filter((x) => mirar.quienes.some((q) => q.puesto === x.id));
  const pendiente = puestos.find(
    (x) => !existsSync(join(x.carpeta, "out", "delivery.json")) && !acaboSinEntregar(carpeta, x.id),
  );
  if (pendiente !== undefined) return { estado: "working", espera: pendiente.id };
  return guardar(recogerMirar(carpeta));
}

/** Lo que enseña una consulta: lo que sale, tal cual; null si aún no está. */
const resultadoDe = (carpeta: string): DelAlojamiento | null => leer<DelAlojamiento>(carpeta, LISTA);

// ---------- pasar a un viaje

/**
 * Si un viaje pide lo mismo que la consulta: el mismo sitio, las mismas fechas y el mismo grupo, como en los otros
 * motores (`motor.ts`); y las mismas habitaciones, el mismo pasaporte de los precios y la misma moneda, que cambian lo
 * que se busca y su precio. Los gustos del alojamiento no cuentan: el viaje hace su propia búsqueda con los suyos, y de
 * lo mirado solo reusa lo de quien vuelve a salir entre sus finalistas y pasó sus puertas, que no depende de ellos
 * (lo más prudente mientras el PM no lo decide; un viaje abierto desde una búsqueda no los lleva).
 */
export function pideLoMismo(p: PedidoDeAlojamientoSuelto, viaje: Entendido): boolean {
  let e: Estancia;
  try {
    e = estanciaDe(viaje);
  } catch {
    return false;
  }
  return (
    mismoSitio(p.where, viaje) &&
    mismasFechas(p.dates, viaje) &&
    mismoGrupo(p.who, viaje) &&
    e.habitaciones === p.who.rooms &&
    e.nacionalidad === p.who.passport &&
    e.moneda === p.who.currency
  );
}

/** Lo de una consulta que no pasa a un run: su botón, su gasto, su paso a otros viajes y lo pedido. */
const NO_PASA = new Set(["pedida.json", "adelante.json", "trabajos.json", "viajes.json", "parada.json"]);

/**
 * Lleva lo que miró una consulta al run de un viaje que pide lo mismo, si acabó con lo que sale y el run no tiene ya
 * otra: su búsqueda, sus puestos con sus entregas y sus sellos, y lo que se recogió, en `de_una_consulta/`. La
 * caducidad la mira lo común. Devuelve si lo llevó.
 */
export function llevarAlRun(carpeta: string, pedida: ConsultaPedida, run: string, viaje: Entendido): boolean {
  if (existsSync(join(run, DE_UNA_CONSULTA))) return false;
  if (!existsSync(join(carpeta, LISTA)) || !existsSync(join(carpeta, "como_es.json"))) return false;
  if (!pideLoMismo(pedida.pedido, viaje)) return false;
  cpSync(carpeta, join(run, DE_UNA_CONSULTA), {
    recursive: true,
    preserveTimestamps: true,
    filter: (de) => !NO_PASA.has(de.slice(carpeta.length + 1)),
  });
  return true;
}

/** El motor del alojamiento, con la forma común de un motor suelto (`motor.ts`). */
export const MOTOR_DEL_ALOJAMIENTO: MotorSuelto<PedidoDeAlojamientoSuelto> = {
  datos: datosDelMotor("lodging"),
  comprobar: comprobarPedidoDeAlojamiento,
  sigue: siguePaso,
  resultado: resultadoDe,
  // Una llamada al que mira por cada finalista, como mucho los de un viaje. Cuántos tendrán precio no se sabe antes de
  // buscar: se dice lo más.
  llamadas: () => ({ "lodging-viewer": FINALISTAS }),
  // Cada uno con su otra llamada; su puerta 5 no lo devuelve: el que no pasa se queda sin mirar.
  llamadasComoMucho: () => comoMuchoDe({ "lodging-viewer": FINALISTAS }),
  impacto: (pedido, deUnaLlamada) => ({
    seat: loQueCostaria(MOTOR_DEL_ALOJAMIENTO.llamadas(pedido), deUnaLlamada),
    seat_at_most: loQueCostaria(MOTOR_DEL_ALOJAMIENTO.llamadasComoMucho(pedido), deUnaLlamada),
    looks: { at_most: FINALISTAS, each_usd: deUnaLlamada("lodging-viewer").usd },
  }),
  // Un paso por cada finalista que se mira, y uno más para recoger.
  pasos: FINALISTAS + 2,
  // Buscar, y montar al que mira con sus fotos: una vez, y otra si se cortó a medias.
  conLasFuentes: { traer: buscarParaLaConsulta, veces: 2 },
  pideLoMismo: (pedida, viaje) => pideLoMismo(pedida.pedido, viaje),
  alViaje: (carpeta, pedida, run, viaje) => llevarAlRun(carpeta, pedida, run, viaje),
};
