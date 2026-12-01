// La puerta de la captura de un vuelo (16.5): lo que entrega el que la lee, en dos partes.
//
// 1. Su forma (`puertaCaptura`): los campos de su contrato y ninguno más, cada uno con su forma o `"unknown"`; los
//    nombres, solo nombres (sin direcciones ni frases); los códigos, sus tres letras; las horas, en veinticuatro; las
//    fechas, que existen; y el precio, un importe de verdad. Así nada de lo escrito dentro de la imagen viaja como una
//    instrucción, y nada sale de fuera de ella: el asiento no ve más que la imagen, y lo que no es de su forma no pasa.
//    Lo rojo vuelve a su asiento.
// 2. Si casa con el viaje (`casaConElViaje`): es un vuelo, de donde sales a donde vas (por sus códigos o sus nombres,
//    los de la búsqueda de transporte y los de lo entendido), en las fechas del viaje, con su precio, en la moneda del
//    viaje y para cuántos viajeros. Es código y no vuelve al asiento: la imagen no va a cambiar. Lo que no casa se dice
//    por claves, y no entra nada en el viaje.

import { LETRAS_DE_LA_CAPTURA } from "../data/tuyo.ts";
import type { Rojo } from "./puerta_busqueda.ts";

export type Veredicto = { verde: boolean; rojos: Rojo[] };

const NO = "unknown";
export type O<T> = T | typeof NO;
export type Lugar = { code: O<string>; name: O<string> };
export type Fecha = { year: O<number>; month: O<number>; day: O<number> };
export type Tramo = {
  from: Lugar;
  to: Lugar;
  date: O<Fecha>;
  departs: O<string>;
  arrives: O<string>;
  arrives_next_day: O<boolean>;
  stops: O<number>;
  airline: O<string>;
  flight_number: O<string>;
};
export type EntregaDeLaCaptura = {
  seat: "flight-reader";
  is_flight: boolean;
  outbound: Tramo;
  return: Tramo | "none" | typeof NO;
  price: { amount: O<number>; currency: O<string>; for_travellers: O<number> };
  bag: "included" | "not_included" | typeof NO;
  text_asks_something: boolean;
};

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Un nombre: letras, cifras, espacios, puntos, apóstrofos y guiones; ni direcciones ni frases. */
const NOMBRE = new RegExp(`^[\\p{L}\\p{N}][\\p{L}\\p{N} .'\\-]{0,${LETRAS_DE_LA_CAPTURA - 1}}$`, "u");
/** Un nombre tiene pocas palabras: lo que lleva más es una frase, no el nombre de una compañía o de un sitio. */
const PALABRAS_DE_UN_NOMBRE = 6;
const esNombre = (x: unknown): boolean =>
  typeof x === "string" && NOMBRE.test(x) && x.trim().split(/\s+/).length <= PALABRAS_DE_UN_NOMBRE;
const CODIGO = /^[A-Z]{3}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const NUMERO_DE_VUELO = /^[A-Z0-9]{2,3} ?\d{1,4}[A-Z]?$/;

function soloEstos(o: Record<string, unknown>, campos: string[], donde: string, rojos: Rojo[]): void {
  for (const k of Object.keys(o))
    if (!campos.includes(k)) rojos.push({ donde, que: `trae un campo que no es suyo: ${k}` });
  for (const k of campos) if (!(k in o)) rojos.push({ donde, que: `falta el campo ${k}` });
}

/** Una fecha que existe: su mes y su día, y su año si lo dice. */
function fechaQueVale(f: Record<string, unknown>): boolean {
  const { year, month, day } = f;
  const entero = (x: unknown, de: number, a: number): boolean =>
    x === NO || (typeof x === "number" && Number.isInteger(x) && x >= de && x <= a);
  if (!entero(year, 2000, 2100) || !entero(month, 1, 12) || !entero(day, 1, 31)) return false;
  if (typeof month === "number" && typeof day === "number") {
    const anio = typeof year === "number" ? year : 2000; // 2000 es bisiesto: un 29 de febrero sin año vale.
    const d = new Date(Date.UTC(anio, month - 1, day));
    return d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
  }
  return true;
}

/** Los campos de un tramo y sus dos lados, por su nombre en la entrega. */
const CAMPOS_DEL_TRAMO = Object.keys({
  from: 0,
  to: 0,
  date: 0,
  departs: 0,
  arrives: 0,
  arrives_next_day: 0,
  stops: 0,
  airline: 0,
  flight_number: 0,
});
const LADOS = Object.keys({ from: 0, to: 0 });

