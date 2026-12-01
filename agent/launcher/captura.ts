// La captura de un vuelo que has buscado tú (16.5, con los vuelos de 3.7), en la casa. El Dorado no es un buscador de
// vuelos: tú lo buscas en un comparador, le pasas la captura, y entra en tu viaje como tuyo, con la fecha en que la
// pasaste, para cruzarlo con lo demás.
//
// Una imagen que sube un viajero es de lo más delicado que entra en la casa:
//
// - Tiene su tope de tamaño y de tipo, por sus primeros bytes y no por lo que diga quien la manda.
// - Se vuelve a hacer con `sharp` antes de que nadie la mire, como las fotos (`agent/tools/fotos.ts`): lo que no se
//   puede leer como imagen no pasa, y lo que se guarda ya no son los bytes que llegaron.
// - Se guarda en la mesa, en la carpeta del viaje, solo para su dueño, y nunca se sirve a nadie: ninguna ruta la da.
// - Lo que haya escrito dentro es un dato, nunca una instrucción: lo dice el contrato del que la lee, y su puerta
//   (`agent/gates/puerta_captura.ts`) no deja pasar más que su forma.
//
// Cada captura tiene su carpeta en la del viaje:
//
//   capturas/<n>/screenshot.jpg    la imagen, encogida
//   capturas/<n>/subida.json       de qué versión, cuándo y cuánto pesaba
//   capturas/<n>/pedida.json       el botón del viajero para leerla, con para cuántos es el precio si lo dijo
//   capturas/<n>/adelante.json     el botón del viajero, con su techo si lo dio
//   capturas/<n>/puestos/ ...      el puesto del que la lee, con sus vueltas, sus sellos y sus trabajos
//   capturas/<n>/leida.json        lo que entregó y pasó su puerta
//   capturas/<n>/casa.json         si casa con el viaje y, si casa, el vuelo y el run que lo mete en tu viaje
//   capturas/<n>/parada.json       por qué no salió, si no salió
//
// Este archivo no llama a ninguna IA: guarda, monta, lanza con el lanzador que se le dé (con el adelante del viajero
// y bajo su techo), recoge y comprueba.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TOPE_DE_UN_ASIENTO } from "../data/pasos.ts";
import { CAPTURA } from "../data/tuyo.ts";
import type { Rojo } from "../gates/puerta_busqueda.ts";
import {
  casaConElViaje,
  casaConUnaPunta,
  type PuntaDelViaje,
  puertaCaptura,
  type EntregaDeLaCaptura,
  type NoCasa,
  type SitioDelViaje,
} from "../gates/puerta_captura.ts";
import type { Viaje } from "../output/viaje.ts";
import type { Entendido } from "../scripts/formas.ts";
import { clasesDeLaOpcion, type PedidoDelTransporte } from "../scripts/otro_transporte.ts";
import type { Parrilla } from "../scripts/transporte.ts";
import { tipoDeImagen } from "../tools/fotos.ts";
import type { Vuelo } from "../tools/fuentes/tipos.ts";
import { ordenDeApertura, recogerAsiento, type Lanzador, type Tope } from "./asiento.ts";
import { adelanteDe, darElAdelante } from "./casa.ts";
import { llegarYVolverDe } from "./llegar_y_volver.ts";
import { lanzarConOtraLlamada, volverAMontar } from "./llamadas.ts";
import { guardarJson, leerVersion, type ViajeEnLaMesa } from "./mesa.ts";
import { montarPuesto, puestosDe, type Pieza, type Puesto } from "./puesto.ts";
import { acaboSinEntregar, cerrarLoCortado, gastoDe, trabajosDe } from "./trabajos.ts";
import { FalloDeLoTuyo } from "./tuyo.ts";

export const ASIENTO = "flight-reader";
export const CAPTURAS = "capturas";
const IMAGEN = "screenshot.jpg";

const hay = (carpeta: string, nombre: string): boolean => existsSync(join(carpeta, nombre));
const leer = <T>(carpeta: string, nombre: string): T => JSON.parse(readFileSync(join(carpeta, nombre), "utf8")) as T;
const json = (dato: unknown): string => JSON.stringify(dato, null, 2);

export const carpetaDeLaCaptura = (v: ViajeEnLaMesa, n: number): string => join(v.carpeta, CAPTURAS, String(n));

