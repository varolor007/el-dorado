// Un alojamiento que has visto tú (16.5), en la casa. Lo pasas por su nombre, con el sitio donde está si quieres, o por
// un enlace; la casa lo busca en la fuente de alojamiento, cerca de tu destino, y:
//
// - Si no está, se dice que no está, y no se inventa nada: no se abre su web ni ninguna otra (el PM, 30-nov). De un
//   enlace solo se saca el texto que ya trae la dirección: la casa no abre páginas de fuera por su cuenta.
// - Si salen varios, se enseñan para que elijas uno (`find_own_lodging`, que no gasta).
// - Si está: se le pone precio para tus fechas y tu grupo, pasa la puerta 4 como cualquier finalista, y entra en el
//   viaje como uno más, marcado como tuyo, en una versión nueva (`add_own_lodging`, que gasta: una mirada y lo que se
//   rehace). No se le aplican las cribas que lo habrían dejado fuera de los finalistas, pero se dice lo que no cumple
//   de lo que pediste.
//
// Es un cambio de alojamiento con uno puesto por ti (8.2): la clase `own_lodging`. La búsqueda de la versión que ves
// se conserva y se le añade el tuyo; el que mira lo mira solo a él (a los demás se les copia su mirada, como en 8.2);
// y con él se rehacen la tabla, el que cruza y el que explica. Los tuyos viajan de versión en versión con lo pedido
// (`own`, en `rehacer.ts`) mientras su precio siga valiendo.
//
// Este archivo no llama a ninguna IA: busca en la fuente, comprueba y abre el run que rehace. Lo lanza la puerta.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { FINALISTAS } from "../data/cribas.ts";
import { ALOJAMIENTOS_TUYOS, TUYO } from "../data/tuyo.ts";
import { puertaBusqueda } from "../gates/puerta_busqueda.ts";
import type { NoCumple, Viaje } from "../output/viaje.ts";
import { imprescindiblesDeLaFuente, type PedidoDeAlojamiento } from "../scripts/alojamiento.ts";
import { fichasDe, type Busqueda, type Ficha } from "../scripts/busqueda_alojamiento.ts";
import { completo } from "../scripts/finalistas.ts";
import type { Entendido, ZonaResuelta } from "../scripts/formas.ts";
import { impactoDe, type EstimadoPorAsiento, type Impacto } from "../scripts/impacto.ts";
import { normalizado } from "../scripts/transporte.ts";
import { enLineaRecta } from "../tools/distancias.ts";
import type { Alojamiento, FuenteAlojamiento } from "../tools/fuentes/tipos.ts";
import { guardarJson, leerVersion, type ViajeEnLaMesa } from "./mesa.ts";
import { loPedidoDe, rehacer } from "./rehacer.ts";

/** Por qué no se puede con lo tuyo, por su clave y su estado (como el de HTTP); la frase la pone la web. */
export class FalloDeLoTuyo extends Error {
  estado: number;
  mas: Record<string, unknown>;
  constructor(estado: number, clave: string, mas: Record<string, unknown> = {}) {
    super(clave);
    this.estado = estado;
    this.mas = mas;
  }
}

const leer = <T>(carpeta: string, nombre: string): T => JSON.parse(readFileSync(join(carpeta, nombre), "utf8")) as T;

// ---------- lo que pasas

/** Las partes de una dirección que no son un nombre: las de siempre de una web de alojamientos, y los números. */
const NO_ES_UN_NOMBRE = /^(hotel|hotels|hoteles|rooms?|stay|property|properties|es|en|fr|de|it|pt|www|html?|php)$/;

/**
 * El nombre que se saca de un enlace, solo de lo que ya trae la dirección: la parte del camino más larga que tiene
 * letras, sin su extensión y con sus guiones como espacios. No se abre la página. Null si la dirección no trae nombre.
 */
