// Dónde dormir, por base (15.4), en la casa: una búsqueda por base, con sus fechas, sus zonas y su puerta 4; lo que
// se encuentra en cada una, guardado en el run sabiendo de qué base es; la base que se queda sin cama, dicha con su
// nombre; y preparar al que mira solo a los que caben en los dos topes de miradas. Las cuentas (quién se mira, la
// nota de la zona por base, juntar las búsquedas), en `agent/scripts/dormir_por_base.ts`.
//
// Es la misma búsqueda y la misma escalera que la de un viaje de una base (`buscar`, en `investigar.ts`): las mismas
// zonas de la ruta, la escalera de mínimos, los ensanches, lo imprescindible que declara la fuente, los finalistas y
// las otras ofertas. Lo único que cambia de una base a otra son sus fechas y sus zonas. Con una sola base, sale lo
// mismo que hoy y con las mismas llamadas a la fuente.
//
// Lo que deja en el run:
//
//   dormir_por_base.json   cada base, en su orden: su búsqueda entera, su puerta 4 y sus avisos
//   mirar.json             (al preparar los mirados) los puestos del que mira, como siempre
//   mirados_por_base.json  (al preparar los mirados) a quién se mira de cada base, por qué y quién se queda sin mirar
//
// Este archivo no llama a ninguna IA. Lo engancha en el recorrido de la investigación el 15.6
// (`agent/launcher/varias_bases.ts`).

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CANDIDATOS_QUE_BASTAN,
  ESCALERA_DE_MINIMOS,
  ESCALERA_DE_RADIO,
  FINALISTAS,
  MUCHOS_SIN_PRECIO,
  RADIO_MAXIMO,
} from "../data/cribas.ts";
import { puertaBusqueda, type Rojo } from "../gates/puerta_busqueda.ts";
import type { BaseDelViaje, PorBases } from "../output/viaje.ts";
import { imprescindiblesDeLaFuente } from "../scripts/alojamiento.ts";
import { anadirOfertas, buscarDondeHaya, type Busqueda, type ZonaDeBusqueda } from "../scripts/busqueda_alojamiento.ts";
import {
  juntarLasBusquedas,
  losMirados,
  basesSinCama,
  type BusquedaDeUnaBase,
  type Mirado,
} from "../scripts/dormir_por_base.ts";
import type { Entendido, Ruta } from "../scripts/formas.ts";
import type { Opciones as OpcionesDeFotos } from "../tools/fotos.ts";
import type { Estancia } from "../tools/fuentes/tipos.ts";
import { estanciaDe, sinAlojamiento, type Fuentes } from "./investigar.ts";
import { guardarJson } from "./mesa.ts";
import { prepararMirar, type Preparado } from "./mirar.ts";
import { contar } from "./vivo.ts";

/** Lo de fuera que usa la búsqueda por base: la fuente de alojamiento y, si la hay, la de otras ofertas. */
export type FuentesDeDormir = Pick<Fuentes, "alojamiento" | "ofertas">;

/** Lo que se encontró en cada base, en el run. */
export const DORMIR_POR_BASE = "dormir_por_base.json";
/** A quién se mira de cada base, en el run. */
export const MIRADOS_POR_BASE_DEL_RUN = "mirados_por_base.json";

const leer = <T>(run: string, nombre: string): T => JSON.parse(readFileSync(join(run, nombre), "utf8")) as T;
function guardar(run: string, nombre: string, dato: unknown): void {
  guardarJson(join(run, nombre), dato);
  contar(run);
}

/** Las zonas donde se busca en una base: las suyas de la ruta, con su centro y su radio, como en `buscar`. */
export function zonasDeLaBase(ruta: Ruta, base: Pick<BaseDelViaje, "zonas">): ZonaDeBusqueda[] {
  return ruta.zonas
    .filter((z) => base.zonas.includes(z.id))
    .map((z) => ({ id: z.id, nombre: z.label, lat: z.centre.lat, lon: z.centre.lon, radio: z.radius_m }));
}