function tramo(t: unknown, donde: string, rojos: Rojo[]): void {
  if (!objeto(t)) return void rojos.push({ donde, que: "no es un tramo" });
  soloEstos(t, CAMPOS_DEL_TRAMO, donde, rojos);
  for (const lado of LADOS) {
    const l = t[lado];
    if (!objeto(l)) {
      rojos.push({ donde: `${donde}.${lado}`, que: "no es un lugar" });
      continue;
    }
    soloEstos(l, ["code", "name"], `${donde}.${lado}`, rojos);
    if (l.code !== NO && !(typeof l.code === "string" && CODIGO.test(l.code)))
      rojos.push({ donde: `${donde}.${lado}.code`, que: "no son tres letras mayúsculas" });
    if (l.name !== NO && !esNombre(l.name)) rojos.push({ donde: `${donde}.${lado}.name`, que: "no es un nombre" });
  }
  if (t.date !== NO) {
    if (!objeto(t.date)) rojos.push({ donde: `${donde}.date`, que: "no es una fecha" });
    else {
      soloEstos(t.date, ["year", "month", "day"], `${donde}.date`, rojos);
      if (!fechaQueVale(t.date)) rojos.push({ donde: `${donde}.date`, que: "no es una fecha que exista" });
    }
  }
  for (const h of ["departs", "arrives"] as const)
    if (t[h] !== NO && !(typeof t[h] === "string" && HORA.test(t[h])))
      rojos.push({ donde: `${donde}.${h}`, que: "no es una hora HH:MM" });
  if (t.arrives_next_day !== NO && typeof t.arrives_next_day !== "boolean")
    rojos.push({ donde: `${donde}.arrives_next_day`, que: "no es verdadero, falso ni unknown" });
  if (t.stops !== NO && !(typeof t.stops === "number" && Number.isInteger(t.stops) && t.stops >= 0 && t.stops <= 5))
    rojos.push({ donde: `${donde}.stops`, que: "no es un número de escalas" });
  if (t.airline !== NO && !esNombre(t.airline)) rojos.push({ donde: `${donde}.airline`, que: "no es un nombre" });
  if (t.flight_number !== NO && !(typeof t.flight_number === "string" && NUMERO_DE_VUELO.test(t.flight_number)))
    rojos.push({ donde: `${donde}.flight_number`, que: "no es un número de vuelo" });
}

/** La forma de lo que entrega el que lee la captura. */
export function puertaCaptura(e: unknown): Veredicto {
  const rojos: Rojo[] = [];
  if (!objeto(e)) return { verde: false, rojos: [{ donde: "delivery", que: "no es un objeto" }] };
  soloEstos(e, ["seat", "is_flight", "outbound", "return", "price", "bag", "text_asks_something"], "delivery", rojos);
  if (e.seat !== "flight-reader") rojos.push({ donde: "seat", que: "no es la del que lee la captura" });
  if (typeof e.is_flight !== "boolean") rojos.push({ donde: "is_flight", que: "no es verdadero ni falso" });
  if (typeof e.text_asks_something !== "boolean")
    rojos.push({ donde: "text_asks_something", que: "no es verdadero ni falso" });
  tramo(e.outbound, "outbound", rojos);
  if (e.return !== "none" && e.return !== NO) tramo(e.return, "return", rojos);
  if (!objeto(e.price)) rojos.push({ donde: "price", que: "no es un precio" });
  else {
    const p = e.price;
    soloEstos(p, ["amount", "currency", "for_travellers"], "price", rojos);
    if (p.amount !== NO && !(typeof p.amount === "number" && Number.isFinite(p.amount) && p.amount > 0))
      rojos.push({ donde: "price.amount", que: "no es un importe" });
    if (p.currency !== NO && !(typeof p.currency === "string" && CODIGO.test(p.currency)))
      rojos.push({ donde: "price.currency", que: "no es el código de una moneda" });
    const n = p.for_travellers;
    if (n !== NO && !(typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 20))
      rojos.push({ donde: "price.for_travellers", que: "no es un número de viajeros" });
  }
  if (!["included", "not_included", NO].includes(e.bag as string))
    rojos.push({ donde: "bag", que: "no es un valor suyo" });
  return { verde: rojos.length === 0, rojos };
}

// ---------- si casa con el viaje

/** Por qué una captura no casa con el viaje, por claves: la frase la monta la web. */
export const NO_CASA = [
  "not_a_flight",
  "no_price",
  "no_currency",
  "other_currency",
  "price_for_unknown",
  "no_date",
  "other_dates",
  "one_way",
  "other_places",
] as const;
export type NoCasa = (typeof NO_CASA)[number];

/** Un sitio con vuelos del viaje: su código y su nombre. */
export type SitioDelViaje = { codigo: string; nombre: string };