export function nombreDelEnlace(texto: string): string | null {
  let u: URL;
  try {
    u = new URL(texto);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const partes = decodeURIComponentSeguro(u.pathname)
    .split("/")
    .map((p) => p.replace(/(\.[a-z]{2}(-[a-z]{2})?)?\.(html?|php|aspx?)$/i, ""))
    .map((p) =>
      p
        .split(/[-_+.]+/)
        .filter((w) => w !== "" && !/^\d+$/.test(w) && !NO_ES_UN_NOMBRE.test(w.toLowerCase()))
        .join(" "),
    )
    .filter((p) => /\p{L}{3,}/u.test(p));
  const mejor = partes.sort((a, b) => b.length - a.length)[0];
  return mejor === undefined ? null : mejor.slice(0, TUYO.letras);
}

function decodeURIComponentSeguro(x: string): string {
  try {
    return decodeURIComponent(x);
  } catch {
    return x;
  }
}

/** Lo que pasas, limpio: el nombre que se busca y si salió de un enlace. Lanza `bad_lodging` si no vale. */
export function loQuePasas(crudo: unknown): { nombre: string; deUnEnlace: boolean } {
  if (typeof crudo !== "string") throw new FalloDeLoTuyo(400, "bad_lodging");
  const texto = crudo.trim();
  if (texto.length > 2048 || /[\u0000-\u001f\u007f]/.test(texto)) throw new FalloDeLoTuyo(400, "bad_lodging");
  if (/^https?:\/\//i.test(texto)) {
    const nombre = nombreDelEnlace(texto);
    if (nombre === null) throw new FalloDeLoTuyo(400, "no_name_in_link");
    return { nombre, deUnEnlace: true };
  }
  if (texto.length < TUYO.minimoDeLetras || texto.length > TUYO.letras) throw new FalloDeLoTuyo(400, "bad_lodging");
  return { nombre: texto, deUnEnlace: false };
}

// ---------- la versión que ves

type DeLaVersion = { viaje: Viaje; entendido: Entendido; run: string; busqueda: Busqueda; zonas: ZonaResuelta[] };

function deLaVersion(v: ViajeEnLaMesa): DeLaVersion {
  if ((v.ficha.estado !== "on_map" && v.ficha.estado !== "closed") || v.ficha.version === null)
    throw new FalloDeLoTuyo(409, "not_now");
  const version = v.ficha.versiones.find((x) => x.n === v.ficha.version);
  const leida = leerVersion(v);
  if (version === undefined || leida === null) throw new FalloDeLoTuyo(409, "not_now");
  const run = join(v.carpeta, "runs", String(version.run));
  if (!existsSync(join(run, "busqueda.json"))) throw new FalloDeLoTuyo(409, "not_now");
  const zonas = existsSync(join(run, "ruta.json")) ? leer<{ zonas: ZonaResuelta[] }>(run, "ruta.json").zonas : [];
  return {
    viaje: leida.viaje as Viaje,
    entendido: leida.entendido as Entendido,
    run,
    busqueda: leer<{ busqueda: Busqueda }>(run, "busqueda.json").busqueda,
    zonas,
  };
}

/** Los alojamientos tuyos de un run: los de lo pedido en él o los que hereda y siguen valiendo. */
export function tuyosDe(run: string): Ficha[] {
  const pedido = loPedidoDe(run, "own");
  return Array.isArray(pedido) ? (pedido as Ficha[]).filter((f) => f?.tuyo !== undefined) : [];
}

/**
 * Añade a una búsqueda los tuyos que siguen valiendo: los que no están ya entre sus finalistas y tienen precio para
 * esa misma estancia. Devuelve los avisos de lo que se queda fuera.
 */
export function conLosTuyos(b: Busqueda, tuyos: Ficha[]): string[] {
  const avisos: string[] = [];
  for (const f of tuyos) {
    if (b.finalistas.some((x) => x.alojamiento.id === f.alojamiento.id)) continue;
    const p = f.precio;
    const e = b.estancia;
    const misma =
      p.entrada === e.entrada &&
      p.salida === e.salida &&
      p.adultos === e.adultos &&
      p.habitaciones === e.habitaciones &&
      p.moneda.toUpperCase() === e.moneda.toUpperCase();
    if (misma) b.finalistas.push(f);
    else avisos.push(`${f.alojamiento.nombre}: el tuyo se queda fuera, porque su precio era de otra estancia`);
  }
  return avisos;
}

// ---------- buscarlo en la fuente

/** Un alojamiento de la fuente que se llama como el que pasaste: lo que se te enseña para que elijas. */
export type CandidatoTuyo = {
  id: string;
  name: string;
  stars: number | null;
  score: number | null;
  reviews: number | null;
  /** A cuántos kilómetros está del centro de tu destino. */
  km: number;
};

/** Si un nombre de la fuente casa con el que pasaste: todas sus palabras, sin acentos ni mayúsculas, están en él. */
export function casaElNombre(buscado: string, deLaFuente: string): boolean {
  const palabras = normalizado(buscado)
    .split(" ")
    .filter((w) => w.length > 1);
  const suyo = ` ${normalizado(deLaFuente)} `;
  return palabras.length > 0 && palabras.every((w) => suyo.includes(` ${w} `));
}

/**
 * Busca en la fuente lo que pasaste, cerca del centro de tu destino: los que casan con su nombre, del más cercano al
 * más lejano, como mucho los que se enseñan. Código, sin IA y sin gastar.
 */
export async function buscarElTuyo(
  v: ViajeEnLaMesa,
  pasado: unknown,
  fuente: FuenteAlojamiento,
): Promise<{ looked_for: string; from_link: boolean; candidates: CandidatoTuyo[]; encontrados: Alojamiento[] }> {
  const { nombre, deUnEnlace } = loQuePasas(pasado);
  const { busqueda, viaje } = deLaVersion(v);
  if (fuente.porNombre === undefined) throw new FalloDeLoTuyo(503, "no_source");
  const centro = viaje.destino.punto;
  const cerca = { pais: busqueda.estancia.pais, lat: centro.lat, lon: centro.lon, radio: TUYO.radio };
  let todos: Alojamiento[];
  try {
    todos = await fuente.porNombre(nombre, cerca);
  } catch {
    // Lo que falla en la fuente lleva un trozo de lo que contestó: no se dice.
    throw new FalloDeLoTuyo(502, "source_failed");
  }
  const km = (a: Alojamiento): number => Math.round(enLineaRecta({ lat: a.lat, lon: a.lon }, centro) / 100) / 10;
  const encontrados = todos
    .filter((a) => casaElNombre(nombre, a.nombre) && km(a) * 1000 <= TUYO.radio)
    .sort((a, b) => km(a) - km(b) || a.id.localeCompare(b.id))
    .slice(0, TUYO.candidatos);
  return {
    looked_for: nombre,
    from_link: deUnEnlace,
    candidates: encontrados.map((a) => ({
      id: a.id,
      name: a.nombre,
      stars: a.estrellas,
      score: a.nota,
      reviews: a.opiniones,
      km: km(a),
    })),
    encontrados,
  };
}

// ---------- prepararlo

/** Lo que no cumple uno tuyo de lo que pediste: los mínimos de la búsqueda, lo imprescindible, tu tope y la zona. */
export function loQueNoCumple(
  a: Alojamiento,
  total: number,
  b: Busqueda,
  o: { tastes: Entendido["tastes"]; tope: number | null; zonas: ZonaResuelta[] },
): NoCumple[] {
  const no: NoCumple[] = [];
  const m = b.minimos;
  if (a.nota !== null && a.nota < m.nota) no.push({ que: "score", detalle: `${a.nota}<${m.nota}` });
  if (a.opiniones !== null && a.opiniones < m.opiniones)
    no.push({ que: "reviews", detalle: `${a.opiniones}<${m.opiniones}` });
  if (a.estrellas !== null && a.estrellas < m.estrellas)
    no.push({ que: "stars", detalle: `${a.estrellas}<${m.estrellas}` });
  for (const cosa of imprescindiblesDeLaFuente(o.tastes))
    if (a.declara !== undefined && !a.declara.includes(cosa)) no.push({ que: "must", detalle: `${cosa}:not_declared` });
  if (o.tope !== null && total > o.tope) no.push({ que: "max_price", detalle: `${total}>${o.tope}` });
  if (o.zonas.length > 0) {
    const fuera = o.zonas.every((z) => enLineaRecta({ lat: a.lat, lon: a.lon }, z.centre) > z.radius_m);
    if (fuera) {
      const metros = Math.min(...o.zonas.map((z) => enLineaRecta({ lat: a.lat, lon: a.lon }, z.centre)));
      no.push({ que: "far", detalle: `${Math.round(metros / 100) / 10}km` });
    }
  }
  return no;
}

/** Lo que entra en el viaje: la ficha del tuyo, con su precio y lo que no cumple. */
export type TuyoPreparado = { ficha: Ficha; tuyos: Ficha[] };

/**
 * Prepara el tuyo para entrar en la versión que ves: lo busca, lo elige (o te pide que elijas), le pone precio para
 * tus fechas y tu grupo, monta su ficha y la pasa por la puerta 4. No cambia nada.
 */
export async function prepararElTuyo(
  v: ViajeEnLaMesa,
  o: { lodging: unknown; choice?: unknown; hoy: Date },
  fuente: FuenteAlojamiento,
): Promise<TuyoPreparado> {
  const d = deLaVersion(v);
  const tuyos = tuyosDe(d.run).filter((f) => d.busqueda.finalistas.some((x) => x.alojamiento.id === f.alojamiento.id));
  if (tuyos.length >= ALOJAMIENTOS_TUYOS.enUnViaje) throw new FalloDeLoTuyo(429, "too_many_own");
  const hallado = await buscarElTuyo(v, o.lodging, fuente);
  if (hallado.encontrados.length === 0)
    throw new FalloDeLoTuyo(404, "not_in_source", { looked_for: hallado.looked_for });
  let elegido: Alojamiento | undefined;
  if (o.choice !== undefined && o.choice !== null) {
    elegido = hallado.encontrados.find((a) => a.id === o.choice);
    if (elegido === undefined) throw new FalloDeLoTuyo(400, "bad_choice", { candidates: hallado.candidates });
  } else if (hallado.encontrados.length > 1)
    throw new FalloDeLoTuyo(409, "choose_one", { candidates: hallado.candidates });
  else elegido = hallado.encontrados[0];
  if (d.busqueda.finalistas.some((x) => x.alojamiento.id === elegido.id))
    throw new FalloDeLoTuyo(409, "already_in_trip", { lodging: elegido.id });
  const e = d.busqueda.estancia;
  let precio;
  try {
    precio = (await fuente.precios([elegido.id], e)).find((p) => p.id === elegido.id);
  } catch {
    throw new FalloDeLoTuyo(502, "source_failed");
  }
  if (precio === undefined) throw new FalloDeLoTuyo(409, "no_price", { lodging: elegido.id, name: elegido.nombre });
  let ficha: Ficha;
  try {
    [ficha] = await fichasDe(fuente, [{ alojamiento: elegido, precio, motivo: "el tuyo: lo añadió el viajero" }], {});
  } catch {
    throw new FalloDeLoTuyo(502, "source_failed");
  }
  const pedido = loPedidoDe(d.run, "lodging") as PedidoDeAlojamiento | null;
  ficha.tuyo = {
    pedido: hallado.looked_for,
    cuando: o.hoy.toISOString(),
    noCumple: loQueNoCumple(elegido, completo(precio), d.busqueda, {
      tastes: d.entendido.tastes,
      tope: pedido?.max_price ?? null,
      zonas: d.zonas,
    }),
  };
  // La puerta 4, como a cualquier finalista: su precio es de esta estancia, de su fuente y de cuándo se vio.
  const puerta = puertaBusqueda({ ...d.busqueda, finalistas: [...d.busqueda.finalistas, ficha] }, FINALISTAS);
  const suyos = puerta.rojos.filter((r) => r.donde === elegido.id);
  if (suyos.length > 0) throw new FalloDeLoTuyo(422, "source_data");
  return { ficha, tuyos };
}

/**
 * Abre la investigación que rehace la versión que ves con el tuyo dentro: conserva su búsqueda y le añade la ficha
 * del tuyo, y deja por hacer mirarlo y lo que sale de ello. No lanza nada ni gasta: lo lleva la puerta.
 */
export function abrirConElTuyo(v: ViajeEnLaMesa, t: TuyoPreparado, cuando: Date): ReturnType<typeof rehacer> {
  const hecho = rehacer(v, { clases: ["own_lodging"], pedido: { own: [...t.tuyos, t.ficha] }, cuando });
  const guardada = leer<Record<string, unknown> & { busqueda: Busqueda }>(hecho.run, "busqueda.json");
  if (!guardada.busqueda.finalistas.some((x) => x.alojamiento.id === t.ficha.alojamiento.id))
    guardada.busqueda.finalistas.push(t.ficha);
  guardarJson(join(hecho.run, "busqueda.json"), guardada);
  return hecho;
}

/**
 * Lo que dejaría de valer y lo que costaría añadir uno tuyo: mirarlo a él (una mirada, por lo que gastó de media una
 * en esa cuenta), y la tabla, el que cruza y el que explica con él.
 */
export function impactoDeUnTuyo(estimado: EstimadoPorAsiento, porMirada: number | null): Impacto {
  const conSuMirada: EstimadoPorAsiento = { ...estimado };
  delete conSuMirada["lodging-viewer"];
  if (porMirada !== null) conSuMirada["lodging-viewer"] = { usd: porMirada, de: estimado["lodging-viewer"]?.de ?? 1 };
  return impactoDe(["own_lodging"], conSuMirada);
}
