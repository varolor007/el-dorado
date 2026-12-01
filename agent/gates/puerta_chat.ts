// La puerta del conductor en el chat (16.3): lo que el código comprueba de su entrega antes de hacer nada. Son dos.
//
// - La forma: sus campos y nada más, su idioma en dos letras, cada acción que pide por su clave y con sus campos, y
//   no más acciones de las que caben en un mensaje. Una acción que no existe, o con campos que no valen, no es un rojo
//   de forma: la casa se lo dice por su clave al intentarla, como a cualquiera (`agent/launcher/acciones.ts`). Si ya se
//   hicieron sus acciones y vuelve por sus palabras, no pide ninguna más.
// - La puerta de palabras: lo que escribe llega a la pantalla del viajero. Corto, en una línea, sin promesas ni
//   palabras de dentro (`pegasDelTexto`), sin decir que reserva, paga o confirma, sin afirmar papeles ni pedir datos de
//   pago, sin un número que no esté en los datos de su viaje o en el impacto de lo que se hizo (nunca de las piezas de
//   la casa, como la lista de las acciones o sus topes), con cada importe en su moneda y en una de sus datos, sin un
//   enlace que no haya armado la casa, y en el idioma del viajero, si se sabe, y en uno cuyas palabras sabe mirar la
//   casa. Y cruzada con lo que pasó: escribe su frase antes de que la casa haga sus acciones, así que si alguna no
//   quedó hecha (la rechazó o espera tu botón), esa frase no se enseña; y si no pidió ninguna, o no todas quedaron
//   hechas, tampoco una que lo dé por hecho (`DICE_HECHO`, la segunda red).
//
// Si la forma no pasa, no se hace nada. Si solo no pasan sus palabras, sus acciones valen igual: la casa las hace, y su
// frase no se enseña.

import {
  CHAT,
  DICE_HECHO,
  LETRAS_DE_CADA_IDIOMA,
  LO_QUE_NO_HACE,
  MONEDAS,
  PALABRAS_DE_CADA_IDIOMA,
  PALABRAS_DE_OTROS_IDIOMAS,
} from "../data/chat.ts";
import { AVISOS } from "../data/palabras.ts";
import { enlaceSinClaves } from "../tools/enlaces.ts";
import type { Rojo } from "./puerta_busqueda.ts";
import { numerosDeMas, pegasDelTexto } from "./textos.ts";

export const ASIENTO_DEL_CHAT = "conductor-chat";

/** Una acción que pide el conductor: su clave y sus campos, como los de su fila en la lista de las acciones. */
export type AccionPedida = { key: string; fields: Record<string, unknown> };

export type EntregaDelChat = {
  seat: typeof ASIENTO_DEL_CHAT;
  language: string;
  text: string;
  actions: AccionPedida[];
  why: string;
};

const CAMPOS = ["seat", "language", "text", "actions", "why"] as const;
const CAMPOS_DE_UNA_ACCION = ["key", "fields"];
const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Los idiomas cuyas palabras sabe mirar la casa: en los demás, lo que escribe no llega a la pantalla. */
export const IDIOMAS_CON_PALABRAS = Object.keys(AVISOS).filter((i) => i in PALABRAS_DE_CADA_IDIOMA);

/** Todas las palabras de idioma que se saben ver: las de los que se miran y las de unos cuantos más. */
const TODAS_LAS_PALABRAS: Record<string, readonly string[]> = {
  ...PALABRAS_DE_OTROS_IDIOMAS,
  ...PALABRAS_DE_CADA_IDIOMA,
};

