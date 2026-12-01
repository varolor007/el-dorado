// El motor de las actividades en la web (17.4), sin React: de lo que dices en su pantalla a lo que pide la casa
// (`POST /actividades`), de una consulta tuya a las respuestas de un viaje entero, para «Hacer el viaje entero con
// esto», y de su resultado a la forma de un viaje, para pintar sus días con las mismas piezas que un viaje
// (`Dias`, en `piezas/Pantallas.tsx`). Los mismos topes que la casa.

import { SITIOS_EN_TOTAL, SITIOS_POR_LLAMADA } from "../../../agent/data/capa_entradas.ts";
import { VIAJEROS } from "../../../agent/data/viaje.ts";
import type { DeLasEntradas } from "../../../agent/output/capas.ts";
import {
  RITMOS,
  type Dia,
  type Encuadre,
  type Parada,
  type Punto,
  type Ritmo,
  type Viaje,
} from "../../../agent/output/viaje.ts";
import { cuantosSitios } from "../../../agent/scripts/dias.ts";
import { respuestasDe, type Respuestas } from "../../../agent/scripts/empezar.ts";
import { lugarDe, sitioDelLugar, type Consulta, type LugarDeLaConsulta } from "./motores.ts";

/** Por qué aún no se puede pedir, por su clave en los textos del motor. */
export type FaltaDeLasActividades = "sinSitio" | "sinEdad" | "sinFechas" | "sinMoneda";

export type PedidoDeLaWeb = {
  dates: { check_in: string; check_out: string };
  travellers: { adults: number; children: number[] };
  looking_for: string[];
  pace: Ritmo;
  language: string;
  currency: string;
  place: LugarDeLaConsulta;
};

/** Lo que deja la casa de una consulta: con la forma de su parte de un viaje (`DeLasActividades`, en la casa). */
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
  noVan: { id: string; nombre: string; porQue: string }[];
  echaEnFalta: { what: string; why: string }[];
  desdeElCentro: true;
  falta: "no_sights" | null;
  sinFotos: boolean;
};

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const noches = (desde: string, hasta: string): number =>
  Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000);

/**
 * Lo que se le pide a la casa con lo dicho: el sitio del mapa, las fechas, cuántos adultos y la edad de cada niño, lo
 * que buscas y tu ritmo (el normal, si no lo has movido), en tu idioma y tu moneda. Si falta algo, su clave.
 */
export function pedidoDeLasActividades(
  r: Respuestas,
  hoy: string,
): { pedido: PedidoDeLaWeb } | { falta: FaltaDeLasActividades } {
  if (r.destino.nombre.trim() === "") return { falta: "sinSitio" };
  if (!FECHA.test(r.entrada) || !FECHA.test(r.salida) || r.entrada < hoy || r.salida <= r.entrada)
    return { falta: "sinFechas" };
  if (r.ninos.some((e) => e === null)) return { falta: "sinEdad" };
  if (r.moneda === null || !/^[A-Za-z]{3}$/.test(r.moneda)) return { falta: "sinMoneda" };
  const adultos = Math.min(VIAJEROS.adultos, Math.max(1, r.adultos ?? 2));
  return {
    pedido: {
      dates: { check_in: r.entrada, check_out: r.salida },
      travellers: { adults: adultos, children: r.ninos as number[] },
      looking_for: [...r.buscas],
      pace: r.ritmo ?? "normal",
      language: r.idioma,
      currency: r.moneda.toUpperCase(),
      place: lugarDe(r.destino),
    },
  };
}

/**
 * Las respuestas de un viaje entero con lo que pediste en una consulta: el sitio, las fechas, quiénes, lo que buscas y
 * tu ritmo, en el idioma y la moneda de la consulta: con otro idioma, sus entradas no pasarían al viaje
 * (`pideLoMismo`, en la casa). El idioma de la web, solo si la consulta no lo dice. Sin sitio, null.
 */
export function respuestasDeLaConsulta(c: Pick<Consulta, "asked" | "place">, idioma: string): Respuestas | null {
  const a = c.asked as Partial<PedidoDeLaWeb>;
  if (c.place === null || a.dates === undefined || a.travellers === undefined) return null;
  const moneda = typeof a.currency === "string" ? a.currency : null;
  const suyo = typeof a.language === "string" && /^[A-Za-z]{2}$/.test(a.language) ? a.language.toLowerCase() : idioma;
  const r = respuestasDe(
    sitioDelLugar(c.place),
    { entrada: a.dates.check_in, salida: a.dates.check_out },
    {
      idioma: suyo,
      moneda,
    },
  );
  return {
    ...r,
    adultos: a.travellers.adults,
    ninos: [...a.travellers.children],
    buscas: Array.isArray(a.looking_for) ? [...a.looking_for] : [],
    ritmo: RITMOS.find((x) => x === a.pace) ?? null,
  };
}

/** Lo que va a mirar, antes de tu botón: entre cuántos sitios elige, de cuántos mira las entradas y en cuántas. */
export function loQueMira(entrada: string, salida: string): { sitios: number; entradas: number; veces: number } {
  const n = FECHA.test(entrada) && FECHA.test(salida) ? Math.max(1, noches(entrada, salida)) : 1;
  return {
    sitios: cuantosSitios(n),
    entradas: SITIOS_EN_TOTAL,
    veces: Math.ceil(SITIOS_EN_TOTAL / SITIOS_POR_LLAMADA),
  };
}

/**
 * El resultado con la forma de un viaje, para pintar sus días con las piezas de un viaje: sin alojamientos, sin
 * transporte, sin maneras ni presupuesto. Lo que se anda se cuenta desde el centro del sitio.
 */
export function comoUnViaje(a: DeLasActividades): Viaje {
  return {
    id: "",
    version: 0,
    muestra: false,
    idioma: a.idioma,
    destino: a.destino,
    entrada: a.entrada,
    salida: a.salida,
    adultos: a.adultos,
    ninos: a.ninos,
    habitaciones: 1,
    ritmo: a.ritmo,
    paradas: a.paradas,
    dias: a.dias,
    fuera: a.fuera,
    porQueFuera: a.porQueFuera as Viaje["porQueFuera"],
    alojamientos: [],
    transportes: [],
    maneras: [],
    palancas: [],
    avisos: [],
    vistazo: null,
    entradas: a.entradas,
  };
}

const objeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** Lo que deja la casa, comprobado lo justo para pintarlo; null si no tiene su forma. */
export function actividadesQueValen(x: unknown): DeLasActividades | null {
  if (!objeto(x) || !Array.isArray(x.paradas) || !Array.isArray(x.dias) || !objeto(x.destino)) return null;
  if (!objeto(x.entradas) || !Array.isArray(x.entradas.sitios)) return null;
  if (typeof x.entrada !== "string" || typeof x.salida !== "string") return null;
  return {
    ...(x as unknown as DeLasActividades),
    fuera: Array.isArray(x.fuera) ? (x.fuera as string[]) : [],
    porQueFuera: objeto(x.porQueFuera) ? (x.porQueFuera as Record<string, string>) : {},
    noVan: Array.isArray(x.noVan) ? (x.noVan as DeLasActividades["noVan"]) : [],
    echaEnFalta: Array.isArray(x.echaEnFalta) ? (x.echaEnFalta as DeLasActividades["echaEnFalta"]) : [],
    ninos: Array.isArray(x.ninos) ? (x.ninos as number[]) : [],
    falta: x.falta === "no_sights" ? "no_sights" : null,
    sinFotos: x.sinFotos === true,
  };
}
