// Los enlaces de un viaje (3.13): el de cada pieza, a donde se encontró su precio, y el de cada parada y cada día, a
// Google Maps. Solo direcciones https, sin usuario ni clave dentro. Sin nada de Node: lo usan la casa y la web.
//
// Los enlaces van sin marca de afiliado: si llevan la nuestra lo decide el PM (3.9). Ninguno pide clave ni la lleva.

import type { Punto } from "../output/viaje.ts";

/**
 * La forma normal de una dirección https: la que escribe el navegador cuando la lee (`new URL(texto).href`). Un
 * navegador lee como una dirección textos que no lo parecen («https:sitio/x», «https:\\sitio\x», con un salto de
 * línea dentro): por eso un enlace solo vale si viene escrito ya en su forma normal, y es esa la que se guarda y se
 * pinta. Lo único que se le perdona es la barra de una dirección que no lleva camino («https://sitio.org»). Lo que no
 * es una dirección https, sin usuario ni clave, es null.
 */
export function formaNormal(texto: unknown): string | null {
  if (typeof texto !== "string" || texto.length > 2048) return null;
  let u: URL;
  try {
    u = new URL(texto);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username !== "" || u.password !== "" || u.hostname === "") return null;
  return u.href === texto || u.href === `${texto}/` ? u.href : null;
}

/** Una dirección que la web puede abrir: https, sin usuario ni clave dentro, y escrita en su forma normal. */
export function enlaceQueVale(texto: unknown): texto is string {
  return formaNormal(texto) !== null;
}

/**
 * Lo que no puede ir en un enlace que ve el viajero: una clave, un token o una firma de quien lo pidió. Si un enlace
 * de una fuente trae algo así, no se enseña.
 */
const DE_CLAVE = [
  "api[_-]?key|apikey|key|token|secret|signature|sig|auth|password|passwd|pass",
  "session(?:[_-]?id)?|sid|credential|jwt",
].join("|");
/** El nombre de una clave vale entero o como el final de uno más largo, tras un guion, un punto o una barra baja. */
const CON_CLAVE = new RegExp(`(?:^|[_.-])(?:${DE_CLAVE})$`, "i");

/**
 * Verdadero si un enlace vale y no lleva dentro nada con nombre de clave: ni en su consulta ni detrás de la
 * almohadilla, que es donde algunas webs dejan el token de quien entró. El nombre cuenta también si es el final de
 * uno más largo («client_secret», «X-Amz-Signature»). Lo que vaya escrito en la ruta no se puede saber por su nombre.
 */
export function enlaceSinClaves(texto: unknown): texto is string {
  if (!enlaceQueVale(texto)) return false;
  const u = new URL(texto);
  const nombres = [...u.searchParams.keys()];
  if (u.hash.includes("=")) nombres.push(...new URLSearchParams(u.hash.slice(1)).keys());
  return !nombres.some((nombre) => CON_CLAVE.test(nombre));
}

const punto = (p: Punto): string => `${p.lat},${p.lon}`;

/** El enlace de un sitio a Google Maps, por su nombre y su punto. No pide clave. */
export function sitioEnGoogleMaps(p: Punto, nombre?: string): string {
  const q = nombre === undefined || nombre.trim() === "" ? punto(p) : `${nombre} @${punto(p)}`;
  return new URL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`).href;
}

/** Las paradas intermedias que admite un enlace de Google Maps sin clave: van las que caben. */
export const PARADAS_INTERMEDIAS = 3;

/**
 * El enlace de un día entero a Google Maps, de un punto a otro por los de en medio. Va andando si todo el día se
 * anda; si no, se deja que Google proponga cómo ir. Con menos de dos puntos no hay camino.
 */
export function diaEnGoogleMaps(puntos: Punto[], aPie: boolean): string | null {
  if (puntos.length < 2) return null;
  const intermedias = puntos.slice(1, -1).slice(0, PARADAS_INTERMEDIAS).map(punto).join("|");
  const modo = aPie ? "&travelmode=walking" : "";
  const paradas = intermedias === "" ? "" : `&waypoints=${encodeURIComponent(intermedias)}`;
  return new URL(
    `https://www.google.com/maps/dir/?api=1${modo}&origin=${punto(puntos[0])}` +
      `&destination=${punto(puntos[puntos.length - 1])}${paradas}`,
  ).href;
}

/**
 * El enlace de un traslado entre dos bases a Google Maps (15.2), de una base a la otra, en coche o en transporte
 * público: ahí ve el viajero el camino, lo que tarda y, si Google lo sabe, lo que cuesta. Lo arma la casa con los dos
 * puntos, como el de cada parada y cada día: no pide clave ni lleva nada del viajero, y no reserva nada.
 */
export function trasladoEnGoogleMaps(de: Punto, a: Punto, modo: "car" | "transit"): string {
  const como = modo === "car" ? "driving" : "transit";
  return new URL(
    `https://www.google.com/maps/dir/?api=1&travelmode=${como}&origin=${punto(de)}&destination=${punto(a)}`,
  ).href;
}

/**
 * El enlace para comprobar un vuelo en Google Flights (3.7; cuál se usa es del PM): una búsqueda hecha con los datos
 * del viaje, de dónde a dónde (sus códigos o sus nombres), sus fechas y cuántos viajan, sin nada del viajero más. No
 * pide clave ni la lleva, y no reserva nada: el precio de verdad lo ve quien viaja. Sin de dónde, a dónde o la ida, no
 * hay enlace. Cuántos viajan va como pasajeros, que Google Flights lee en su búsqueda (visto el 1-dic): no lee los
 * niños aparte, así que van todos como pasajeros, y el precio que enseña es para todos.
 */
export function vueloParaComprobar(v: {
  de: string;
  a: string;
  ida: string;
  vuelta: string | null;
  viajeros?: number;
}): string | null {
  const limpio = (x: string): string =>
    x
      .replace(/[^\p{L}\p{N} .'-]/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60);
  const fecha = (x: string | null): string | null => (x !== null && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null);
  const de = limpio(v.de);
  const a = limpio(v.a);
  const ida = fecha(v.ida);
  if (de === "" || a === "" || ida === null) return null;
  const vuelta = fecha(v.vuelta);
  const n = v.viajeros;
  const cuantos = typeof n === "number" && Number.isInteger(n) && n > 0 && n <= 99 ? n : null;
  const quienes = cuantos === null ? "" : ` for ${cuantos} ${cuantos === 1 ? "passenger" : "passengers"}`;
  const q = `Flights from ${de} to ${a} on ${ida}${vuelta === null ? " one way" : ` through ${vuelta}`}${quienes}`;
  return new URL(`https://www.google.com/travel/flights?q=${encodeURIComponent(q)}`).href;
}