/** Las capturas de un viaje, de la primera a la última. */
export function capturasDe(v: ViajeEnLaMesa): number[] {
  const carpeta = join(v.carpeta, CAPTURAS);
  if (!existsSync(carpeta)) return [];
  return readdirSync(carpeta)
    .filter((x) => /^[1-9]\d*$/.test(x) && existsSync(join(carpeta, x, "subida.json")))
    .map(Number)
    .sort((a, b) => a - b);
}

// ---------- subirla

export type Encoger = (bytes: Uint8Array) => Promise<Uint8Array>;

/**
 * Encoge una captura y la vuelve a hacer como JPEG, con su lado mayor al tope: más grande que una foto, porque se leen
 * letras pequeñas. Lo que no se puede leer como imagen, no pasa.
 */
export async function encogerCaptura(bytes: Uint8Array): Promise<Uint8Array> {
  const { default: sharp } = await import("sharp");
  const salida = await sharp(bytes, { limitInputPixels: 50_000_000 })
    .rotate()
    .resize({ width: CAPTURA.lado, height: CAPTURA.lado, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: CAPTURA.calidad })
    .toBuffer();
  return new Uint8Array(salida);
}

const TIPOS: Record<string, (typeof CAPTURA.tipos)[number]> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** Los bytes de la imagen que manda la web, mirados: su tipo dicho, su texto y su peso. Lanza si no vale. */
export function bytesDeLaImagen(imagen: unknown): Uint8Array {
  if (typeof imagen !== "object" || imagen === null) throw new FalloDeLoTuyo(400, "bad_image");
  const { type, data } = imagen as Record<string, unknown>;
  const dicho = typeof type === "string" ? TIPOS[type] : undefined;
  if (dicho === undefined) throw new FalloDeLoTuyo(415, "bad_type");
  if (typeof data !== "string" || data.length === 0 || data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data))
    throw new FalloDeLoTuyo(400, "bad_image");
  // El peso se mira antes de pasarla a bytes: el texto ya dice lo que pesará.
  if ((data.length / 4) * 3 > CAPTURA.bytes + 2) throw new FalloDeLoTuyo(413, "too_large");
  const bytes = new Uint8Array(Buffer.from(data, "base64"));
  if (bytes.length === 0) throw new FalloDeLoTuyo(400, "bad_image");
  if (bytes.length > CAPTURA.bytes) throw new FalloDeLoTuyo(413, "too_large");
  // El tipo, por sus primeros bytes: lo que diga quien la manda no basta.
  const deVerdad = tipoDeImagen(bytes);
  if (deVerdad === null || deVerdad !== dicho) throw new FalloDeLoTuyo(415, "bad_type");
  return bytes;
}

/**
 * Guarda la captura que subes para el viaje que ves: mirada, encogida y vuelta a hacer, en su carpeta, solo para su
 * dueño. No gasta ni lee nada: leerla es otra cosa, con tu botón. Devuelve su número.
 */
export async function guardarCaptura(
  v: ViajeEnLaMesa,
  imagen: unknown,
  o: { hoy: Date; encoger?: Encoger },
): Promise<number> {
  if (v.ficha.estado !== "on_map" || v.ficha.version === null) throw new FalloDeLoTuyo(409, "not_now");
  const bytes = bytesDeLaImagen(imagen);
  let encogida: Uint8Array;
  try {
    encogida = await (o.encoger ?? encogerCaptura)(bytes);
  } catch {
    throw new FalloDeLoTuyo(422, "not_an_image");
  }
  if (tipoDeImagen(encogida) !== "jpg") throw new FalloDeLoTuyo(422, "not_an_image");
  const n = (capturasDe(v).at(-1) ?? 0) + 1;
  const carpeta = carpetaDeLaCaptura(v, n);
  mkdirSync(carpeta, { recursive: true, mode: 0o700 });
  writeFileSync(join(carpeta, IMAGEN), encogida, { mode: 0o600 });
  guardarJson(join(carpeta, "subida.json"), {
    n,
    version: v.ficha.version,
    cuando: o.hoy.toISOString(),
    bytes: encogida.length,
    alLlegar: bytes.length,
  });
  return n;
}

type Subida = { n: number; version: number; cuando: string; bytes: number; alLlegar: number };
type Pedida = { paraCuantos: number | null; version: number; cuando: string };