/** Cuántas marcas de cada idioma lleva un texto: sus palabras propias y sus letras propias. De más a menos. */
export function marcasDeIdioma(texto: string): { idioma: string; n: number }[] {
  const bajo = texto.toLowerCase().replace(/[‘’ʼ]/g, "'");
  const palabras = bajo.match(/[\p{L}']+/gu) ?? [];
  return Object.entries(TODAS_LAS_PALABRAS)
    .map(([idioma, suyas]) => ({
      idioma,
      n:
        palabras.filter((p) => suyas.includes(p)).length +
        (LETRAS_DE_CADA_IDIOMA[idioma] === undefined ? 0 : (bajo.match(LETRAS_DE_CADA_IDIOMA[idioma]) ?? []).length),
    }))
    .sort((a, b) => b.n - a.n);
}

/**
 * El idioma en que parece escrito un texto, o null si no se sabe: hace falta que sus marcas de ese idioma (palabras
 * o letras que son solo suyas) sean al menos dos y el doble que las del que más le sigue. Puede ser uno en el que la
 * casa no sabe mirar las palabras («pt», «fr»): entonces se sabe al menos que no es otro.
 */
export function idiomaQueParece(texto: string): string | null {
  const [primero, segundo] = marcasDeIdioma(texto);
  if (primero === undefined || primero.n < 2) return null;
  return segundo === undefined || primero.n >= 2 * segundo.n ? primero.idioma : null;
}

/** Lo que la casa sabe para mirar la entrega: lo que se le dio y lo que se hizo con lo que pidió. */
export type ParaElChat = {
  /** El idioma del viajero, si se sabe: el de lo que escribió o, si no se ve, el de su viaje. */
  idioma: string | null;
  /** Los números de los datos de su viaje y de su cuenta, y los del impacto de lo que se hizo. */
  dados: Set<number>;
  /** Las monedas de esos datos, en su código («EUR»): un importe solo vale en una de ellas. */
  monedas: string[];
  /** Los identificadores que puede citar sin que cuenten como números (de viajes, de versiones, de piezas). */
  ids: string[];
  /** El texto de su material, tal cual: un enlace solo vale si viene de ahí y lo armó la casa. */
  material: string;
  /** Si sus acciones ya se hicieron: entonces vuelve solo por sus palabras, y no pide ninguna. */
  yaHechas: boolean;
  /** Lo que pasó con cada acción que pidió, o null si aún no se sabe (antes de hacerlas). */
  hechas: { key: string; state: string }[] | null;
};

/** La pega de una frase escrita antes de saber lo que pasó, cuando algo no quedó hecho: la casa la reconoce. */
export const ESCRITA_ANTES = "la escribió antes de saber lo que pasó con sus acciones, y alguna no quedó hecha";

export type VeredictoDelChat = {
  /** Si la forma pasa: entonces sus acciones se intentan. */
  verde: boolean;
  rojos: Rojo[];
  acciones: AccionPedida[];
  /** Su frase, solo si pasa la puerta de palabras; si no, null. */
  texto: string | null;
  /** Por qué no pasa su frase, si no pasa. No es un rojo de forma. */
  pegas: string[];
  /** La clave que dice la web si su frase no se enseña por el idioma. */
  clave: "language_not_shown" | null;
};

/** La forma de su entrega: sus campos, su idioma, y cada acción con su clave y sus campos. */
export function formaDelChat(entrega: unknown, yaHechas: boolean): { rojos: Rojo[]; acciones: AccionPedida[] } {
  const rojos: Rojo[] = [];
  const rojo = (donde: string, que: string): void => void rojos.push({ donde, que });
  if (!objeto(entrega)) return { rojos: [{ donde: "delivery", que: "la entrega no es un objeto" }], acciones: [] };
  for (const k of Object.keys(entrega))
    if (!(CAMPOS as readonly string[]).includes(k))
      rojo(k, "un campo que no está en su contrato: el conductor elige acciones, y no las hace él");
  for (const k of CAMPOS) if (!(k in entrega)) rojo(k, "falta");
  if (entrega.seat !== ASIENTO_DEL_CHAT) rojo("seat", `no es «${ASIENTO_DEL_CHAT}»`);
  if (typeof entrega.language !== "string" || !/^[a-z]{2}$/.test(entrega.language))
    rojo("language", "es el idioma del viajero, en dos letras");
  if (typeof entrega.text !== "string") rojo("text", "no es un texto");
  if (typeof entrega.why !== "string" || entrega.why.length > CHAT.letrasDelPorque)
    rojo("why", `es un texto de ${CHAT.letrasDelPorque} letras como mucho`);
  const acciones: AccionPedida[] = [];
  if (!Array.isArray(entrega.actions)) rojo("actions", "no es una lista");
  else {
    if (entrega.actions.length > CHAT.accionesPorMensaje)
      rojo("actions", `pide ${entrega.actions.length} acciones, y caben ${CHAT.accionesPorMensaje} en un mensaje`);
    if (yaHechas && entrega.actions.length > 0)
      rojo("actions", "sus acciones ya se hicieron: esta vuelta es solo por sus palabras, y no pide ninguna");
    entrega.actions.forEach((a, i) => {
      const donde = `actions[${i}]`;
      if (!objeto(a)) return rojo(donde, "una acción es un objeto con su clave y sus campos");
      for (const k of Object.keys(a))
        if (!CAMPOS_DE_UNA_ACCION.includes(k)) rojo(`${donde}.${k}`, "no es de una acción");
      if (typeof a.key !== "string" || !/^[a-z][a-z_]{0,63}$/.test(a.key))
        return rojo(`${donde}.key`, "es la clave de una acción de la lista");
      if (!objeto(a.fields)) return rojo(`${donde}.fields`, "son los campos de la acción, en un objeto");
      acciones.push({ key: a.key, fields: a.fields });
    });
  }
  return { rojos, acciones: rojos.length === 0 ? acciones : [] };
}

/**
 * Si un enlace es de los que arma la casa (`agent/tools/enlaces.ts`): un sitio o un día en Google Maps, o un vuelo
 * para comprobar en Google Flights. Los que traen las fuentes o las páginas de internet, no.
 */
export function enlaceDeLaCasa(url: string): boolean {
  if (!enlaceSinClaves(url)) return false;
  const u = new URL(url);
  return (
    u.hostname === "www.google.com" &&
    (u.pathname === "/maps/search/" || u.pathname === "/maps/dir/" || u.pathname === "/travel/flights")
  );
}

/** Los enlaces que escribe: los que armó la casa y están en su material se quitan antes de mirar; los demás, no. */
function sinSusEnlaces(texto: string, material: string): string {
  return texto.replace(/https:\/\/[^\s<>"')\]]+/g, (url) => {
    const limpio = url.replace(/[.,;:!?]+$/, "");
    return enlaceDeLaCasa(limpio) && material.includes(limpio) ? url.replace(limpio, "enlace") : url;
  });
}

const NUMERO = "\\d+(?:[.,'\\u00a0\\u202f]\\d+)*";
const QUE_MONEDA = MONEDAS.map((m) => ({ ...m, re: new RegExp(`^(?:${m.palabras})$`, "iu") }));
const PALABRAS_DE_MONEDA = MONEDAS.map((m) => m.palabras).join("|");
/** Un importe por su símbolo o su nombre: un número con su moneda delante o detrás. */
const IMPORTE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:(${PALABRAS_DE_MONEDA})\\s?${NUMERO}|${NUMERO}\\s?(${PALABRAS_DE_MONEDA}))(?![\\p{L}\\p{N}])`,
  "giu",
);
/** Un importe por su código, que solo cuenta en mayúsculas: «MXN 300», «300 MXN». */
const IMPORTE_CON_CODIGO = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:([A-Z]{3})\\s?${NUMERO}|${NUMERO}\\s?([A-Z]{3}))(?![\\p{L}\\p{N}])`,
  "gu",
);
/** Lo que dice un precio: «cuesta 1240», «costs 1240», «el precio es 1240». Detrás tiene que ir su moneda. */
const COSTE = new RegExp(
  "(?<![\\p{L}])(?:cuesta|cuestan|costar[áa]n?|costar[íi]an?|valen?|pagar[áa]s?|precio(?: es| de)?|" +
    `costs?|costing|price(?: is| of)?|pay)\\s+(?:(?:unos|about|around|de|of)\\s+)?${NUMERO}`,
  "giu",
);
const MONEDA_DETRAS = new RegExp(`^\\s?(?:${PALABRAS_DE_MONEDA})(?![\\p{L}])`, "iu");
const CODIGO_DETRAS = /^\s?[A-Z]{3}(?![\p{L}])/u;

