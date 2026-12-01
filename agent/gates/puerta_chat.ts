// La puerta del conductor en el chat (16.3): lo que el código comprueba de su entrega antes de hacer nada. Son dos.
//
// - La forma: sus campos y nada más, su idioma en dos letras, cada acción que pide por su clave y con sus campos, y
//   no más acciones de las que caben en un mensaje. Una acción que no existe, o con campos que no valen, no es un rojo
//   de forma: la casa se lo dice por su clave al intentarla, como a cualquiera (`agent/launcher/acciones.ts`). Si ya se
//   hicieron sus acciones y vuelve por sus palabras, no pide ninguna más.
// - La puerta de palabras: lo que escribe llega a la pantalla del viajero. Corto, en una línea, sin promesas ni
//   palabras de dentro (`pegasDelTexto`), sin decir que reserva o paga, sin un número que no esté en lo que se le dio
//   o en el impacto de lo que se hizo, sin un enlace ni un correo que no vengan de sus datos, y en el idioma del
//   viajero, si se sabe, y en uno cuyas palabras sabe mirar la casa.
//
// Si la forma no pasa, no se hace nada. Si solo no pasan sus palabras, sus acciones valen igual: la casa las hace, y su
// frase no se enseña.

import { CHAT, LO_QUE_NO_HACE, PALABRAS_DE_CADA_IDIOMA } from "../data/chat.ts";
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

/**
 * El idioma en que parece escrito un texto, de los que se saben mirar, o null si no se sabe: hace falta que sus
 * palabras de ese idioma sean al menos tres y el doble que las del que más le sigue.
 */
export function idiomaQueParece(texto: string): string | null {
  const palabras = texto.toLowerCase().match(/[\p{L}']+/gu) ?? [];
  const cuentas = Object.entries(PALABRAS_DE_CADA_IDIOMA)
    .map(([idioma, suyas]) => ({ idioma, n: palabras.filter((p) => suyas.includes(p)).length }))
    .sort((a, b) => b.n - a.n);
  const [primero, segundo] = cuentas;
  if (primero === undefined || primero.n < 3) return null;
  return segundo === undefined || primero.n >= 2 * segundo.n ? primero.idioma : null;
}

/** Lo que la casa sabe para mirar la entrega: lo que se le dio y lo que se hizo con lo que pidió. */
export type ParaElChat = {
  /** El idioma del viajero, si se sabe: el de lo que escribió o, si no se ve, el de su viaje. */
  idioma: string | null;
  /** Los números que se le dieron (en su material) y los del impacto de lo que se hizo. */
  dados: Set<number>;
  /** Los identificadores que puede citar sin que cuenten como números (de viajes, de versiones, de piezas). */
  ids: string[];
  /** El texto de su material, tal cual: un enlace solo vale si viene de ahí. */
  material: string;
  /** Si sus acciones ya se hicieron: entonces vuelve solo por sus palabras, y no pide ninguna. */
  yaHechas: boolean;
};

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

/** Los enlaces que escribe: los que vienen de su material, sin claves, se quitan antes de mirar; los demás, no. */
function sinSusEnlaces(texto: string, material: string): string {
  return texto.replace(/https:\/\/[^\s<>"')\]]+/g, (url) => {
    const limpio = url.replace(/[.,;:!?]+$/, "");
    return enlaceSinClaves(limpio) && material.includes(limpio) ? url.replace(limpio, "enlace") : url;
  });
}

/** Lo que no puede decir su frase. Lista vacía si la puede ver el viajero. */
export function pegasDeLaFrase(texto: string, m: ParaElChat, idioma: string): string[] {
  const pegas: string[] = [];
  const mirado = sinSusEnlaces(texto, m.material);
  if (texto.length > CHAT.letrasDeLaRespuesta)
    pegas.push(`tiene ${texto.length} letras, y caben ${CHAT.letrasDeLaRespuesta}`);
  pegas.push(...pegasDelTexto(mirado, { sinNumerosLargos: true }));
  for (const p of LO_QUE_NO_HACE) {
    const hallado = p.patron.exec(mirado);
    if (hallado !== null) pegas.push(`dice «${hallado[0]}»: ${p.porQue}`);
  }
  const deMas = numerosDeMas(mirado, m.dados, m.ids);
  if (deMas.length > 0)
    pegas.push(`dice ${deMas.join(", ")}, que no está en lo que se le dio ni en el impacto de lo que se hizo`);
  if (m.idioma !== null && idioma !== m.idioma)
    pegas.push(`está en «${idioma}», y el viajero escribe en «${m.idioma}»`);
  const parece = idiomaQueParece(mirado);
  if (parece !== null && parece !== idioma) pegas.push(`dice que está en «${idioma}», y parece «${parece}»`);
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