// ---------- leerla

/**
 * Si una lectura ya pedida se puede volver a pedir: no se decidió nada con ella, y o bien lo leído espera aún su
 * decisión, o bien el que la leía no llegó a entregar (se cortó con la casa, falló o no se lanzó). La que se paró en su
 * puerta, con lo que entregó, no: leerla otra vez daría lo mismo. Quien pregunta sabe que no se está leyendo.
 */
export function sePuedeVolverAPedir(carpeta: string): boolean {
  if (!hay(carpeta, "pedida.json") || hay(carpeta, "casa.json")) return false;
  if (hay(carpeta, "leida.json")) return true;
  const puesto = puestoDe(carpeta);
  return puesto === null || !existsSync(join(puesto.carpeta, "out", "delivery.json"));
}

/**
 * Retoma una lectura que se puede volver a pedir: cierra lo que se quedó trabajando, aparta la llamada que no entregó
 * (sigue contando lo que gastó, 16.1) y monta otra vez su puesto, con lo mismo, y quita su parada. Si su puesto no se
 * puede volver a montar con lo mismo, no se retoma.
 */
function retomarLectura(carpeta: string, hoy: Date): void {
  cerrarLoCortado(carpeta, hoy);
  const puesto = puestoDe(carpeta);
  if (!hay(carpeta, "leida.json") && puesto !== null) {
    const t = trabajosDe(carpeta).find((x) => x.puesto === puesto.id);
    if (t !== undefined && volverAMontar(carpeta, puesto, t) === null) throw new FalloDeLoTuyo(409, "already_read");
  }
  rmSync(join(carpeta, "parada.json"), { force: true });
}

/**
 * Tu botón para leer una captura de la versión que ves: lo apunta con su adelante. Una captura se lee una vez; si su
 * lectura no llegó a nada (`sePuedeVolverAPedir`), se puede volver a pedir. Quien lo llama sabe que no se está leyendo.
 */
export function pedirLectura(
  v: ViajeEnLaMesa,
  n: unknown,
  o: { paraCuantos: unknown; techo: number | null; hoy: Date },
): number {
  if (v.ficha.estado !== "on_map" || v.ficha.version === null) throw new FalloDeLoTuyo(409, "not_now");
  if (typeof n !== "number" || !Number.isInteger(n) || !capturasDe(v).includes(n))
    throw new FalloDeLoTuyo(404, "no_screenshot");
  const carpeta = carpetaDeLaCaptura(v, n);
  const subida = leer<Subida>(carpeta, "subida.json");
  if (subida.version !== v.ficha.version) throw new FalloDeLoTuyo(409, "old_screenshot");
  const otraVez = hay(carpeta, "pedida.json");
  if (otraVez && !sePuedeVolverAPedir(carpeta)) throw new FalloDeLoTuyo(409, "already_read");
  const p = o.paraCuantos;
  if (p !== undefined && p !== null && !(typeof p === "number" && Number.isInteger(p) && p >= 1 && p <= 20))
    throw new FalloDeLoTuyo(400, "bad_price_for");
  if (otraVez) retomarLectura(carpeta, o.hoy);
  darElAdelante(carpeta, o.techo, o.hoy);
  guardarJson(join(carpeta, "pedida.json"), {
    paraCuantos: (p as number | null | undefined) ?? null,
    version: v.ficha.version,
    cuando: o.hoy.toISOString(),
  } satisfies Pedida);
  return n;
}

export type EstadoDeLaLectura =
  | { estado: "working"; espera: string | null }
  | { estado: "ready"; entrega: EntregaDeLaCaptura }
  | { estado: "stopped"; rojos: Rojo[] };

function puestoDe(carpeta: string): Puesto | null {
  const suyos = puestosDe(carpeta).filter((p) => /^lector-v\d+$/.test(p.id));
  return suyos.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })).pop() ?? null;
}

function montar(carpeta: string, piezas: Pieza[], vuelta: number): Puesto {
  const puesto = montarPuesto(carpeta, `lector-v${vuelta}`, ASIENTO, piezas);
  mkdirSync(join(carpeta, "ordenes"), { recursive: true });
  writeFileSync(join(carpeta, "ordenes", `${puesto.id}.txt`), ordenDeApertura());
  return puesto;
}

