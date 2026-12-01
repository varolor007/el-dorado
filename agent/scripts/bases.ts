// Lo de varias bases de un viaje, sacado de su ruta (15.1): las bases en el orden del de la ruta, con las fechas que
// salen de sus noches, sus zonas y sus días; un traslado sin medir entre cada dos seguidas; y llegar a la primera y
// volver desde la última, todavía sin billetes. Es código y no decide nada: las cuentas de fechas son las de
// `agent/output/bases.ts`. Lo que falta lo rellenan los puntos del bloque 15, como dice la receta de ese archivo.

import {
  basesSeguidas,
  diasDeLasBases,
  fechasDeLasBases,
  trasladoSinMedir,
  type BaseDelViaje,
  type PorBases,
  type ZonaDeLaRuta,
} from "../output/viaje.ts";
import { centroDe } from "../tools/distancias.ts";
import type { Ruta } from "./formas.ts";

/** Las zonas de la ruta como las lleva el viaje: su id y el nombre de sus anclas, de todas las bases en su orden. */
export function zonasDeLaRutaDe(ruta: Ruta): ZonaDeLaRuta[] {
  return ruta.zonas.map((z) => ({ id: z.id, nombre: z.label }));
}

/**
 * Lo de varias bases de un viaje, de su ruta y de sus fechas. Las bases van en el orden de la ruta, que la puerta 3
 * ya miró (entra por la primera, sale por la última y sus noches suman las del viaje). Vale también para una base.
 */
export function basesDeLaRuta(ruta: Ruta, entrada: string): PorBases {
  const deLaRuta = ruta.entrega.bases;
  const noches = deLaRuta.map((b) => b.nights);
  const fechas = fechasDeLasBases(entrada, noches);
  const dias = diasDeLasBases(entrada, noches);
  const bases: BaseDelViaje[] = deLaRuta.map((b, i) => {
    const zonas = ruta.zonas.filter((z) => z.base === b.id);
    const centro = centroDe(zonas.map((z) => z.centre));
    return {
      id: b.id,
      nombre: b.name,
      punto: { lat: Number(centro.lat.toFixed(6)), lon: Number(centro.lon.toFixed(6)) },
      noches: b.nights,
      entrada: fechas[i].entrada,
      salida: fechas[i].salida,
      zonas: zonas.map((z) => z.id),
      dias: dias[i],
    };
  });
  const primera = bases[0];
  const ultima = bases[bases.length - 1];
  return {
    bases,
    traslados: basesSeguidas(bases).map(([de, a]) => trasladoSinMedir(de, a)),
    llegar: { base: primera.id, fecha: primera.entrada, transportes: [] },
    volver: { base: ultima.id, fecha: ultima.salida, transportes: [] },
  };
}
