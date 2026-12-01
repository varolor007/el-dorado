// Un conductor de mentira para el chat (16.3): lee su material como lo leería el de verdad (lo que dijo el viajero, lo
// que se le devolvió y lo que ya se hizo) y entrega lo que se le diga, con los seis pasos del método. No gasta: dice
// un gasto inventado. Y un lanzador de la casa que da el chat a este conductor y lo demás a los asientos de mentira.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Gasto, Lanzador } from "../../../agent/launcher/asiento.ts";
import { ENTREGA, PASOS } from "../../../agent/gates/puerta_metodo.ts";
import { lanzadorDeMentira, seisPasos } from "./asientos.ts";

type Objeto = Record<string, any>;

/** Lo que tiene delante el conductor de mentira en una vuelta. */
export type LoQueVe = {
  said: string;
  screen: Objeto;
  trip: Objeto | null;
  waiting: Objeto | null;
  returned: Objeto | null;
  done: Objeto[] | null;
  /** Las bases de un viaje de varias bases (arreglo del bloque 15), o null. */
  bases: Objeto | null;
  /** Los archivos de lo alto de `in/`. */
  piezas: string[];
  /** Todo su material, tal cual. */
  texto: string;
};

/** Lo que dice haber gastado cada vuelta del conductor de mentira. */
export const GASTO_DEL_CHAT: Gasto = { turnos: 1, entrada: 900, salida: 120, usd: 0.02 };

const lee = (carpeta: string, nombre: string): any =>
  existsSync(join(carpeta, nombre)) ? JSON.parse(readFileSync(join(carpeta, nombre), "utf8")) : null;

/** Una entrega del conductor del chat, con lo que se le diga encima. */
export const entregaDelChat = (o: Objeto = {}): Objeto => ({
  seat: "conductor-chat",
  language: "es",
  text: "",
  actions: [],
  why: "Invented answer.",
  ...o,
});

/**
 * El conductor de mentira: `responde` le dice qué entregar con lo que ve. Si devuelve null, no entrega nada (como un
 * asiento que no contestó). Guarda lo que vio en cada vuelta.
 */
export function conductorDeMentira(
  responde: (m: LoQueVe) => Objeto | null,
  o: { antes?: () => Promise<void> } = {},
): Lanzador & { visto: LoQueVe[] } {
  const lanzador = (async (_orden, puesto) => {
    await o.antes?.();
    const dentro = join(puesto.carpeta, "in");
    const piezas = readdirSync(dentro).sort();
    const texto = piezas.map((p) => readFileSync(join(dentro, p), "utf8")).join("\n");
    const m: LoQueVe = {
      said: lee(dentro, "said.json")?.text ?? "",
      screen: lee(dentro, "screen.json"),
      trip: lee(dentro, "trip.json"),
      waiting: lee(dentro, "waiting.json"),
      returned: lee(dentro, "returned.json"),
      done: lee(dentro, "done.json"),
      bases: lee(dentro, "bases.json"),
      piezas,
      texto,
    };
    lanzador.visto.push(m);
    const entrega = responde(m);
    if (entrega !== null) {
      const textos = seisPasos(piezas, entrega);
      for (const nombre of [...PASOS, ENTREGA]) writeFileSync(join(puesto.carpeta, "out", nombre), textos[nombre]);
    }
    return GASTO_DEL_CHAT;
  }) as Lanzador & { visto: LoQueVe[] };
  lanzador.visto = [];
  return lanzador;
}

/** El lanzador de la casa: el chat, al conductor de mentira; los demás asientos, a los de siempre. */
export function lanzadorConChat(conductor: Lanzador): Lanzador & { deTodos: ReturnType<typeof lanzadorDeMentira> } {
  const deTodos = lanzadorDeMentira();
  const lanzador = ((orden, puesto, corte, alContar) =>
    puesto.asiento === "conductor-chat"
      ? conductor(orden, puesto, corte, alContar)
      : deTodos(orden, puesto, corte, alContar)) as Lanzador & { deTodos: typeof deTodos };
  lanzador.deTodos = deTodos;
  return lanzador;
}
