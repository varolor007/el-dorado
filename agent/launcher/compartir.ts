// Compartir un viaje (11.5), por el lado de la casa: el enlace que crea el dueño, lo que se ve de él y quitarlo; y
// abrirlo, sin cuenta, con el secreto del enlace. Lo guarda la casa, en la mesa, sin servicios de fuera:
//
//   compartidos/<huella>.json     cada enlace vivo: de qué viaje y de qué dueño, cuándo se creó y hasta cuándo vale;
//                                 el nombre es la huella del secreto, que no se guarda
//   viajes/<id>/compartido.json   el enlace de ese viaje, por su huella: uno por viaje
//
// El secreto sale del generador seguro del sistema, es largo y no se puede adivinar ni recorrer; de él solo se guarda
// la huella, como de la llave de una sesión: quien lea la mesa no puede abrir un viaje con lo que encuentre. Por eso
// el dueño ve su enlace una vez, al crearlo; después ve que lo tiene y hasta cuándo, y si quiere otro, lo crea (el
// de antes deja de valer).
//
// Un enlace abre solo si su huella está en las dos partes y casan, si no ha caducado y si el viaje sigue siendo de
// ese dueño. Quitado, caducado o inexistente es lo mismo para quien lo abre: no hay tal viaje.

import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { BYTES_DEL_SECRETO, DIAS_DE_UN_ENLACE, FORMA_DEL_SECRETO } from "../data/compartir.ts";
import { fotoCompartida, sinMapa, type Compartido } from "../output/compartido.ts";
import type { Viaje } from "../output/viaje.ts";
import { leerElecciones } from "./momentos.ts";
import { dentroDelRepositorio, guardarJson, leerVersion, leerViaje, type ViajeEnLaMesa } from "./mesa.ts";

/** Lo que el dueño ve de su enlace: cuándo lo creó y hasta cuándo vale. El secreto, solo al crearlo. */
export type EnlaceDeCara = { created: string; expires: string };

type Indice = { formato: "compartido/1"; viaje: string; dueno: string; creado: string; caduca: string };
type DelViaje = { huella: string; creado: string; caduca: string };

const HUELLA = /^[0-9a-f]{64}$/;
const huellaDe = (secreto: string): string => createHash("sha256").update(secreto).digest("hex");

function carpetaDeLosEnlaces(mesa: string): string {
  if (dentroDelRepositorio(mesa)) throw new Error("la mesa no puede estar dentro del repositorio");
  return join(resolve(mesa), "compartidos");
}

function leer<T>(ruta: string): T | null {
  try {
    return JSON.parse(readFileSync(ruta, "utf8")) as T;
  } catch {
    return null;
  }
}

const delViaje = (v: ViajeEnLaMesa): DelViaje | null => {
  const d = leer<DelViaje>(join(v.carpeta, "compartido.json"));
  return d !== null && typeof d.huella === "string" && HUELLA.test(d.huella) ? d : null;
};

const vivo = (caduca: unknown, cuando: Date): boolean =>
  typeof caduca === "string" && Date.parse(caduca) > cuando.getTime();

/** Quita el enlace de un viaje, si lo tiene: deja de abrir en el momento. Dice si había uno. */
export function quitarEnlace(v: ViajeEnLaMesa, mesa: string): boolean {
  const d = delViaje(v);
  if (d !== null) rmSync(join(carpetaDeLosEnlaces(mesa), `${d.huella}.json`), { force: true });
  const habia = existsSync(join(v.carpeta, "compartido.json"));
  rmSync(join(v.carpeta, "compartido.json"), { force: true });
  return habia && d !== null;
}

/**
 * Crea el enlace de un viaje y devuelve su secreto, que no se guarda. Un enlace por viaje: el de antes, si lo había,
 * deja de valer.
 */
export function crearEnlace(
  v: ViajeEnLaMesa,
  mesa: string,
  cuando: Date = new Date(),
  dias: number = DIAS_DE_UN_ENLACE,
): EnlaceDeCara & { secret: string } {
  quitarEnlace(v, mesa);
  const secreto = randomBytes(BYTES_DEL_SECRETO).toString("base64url");
  const huella = huellaDe(secreto);
  const creado = cuando.toISOString();
  const caduca = new Date(cuando.getTime() + dias * 86_400_000).toISOString();
  const donde = carpetaDeLosEnlaces(mesa);
  mkdirSync(donde, { recursive: true, mode: 0o700 });
  const indice: Indice = { formato: "compartido/1", viaje: v.ficha.id, dueno: v.ficha.dueno, creado, caduca };
  guardarJson(join(donde, `${huella}.json`), indice);
  guardarJson(join(v.carpeta, "compartido.json"), { huella, creado, caduca } satisfies DelViaje);
  return { secret: secreto, created: creado, expires: caduca };
}

/** El enlace de un viaje, si lo tiene y vale: cuándo se creó y hasta cuándo. Uno caducado se quita, y es null. */
export function enlaceDe(v: ViajeEnLaMesa, mesa: string, cuando: Date = new Date()): EnlaceDeCara | null {
  const d = delViaje(v);
  if (d === null) return null;
  if (!vivo(d.caduca, cuando)) {
    quitarEnlace(v, mesa);
    return null;
  }
  return { created: d.creado, expires: d.caduca };
}

/**
 * El viaje que abre un secreto, sin cuenta: null si no tiene la forma de uno, si no existe, si se quitó, si caducó o
 * si el viaje ya no es de quien lo compartió. Las cinco cosas dan lo mismo.
 */
export function abrirEnlace(
  secreto: unknown,
  mesa: string,
  cuando: Date = new Date(),
): { viaje: ViajeEnLaMesa; caduca: string } | null {
  if (typeof secreto !== "string" || !FORMA_DEL_SECRETO.test(secreto)) return null;
  const huella = huellaDe(secreto);
  const ruta = join(carpetaDeLosEnlaces(mesa), `${huella}.json`);
  const i = leer<Indice>(ruta);
  if (i === null || i.formato !== "compartido/1" || typeof i.viaje !== "string" || typeof i.dueno !== "string")
    return null;
  let v: ViajeEnLaMesa;
  try {
    v = leerViaje(i.viaje, i.dueno, mesa);
  } catch {
    rmSync(ruta, { force: true });
    return null;
  }
  const d = delViaje(v);
  if (d === null || d.huella !== huella) {
    // Un índice que su viaje ya no reconoce (se creó otro, o se quitó a medias) no abre nada, y se limpia.
    rmSync(ruta, { force: true });
    return null;
  }
  if (!vivo(i.caduca, cuando) || !vivo(d.caduca, cuando)) {
    quitarEnlace(v, mesa);
    return null;
  }
  return { viaje: v, caduca: i.caduca };
}

/**
 * La foto de solo lectura de un viaje compartido: la versión que su dueño tiene ahora, con lo que eligió. Sin
 * versión, o si no se deja leer, se dice que no está en el mapa, y nada más.
 */
export function viajeCompartido(v: ViajeEnLaMesa, caduca: string): Compartido {
  if (v.ficha.version === null) return sinMapa(caduca);
  try {
    const viaje = leerVersion(v)?.viaje as Viaje | undefined;
    if (viaje === undefined || viaje === null) return sinMapa(caduca);
    return fotoCompartida(viaje, leerElecciones(v), caduca);
  } catch {
    return sinMapa(caduca);
  }
}
