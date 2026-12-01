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
//   dormir_por_base.a_medias.json  mientras se busca: cada base al acabarla, con lo que se le pidió; si la fuente
//                          falla a mitad, al volver no se buscan otra vez las que ya estaban. Se borra al acabar
//   mirar.json             (al preparar los mirados) los puestos del que mira, como siempre
//   mirados_por_base.json  (al preparar los mirados) a quién se mira de cada base, por qué y quién se queda sin mirar
//
// Al cambiar el alojamiento de una base (15.7): lo pedido desde su ficha (otra zona, otros mínimos u otro tope) se
// busca solo en esa base, y la búsqueda de las demás se copia de la versión de la que se parte, sin volver a
// preguntar a la fuente; a quien ya se miró, en cualquier base, se le copia su mirada (`reutilizarMiradas`), y solo
// se mira a los nuevos que caben en los topes. Los alojamientos tuyos (16.5) entran en su base.
//
// Este archivo no llama a ninguna IA. Lo engancha en el recorrido de la investigación el 15.6
// (`agent/launcher/varias_bases.ts`).

import { existsSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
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
import {
  anadirOfertas,
  buscarDondeHaya,
  type Busqueda,
  type Ficha,
  type ZonaDeBusqueda,
} from "../scripts/busqueda_alojamiento.ts";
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
import type { LoPedidoDeUnaBase } from "../scripts/alojamiento.ts";
import { laBaseQueSeBusca, loPedidoDeLaBase, reutilizarMiradas } from "./alojamiento.ts";
import { estanciaDe, sinAlojamiento, type Fuentes } from "./investigar.ts";
import { guardarJson } from "./mesa.ts";
import { prepararMirar, type Preparado } from "./mirar.ts";
import { rehechoDe } from "./rehacer.ts";
import { conLosTuyos, loQueNoCumple, losTuyosPorBase, tuyosDe } from "./tuyo.ts";
import { completo } from "../scripts/finalistas.ts";
import { contar } from "./vivo.ts";

/** Lo de fuera que usa la búsqueda por base: la fuente de alojamiento y, si la hay, la de otras ofertas. */
export type FuentesDeDormir = Pick<Fuentes, "alojamiento" | "ofertas">;

/** Lo que se encontró en cada base, en el run. */
export const DORMIR_POR_BASE = "dormir_por_base.json";
/** Lo que se lleva buscado mientras se busca, base a base: se borra al acabar todas. */
export const DORMIR_A_MEDIAS = "dormir_por_base.a_medias.json";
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

/** Lo que se le da a la búsqueda de una base, además de la base: lo pedido para ella y los tuyos que van en ella. */
export type ConLoTuyo = { pedido?: LoPedidoDeUnaBase | null; tuyos?: Ficha[] };

/**
 * La búsqueda de una base, con sus fechas y sus zonas, y su puerta 4. Lo que ya es finalista de una base de antes
 * (`yaEstan`) no vuelve a salir en esta: un alojamiento va una vez en el viaje, y se dice. Con lo pedido desde su ficha
 * (15.7), otra zona, otros mínimos u otro tope, como en un viaje de una base (`buscarConLoPedido`): la zona pedida no
 * se ensancha ni se bajan los mínimos. Los tuyos de esta base entran tal cual, con su precio de estas fechas.
 */
export async function buscarEnLaBase(
  viaje: Entendido,
  ruta: Ruta,
  base: BaseDelViaje,
  f: FuentesDeDormir,
  yaEstan: ReadonlySet<string> = new Set(),
  con: ConLoTuyo = {},
): Promise<BusquedaDeUnaBase> {
  const e = estanciaDeLaBase(viaje, base);
  const zonas = zonasDeLaBase(ruta, base);
  const p = con.pedido ?? null;
  const busqueda = await buscarDondeHaya(
    f.alojamiento,
    e,
    p?.zone == null
      ? zonas
      : [{ id: "asked", nombre: "asked", lat: p.zone.lat, lon: p.zone.lon, radio: p.zone.radius_m }],
    {
      minimos:
        p?.minimums == null
          ? ESCALERA_DE_MINIMOS
          : [{ nota: p.minimums.score, opiniones: p.minimums.reviews, estrellas: p.minimums.stars }],
      bastan: CANDIDATOS_QUE_BASTAN,
      radios: p?.zone == null ? ESCALERA_DE_RADIO : [1],
      radioMaximo: RADIO_MAXIMO,
      muchosSinPrecio: MUCHOS_SIN_PRECIO,
    },
    {
      finalistas: FINALISTAS,
      imprescindibles: imprescindiblesDeLaFuente(viaje.tastes),
      ...(p?.max_price == null ? {} : { tope: p.max_price }),
    },
  );
  const avisos: string[] = [];
  // Lo que no cumple cada tuyo, con lo de esta base (15.7): sus mínimos, sus zonas y lo pedido para ella.
  const susZonas = ruta.zonas.filter((z) => base.zonas.includes(z.id));
  const conLoDeEstaBase = (t: Ficha): Ficha =>
    t.tuyo === undefined
      ? t
      : {
          ...t,
          tuyo: {
            ...t.tuyo,
            noCumple: loQueNoCumple(t.alojamiento, completo(t.precio), busqueda, {
              tastes: viaje.tastes,
              tope: p?.max_price ?? null,
              zonas: susZonas,
            }),
          },
        };
  avisos.push(
    ...conLosTuyos(busqueda, (con.tuyos ?? []).filter((t) => !yaEstan.has(t.alojamiento.id)).map(conLoDeEstaBase)),
  );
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

/**
 * Una búsqueda por base, de una en una y en el orden de las bases. Las que se dan en `deAntes` (por su id) no se
 * buscan: van tal cual, y lo suyo no sale en las demás. Lo pedido y los tuyos de cada base, en `con`. Al acabar cada
 * base, `alAcabar` recibe las hechas hasta ahí, para guardarlas.
 */
export async function buscarPorBase(
  viaje: Entendido,
  ruta: Ruta,
  porBases: Pick<PorBases, "bases">,
  f: FuentesDeDormir,
  con: (base: string) => ConLoTuyo = () => ({}),
  deAntes: ReadonlyMap<string, BusquedaDeUnaBase> = new Map(),
  alAcabar: (hechas: BusquedaDeUnaBase[]) => void = () => {},
): Promise<BusquedaDeUnaBase[]> {
  const hechas: BusquedaDeUnaBase[] = [];
  const yaEstan = new Set<string>();
  for (const b of deAntes.values()) for (const x of b.busqueda.finalistas) yaEstan.add(x.alojamiento.id);
  for (const base of porBases.bases) {
    const copiada = deAntes.get(base.id);
    const b = copiada ?? (await buscarEnLaBase(viaje, ruta, base, f, yaEstan, con(base.id)));
    for (const x of b.busqueda.finalistas) yaEstan.add(x.alojamiento.id);
    hechas.push(b);
    alAcabar(hechas);
  }
  return hechas;
}

/**
 * Lo que hace que la búsqueda de una base sea la misma: la base, sus fechas, sus zonas como se buscan (su centro y su
 * radio, de la ruta) y lo pedido y los tuyos de esa base.
 */
function claveDeLaBase(ruta: Ruta, base: BaseDelViaje, con: ConLoTuyo): string {
  const { id, entrada, salida } = base;
  return JSON.stringify({ id, entrada, salida, zonas: zonasDeLaBase(ruta, base), con });
}

/**
 * Lo guardado a medias que sigue valiendo, por base: las primeras bases en su orden mientras cada una sea la misma
 * (`claveDeLaBase`). En cuanto una no lo es, ni esa ni las de detrás, porque cada base quita lo que ya salía en las de
 * antes.
 */
function loBuscadoAMedias(
  run: string,
  ruta: Ruta,
  porBases: Pick<PorBases, "bases">,
  con: (base: string) => ConLoTuyo,
): Map<string, BusquedaDeUnaBase> {
  const sigue = new Map<string, BusquedaDeUnaBase>();
  if (!existsSync(join(run, DORMIR_A_MEDIAS))) return sigue;
  const guardadas = leer<{ bases: { clave: string; busqueda: BusquedaDeUnaBase }[] }>(run, DORMIR_A_MEDIAS).bases;
  for (const [i, base] of porBases.bases.entries()) {
    const g = guardadas[i];
    if (g === undefined || g.busqueda.base !== base.id || g.clave !== claveDeLaBase(ruta, base, con(base.id))) break;
    sigue.set(base.id, g.busqueda);
  }
  return sigue;
}

/**
 * Lo de la versión de la que parte este run que sigue valiendo para cada base (15.7): si el run rehace solo por lo
 * pedido desde la ficha de una base, la búsqueda de cada una de las demás, tal cual, si es de la misma base (sus
 * fechas y sus zonas). Vacío si el run no rehace así: entonces se busca en todas.
 */
export function busquedasQueSiguen(run: string, porBases: Pick<PorBases, "bases">): Map<string, BusquedaDeUnaBase> {
  const r = rehechoDe(run);
  const sola = laBaseQueSeBusca(run);
  const sigue = new Map<string, BusquedaDeUnaBase>();
  if (r === null || sola === null || !r.cambio.every((c) => c === "lodging")) return sigue;
  const desde = join(dirname(resolve(run)), String(r.de));
  if (!existsSync(join(desde, DORMIR_POR_BASE))) return sigue;
  for (const antes of basesDelRun(desde)) {
    const base = porBases.bases.find((b) => b.id === antes.base);
    const misma =
      base !== undefined &&
      base.entrada === antes.entrada &&
      base.salida === antes.salida &&
      base.zonas.length === antes.zonas.length &&
      base.zonas.every((z) => antes.zonas.includes(z));
    if (misma && antes.base !== sola) sigue.set(antes.base, antes);
  }
  return sigue;
}

/**
 * Los tuyos de un run que van en una base (16.5 y 15.7): los que le tocan con la ruta de ahora (`losTuyosPorBase`), que
 * no son siempre los que se pusieron en la base de su mismo id: si la ruta cambió, esa puede ser ya otra ciudad.
 */
export function tuyosDeLaBase(run: string, base: string, porBases: Pick<PorBases, "bases">, ruta: Ruta): Ficha[] {
  return losTuyosPorBase(tuyosDe(run), porBases.bases, ruta.zonas).deLaBase[base] ?? [];
}

/** Los rojos de la puerta 4 de todas las bases, cada uno con la base de la que es. Vacío si todas pasan. */
export function rojosDeLasPuertas(bases: BusquedaDeUnaBase[]): Rojo[] {
  return bases.flatMap((b) => b.puerta.rojos.map((r) => ({ donde: `${b.base}: ${r.donde}`, que: r.que })));
}

/**
 * Cada base sin ningún alojamiento con precio, con su nombre y por qué. Vacío si todas tienen cama. Va en
 * «alojamiento», como en un viaje de una base, para que la parada sea la de no haber encontrado con qué trabajar
 * (y se ofrezca cambiar lo pedido), y no la de una casa rota.
 */
export function rojosSinCama(bases: BusquedaDeUnaBase[]): Rojo[] {
  return basesSinCama(bases).map((b) => ({ donde: "alojamiento", que: `${b.nombre}: ${sinAlojamiento(b.busqueda)}` }));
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
  if (!existsSync(join(run, DORMIR_POR_BASE))) {
    // Con lo pedido para una base, solo esa se busca otra vez; las demás, como estaban (15.7).
    const con = (base: string): ConLoTuyo => ({
      pedido: loPedidoDeLaBase(run, base),
      tuyos: tuyosDeLaBase(run, base, porBases, ruta),
    });
    // Si la fuente falló a mitad la vez de antes, las bases que ya se acabaron no se buscan otra vez.
    const deAntes = new Map([...busquedasQueSiguen(run, porBases), ...loBuscadoAMedias(run, ruta, porBases, con)]);
    const alAcabar = (hechas: BusquedaDeUnaBase[]): void =>
      guardarJson(join(run, DORMIR_A_MEDIAS), {
        bases: hechas.map((busqueda) => {
          const base = porBases.bases.find((b) => b.id === busqueda.base)!;
          return { clave: claveDeLaBase(ruta, base, con(base.id)), busqueda };
        }),
      });
    guardar(run, DORMIR_POR_BASE, { bases: await buscarPorBase(viaje, ruta, porBases, f, con, deAntes, alAcabar) });
    rmSync(join(run, DORMIR_A_MEDIAS), { force: true });
  }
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
  const caben = [...mirados.map((m) => m.alojamiento), ...tuyos];
  // Si este run rehace el alojamiento (15.7), a quien ya se miró en la versión de antes se le copia su mirada, y no
  // se le vuelve a mirar ni a pagar: solo se mira a los nuevos que caben en los topes.
  const reusadas = reutilizarMiradas(run, busqueda, Number.POSITIVE_INFINITY, caben);
  const solo = reusadas === null ? caben : [...reusadas.reusadas, ...reusadas.nuevas];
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
  if (reusadas !== null && reusadas.reusadas.length > 0)
    avisos.push(`${reusadas.reusadas.length} ya se miraron en la versión de antes: no se vuelven a mirar`);
  return { ...p, avisos, mirados, sinMirar };
}
