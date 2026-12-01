// El motor del alojamiento en la web (17.3), sin React: de lo que dices en su pantalla a lo que pide la casa
// (`POST /alojamiento`), y de una búsqueda tuya a las respuestas de un viaje entero, para «Hacer el viaje entero con
// esto». Los mismos topes que la casa.

import { FINALISTAS } from "../../../agent/data/cribas.ts";
import { NOCHES_DE_UN_VIAJE, VIAJEROS } from "../../../agent/data/viaje.ts";
import type { GustoMarcado } from "../../../agent/scripts/alojamiento.ts";
import { respuestasDe, type Respuestas } from "../../../agent/scripts/empezar.ts";
import { lugarDe, sitioDelLugar, type Consulta, type CosteDeUnMotor, type LugarDeLaConsulta } from "./motores.ts";

/** Por qué aún no se puede pedir, por su clave en los textos del motor. */
export type FaltaDelAlojamiento =
  "sinSitio" | "sinPaisDelSitio" | "sinPasaporte" | "sinEdad" | "sinFechas" | "sinMoneda";

export type PedidoDelAlojamiento = {
  where: {
    name: string;
    country: string;
    centre: { lat: number; lon: number };
    radius_m: number | null;
    box: { west: number; south: number; east: number; north: number } | null;
  };
  dates: { check_in: string; check_out: string };
  who: { adults: number; children: number[]; rooms: number; passport: string; currency: string };
  tastes: GustoMarcado[];
  place: LugarDeLaConsulta;
};

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const PAIS = /^[A-Z]{2}$/;
const MONEDA = /^[A-Z]{3}$/;
const NOCHE_MS = 86_400_000;

/**
 * Lo que se le pide a la casa con lo dicho: el sitio del mapa (su punto o, si es una zona entera, su caja), las
 * fechas, quiénes van y en cuántas habitaciones, el pasaporte con el que sale el precio, la moneda y tus gustos. Sin
 * los que dan igual: no cambian nada. Si falta algo, su clave.
 */
export function pedidoDelAlojamiento(
  r: Respuestas,
  gustos: GustoMarcado[],
  hoy: string,
): { pedido: PedidoDelAlojamiento } | { falta: FaltaDelAlojamiento } {
  const d = r.destino;
  if (d.nombre.trim() === "") return { falta: "sinSitio" };
  if (d.pais === null || !PAIS.test(d.pais)) return { falta: "sinPaisDelSitio" };
  if (!FECHA.test(r.entrada) || !FECHA.test(r.salida) || r.entrada < hoy || r.salida <= r.entrada)
    return { falta: "sinFechas" };
  const noches = Math.round((Date.parse(r.salida) - Date.parse(r.entrada)) / NOCHE_MS);
  if (noches > NOCHES_DE_UN_VIAJE) return { falta: "sinFechas" };
  const adultos = Math.min(r.adultos ?? 2, VIAJEROS.adultos);
  if (r.ninos.some((e) => e === null)) return { falta: "sinEdad" };
  const pasaporte = r.pasaportes?.[0] ?? "";
  if (!PAIS.test(pasaporte)) return { falta: "sinPasaporte" };
  if (r.moneda === null || !MONEDA.test(r.moneda)) return { falta: "sinMoneda" };
  return {
    pedido: {
      where: {
        name: d.nombre.trim().slice(0, 120),
        country: d.pais,
        centre: { lat: d.centro.lat, lon: d.centro.lon },
        radius_m: null,
        box: d.caja,
      },
      dates: { check_in: r.entrada, check_out: r.salida },
      who: {
        adults: adultos,
        children: r.ninos as number[],
        rooms: Math.min(Math.max(1, r.habitaciones ?? 1), adultos),
        passport: pasaporte,
        currency: r.moneda,
      },
      tastes: gustos.filter((g) => g.weight !== "indifferent"),
      place: lugarDe(d),
    },
  };
}

/** Lo que costaría una búsqueda: mirar a cada finalista, como mucho los de un viaje, con lo que costó de media uno. */
export const costeDeUnaBusqueda = (coste: CosteDeUnMotor | undefined): CosteDeUnMotor | undefined =>
  coste === undefined || coste.length === 0 ? coste : Array.from({ length: FINALISTAS }, () => coste[0]);

/**
 * Las respuestas de un viaje entero con lo que pediste en una búsqueda: el sitio del mapa, las fechas, quiénes van,
 * sus habitaciones, el pasaporte y la moneda. Sin sitio, null.
 */
export function respuestasDeLaBusqueda(
  c: Pick<Consulta, "asked" | "place">,
  quien: { idioma: string; moneda: string | null },
): Respuestas | null {
  const a = c.asked as Partial<PedidoDelAlojamiento>;
  if (c.place === null || a.dates === undefined || a.who === undefined) return null;
  const r = respuestasDe(sitioDelLugar(c.place), { entrada: a.dates.check_in, salida: a.dates.check_out }, quien);
  const viajeros = a.who.adults + a.who.children.length;
  return {
    ...r,
    moneda: a.who.currency,
    adultos: a.who.adults,
    ninos: [...a.who.children],
    habitaciones: a.who.rooms,
    pasaportes: Array.from({ length: viajeros }, () => a.who!.passport),
  };
}