/** La estancia de una base: la del viaje, con las fechas de la base. Con una sola base, la del viaje tal cual. */
export function estanciaDeLaBase(viaje: Entendido, base: Pick<BaseDelViaje, "entrada" | "salida">): Estancia {
  return { ...estanciaDe(viaje), entrada: base.entrada, salida: base.salida };
}

/**
 * La búsqueda de una base, con sus fechas y sus zonas, y su puerta 4. Lo que ya es finalista de una base de antes
 * (`yaEstan`) no vuelve a salir en esta: un alojamiento va una vez en el viaje, y se dice.
 */
export async function buscarEnLaBase(
  viaje: Entendido,
  ruta: Ruta,
  base: BaseDelViaje,
  f: FuentesDeDormir,
  yaEstan: ReadonlySet<string> = new Set(),
): Promise<BusquedaDeUnaBase> {
  const e = estanciaDeLaBase(viaje, base);
  const zonas = zonasDeLaBase(ruta, base);
  const busqueda = await buscarDondeHaya(
    f.alojamiento,
    e,
    zonas,
    {
      minimos: ESCALERA_DE_MINIMOS,
      bastan: CANDIDATOS_QUE_BASTAN,
      radios: ESCALERA_DE_RADIO,
      radioMaximo: RADIO_MAXIMO,
      muchosSinPrecio: MUCHOS_SIN_PRECIO,
    },
    { finalistas: FINALISTAS, imprescindibles: imprescindiblesDeLaFuente(viaje.tastes) },
  );
  const avisos: string[] = [];
  const repetidos = busqueda.finalistas.filter((x) => yaEstan.has(x.alojamiento.id));
  if (repetidos.length > 0) {
    busqueda.finalistas = busqueda.finalistas.filter((x) => !yaEstan.has(x.alojamiento.id));
    avisos.push(`${repetidos.length} ya salían en una base de antes: van con aquella`);
  }
  if (f.ofertas !== undefined) {
    for (const z of ruta.zonas.filter((x) => base.zonas.includes(x.id))) {
      // A la otra fuente se le dice la zona con nombres de los datos, no con palabras de un asiento.
      const lugar = `${z.label.split(", ")[0]}, ${viaje.destination.name}`;
      try {
        const casados = anadirOfertas(busqueda, await f.ofertas(lugar, e), lugar);
        avisos.push(`otras ofertas en ${z.label}: casan ${casados}`);
      } catch (error) {
        // El mensaje de un fallo trae un trozo de lo que contestó la fuente: no se guarda con los avisos.
        void error;
        avisos.push(`sin otras ofertas en ${z.label}: la fuente no contesta`);
      }
    }
  }
  return {
    base: base.id,
    nombre: base.nombre,
    noches: base.noches,
    entrada: base.entrada,
    salida: base.salida,
    zonas: zonas.map((z) => z.id),
    busqueda,
    puerta: puertaBusqueda(busqueda, FINALISTAS),
    avisos,
  };
}

/** Una búsqueda por base, de una en una y en el orden de las bases. */
export async function buscarPorBase(
  viaje: Entendido,
  ruta: Ruta,
  porBases: Pick<PorBases, "bases">,
  f: FuentesDeDormir,
): Promise<BusquedaDeUnaBase[]> {
  const hechas: BusquedaDeUnaBase[] = [];
  const yaEstan = new Set<string>();
  for (const base of porBases.bases) {
    const b = await buscarEnLaBase(viaje, ruta, base, f, yaEstan);
    for (const x of b.busqueda.finalistas) yaEstan.add(x.alojamiento.id);
    hechas.push(b);
  }
  return hechas;
}

/** Los rojos de la puerta 4 de todas las bases, cada uno con la base de la que es. Vacío si todas pasan. */
export function rojosDeLasPuertas(bases: BusquedaDeUnaBase[]): Rojo[] {
  return bases.flatMap((b) => b.puerta.rojos.map((r) => ({ donde: `${b.base}: ${r.donde}`, que: r.que })));
}