export type ElViaje = {
  /** Las fechas del viaje, AAAA-MM-DD. */
  ida: string;
  vuelta: string;
  moneda: string;
  /** De donde sales y a donde vas: los sitios con vuelos de la búsqueda de transporte y los de lo entendido. */
  salida: SitioDelViaje[];
  llegada: SitioDelViaje[];
  /** Para cuántos viajeros es el precio, como lo dijo el viajero al pasarla, si la captura no lo dice. */
  paraCuantos: number | null;
};

/** El día de un tramo, si se sabe: con su año, o con el del viaje si el mes y el día son los suyos. */
function diaDe(t: Tramo, delViaje: string): string | null {
  if (t.date === NO) return null;
  const { year, month, day } = t.date;
  if (month === NO || day === NO) return null;
  const mmdd = `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (year !== NO) return `${year}-${mmdd}`;
  // Sin año, el código pone el del viaje solo si el mes y el día son los del viaje: no se completa nada más.
  return delViaje.slice(5) === mmdd ? delViaje : null;
}

const normal = (x: string): string =>
  x
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Si un lugar de la captura es uno de los del viaje: por su código, o por su nombre, que contiene el del sitio. */
function esDe(l: Lugar, sitios: SitioDelViaje[]): boolean {
  return sitios.some(
    (s) =>
      (l.code !== NO && l.code === s.codigo.toUpperCase()) ||
      (l.name !== NO && normal(s.nombre) !== "" && ` ${normal(l.name)} `.includes(` ${normal(s.nombre)} `)),
  );
}

/** Lo que se leyó, puesto como el vuelo de tu viaje. Null si no casa; entonces, sus claves. */
export type Casado =
  | {
      casa: true;
      origen: string;
      destino: string;
      sale: string;
      /** El día y la hora de la vuelta; null en un vuelo de ida a una punta de un viaje de varias bases (15.6). */
      vuelve: string | null;
      /** En un viaje de varias bases, la punta con la que casa: llegar, volver o las dos con una ida y vuelta. */
      punta?: "llegar" | "volver" | "both";
      aerolinea: string | null;
      numero: string | null;
      precio: number;
      pasajeros: number;
      moneda: string;
      escalasIda: number | null;
      escalasVuelta: number | null;
    }
  | { casa: false; porQue: NoCasa[] };

export function casaConElViaje(e: EntregaDeLaCaptura, v: ElViaje): Casado {
  if (!e.is_flight) return { casa: false, porQue: ["not_a_flight"] };
  const porQue: NoCasa[] = [];
  const p = e.price;
  if (p.amount === NO) porQue.push("no_price");
  if (p.currency === NO) porQue.push("no_currency");
  else if (p.currency !== v.moneda.toUpperCase()) porQue.push("other_currency");
  const pasajeros = p.for_travellers !== NO ? p.for_travellers : v.paraCuantos;
  if (pasajeros === null) porQue.push("price_for_unknown");
  const ida = diaDe(e.outbound, v.ida);
  const vuelta = e.return === "none" || e.return === NO ? null : diaDe(e.return, v.vuelta);
  if (e.return === "none") porQue.push("one_way");
  if (ida === null || (e.return !== "none" && vuelta === null)) porQue.push("no_date");
  else if (ida !== v.ida || (vuelta !== null && vuelta !== v.vuelta)) porQue.push("other_dates");
  const vuelve = e.return === "none" || e.return === NO ? null : e.return;
  const sitios =
    esDe(e.outbound.from, v.salida) &&
    esDe(e.outbound.to, v.llegada) &&
    (vuelve === null || (esDe(vuelve.from, v.llegada) && esDe(vuelve.to, v.salida)));
  if (!sitios) porQue.push("other_places");
  if (porQue.length > 0 || ida === null || vuelta === null || pasajeros === null || p.amount === NO)
    return { casa: false, porQue: porQue.length > 0 ? porQue : ["no_date"] };
  const codigo = (l: Lugar, sitios: SitioDelViaje[]): string =>
    l.code !== NO
      ? l.code
      : (sitios.find((s) => l.name !== NO && ` ${normal(l.name)} `.includes(` ${normal(s.nombre)} `))?.codigo ?? "");
  const hora = (h: O<string>): string => (h === NO ? "" : `T${h}`);
  return {
    casa: true,
    origen: codigo(e.outbound.from, v.salida),
    destino: codigo(e.outbound.to, v.llegada),
    sale: `${ida}${hora(e.outbound.departs)}`,
    vuelve: `${vuelta}${hora(vuelve?.departs ?? NO)}`,
    aerolinea: e.outbound.airline === NO ? null : e.outbound.airline,
    numero: e.outbound.flight_number === NO ? null : e.outbound.flight_number,
    precio: p.amount,
    pasajeros,
    moneda: v.moneda.toUpperCase(),
    escalasIda: e.outbound.stops === NO ? null : e.outbound.stops,
    escalasVuelta: vuelve === null || vuelve.stops === NO ? null : vuelve.stops,
  };
}

/** Una punta de un viaje de varias bases: su día, de dónde se sale y a dónde se llega (15.6). */
export type PuntaDelViaje = { fecha: string; salida: SitioDelViaje[]; llegada: SitioDelViaje[] };

/**
 * Si un vuelo leído casa con un viaje de varias bases (15.6): con una de sus dos puntas, y no con la ida y vuelta del
 * viaje. Un vuelo de ida, el día de llegar, de donde sales a un aeropuerto de cerca de la primera base, casa con
 * llegar; el último día, de uno de cerca de la última base a donde sales, con volver. Una ida y vuelta casa solo si su
 * ida es la de llegar y su vuelta la de volver. Lo demás, con sus claves, como en un viaje de una base.
 */
export function casaConUnaPunta(
  e: EntregaDeLaCaptura,
  v: { llegar: PuntaDelViaje; volver: PuntaDelViaje; moneda: string; paraCuantos: number | null },
): Casado {
  if (!e.is_flight) return { casa: false, porQue: ["not_a_flight"] };
  const porQue: NoCasa[] = [];
  const p = e.price;
  if (p.amount === NO) porQue.push("no_price");
  if (p.currency === NO) porQue.push("no_currency");
  else if (p.currency !== v.moneda.toUpperCase()) porQue.push("other_currency");
  const pasajeros = p.for_travellers !== NO ? p.for_travellers : v.paraCuantos;
  if (pasajeros === null) porQue.push("price_for_unknown");
  const vuelve = e.return === "none" || e.return === NO ? null : e.return;
  const casaCon = (t: Tramo, x: PuntaDelViaje): "si" | "fecha" | "sitio" => {
    if (diaDe(t, x.fecha) !== x.fecha) return "fecha";
    return esDe(t.from, x.salida) && esDe(t.to, x.llegada) ? "si" : "sitio";
  };
  let punta: "llegar" | "volver" | "both" | null = null;
  let tramoDeLlegada: PuntaDelViaje = v.llegar;
  if (vuelve !== null) {
    const ida = casaCon(e.outbound, v.llegar);
    const vuelta = casaCon(vuelve, v.volver);
    if (ida === "si" && vuelta === "si") punta = "both";
    else porQue.push(ida === "fecha" || vuelta === "fecha" ? "other_dates" : "other_places");
  } else if (e.return === NO) porQue.push("no_date");
  else {
    const conLlegar = casaCon(e.outbound, v.llegar);
    const conVolver = casaCon(e.outbound, v.volver);
    if (conLlegar === "si") punta = "llegar";
    else if (conVolver === "si") {
      punta = "volver";
      tramoDeLlegada = v.volver;
    } else if (diaDe(e.outbound, v.llegar.fecha) === null && diaDe(e.outbound, v.volver.fecha) === null)
      porQue.push("no_date");
    else porQue.push(conLlegar === "fecha" && conVolver === "fecha" ? "other_dates" : "other_places");
  }
  if (porQue.length > 0 || punta === null || pasajeros === null || p.amount === NO)
    return { casa: false, porQue: porQue.length > 0 ? porQue : ["no_date"] };
  const codigo = (l: Lugar, sitios: SitioDelViaje[]): string =>
    l.code !== NO
      ? l.code
      : (sitios.find((s) => l.name !== NO && ` ${normal(l.name)} `.includes(` ${normal(s.nombre)} `))?.codigo ?? "");
  const hora = (h: O<string>): string => (h === NO ? "" : `T${h}`);
  const origen = codigo(e.outbound.from, tramoDeLlegada.salida);
  const destino = codigo(e.outbound.to, tramoDeLlegada.llegada);
  // Un billete sin aeropuerto no se puede volver a mirar al cerrar (15.7): si casa por un nombre que no lleva código
  // (el de una base, o el de donde sales sin aeropuerto dicho) y la casa no sabe ninguno, no entra.
  if (origen.trim() === "" || destino.trim() === "") return { casa: false, porQue: ["other_places"] };
  return {
    casa: true,
    origen,
    destino,
    sale: `${tramoDeLlegada.fecha}${hora(e.outbound.departs)}`,
    vuelve: vuelve === null ? null : `${v.volver.fecha}${hora(vuelve.departs)}`,
    aerolinea: e.outbound.airline === NO ? null : e.outbound.airline,
    numero: e.outbound.flight_number === NO ? null : e.outbound.flight_number,
    precio: p.amount,
    pasajeros,
    moneda: v.moneda.toUpperCase(),
    escalasIda: e.outbound.stops === NO ? null : e.outbound.stops,
    escalasVuelta: vuelve === null || vuelve.stops === NO ? null : vuelve.stops,
    punta,
  };
}
