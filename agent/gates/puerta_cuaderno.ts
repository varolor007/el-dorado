// La puerta del cuaderno de arreglos (16.7): lo que el código comprueba antes de guardar un arreglo, para que al
// cuaderno de un asiento, que se le da en cualquier run de cualquier viajero, no pase nada de un viaje.
//
// Lo que se guarda son dos textos: la indicación del conductor, que es texto de una IA que ha leído rojos y líneas
// escritas con los datos de un viaje, y el rojo que arregló, que es texto de una puerta y a veces lleva dentro lo que
// entregó el asiento (un identificador, un número, un nombre). Por eso:
//
// - La indicación, o pasa entera, o no se guarda: sin cifras (salvo las del contrato: una norma como T3 o RC2, un
//   paso del método, un archivo como `3-notes.md`), sin comillas que citen, sin enlaces ni correos, sin nombres
//   propios que no sean de la casa, y sin ninguna palabra del viaje que no sea también de la casa.
// - El rojo se limpia: cada cifra pasa a `#`, y cada palabra del viaje que no es de la casa, cada nombre propio que no
//   es de la casa y cada cita, a `_`. Si aun así le queda algo que no puede ir, no se guarda.
//
// «De la casa» es lo que escribe la casa: las palabras de los contratos y de las puertas. «Del viaje» es todo lo que
// se vio en esa parada: el material del asiento, lo que escribió en cada vuelta, lo que vio el conductor y lo que
// entendió la casa del viajero. Una palabra del viaje que también es de la casa (como «price» o «base») no dice nada
// de ese viaje, y vale.
//
// El resquicio que queda: una palabra que no es de la casa ni se vio en esa parada (el conductor no tiene de dónde
// sacar un dato del viaje que no vio, pero podría escribir un nombre en minúsculas que conoce de antes). Las cifras,
// los enlaces y los nombres con mayúscula no pasan nunca.

import { LARGO_DE_LA_INDICACION } from "../data/conductor.ts";
import { LARGO_DEL_ROJO } from "../data/cuaderno.ts";
import type { Rojo } from "./puerta_busqueda.ts";
import { pegasDelTexto } from "./textos.ts";

/** Las palabras de un texto, en minúsculas y sin marcas: lo que se compara con la casa y con el viaje. */
export function palabrasDe(texto: string): string[] {
  return (texto.normalize("NFKC").match(/[\p{L}\p{M}]+/gu) ?? []).map((p) => p.toLowerCase());
}

/** Un vocabulario: el conjunto de palabras de unos textos. */
export function vocabulario(textos: Iterable<string>): Set<string> {
  const v = new Set<string>();
  for (const t of textos) for (const p of palabrasDe(t)) v.add(p);
  return v;
}

/** Lo que se sabe para comprobar: las palabras de la casa y las del viaje de esa parada. */
export type Vocabularios = { casa: Set<string>; viaje: Set<string> };

/** Lo que no es letra ni frase: saltos, tabuladores, marcas de control y las que cambian el sentido de la lectura. */
const DE_CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/u;
/** Las cifras que sí puede decir: una norma del contrato, un archivo del método, un paso del método. */
const CIFRAS_DEL_CONTRATO = /\b[A-Z]{1,3}\d{1,2}\b|\b[1-5]-[a-z-]+\.md\b|\bstep [1-6]\b|\bpaso [1-6]\b/g;
/** El nombre de un archivo del puesto (`DELIVERY.md`, `in/sheet.json`): no es un enlace, aunque `.md` lo parezca. */
const ARCHIVO = /[\p{L}\p{N}_./-]+\.(?:md|json|jsonl|txt|csv)\b/giu;
/** Las pegas de enlace, correo o dirección de un texto, sin contar los nombres de archivo. */
const conEnlace = (texto: string, largos: boolean): boolean =>
  pegasDelTexto(texto.replace(ARCHIVO, "archivo"), { sinNumerosLargos: largos }).some((p) =>
    /enlace|correo|dirección|número largo/.test(p),
  );