/** Cada base sin ningún alojamiento con precio, con su nombre y por qué. Vacío si todas tienen cama. */
export function rojosSinCama(bases: BusquedaDeUnaBase[]): Rojo[] {
  return basesSinCama(bases).map((b) => ({ donde: b.base, que: `${b.nombre}: ${sinAlojamiento(b.busqueda)}` }));
}

/** Lo que dice el paso de dormir por base: los rojos de su puerta 4 y las bases sin cama. Si hay alguno, se para. */
export type DeDormir = { puerta: Rojo[]; sinCama: Rojo[] };

/**
 * El paso entero: busca en cada base, si no se buscó ya en este run, y lo guarda (`dormir_por_base.json`). Devuelve
 * los rojos de la puerta 4 de cada base y las bases sin cama: con cualquiera de los dos el viaje se para ahí, como un
 * viaje de una base con su puerta 4 en rojo o sin alojamiento.
 */
export async function dormirPorBase(
  run: string,
  viaje: Entendido,
  ruta: Ruta,
  porBases: Pick<PorBases, "bases">,
  f: FuentesDeDormir,
): Promise<DeDormir> {
  if (!existsSync(join(run, DORMIR_POR_BASE)))
    guardar(run, DORMIR_POR_BASE, { bases: await buscarPorBase(viaje, ruta, porBases, f) });
  const bases = basesDelRun(run);
  return { puerta: rojosDeLasPuertas(bases), sinCama: rojosSinCama(bases) };
}

/** Lo que se encontró en cada base de un run, en su orden. */
export function basesDelRun(run: string): BusquedaDeUnaBase[] {
  return leer<{ bases: BusquedaDeUnaBase[] }>(run, DORMIR_POR_BASE).bases;
}

/**
 * La búsqueda del viaje, con lo de todas las bases: la que va en `busqueda.json` del run y leen mirar, la tabla, el
 * viaje y lo que se ve en vivo. De qué base es cada alojamiento, en `deLaBase`.
 */
export function busquedaDelViaje(
  run: string,
  viaje: Entendido,
): { busqueda: Busqueda; deLaBase: Record<string, string> } {
  return juntarLasBusquedas(basesDelRun(run), estanciaDe(viaje));
}

/**
 * Prepara al que mira solo a los que caben en los dos topes (`losMirados`), cada uno con las fechas de su base, sobre
 * la búsqueda del viaje (la de `busquedaDelViaje`, la misma que va en `busqueda.json`, para que cada puesto sea el de
 * su finalista). Con una sola base, como hoy: a todos sus finalistas. Guarda a quién se mira y quién se queda sin.
 */
export async function prepararLosMirados(
  run: string,
  viaje: Entendido,
  o: { fotos?: OpcionesDeFotos } = {},
): Promise<Preparado & { mirados: Mirado[]; sinMirar: string[] }> {
  const bases = basesDelRun(run);
  const { busqueda, deLaBase } = busquedaDelViaje(run, viaje);
  if (bases.length === 1) {
    const p = await prepararMirar(busqueda, run, { pasadas: 1, fotos: o.fotos });
    return { ...p, mirados: [], sinMirar: [] };
  }
  const mirados = losMirados(bases);
  const tuyos = busqueda.finalistas.filter((x) => x.tuyo !== undefined).map((x) => x.alojamiento.id);
  const solo = [...mirados.map((m) => m.alojamiento), ...tuyos];
  const sinMirar = busqueda.finalistas.map((x) => x.alojamiento.id).filter((id) => !solo.includes(id));
  const estancias: Record<string, Estancia> = {};
  for (const x of busqueda.finalistas) {
    const base = bases.find((b) => b.base === deLaBase[x.alojamiento.id]);
    if (base !== undefined) estancias[x.alojamiento.id] = base.busqueda.estancia;
  }
  const p = await prepararMirar(busqueda, run, { pasadas: 1, fotos: o.fotos, solo, estancias });
  guardar(run, MIRADOS_POR_BASE_DEL_RUN, { mirados, sinMirar });
  const avisos = [...p.avisos];
  if (sinMirar.length > 0) avisos.push(`${sinMirar.length} finalistas se quedan sin mirar: no caben en el tope`);
  return { ...p, avisos, mirados, sinMirar };
}
