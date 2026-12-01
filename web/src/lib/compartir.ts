// Compartir un viaje (11.5), por el lado de la web: tu enlace (verlo, crearlo, copiarlo y quitarlo) y abrir el de
// otro, sin cuenta. El secreto va en el trozo de la dirección que va detrás de «#», que el navegador no manda a
// ningún servidor ni deja en un registro ni en la cabecera de procedencia; la página lo lee y se lo pasa a la casa
// en el cuerpo de una sola petición.
//
// Aquí, lo que no usa el navegador (cómo se escribe y se lee el enlace, y lo que se dice de cada respuesta), sin React,
// para que se pruebe solo; lo que lo usa, en `usarCompartir.ts`.

import { FORMA_DEL_SECRETO } from "../../../agent/data/compartir.ts";
import type { Compartido } from "../../../agent/output/compartido.ts";

/** La página del viaje compartido, en la web. */
export const PAGINA_DEL_COMPARTIDO = "/shared";

/** Tu enlace, como lo dice la casa: cuándo se creó y hasta cuándo vale; el secreto, solo al crearlo. */
export type TuEnlace = { created: string; expires: string; secret?: string };

/** El enlace entero para compartir: la página, y el secreto detrás de «#». */
export function enlaceDe(origen: string, secreto: string): string {
  return `${origen.replace(/\/+$/, "")}${PAGINA_DEL_COMPARTIDO}#${secreto}`;
}

/** El secreto de un enlace, leído de lo que va detrás de «#»; null si no tiene su forma. */
export function secretoDe(fragmento: string): string | null {
  const s = fragmento.replace(/^#/, "").trim();
  return FORMA_DEL_SECRETO.test(s) ? s : null;
}

/** Lo que se ve al abrir un enlace: mientras llega, el viaje, o que no vale (sin decir por qué), o que no se pudo. */
export type AlAbrir =
  | { como: "llegando" }
  | { como: "visto"; compartido: Compartido }
  | { como: "no_vale" }
  | { como: "espera"; segundos: number | null }
  | { como: "sin_casa" };

/** Lo que contesta la casa al abrir un enlace, dicho para la página. */
export function alAbrirDe(estado: number, cuerpo: Record<string, unknown>): AlAbrir {
  const compartido = cuerpo.shared as Compartido | undefined;
  if (estado === 200 && compartido !== undefined && compartido.formato === "compartido/1")
    return { como: "visto", compartido };
  if (cuerpo.error === "no_house" || cuerpo.error === "house_down") return { como: "sin_casa" };
  if (estado === 404 || estado === 400 || estado === 405) return { como: "no_vale" };
  if (estado === 429 || estado === 503)
    return { como: "espera", segundos: typeof cuerpo.wait === "number" ? cuerpo.wait : null };
  return { como: "sin_casa" };
}