/** El código de la moneda de un importe escrito. */
function codigoDe(escrita: string): string {
  return QUE_MONEDA.find((m) => m.re.test(escrita))?.codigo ?? escrita.toUpperCase();
}

/** Las pegas de los importes de una frase: con su moneda, y en una de sus datos. */
function pegasDeImportes(texto: string, monedas: string[]): string[] {
  const pegas: string[] = [];
  for (const m of [...texto.matchAll(IMPORTE), ...texto.matchAll(IMPORTE_CON_CODIGO)]) {
    const codigo = codigoDe(m[1] ?? m[2]);
    if (!monedas.includes(codigo))
      pegas.push(`dice «${m[0]}», y en los datos de su viaje no hay importes en ${codigo}`);
  }
  for (const m of texto.matchAll(COSTE)) {
    const detras = texto.slice((m.index ?? 0) + m[0].length);
    if (!MONEDA_DETRAS.test(detras) && !CODIGO_DETRAS.test(detras))
      pegas.push(`dice «${m[0]}»: un importe va siempre con su moneda`);
  }
  return pegas;
}

/** Lo que no puede decir su frase. Lista vacía si la puede ver el viajero. */
export function pegasDeLaFrase(texto: string, m: ParaElChat, idioma: string): string[] {
  const pegas: string[] = [];
  const mirado = sinSusEnlaces(texto, m.material);
  if (texto.length > CHAT.letrasDeLaRespuesta)
    pegas.push(`tiene ${texto.length} letras, y caben ${CHAT.letrasDeLaRespuesta}`);
  pegas.push(...pegasDelTexto(mirado, { sinNumerosLargos: true }));
  const llano = mirado.replace(/[‘’ʼ]/g, "'");
  for (const p of LO_QUE_NO_HACE) {
    const hallado = p.patron.exec(llano);
    if (hallado !== null) pegas.push(`dice «${hallado[0]}»: ${p.porQue}`);
  }
  // Cruzada con lo que pasó. La primera red: escrita antes de hacer sus acciones, si alguna no quedó hecha, no vale.
  if (m.hechas !== null && !m.yaHechas && m.hechas.some((h) => h.state !== "done")) pegas.push(ESCRITA_ANTES);
  // La segunda: si no todo lo que pidió quedó hecho (o no pidió nada), no puede darlo por hecho. Con acciones y escrita
  // antes, ya lo cubre la primera: no se suma, para no gastar una vuelta de palabras por ello.
  const todoHecho = m.hechas !== null && m.hechas.length > 0 && m.hechas.every((h) => h.state === "done");
  const escritaDespues = m.yaHechas || (m.hechas !== null && m.hechas.length === 0);
  if (m.hechas !== null && !todoHecho && escritaDespues)
    for (const re of DICE_HECHO) {
      const hallado = re.exec(llano);
      if (hallado !== null)
        pegas.push(`dice «${hallado[0].trim()}»: da algo por hecho, y no todo lo que pidió quedó hecho`);
    }
  const deMas = numerosDeMas(mirado, m.dados, m.ids);
  if (deMas.length > 0)
    pegas.push(`dice ${deMas.join(", ")}, que no está en los datos de su viaje ni en el impacto de lo que se hizo`);
  pegas.push(...pegasDeImportes(mirado, m.monedas));
  if (m.idioma !== null && idioma !== m.idioma)
    pegas.push(`está en «${idioma}», y el viajero escribe en «${m.idioma}»`);
  // Su idioma: si lleva más marcas de otro que del que dice, no está en el que dice.
  const marcas = marcasDeIdioma(mirado);
  const suyas = marcas.find((x) => x.idioma === idioma)?.n ?? 0;
  const otro = marcas.find((x) => x.idioma !== idioma);
  if (otro !== undefined && otro.n >= 1 && otro.n > suyas)
    pegas.push(`dice que está en «${idioma}», y parece «${otro.idioma}»`);
  return [...new Set(pegas)];
}

/** La puerta entera: la forma y, si pasa, sus palabras. */
export function puertaChat(entrega: unknown, m: ParaElChat): VeredictoDelChat {
  const { rojos, acciones } = formaDelChat(entrega, m.yaHechas);
  const nada: VeredictoDelChat = { verde: false, rojos, acciones: [], texto: null, pegas: [], clave: null };
  if (rojos.length > 0) return nada;
  const e = entrega as EntregaDelChat;
  const texto = e.text.trim();
  if (texto === "") return { verde: true, rojos: [], acciones, texto: null, pegas: [], clave: null };
  if (!IDIOMAS_CON_PALABRAS.includes(e.language))
    return {
      verde: true,
      rojos: [],
      acciones,
      texto: null,
      pegas: [`está en «${e.language}», y en ese idioma la casa no sabe mirar sus palabras`],
      clave: "language_not_shown",
    };
  const pegas = pegasDeLaFrase(texto, m, e.language);
  return { verde: true, rojos: [], acciones, texto: pegas.length === 0 ? texto : null, pegas, clave: null };
}