function parar(carpeta: string, rojos: Rojo[]): EstadoDeLaLectura {
  guardarJson(join(carpeta, "parada.json"), { rojos });
  return { estado: "stopped", rojos };
}

/** Un paso de la lectura, desde lo que hay en el disco: monta, recoge, pasa su puerta y, si sale rojo, la devuelve. */
export function sigueLectura(v: ViajeEnLaMesa, n: number): EstadoDeLaLectura {
  const carpeta = carpetaDeLaCaptura(v, n);
  if (hay(carpeta, "parada.json"))
    return { estado: "stopped", rojos: leer<{ rojos: Rojo[] }>(carpeta, "parada.json").rojos };
  if (hay(carpeta, "leida.json")) return { estado: "ready", entrega: leer<EntregaDeLaCaptura>(carpeta, "leida.json") };
  // Lo único que ve el asiento es la imagen: así todo lo que escribe sale de ella.
  const piezas: Pieza[] = [{ ruta: IMAGEN, copiaDe: join(carpeta, IMAGEN) }];
  const puesto = puestoDe(carpeta);
  if (puesto === null) return { estado: "working", espera: montar(carpeta, piezas, 1).id };
  if (!existsSync(join(puesto.carpeta, "out", "delivery.json"))) {
    if (acaboSinEntregar(carpeta, puesto.id))
      return parar(carpeta, [
        {
          donde: puesto.id,
          que: trabajosDe(carpeta).find((t) => t.puesto === puesto.id)?.fallo ?? "acabó sin dejar su entrega",
        },
      ]);
    return { estado: "working", espera: puesto.id };
  }
  const metodo = recogerAsiento(puesto);
  let rojos = [...metodo.rojos];
  if (metodo.entrega !== null) rojos.push(...puertaCaptura(metodo.entrega).rojos);
  guardarJson(join(carpeta, `${puesto.id}.puertas.json`), { verde: rojos.length === 0, rojos });
  if (rojos.length === 0) {
    guardarJson(join(carpeta, "leida.json"), metodo.entrega);
    return { estado: "ready", entrega: metodo.entrega as EntregaDeLaCaptura };
  }
  const vuelta = Number(/-v(\d+)$/.exec(puesto.id)?.[1] ?? 1);
  if (vuelta > CAPTURA.vueltas) return parar(carpeta, rojos);
  rojos = rojos.slice(0, 40);
  const devuelto: Pieza = {
    ruta: "returned.json",
    contenido: json({ what_was_wrong: rojos, delivery: metodo.entrega }),
  };
  return { estado: "working", espera: montar(carpeta, [...piezas, devuelto], vuelta + 1).id };
}

export type AlLlevarLaLectura = { tope?: Tope; hoy?: () => Date };

/**
 * Lleva una lectura hasta que sale o se para: lanza al que lee con el adelante del viajero, sin pasar de su techo, y
 * lo recoge. Se puede llamar las veces que haga falta: sigue desde lo que hay en el disco.
 */
export async function llevarLaLectura(
  v: ViajeEnLaMesa,
  n: number,
  lanzador: Lanzador,
  o: AlLlevarLaLectura = {},
): Promise<EstadoDeLaLectura> {
  const carpeta = carpetaDeLaCaptura(v, n);
  const ahora = o.hoy ?? ((): Date => new Date());
  for (let vuelta = 0; vuelta <= CAPTURA.vueltas + 1; vuelta++) {
    const e = sigueLectura(v, n);
    if (e.estado !== "working" || e.espera === null) return e;
    const adelante = adelanteDe(carpeta);
    if (adelante === null) return parar(carpeta, [{ donde: "button", que: "no hay adelante del viajero" }]);
    const gastado = gastoDe(carpeta);
    if (adelante.techo !== null && (!gastado.sabido || gastado.usd >= adelante.techo))
      return parar(carpeta, [{ donde: "spend", que: "lo gastado llegó al techo que aceptó el viajero, o no se sabe" }]);
    const puesto = puestosDe(carpeta).find((p) => p.id === e.espera);
    if (puesto === undefined) throw new Error(`falta el puesto ${e.espera}`);
    const puedeGastar = (): boolean => {
      const g = gastoDe(carpeta);
      return adelante.techo === null || (g.sabido && g.usd < adelante.techo);
    };
    await lanzarConOtraLlamada(carpeta, puesto, lanzador, { ahora, tope: o.tope ?? TOPE_DE_UN_ASIENTO, puedeGastar });
  }
  const e = sigueLectura(v, n);
  return e.estado === "working" ? parar(carpeta, [{ donde: "house", que: "la lectura no salió en sus vueltas" }]) : e;
}

