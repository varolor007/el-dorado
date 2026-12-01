// La segunda llamada a un asiento (16.1). Cuando un puesto acaba sin entregar por algo que puede pasarse solo (no
// contestó, el proceso murió, se le acabó su tope de tiempo o el filtro del modelo marcó el mensaje), la casa aparta
// esa llamada, le monta otra vez su puesto, con el mismo nombre, el mismo contrato y el mismo material, y lo lanza una
// vez más, ella sola, antes de parar o de dar lo suyo por perdido. Este archivo no llama a ninguna IA.
//
// No es una vuelta: una vuelta (`-vN`) lleva lo que estaba mal de una entrega (`returned.json`), y cuenta rojos. Esta
// llamada no tuvo entrega que mirar, y el puesto sigue siendo el mismo: quien lo espera no nota nada más que la
// espera. Lo apartado queda en el run, en `llamadas/<puesto>-llamada-<n>/` (su puesto, su sello, lo que consultó y lo
// que dijo), y su trabajo, con ese nombre y con lo que gastó, que sigue contando para el techo y para lo gastado.

import { existsSync, mkdirSync, renameSync } from "node:fs";
import { join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { LLAMADAS_DE_MAS, TOPE_POR_ASIENTO, type EstadoDeUnTrabajo } from "../data/pasos.ts";
import { huella } from "../gates/puerta_metodo.ts";
import { lanzarAsiento, type AlContar, type Lanzador, type Resultado, type Tope } from "./asiento.ts";
import { leerSello, montarOtraVez, type Puesto } from "./puesto.ts";
import { apartarTrabajo, apuntarTrabajo, type Trabajo } from "./trabajos.ts";

/** Donde quedan, en el run, las llamadas apartadas. */
export const LLAMADAS = "llamadas";

/** El nombre de una llamada apartada: la primera de `ruta-v1` es `ruta-v1-llamada-1`. */
export const apartadaDe = (puesto: string, n: number): string => `${puesto}-llamada-${n}`;

/** Cuántas llamadas de un puesto se han apartado ya. */
export function apartadas(carpeta: string, puesto: string): number {
  let n = 0;
  while (existsSync(join(resolve(carpeta), LLAMADAS, apartadaDe(puesto, n + 1)))) n++;
  return n;
}

/**
 * Si a un puesto que acabó sin entregar le toca otra llamada: si su fallo se pasa solo y aún le quedan. Al que tiene
 * un tope más corto porque otros le esperan (el de las entradas), si se le acabó el tiempo no se le espera otra vez.
 */
export function tocaOtraLlamada(carpeta: string, puesto: Puesto, r: Pick<Resultado, "sePasaSolo" | "fueraDeTope">) {
  if (!r.sePasaSolo) return false;
  if (r.fueraDeTope && puesto.asiento in TOPE_POR_ASIENTO) return false;
  return apartadas(carpeta, puesto.id) < LLAMADAS_DE_MAS;
}

/**
 * Aparta la llamada que no entregó y monta otra vez su puesto, con lo mismo que se le dio. Solo si su contrato y su
 * material son los del sello: si se tocaron, no hay «lo mismo» que volver a dar, y se queda como estaba (null). Todo
 * de una vez, sin esperar a nada: nadie lee el run a medias.
 */
export function volverAMontar(carpeta: string, puesto: Puesto, trabajo: Trabajo): Puesto | null {
  try {
    if (!isDeepStrictEqual(huella(puesto.carpeta), leerSello(puesto).archivos)) return null;
  } catch {
    return null;
  }
  const n = apartadas(carpeta, puesto.id) + 1;
  const aparte = join(resolve(carpeta), LLAMADAS, apartadaDe(puesto.id, n));
  mkdirSync(aparte, { recursive: true });
  renameSync(puesto.carpeta, join(aparte, "puesto"));
  renameSync(puesto.sello, join(aparte, "sello.json"));
  // Lo que consultó, lo que dijo y sus puertas son de esa llamada: la nueva empieza sin nada de eso.
  const suyos: [string, string][] = [
    [join(carpeta, "consultado", `${puesto.id}.json`), "consultado.json"],
    [join(carpeta, "respuestas", `${puesto.id}.txt`), "respuesta.txt"],
    [join(carpeta, `${puesto.id}.puertas.json`), "puertas.json"],
  ];
  for (const [de, a] of suyos) if (existsSync(de)) renameSync(de, join(aparte, a));
  const nuevo = montarOtraVez(carpeta, puesto.id, puesto.asiento, join(aparte, "puesto"));
  apartarTrabajo(carpeta, trabajo, apartadaDe(puesto.id, n));
  return nuevo;
}

export type AlLanzarUno = {
  ahora: () => Date;
  tope: Tope;
  /** Si se puede gastar otra llamada: con lo gastado en la que no entregó ya contado. */
  puedeGastar: () => boolean;
  /** Para cortarle desde fuera mientras trabaja (al llegar al techo), y lo que va diciendo que lleva gastado. */
  corte?: AbortSignal;
  alContar?: AlContar;
  /** Se le avisa al acabar cada llamada, ya apuntado su trabajo: lo que dijo que llevaba deja de estar en marcha. */
  alAcabarUna?: () => void;
};

/**
 * Lanza un puesto y apunta su trabajo, como lo hacen los momentos que lanzan un asiento suelto (cerrar, la guía,
 * preguntar por un alojamiento). Si acaba sin entregar por algo que se pasa solo, y se puede gastar, se le vuelve a
 * llamar. Devuelve el puesto de la última llamada, cómo acabó y su resultado.
 */
export async function lanzarConOtraLlamada(
  carpeta: string,
  puesto: Puesto,
  lanzador: Lanzador,
  o: AlLanzarUno,
): Promise<{ puesto: Puesto; estado: EstadoDeUnTrabajo; r: Resultado }> {
  let p = puesto;
  for (;;) {
    const llamada = apartadas(carpeta, p.id) + 1;
    const base = {
      puesto: p.id,
      asiento: p.asiento,
      desde: o.ahora().toISOString(),
      hasta: null,
      gasto: null,
      ...(llamada > 1 ? { llamada } : {}),
    };
    // Espera su turno hasta tener su hueco, y no gasta; al tenerlo, se mira otra vez el techo, que pudo alcanzarse
    // mientras esperaba (`puedeEmpezar`), y solo entonces trabaja.
    apuntarTrabajo(carpeta, { ...base, estado: "queued", fallo: null });
    const r = await lanzarAsiento(p, lanzador, o.tope, {
      corte: o.corte,
      alContar: o.alContar,
      puedeEmpezar: o.puedeGastar,
      alEmpezar: () => apuntarTrabajo(carpeta, { ...base, estado: "working", fallo: null }),
    });
    const entregado = existsSync(join(p.carpeta, "out", "delivery.json"));
    const estado = r.fueraDeTope || r.cortadoDeFuera ? "stopped" : r.error !== null || !entregado ? "failed" : "done";
    const fallo = estado === "done" ? null : (r.error ?? "acabó sin dejar su entrega");
    const hecho: Trabajo = { ...base, estado, hasta: o.ahora().toISOString(), gasto: r.gasto, fallo };
    apuntarTrabajo(carpeta, hecho);
    o.alAcabarUna?.();
    if (estado === "done" || !tocaOtraLlamada(carpeta, p, r) || !o.puedeGastar()) return { puesto: p, estado, r };
    const otro = volverAMontar(carpeta, p, hecho);
    if (otro === null) return { puesto: p, estado, r };
    p = otro;
  }
}
