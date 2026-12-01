// Llegar y volver de un viaje de varias bases (15.3), en el run: lee la ruta que ya está en el run, saca sus bases,
// busca los dos vuelos de ida (y la ida y vuelta, si sirve para las dos puntas), cuenta sus palancas y lo guarda todo
// en `llegar_y_volver.json`. La búsqueda y las cuentas son de `agent/scripts/llegar_y_volver.ts`; aquí solo se lee y
// se guarda. Un viaje de una base no pasa por aquí: sigue con la parrilla de siempre, y no se guarda nada.
//
// Está en el recorrido de la investigación desde el 15.6: `agent/launcher/varias_bases.ts` llama a
// `llegarYVolverDelRun` justo después de la ruta, con lo que dejó.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { PorBases } from "../output/bases.ts";
import { basesDeLaRuta } from "../scripts/bases.ts";
import type { Entendido, Ruta } from "../scripts/formas.ts";
import {
  billetesDe,
  buscarLlegarYVolver,
  conLlegarYVolver,
  palancasDeLlegarYVolver,
  type BilletesDeLlegarYVolver,
  type LlegarYVolver,
  type PalancaDeLlegarYVolver,
} from "../scripts/llegar_y_volver.ts";
import type { AlBuscar } from "../scripts/transporte.ts";
import type { FuenteTransporte } from "../tools/fuentes/tipos.ts";
import { guardarJson } from "./mesa.ts";

/** El archivo del run donde se guarda. */
export const ARCHIVO_DE_LLEGAR_Y_VOLVER = "llegar_y_volver.json";

/**
 * Lo que se guarda en el run: lo de varias bases del viaje con sus billetes de llegar y volver puestos, lo que se
 * buscó (null si no hay fuente de transporte), los billetes que entran en el viaje, sus palancas y los avisos.
 */
export type DeLlegarYVolver = {
  porBases: PorBases;
  busqueda: LlegarYVolver | null;
  billetes: BilletesDeLlegarYVolver | null;
  palancas: PalancaDeLlegarYVolver[];
  avisos: string[];
  /** El run en que se puso tu vuelo en su punta (15.7): se pone una vez por run. */
  tuVueloEn?: string;
};

/**
 * Busca llegar y volver de un run con su ruta ya hecha (`ruta.json`), y lo guarda. Si el viaje es de una base, no
 * hace nada y da null. Sin fuente de transporte, guarda las bases sin billetes y lo dice. Lo que falla en la fuente no
 * para nada: va en los avisos.
 */
export async function llegarYVolverDelRun(
  run: string,
  viaje: Entendido,
  fuente: FuenteTransporte | undefined,
  o: AlBuscar = {},
): Promise<DeLlegarYVolver | null> {
  const ruta = JSON.parse(readFileSync(join(run, "ruta.json"), "utf8")) as Ruta;
  const pb = basesDeLaRuta(ruta, viaje.dates.check_in);
  if (pb.bases.length < 2) return null;
  let dato: DeLlegarYVolver;
  if (fuente === undefined)
    dato = {
      porBases: pb,
      busqueda: null,
      billetes: null,
      palancas: [],
      avisos: ["llegar y volver: no se busca, porque no hay fuente de transporte"],
    };
  else {
    const busqueda = (await buscarLlegarYVolver(viaje, pb, fuente, o))!;
    const billetes = billetesDe(busqueda);
    dato = {
      porBases: conLlegarYVolver(pb, billetes),
      busqueda,
      billetes,
      palancas: palancasDeLlegarYVolver(busqueda, pb),
      avisos: busqueda.avisos,
    };
  }
  guardarJson(join(run, ARCHIVO_DE_LLEGAR_Y_VOLVER), dato);
  return dato;
}

/** Lo que guardó llegar y volver en un run, o null si no hay (un viaje de una base, o todavía no se ha buscado). */
export function llegarYVolverDe(run: string): DeLlegarYVolver | null {
  const ruta = join(run, ARCHIVO_DE_LLEGAR_Y_VOLVER);
  return existsSync(ruta) ? (JSON.parse(readFileSync(ruta, "utf8")) as DeLlegarYVolver) : null;
}