// ---------- si casa, a tu viaje

type DeLaBusqueda = { transporte?: Parrilla | null };

/** Lo que el viaje que ves sabe de dónde sales y a dónde vas: los sitios de su búsqueda y los de lo entendido. */
function sitiosDelViaje(run: string, entendido: Entendido): { salida: SitioDelViaje[]; llegada: SitioDelViaje[] } {
  const b = existsSync(join(run, "busqueda.json")) ? leer<DeLaBusqueda>(run, "busqueda.json") : {};
  const p = b.transporte ?? null;
  const de = (l: { codigo: string; nombre: string }): SitioDelViaje => ({ codigo: l.codigo, nombre: l.nombre });
  const dicho = (x: { name: string; airport: string | null } | null): SitioDelViaje[] =>
    x === null ? [] : [{ codigo: x.airport ?? "", nombre: x.name }];
  return {
    salida: [...(p?.salida ?? []).map(de), ...dicho(entendido.origin)],
    llegada: [...(p?.llegada ?? []).map(de), ...dicho(entendido.destination)],
  };
}

/**
 * Las dos puntas de un viaje de varias bases, para casar tu vuelo (15.6): llegar, de donde sales a los aeropuertos de
 * cerca de la primera base, el día que llegas; y volver, de los de cerca de la última a donde sales, el último día.
 * Los sitios, los que miró llegar y volver, y los nombres de las bases.
 */
function puntasDelViaje(
  run: string,
  entendido: Entendido,
  pb: NonNullable<Viaje["porBases"]>,
): { llegar: PuntaDelViaje; volver: PuntaDelViaje } {
  const lyv = llegarYVolverDe(run)?.busqueda ?? null;
  const de = (l: { codigo: string; nombre: string }): SitioDelViaje => ({ codigo: l.codigo, nombre: l.nombre });
  // Lo que se dice por su nombre, sin código (una base, o donde sales sin aeropuerto dicho), lleva el aeropuerto que la
  // casa ya conoce para esa punta: el de su billete o, si solo miró uno, ese. Si no sabe ninguno, va sin código, y una
  // captura que solo casa por él no entra (15.7): un billete sin aeropuerto no se puede cerrar.
  const conocido = (elegido: string | undefined, lugares: { codigo: string }[] | undefined): string =>
    elegido ?? (lugares?.length === 1 ? lugares[0].codigo : "");
  const origen = (codigo: string): SitioDelViaje[] =>
    entendido.origin === null ? [] : [{ codigo: entendido.origin.airport || codigo, nombre: entendido.origin.name }];
  const primera = pb.bases[0];
  const ultima = pb.bases[pb.bases.length - 1];
  return {
    llegar: {
      fecha: pb.llegar.fecha,
      salida: [...(lyv?.llegar.de ?? []).map(de), ...origen(conocido(lyv?.llegar.elegido?.origen, lyv?.llegar.de))],
      llegada: [
        ...(lyv?.llegar.a ?? []).map(de),
        { codigo: conocido(lyv?.llegar.elegido?.destino, lyv?.llegar.a), nombre: primera.nombre },
      ],
    },
    volver: {
      fecha: pb.volver.fecha,
      salida: [
        ...(lyv?.volver.de ?? []).map(de),
        { codigo: conocido(lyv?.volver.elegido?.origen, lyv?.volver.de), nombre: ultima.nombre },
      ],
      llegada: [...(lyv?.volver.a ?? []).map(de), ...origen(conocido(lyv?.volver.elegido?.destino, lyv?.volver.a))],
    },
  };
}

/**
 * Por qué una captura que casa no entró en tu viaje, por claves: el viaje cambió mientras se leía (`trip_changed`), o
 * rehacer no pudo (sus claves, de `FalloAlRehacer`), o la casa se rompió al meterla (`house`). La frase, en la web.
 */
