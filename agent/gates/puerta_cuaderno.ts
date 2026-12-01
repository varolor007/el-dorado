// La puerta del cuaderno de arreglos (16.7): lo que el código comprueba antes de guardar un arreglo, para que al
// cuaderno de un asiento, que se le da en cualquier run de cualquier viajero, no pase nada de un viaje ni de una IA.
//
// Al cuaderno no va ningún texto: ni la indicación del conductor (texto de una IA que ha leído material de un viaje),
// ni el rojo (texto de una puerta, que a veces lleva dentro lo que entregó el asiento). Va el nombre de una regla de
// la lista cerrada de la casa (`REGLAS`, en `agent/data/cuaderno.ts`), y lo que recibe el asiento es la indicación
// que la casa escribió para esa regla. La regla de un rojo la deduce aquí el código, por la frase con la que la
// escribe la puerta: lo que la puerta pone dentro de su frase (un archivo, un número, lo que escribió el asiento) solo
// sirve para reconocerla, y no se guarda. Un rojo que no es de ninguna regla de la lista no se guarda.

import { REGLAS, type ComoLoDice, type Regla } from "../data/cuaderno.ts";
import type { Rojo } from "./puerta_busqueda.ts";

const escapar = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** La frase de una puerta como patrón: lo suyo, tal cual; donde pone algo, cualquier cosa en una línea. */
const patron = (frase: string): RegExp => new RegExp(`^${frase.split("{}").map(escapar).join("[^\\n]+?")}$`, "u");

/** Cuánto dice una frase por sí misma: lo que no es hueco. Con un `donde`, más: es más precisa. */
const precision = (c: ComoLoDice): number => c.que.replace(/\{\}/g, "").length + (c.donde === undefined ? 0 : 1000);

const PATRONES: { regla: Regla; como: ComoLoDice; que: RegExp; donde: RegExp | null; precision: number }[] =
  REGLAS.flatMap((regla) =>
    regla.rojos.map((como) => ({
      regla,
      como,
      que: patron(como.que),
      donde: como.donde === undefined ? null : patron(como.donde),
      precision: precision(como),
    })),
  ).sort((a, b) => b.precision - a.precision);

const POR_ID = new Map(REGLAS.map((r) => [r.id, r]));

/** La regla de la lista con ese nombre, si la hay. */
export const reglaPorId = (id: unknown): Regla | null => (typeof id === "string" ? (POR_ID.get(id) ?? null) : null);

/**
 * La regla de un rojo, si está en la lista: la frase más precisa de la lista que lo dice entero. Null si ninguna.
 * Lo que la puerta metió en su frase no cambia la regla que se guarda: siempre es un nombre de la lista.
 */
export function reglaDelRojo(rojo: Rojo): Regla | null {
  if (typeof rojo?.que !== "string" || typeof rojo.donde !== "string") return null;
  const que = rojo.que.trim();
  for (const p of PATRONES) {
    if (!p.que.test(que)) continue;
    if (p.donde !== null && !p.donde.test(rojo.donde.trim())) continue;
    return p.regla;
  }
  return null;
}

/** Las reglas de unos rojos, cada una una vez y en su orden, y cuántos rojos se quedaron sin la suya. */
export function reglasDeLosRojos(rojos: Rojo[]): { reglas: Regla[]; sinRegla: number } {
  const reglas: Regla[] = [];
  let sinRegla = 0;
  for (const rojo of rojos) {
    const r = reglaDelRojo(rojo);
    if (r === null) sinRegla++;
    else if (!reglas.includes(r)) reglas.push(r);
  }
  return { reglas, sinRegla };
}
