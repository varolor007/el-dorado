// La ruta y los sitios, con un mensaje (16.6), en código y sin IA: lo que pide un cambio de la ruta con tus palabras,
// lo que pide un sitio tuyo que no estaba entre tus paradas, cómo se busca un sitio por su nombre entre los de los
// datos abiertos, y la parada que sale de un sitio que añades tú. Sin nada de Node: la web lo puede usar igual.

import {
  LARGO_DE_UN_NOMBRE,
  MINUTOS_DE_UN_SITIO_TUYO,
  POR_QUE_UN_SITIO_TUYO,
  UN_CAMBIO_DE_RUTA,
  UN_SITIO_TUYO,
} from "../data/ruta_y_sitios.ts";
import type { Foto, Parada } from "../output/viaje.ts";
import type { Sitio } from "../tools/sitios.ts";
import type { Elecciones } from "./elecciones.ts";
import type { EntregaDeRuta } from "./formas.ts";

/** La ruta que tenías, como se le da al de la ruta junto a tus palabras: su forma y sus bases, por sus nombres. */
export type RutaDeAntes = {
  shape: string;
  bases: { name: string; nights: number; zones: string[] }[];
  left_out: string[];
};

/**
 * Lo que pide un cambio de la ruta con tus palabras, tal cual queda en `rehecho.json` (`pedido`): lo que dijiste ahora,
 * lo que dijiste antes de la ruta y sigue valiendo, y tus elecciones, que pasan a la versión nueva en lo que siga
 * siendo suyo.
 */
export type PedidoDeRuta = {
  kind: typeof UN_CAMBIO_DE_RUTA;
  said: string;
  before: string[];
  choices: Elecciones;
};

/**
 * Lo que pide un sitio tuyo que no estaba entre tus paradas: todos tus sitios así (los de antes y el nuevo, que dura
 * por las versiones), cuál es el nuevo, el día que dijiste si lo dijiste, y tus elecciones, ya con él añadido.
 */
export type PedidoDeUnSitio = {
  kind: typeof UN_SITIO_TUYO;
  sights: Sitio[];
  sight: string;
  day: number | null;
  choices: Elecciones;
};

export const esUnCambioDeRuta = (p: unknown): p is PedidoDeRuta =>
  typeof p === "object" &&
  p !== null &&
  (p as PedidoDeRuta).kind === UN_CAMBIO_DE_RUTA &&
  typeof (p as PedidoDeRuta).said === "string" &&
  Array.isArray((p as PedidoDeRuta).before);

export const esUnSitioTuyo = (p: unknown): p is PedidoDeUnSitio =>
  typeof p === "object" &&
  p !== null &&
  (p as PedidoDeUnSitio).kind === UN_SITIO_TUYO &&
  Array.isArray((p as PedidoDeUnSitio).sights) &&
  typeof (p as PedidoDeUnSitio).sight === "string";

/** Lo que dice la ruta que tenías, sin coordenadas ni minutos: las bases con sus noches y sus zonas, por su nombre. */
export function rutaDeAntes(e: Pick<EntregaDeRuta, "shape" | "bases" | "left_out">): RutaDeAntes {
  return {
    shape: e.shape,
    bases: e.bases.map((b) => ({ name: b.name, nights: b.nights, zones: b.zones.map((z) => z.name) })),
    left_out: e.left_out.map((l) => l.what),
  };
}

/** Un nombre que no vale, por su clave. */
export class SitioQueNoVale extends Error {}

const normal = (t: string): string =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** El nombre de un sitio que buscas, si vale: un texto de una línea, ni vacío ni largo. Lanza `SitioQueNoVale`. */
export function nombreQueVale(crudo: unknown): string {
  if (typeof crudo !== "string") throw new SitioQueNoVale("bad_sight");
  const nombre = crudo.replace(/\s+/g, " ").trim();
  if (normal(nombre) === "") throw new SitioQueNoVale("bad_sight");
  if (nombre.length > LARGO_DE_UN_NOMBRE) throw new SitioQueNoVale("long_sight");
  return nombre;
}

/**
 * Los sitios que se llaman así, sin IA: los de nombre igual (sin mayúsculas, tildes ni signos); si no hay ninguno, los
 * que llevan ese nombre entero dentro del suyo («catedral» encuentra «Catedral Inventada», no «Catedralicio»); y si
 * tampoco, aquellos cuyo nombre entero va dentro de lo dicho. Por su identificador, el que lo lleva. En su orden.
 */
export function porNombre<T extends { id: string; nombre: string }>(nombre: string, todos: readonly T[]): T[] {
  const n = normal(nombre);
  if (n === "") return [];
  const porId = todos.filter((s) => s.id === nombre.trim());
  if (porId.length > 0) return porId.slice(0, 1);
  const iguales = todos.filter((s) => normal(s.nombre) === n);
  if (iguales.length > 0) return iguales;
  const loLlevan = todos.filter((s) => ` ${normal(s.nombre)} `.includes(` ${n} `));
  if (loLlevan.length > 0) return loLlevan;
  // «La catedral inventada, por favor» lleva dentro el nombre entero de la Catedral Inventada.
  return todos.filter((s) => normal(s.nombre).length > 2 && ` ${n} `.includes(` ${normal(s.nombre)} `));
}

/**
 * La parada de un sitio que añades tú: con su sitio en el mapa, su fuente y su foto, como las demás; por qué ir, que
 * lo añadiste tú, en tu idioma (en inglés si no es uno de la web); lo que lleva, el de partida; y no imprescindible:
 * entra en tus días porque lo eliges tú, no porque lo diga la casa.
 */
export function paradaTuya(s: Sitio, idioma: string, foto: Foto | null = null): Parada {
  return {
    id: s.id,
    nombre: s.nombre,
    clase: s.clase,
    punto: s.punto,
    porQue: POR_QUE_UN_SITIO_TUYO[idioma] ?? POR_QUE_UN_SITIO_TUYO.en,
    minutos: MINUTOS_DE_UN_SITIO_TUYO,
    imprescindible: false,
    foto: foto !== null && foto.autor !== null && foto.licencia !== null ? foto : null,
    origen: { fuente: s.fuente, visto: s.visto, enlace: s.articulo ?? `https://www.wikidata.org/wiki/${s.id}` },
  };
}

/** Un sitio, como se enseña para elegir entre varios: su identificador, su nombre y lo que es. */
export type SitioParaElegir = { id: string; name: string; kind: string; about: string | null };

export const paraElegir = (s: Pick<Sitio, "id" | "nombre" | "clase" | "descripcion">): SitioParaElegir => ({
  id: s.id,
  name: s.nombre,
  kind: s.clase,
  about: s.descripcion,
});