export const NO_ENTRO = [
  "trip_changed",
  "not_on_map",
  "too_many_versions",
  "nothing_to_redo",
  "unclear",
  "house",
] as const;
export type NoEntro = (typeof NO_ENTRO)[number];

/** La clave de por qué no entró, de lo que falló al meterla: la de rehacer si es una de las suyas, y si no, la casa. */
export const noEntroPor = (error: unknown): NoEntro =>
  error instanceof Error && (NO_ENTRO as readonly string[]).includes(error.message)
    ? (error.message as NoEntro)
    : "house";

/**
 * Lo que se decidió con una captura leída: si casa y, si casa, el vuelo, sus clases y el run que lo mete; o, si casó y
 * no entró, por qué (`noEntro`, y ningún run).
 */
export type DeLaCaptura =
  | { casa: true; vuelo: Vuelo; clases: ReturnType<typeof clasesDeLaOpcion>; run: number | null; noEntro?: NoEntro }
  | { casa: false; porQue: NoCasa[] };

/**
 * Lo que pide una captura leída para la versión que ves: si casa con el viaje, el vuelo como tuyo (con su precio, la
 * fecha en que la pasaste y ningún enlace) y las clases del cambio, como al elegir otro transporte en los mismos días
 * (8.3); si no casa, por qué. Se guarda en `casa.json`. No cambia el viaje.
 */
export function loQuePideLaCaptura(
  v: ViajeEnLaMesa,
  n: number,
  entrega: EntregaDeLaCaptura,
): { decidido: DeLaCaptura; pedido: PedidoDelTransporte | null } {
  const carpeta = carpetaDeLaCaptura(v, n);
  const subida = leer<Subida>(carpeta, "subida.json");
  const pedida = leer<Pedida>(carpeta, "pedida.json");
  const leida = leerVersion(v, subida.version);
  const version = v.ficha.versiones.find((x) => x.n === subida.version);
  if (leida === null || version === undefined)
    return { decidido: { casa: false, porQue: ["other_dates"] }, pedido: null };
  const entendido = leida.entendido as Entendido;
  const viaje = leida.viaje as Viaje;
  const run = join(v.carpeta, "runs", String(version.run));
  const sitios = sitiosDelViaje(run, entendido);
  // Con varias bases (15.6), tu vuelo casa con una de las dos puntas: llegar a la primera base o volver de la última.
  const pb = viaje.porBases;
  const c =
    pb !== undefined && pb.bases.length > 1
      ? casaConUnaPunta(entrega, {
          ...puntasDelViaje(run, entendido, pb),
          moneda: entendido.currency,
          paraCuantos: pedida.paraCuantos,
        })
      : casaConElViaje(entrega, {
          ida: entendido.dates.check_in,
          vuelta: entendido.dates.check_out,
          moneda: entendido.currency,
          salida: sitios.salida,
          llegada: sitios.llegada,
          paraCuantos: pedida.paraCuantos,
        });
  if (!c.casa) return { decidido: { casa: false, porQue: c.porQue }, pedido: null };
  const vuelo: Vuelo = {
    fuente: "yours",
    visto: subida.cuando,
    origen: c.origen,
    destino: c.destino,
    sale: c.sale,
    vuelve: c.vuelve,
    aerolinea: c.aerolinea,
    numero: c.numero,
    precio: c.precio,
    pasajeros: c.pasajeros,
    moneda: c.moneda,
    escalasIda: c.escalasIda,
    escalasVuelta: c.escalasVuelta,
    minutos: null,
    guardado: false,
    enlace: null,
    tuyo: { captura: n, cuando: subida.cuando },
  };
  // Un país nuevo, por sus aeropuertos: los de la búsqueda de transporte dicen el suyo.
  const p = existsSync(join(run, "busqueda.json"))
    ? (leer<DeLaBusqueda>(run, "busqueda.json").transporte ?? null)
    : null;
  const pais = (codigo: string): string | null =>
    [...(p?.salida ?? []), ...(p?.llegada ?? [])].find((l) => l.codigo === codigo)?.pais?.toUpperCase() ?? null;
  const ya = new Set(
    [
      entendido.destination.country,
      entendido.origin?.country ?? "",
      ...(viaje.papeles?.casillas ?? []).map((x) => x.pais),
    ].map((x) => x.toUpperCase()),
  );
  const nuevos = [...new Set([pais(c.origen), pais(c.destino)].filter((x): x is string => x !== null && !ya.has(x)))];
  const clases = clasesDeLaOpcion(false, nuevos.length > 0);
  return {
    decidido: { casa: true, vuelo, clases, run: null },
    pedido: { moment: "transport", flight: vuelo, countries: nuevos.sort() },
  };
}