/** Una cita: entre comillas de cualquier clase. */
const COMILLAS = /[«»“”„‟"‹›「」『』]/u;
/** Entre comillas simples, dos palabras o más: también es citar. */
const ENTRE_SIMPLES = /(^|[\s(])['‘][^'’]*\s[^'’]*['’]/u;
/** Entre acentos graves, solo un campo o un archivo: `seat`, `in/sheet.json`, `bases[].nights`. */
const CAMPO = /^[a-z_][a-z0-9_./[\]-]*$/;

/** Las palabras que empiezan en mayúscula sin empezar frase: lo que puede ser el nombre de un sitio o de alguien. */
function nombresDe(texto: string): string[] {
  const nombres: string[] = [];
  const re = /[\p{L}\p{M}]+/gu;
  for (let m = re.exec(texto); m !== null; m = re.exec(texto)) {
    const palabra = m[0];
    if (palabra[0] === palabra[0].toLowerCase()) continue;
    const antes = texto.slice(0, m.index).trimEnd();
    const empiezaFrase = antes === "" || /[.!?:;(]$/.test(antes);
    if (!empiezaFrase) nombres.push(palabra);
  }
  return nombres;
}

/**
 * Lo que tiene de más una indicación del conductor para ir al cuaderno. Lista vacía si se puede guardar. Las pegas se
 * dicen por clase, nunca con lo que dice: se cuentan, y lo que dice puede ser del viaje.
 */
export function pegasDeLaIndicacion(indicacion: string, v: Vocabularios): string[] {
  const pegas = new Set<string>();
  const texto = indicacion.trim();
  if (texto === "") return ["está vacía"];
  if (texto.length > LARGO_DE_LA_INDICACION) pegas.add("es más larga de lo que cabe");
  if (DE_CONTROL.test(texto)) pegas.add("lleva saltos de línea o marcas que no son texto");
  if (conEnlace(texto, true)) pegas.add("lleva un enlace, un correo, una dirección o un número largo");
  if (/\p{Nd}/u.test(texto.replace(CIFRAS_DEL_CONTRATO, ""))) pegas.add("dice cifras que no son de su contrato");
  if (COMILLAS.test(texto) || ENTRE_SIMPLES.test(texto)) pegas.add("cita algo entre comillas");
  for (const m of texto.matchAll(/`([^`]*)`/g)) if (!CAMPO.test(m[1])) pegas.add("cita algo que no es un campo");
  if (nombresDe(texto).some((n) => !v.casa.has(n.toLowerCase()))) pegas.add("nombra algo que no es de la casa");
  if (palabrasDe(texto).some((p) => v.viaje.has(p) && !v.casa.has(p)))
    pegas.add("usa una palabra de ese viaje que no es de la casa");
  return [...pegas];
}

/**
 * El rojo de una puerta, limpio para el cuaderno: sin cifras, sin lo del viaje que no es de la casa, sin nombres ni
 * citas. Null si aun así no se puede guardar.
 */
export function rojoLimpio(rojo: Rojo, v: Vocabularios): Rojo | null {
  const limpiar = (t: string): string => {
    let s = t.normalize("NFKC").replace(DE_CONTROL, " ");
    // Lo que va entre comillas es lo que el asiento escribió: fuera entero.
    s = s.replace(/[«“„"‹「『][^»”"‟›」』]*[»”"‟›」』]/gu, "_").replace(/(^|[\s(])['‘][^'’]*['’]/gu, "$1_");
    s = s.replace(/\p{Nd}+/gu, "#");
    s = s.replace(/[\p{L}\p{M}]+/gu, (p) => {
      const baja = p.toLowerCase();
      const mayuscula = p[0] !== p[0].toLowerCase();
      if (v.viaje.has(baja) && !v.casa.has(baja)) return "_";
      if (mayuscula && !v.casa.has(baja)) return "_";
      return p;
    });
    return s.replace(/\s+/g, " ").trim();
  };
  const donde = limpiar(rojo.donde).slice(0, 80);
  const que = limpiar(rojo.que).slice(0, LARGO_DEL_ROJO);
  if (donde === "" || que === "" || /^[_#\s.,:;-]*$/.test(que)) return null;
  // Lo que no se puede limpiar: un enlace o un correo que no tenía letras del viaje.
  if (conEnlace(`${donde} ${que}`, false)) return null;
  return { donde, que };
}

/**
 * Lo que se vuelve a mirar al leer un cuaderno, ya sin el viaje a mano: que una entrada no lleve cifras, enlaces,
 * correos ni comillas, ni pase de su largo. Si alguien tocó el archivo a mano, lo que no pase no se le da a nadie.
 */
export function entradaQueVale(rojo: Rojo, indicacion: string): boolean {
  const sinCasa: Vocabularios = { casa: new Set(), viaje: new Set() };
  if (rojo.donde.length > 80 || rojo.que.length > LARGO_DEL_ROJO) return false;
  if (/\p{Nd}/u.test(`${rojo.donde} ${rojo.que}`) || COMILLAS.test(rojo.que) || DE_CONTROL.test(rojo.que)) return false;
  if (conEnlace(`${rojo.donde} ${rojo.que}`, false)) return false;
  const pegas = pegasDeLaIndicacion(indicacion, sinCasa).filter((p) => !/nombra algo/.test(p));
  return pegas.length === 0;
}
