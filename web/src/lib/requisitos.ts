// El motor de los requisitos en la web (17.2), sin React: de lo que dices en su pantalla a lo que pide la casa
// (`POST /requisitos`), y de una consulta tuya a las respuestas de un viaje entero, para «Hacer el viaje entero con
// esto». Los mismos topes que la casa (`REQUISITOS`).

import { REQUISITOS } from "../../../agent/data/acciones.ts";
import { respuestasDe, type Respuestas, type SitioElegido } from "../../../agent/scripts/empezar.ts";
import { lugarDe, sitioDelLugar, type Consulta, type LugarDeLaConsulta } from "./motores.ts";

/** Por qué aún no se puede pedir, por su clave en los textos del motor. */
export type FaltaDeLosRequisitos = "sinPasaporte" | "sinEdad" | "sinPais" | "sinFechas" | "demasiados";

export type PedidoDeLaWeb = {
  passports: string[];
  children: number[];
  countries: string[];
  dates: { check_in: string; check_out: string };
  place: LugarDeLaConsulta | null;
};

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const PAIS = /^[A-Z]{2}$/;

/**
 * Lo que se le pide a la casa con lo dicho: los pasaportes (primero los adultos, luego los niños), las edades de los
 * niños, el país al que vas y los de más, y las fechas. El sitio del mapa va solo si es de ese país. Si falta algo,
 * su clave.
 */
export function pedidoDeLosRequisitos(
  r: Respuestas,
  destino: string,
  otros: readonly string[],
  hoy: string,
): { pedido: PedidoDeLaWeb } | { falta: FaltaDeLosRequisitos } {
  const adultos = r.adultos ?? 2;
  const viajeros = adultos + r.ninos.length;
  if (viajeros > REQUISITOS.viajeros) return { falta: "demasiados" };
  const pasaportes = r.pasaportes ?? [];
  if (pasaportes.length !== viajeros || !pasaportes.every((p) => PAIS.test(p))) return { falta: "sinPasaporte" };
  if (r.ninos.some((e) => e === null)) return { falta: "sinEdad" };
  if (!PAIS.test(destino)) return { falta: "sinPais" };
  if (!FECHA.test(r.entrada) || !FECHA.test(r.salida) || r.entrada < hoy || r.salida <= r.entrada)
    return { falta: "sinFechas" };
  const countries = [destino, ...otros.filter((p, i) => PAIS.test(p) && p !== destino && otros.indexOf(p) === i)];
  const conSitio = r.destino.pais === destino && r.destino.nombre.trim() !== "";
  return {
    pedido: {
      passports: [...pasaportes],
      children: r.ninos as number[],
      countries: countries.slice(0, REQUISITOS.paises),
      dates: { check_in: r.entrada, check_out: r.salida },
      place: conSitio ? lugarDe(r.destino) : null,
    },
  };
}

/** Un sitio vacío, para pedir los papeles sin haber elegido uno en el mapa: solo cuenta su país. */
export const SIN_SITIO: SitioElegido = {
  nombre: "",
  pais: null,
  clase: "country",
  centro: { lat: 0, lon: 0 },
  caja: null,
};

/**
 * Las respuestas de un viaje entero con lo que pediste en una consulta: el sitio del mapa, las fechas, quién viaja y
 * con qué pasaporte. Sin sitio, null: el viaje entero se empieza buscándolo en la barra.
 */
export function respuestasDeLaConsulta(
  c: Pick<Consulta, "asked" | "place">,
  quien: { idioma: string; moneda: string | null },
): Respuestas | null {
  const a = c.asked as Partial<PedidoDeLaWeb>;
  if (c.place === null || a.dates === undefined || !Array.isArray(a.passports)) return null;
  const ninos = Array.isArray(a.children) ? a.children : [];
  const r = respuestasDe(sitioDelLugar(c.place), { entrada: a.dates.check_in, salida: a.dates.check_out }, quien);
  return { ...r, adultos: a.passports.length - ninos.length, ninos: [...ninos], pasaportes: [...a.passports] };
}