/** Lo que se decidió con la captura, guardado. */
export function guardarLoDecidido(v: ViajeEnLaMesa, n: number, d: DeLaCaptura): void {
  guardarJson(join(carpetaDeLaCaptura(v, n), "casa.json"), d);
}

// ---------- para la web

/** Lo que ve la web de la última captura: su estado, lo leído que sirve para enseñarlo y por qué no casa. */
export type LecturaDeCara = {
  screenshot: number;
  uploaded: string;
  /** `not_in_trip`: casa con el viaje, pero no entró en él, por `not_in`. */
  state: "uploaded" | "working" | "stopped" | "no_fit" | "in_trip" | "not_in_trip";
  /** Lo leído, por claves; ninguna frase del asiento. */
  read: {
    from: string | null;
    to: string | null;
    out: string | null;
    back: string | null;
    airline: string | null;
    stops_out: number | null;
    price: number | null;
    currency: string | null;
    for_travellers: number | null;
    bag: string;
    text_asks_something: boolean;
  } | null;
  why_not: NoCasa[];
  /** Por qué no entró lo que casaba, si casó y no entró. */
  not_in: NoEntro | null;
  /** Si se puede volver a pedir que se lea: no llegó a nada y no se está leyendo. */
  can_ask_again: boolean;
  run: number | null;
};

const oNulo = <T>(x: T | "unknown"): T | null => (x === "unknown" ? null : x);

export function lecturaDeCara(v: ViajeEnLaMesa, enMarcha: boolean): LecturaDeCara | null {
  const n = capturasDe(v).at(-1);
  if (n === undefined) return null;
  const carpeta = carpetaDeLaCaptura(v, n);
  const subida = leer<Subida>(carpeta, "subida.json");
  const entrega = hay(carpeta, "leida.json") ? leer<EntregaDeLaCaptura>(carpeta, "leida.json") : null;
  const decidido = hay(carpeta, "casa.json") ? leer<DeLaCaptura>(carpeta, "casa.json") : null;
  const state: LecturaDeCara["state"] = !hay(carpeta, "pedida.json")
    ? "uploaded"
    : decidido !== null
      ? decidido.casa
        ? decidido.noEntro === undefined
          ? "in_trip"
          : "not_in_trip"
        : "no_fit"
      : hay(carpeta, "parada.json") || !enMarcha
        ? "stopped"
        : "working";
  const fecha = (t: EntregaDeLaCaptura["outbound"] | null): string | null => {
    if (t === null || t.date === "unknown") return null;
    const { year, month, day } = t.date;
    if (month === "unknown" || day === "unknown") return null;
    const mmdd = `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return `${year === "unknown" ? "" : `${year}-`}${mmdd}${t.departs === "unknown" ? "" : ` ${t.departs}`}`;
  };
  const vuelta = entrega === null || typeof entrega.return === "string" ? null : entrega.return;
  const lugar = (l: { code: string; name: string }): string | null => oNulo(l.code) ?? oNulo(l.name);
  return {
    screenshot: n,
    uploaded: subida.cuando,
    state,
    read:
      entrega === null
        ? null
        : {
            from: lugar(entrega.outbound.from),
            to: lugar(entrega.outbound.to),
            out: fecha(entrega.outbound),
            back: fecha(vuelta),
            airline: oNulo(entrega.outbound.airline),
            stops_out: oNulo(entrega.outbound.stops),
            price: oNulo(entrega.price.amount),
            currency: oNulo(entrega.price.currency),
            for_travellers: oNulo(entrega.price.for_travellers),
            bag: entrega.bag,
            text_asks_something: entrega.text_asks_something,
          },
    why_not: decidido !== null && !decidido.casa ? decidido.porQue : [],
    not_in: decidido !== null && decidido.casa ? (decidido.noEntro ?? null) : null,
    can_ask_again: !enMarcha && sePuedeVolverAPedir(carpeta),
    run: decidido !== null && decidido.casa ? decidido.run : null,
  };
}
