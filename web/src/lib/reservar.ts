// Reservar, en un viaje cerrado (15.7), sin pantalla: la línea de los traslados de un viaje de varias bases.
// No se reservan, pero el total de hoy los lleva (`loQueNoSeVuelveAPedir`, en la casa): con su línea, lo que se ve
// suma lo que dice el total.

import type { Cierre, Viaje } from "../../../agent/output/viaje.ts";
import { loQueNoSeVuelveAPedir } from "../../../agent/scripts/cierre.ts";
import { esDeVariasBases } from "./bases.ts";

/**
 * Lo que suman los traslados en el total de un viaje cerrado de varias bases, con la cuenta de la casa: lo mismo que
 * ella añadió a las piezas al cerrar. Null en un viaje de una base, o si la manera del cierre ya no está en el viaje.
 */
export function lineaDeLosTraslados(v: Viaje, cierre: Cierre): { total: number; moneda: string } | null {
  if (!esDeVariasBases(v)) return null;
  const m = v.maneras.find((x) => x.id === cierre.manera);
  if (m === undefined) return null;
  return { total: loQueNoSeVuelveAPedir(v, m), moneda: cierre.moneda };
}
