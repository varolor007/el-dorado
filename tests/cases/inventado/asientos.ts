// Los asientos de mentira y las fuentes inventadas con que se prueba una investigación entera: lo que entregaría
// cada asiento si trabajara bien, escrito en su puesto como lo dejaría uno de verdad. Sin internet y sin gastar.

import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { ENTREGA, PASOS } from "../../../agent/gates/puerta_metodo.ts";
import type { Gasto, Lanzador } from "../../../agent/launcher/asiento.ts";
import type { Pensar, Respuesta } from "../../../agent/launcher/ia.ts";
import type { Fuentes } from "../../../agent/launcher/investigar.ts";
import { conFuenteOficial } from "../../../agent/data/papeles.ts";
import { guardarConsultado } from "../../../agent/launcher/consultado.ts";
import { puestosDe } from "../../../agent/launcher/puesto.ts";
import type { Foto } from "../../../agent/output/viaje.ts";
import type { ParaExplicar } from "../../../agent/scripts/explica.ts";
import type { Entendido, Tabla } from "../../../agent/scripts/formas.ts";
import type { FuenteAlojamiento } from "../../../agent/tools/fuentes/tipos.ts";
import { ALOJAMIENTOS, fuenteInventada } from "./inventado.ts";
import { abiertosInventados, contratosDePrueba } from "./capas.ts";
import { entregaDelLector } from "./captura.ts";
import { entregaDelDestino, PAGINA_DEL_DESTINO } from "./destino.ts";
import { entregaDeLasEntradas, PAGINA_DE_LAS_ENTRADAS } from "./entradas.ts";
import { entregaDeMoverse, PAGINA_DE_MOVERSE } from "./moverse.ts";
import {
  ENTENDIDO,
  entregaDeCruce,
  entregaDeExplicar,
  entregaDeRuta,
  entregaDeSitios,
  SITIOS,
  transporteInventado,
} from "./investigacion.ts";

/** La fuente inventada, con los alojamientos repartidos en los dos barrios: los tres primeros, en el viejo. */
export function fuenteDeDosBarrios(): FuenteAlojamiento {
  const fuente = fuenteInventada();
  return {
    ...fuente,
    async lista() {
      return ALOJAMIENTOS.map((a, i) => {
        const cerca = i < 3 ? SITIOS[1].punto : SITIOS[0].punto;
        return { ...a, lat: cerca.lat + 0.0003 * i, lon: cerca.lon };
      });
    },
  };
}

export const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const FOTO: Foto = { url: "https://fotos.invalid/faro.jpg", autor: "Ana", licencia: "CC BY 4.0", pagina: null };

export function fuentesInventadas(): Fuentes {
  return {
    alojamiento: fuenteDeDosBarrios(),
    sitios: async () => SITIOS,
    resumenes: async () => new Map([["Q1", "It guides ships into the bay."]]),
    fotos: async (archivos) => new Map(archivos.map((a) => [a, FOTO])),
    // El carrusel: una curiosidad inventada para los tres más conocidos, como la daría el principio de su artículo.
    curiosidades: async (sitios) =>
      new Map(
        sitios.slice(0, 3).map((x) => [x.id, `${x.nombre} is an invented place. It only exists to try the screen.`]),
      ),
    transporte: transporteInventado(),
    bajarFotos: { traer: async () => JPEG, segura: () => true, encoger: async (b) => b },
    // Las capas del destino (bloque 14): sus contratos de prueba, si aún no están los de verdad, y los datos abiertos.
    abiertos: abiertosInventados(),
    contratos: contratosDePrueba(),
  };
}

export type Objeto = Record<string, any>;
export const leerJson = (ruta: string): Objeto => JSON.parse(readFileSync(ruta, "utf8"));

/** Lo que entregaría el que mira, hecho a la medida del material de su puesto para que pase la puerta 5. */
function miradoPara(hoja: Objeto): Objeto {
  const foto = (ref: string, what: string) => ({ kind: "photo", ref, what });
  const conMetros = typeof hoja.room === "object" && hoja.room.size_m2 !== "unknown";
  // El más barato de todos tiene un gimnasio simbólico: el viajero lo marcó como imprescindible.
  const gimnasio = hoja.lodging_id === "a1" ? "token" : "full";
  return {
    seat: "lodging-viewer",
    lodging_id: hoja.lodging_id,
    room_id: typeof hoja.room === "object" ? hoja.room.id : "unknown",
    photos: [
      { file: "room-01.jpg", shows: "room", seen: ["a double bed", "one window onto a street"] },
      { file: "hotel-01.jpg", shows: "gym", seen: ["treadmills, free weights and a rack"] },
      { file: "hotel-02.jpg", shows: "pool", seen: ["an outdoor pool with eight loungers"] },
    ],
    fields: {
      look: { level: "good_condition", evidence: [foto("room-01.jpg", "nothing worn")], note: "" },
      upkeep: { level: "well_kept", evidence: [{ kind: "review", ref: "r1", what: "a clean room" }], note: "" },
      style: { level: "chain", evidence: [foto("room-01.jpg", "standard furniture")], note: "" },
      room_space: {
        level: "fits",
        evidence: [
          ...(conMetros ? [{ kind: "sheet", ref: "room.size_m2", what: "the sheet gives the size" }] : []),
          foto("room-01.jpg", "the bed and a way around it"),
        ],
        note: "",
      },
      room_light: { level: "average", evidence: [foto("room-01.jpg", "one ordinary window")], note: "" },
      bathroom: { level: "unknown", evidence: [], note: "no photo of the bathroom" },
      view: { level: "street", evidence: [foto("room-01.jpg", "the window looks onto a street")], note: "" },
      gym: { level: gimnasio, evidence: [foto("hotel-01.jpg", "the machines of the gym")], note: "" },
      pool: { level: "bathe", evidence: [foto("hotel-02.jpg", "an outdoor pool")], note: "" },
    },
    review_themes: [{ theme: "cleanliness", tone: "good", mentions: "several", says: "a clean room", refs: ["r1"] }],
    conflicts: [],
    warnings: [],
    serious: [],
    unknowns: ["No photo shows the bathroom of this room."],
    summary_good: "A room in good condition with a gym in the building.",
    summary_bad: "unknown",
  };
}

/**
 * Lo que entregaría el que escucha: cada frase de lo que escribió el viajero, citada entera. La que habla de un
 * gimnasio es un gusto imprescindible, con su nombre de la lista; la que empieza por «no», un límite; lo de la caja
 * de lo reservado, lo reservado. Pregunta una vez, en la primera vuelta, por la primera frase que no sabe dónde poner.
 */
export function entregaDeEscucha(palabras: Objeto, vuelta: Objeto): Objeto {
  const frases = (texto: string): string[] =>
    texto
      .split(/[.;]/)
      .map((f) => f.trim())
      .filter((f) => f !== "");
  const tastes: Objeto[] = [];
  const limits: Objeto[] = [];
  const otras: string[] = [];
  for (const f of [...frases(palabras.wants), ...(palabras.answers ?? []).flatMap((a: Objeto) => frases(a.answer))]) {
    if (/gym|gimnasio/i.test(f)) tastes.push({ thing: "gym", weight: "must", quote: f });
    else if (/^no /i.test(f)) limits.push({ what: "something the traveller does not want", quote: f });
    else if (/view|vistas/i.test(f)) tastes.push({ thing: "views", weight: "like", quote: f });
    else otras.push(f);
  }
  const pregunta = vuelta.questions_allowed > 0 && otras.length > 0;
  return {
    seat: "listener",
    limits,
    tastes,
    booked: frases(palabras.booked).map((f) => ({ what: "something already booked", quote: f })),
    clashes: [],
    questions: pregunta ? [{ ask: "¿Qué quieres decir?", quote: otras[0], why: "it may change where to sleep" }] : [],
    assumed: [],
    unknowns: [],
  };
}

/** Lo que entregaría el conductor si no ve arreglo: parar y contarlo, con la primera salida que tiene el viajero. */
export function entregaDelConductor(parada: Objeto | null): Objeto {
  return {
    seat: "conductor",
    decision: "stop_and_tell",
    hint: "",
    kind: "seat_kept_failing",
    options: [parada?.allowed_options?.[0] ?? "retry"],
    message: "",
    why: "The same red came back on every pass.",
  };
}

/** La página inventada del tiempo del destino, que abre el del calendario de mentira. */
export const PAGINA_DEL_TIEMPO = "https://tiempo.inventado.example/clima/villa";

/**
 * Lo que entregaría el del calendario: sin internet, nada (así vale también para la llamada directa de mentira, que
 * no abre páginas). El que trabaja en su puesto, en cambio, abre una página y encuentra lluvia en los días del viaje.
 */
export function entregaDelCalendario(viaje: Objeto | null, conPagina: boolean): Objeto {
  const findings =
    conPagina && viaje !== null
      ? [
          {
            kind: "bothers",
            topic: "weather",
            name: "unknown",
            from: viaje.dates.check_in,
            to: viaje.dates.check_out,
            price: "unknown",
            what: "it rains on most days of these weeks",
            source: PAGINA_DEL_TIEMPO,
            seen: "unknown",
          },
        ]
      : [];
  return { seat: "calendar", findings, windows: [], unknowns: [] };
}

/**
 * Lo que entregaría el de los papeles: cada casilla de su tabla, dudosa, porque de los países inventados no hay
 * dominios oficiales en nuestra lista; si los hubiera de los dos lados, dudosa porque no la encontró. Así no bloquea
 * nada, y vale también para la llamada directa de mentira, que no abre páginas.
 */
export function entregaDeLosPapeles(preguntas: Objeto[] | null, filas: Objeto[] | null): Objeto {
  const cells = (preguntas ?? []).map((c) => {
    const pasaporte = (filas ?? []).find((f) => f.id === c.traveller)?.passport ?? "";
    return {
      traveller: c.traveller,
      country: c.country,
      question: c.question,
      status: "doubtful",
      doubt: conFuenteOficial(c.country) && conFuenteOficial(pasaporte) ? "not_found" : "no_official_source",
      sources: [],
      valid_for: "unknown",
      before_arrival: "unknown",
      cost: "unknown",
      what: "no official page of our list answers this",
    };
  });
  return { seat: "papers", cells, unknowns: [] };
}

/** Lo que contestaría el que mira a una pregunta del viajero (8.2), con su prueba de su material. */
export function respuestaPara(hoja: Objeto): Objeto {
  return {
    seat: "lodging-viewer",
    mode: "question",
    lodging_id: hoja.lodging_id,
    question_id: "q1",
    about: "lodging",
    answer: "yes",
    evidence: [{ kind: "photo", ref: "hotel-01.jpg", what: "free weights on a rack next to the treadmills" }],
    says: "The gym photo shows free weights on a rack.",
    unknowns: [],
  };
}

/** Lo que entregaría cada asiento, según cuál sea y lo que tenga en su puesto. */
export function entregaCon(asiento: string, dado: (nombre: string) => any, conPagina = false): Objeto {
  if (asiento === "calendar") return entregaDelCalendario(dado("trip.json"), conPagina);
  // Las capas del destino: cada una, en su archivo.
  if (asiento === "getting-around") return entregaDeMoverse(dado("trip.json"), dado("route.json"), conPagina);
  if (asiento === "local-knowledge") return entregaDelDestino(dado("trip.json"), dado("route.json"), conPagina);
  if (asiento === "tickets") return entregaDeLasEntradas(dado("trip.json"), dado("sights.json"), conPagina);
  if (asiento === "papers") return entregaDeLosPapeles(dado("questions.json"), dado("travellers.json"));
  if (asiento === "listener") return entregaDeEscucha(dado("words.json"), dado("round.json"));
  if (asiento === "route-planner") return entregaDeRuta();
  if (asiento === "lodging-viewer")
    return dado("question.json") == null ? miradoPara(dado("sheet.json")) : respuestaPara(dado("sheet.json"));
  if (asiento === "sights-picker") return entregaDeSitios(dado("message.json"), dado("sights.json") ?? []);
  if (asiento === "trip-crosser") return entregaDeCruce(dado("table.json") as Tabla);
  if (asiento === "conductor") return entregaDelConductor(dado("stop.json"));
  // El que lee la captura de un vuelo (16.5) solo ve la imagen: de mentira, lee siempre la del caso inventado.
  if (asiento === "flight-reader") return entregaDelLector();
  const fechas = dado("dates.json");
  const paraExplicar: ParaExplicar = {
    ways: dado("ways.json"),
    levers: dado("levers.json"),
    checks: dado("checks.json"),
    ...(fechas == null ? {} : { dates: fechas }),
  };
  return entregaDeExplicar(paraExplicar);
}

function entregaDe(asiento: string, puesto: string, conPagina = false): Objeto {
  return entregaCon(
    asiento,
    (nombre) => (existsSync(join(puesto, "in", nombre)) ? leerJson(join(puesto, "in", nombre)) : null),
    conPagina,
  );
}

/** Las páginas que abre cada asiento de mentira con internet cuando trabaja en su puesto. */
const PAGINAS_DE_MENTIRA: Record<string, string> = {
  calendar: PAGINA_DEL_TIEMPO,
  "getting-around": PAGINA_DE_MOVERSE,
  "local-knowledge": PAGINA_DEL_DESTINO,
  tickets: PAGINA_DE_LAS_ENTRADAS,
};

/** Los seis textos de un asiento aplicado, por el nombre de su archivo, con la entrega que se le diga. */
export function seisPasos(piezas: string[], entrega: Objeto): Record<string, string> {
  return {
    "1-acknowledgement.md": `I received ${piezas.join(", ")}.`,
    "2-plan.md": "Read everything, then decide.",
    "3-notes.md": `- What the material says. [in/${piezas[0]}] [seen]`,
    "4-computations.md": "None needed.",
    "5-self-critique.md": "Nothing missing.",
    "delivery.json": JSON.stringify(entrega),
  };
}

/** Un asiento de mentira trabaja en su puesto: deja sus seis archivos, en su orden, con la entrega que se le diga. */
export function trabaja(
  run: string,
  id: string,
  estropea: (asiento: string, entrega: Objeto) => void = () => {},
): void {
  const puesto = puestosDe(run).find((p) => p.id === id);
  if (puesto === undefined) throw new Error(`no existe el puesto ${id}`);
  const pagina = PAGINAS_DE_MENTIRA[puesto.asiento];
  const entrega = entregaDe(puesto.asiento, puesto.carpeta, pagina !== undefined);
  // Un asiento con internet abre sus páginas: la casa lo apunta en lo consultado del run.
  if (pagina !== undefined)
    guardarConsultado(puesto, {
      busquedas: [
        {
          consulta: `${puesto.asiento === "calendar" ? "weather" : puesto.asiento} Villa Inventada`,
          resultados: [],
          fallo: null,
        },
      ],
      paginas: [{ url: pagina, final: null, titulo: null, cuando: null }],
      fallidas: [],
    });
  estropea(puesto.asiento, entrega);
  const textos = seisPasos(readdirSync(join(puesto.carpeta, "in")), entrega);
  for (const nombre of [...PASOS, ENTREGA]) writeFileSync(join(puesto.carpeta, "out", nombre), textos[nombre]);
}

/** Un run nuevo, en una carpeta temporal, con lo entendido del viaje inventado o el que se le dé. */
export function runNuevo(entendido: Entendido = ENTENDIDO): string {
  const run = mkdtempSync(join(tmpdir(), "el-dorado-viaje-"));
  writeFileSync(join(run, "entendido.json"), JSON.stringify(entendido));
  return run;
}

/** Lo que dice haber gastado un asiento de mentira. */
export const GASTO: Gasto = { turnos: 3, entrada: 1000, salida: 200, usd: 0.05 };
const runDe = (carpetaDelPuesto: string): string => resolve(carpetaDelPuesto, "..", "..");

export type DeMentira = {
  /** Lo que dice haber gastado cada asiento; `undefined` es no decir nada. */
  gasto?: unknown;
  /** Lo que le pasa a un asiento en vez de trabajar bien. */
  falla?: (asiento: string, puesto: string) => "rompe" | "rompe y lo dice" | "calla" | "cuelga" | null;
};

/** Un lanzador de mentira: cada asiento deja en su puesto lo que entregaría, y dice lo que gastó. */
export function lanzadorDeMentira(
  o: DeMentira = {},
): Lanzador & { ordenes: string[]; cortados: string[]; aLaVez: number } {
  let trabajando = 0;
  const lanzador = (async (orden, puesto, corte) => {
    lanzador.ordenes.push(orden);
    lanzador.aLaVez = Math.max(lanzador.aLaVez, ++trabajando);
    try {
      await new Promise((r) => setImmediate(r));
      const falla = o.falla?.(puesto.asiento, puesto.id) ?? null;
      if (falla === "rompe") throw new Error("la IA no contestó");
      // Un lanzador de verdad dice con su error lo que gastó hasta fallar.
      if (falla === "rompe y lo dice") throw Object.assign(new Error("la IA se cortó a medias"), { gasto: GASTO });
      if (falla === "cuelga")
        await new Promise<void>((r) =>
          corte?.addEventListener("abort", () => (lanzador.cortados.push(puesto.id), r())),
        );
      if (falla === null) trabaja(runDe(puesto.carpeta), puesto.id);
      return "gasto" in o ? (o.gasto as Gasto) : GASTO;
    } finally {
      trabajando--;
    }
  }) as Lanzador & { ordenes: string[]; cortados: string[]; aLaVez: number };
  lanzador.ordenes = [];
  lanzador.cortados = [];
  lanzador.aLaVez = 0;
  return lanzador;
}

/** Lo que cuenta una IA de mentira de cada llamada: para mirar qué se le mandó. */
export type Llamada = { asiento: string; archivos: string[]; fotos: number; contrato: string };

/**
 * Una IA de mentira para la llamada directa. Solo ve lo que se le manda, como la de verdad: saca de ahí qué asiento
 * es y su material, y contesta los seis pasos de un asiento aplicado, cada uno bajo su marca. No toca ningún disco.
 */
export function pensarDeMentira(
  o: { fin?: Respuesta["fin"]; estropea?: (texto: string, asiento: string) => string } = {},
): Pensar & {
  llamadas: Llamada[];
} {
  const pensar = (async (p) => {
    const asiento = /\| `seat` \| Always `"([a-z-]+)"` \|/.exec(p.contrato)?.[1] ?? "";
    const archivos = new Map<string, string>();
    for (const parte of p.partes) {
      if (!("texto" in parte)) continue;
      const suyo =
        /^\[\[file ([0-9a-f]+) in\/(\S+)\]\]( \(a photo, shown next\))?(?:\n([\s\S]*)\n\[\[end \1\]\])?$/.exec(
          parte.texto,
        );
      if (suyo !== null) archivos.set(suyo[2], suyo[4] ?? "");
    }
    const fotos = p.partes.filter((x) => "foto" in x).length;
    pensar.llamadas.push({ asiento, archivos: [...archivos.keys()], fotos, contrato: p.contrato });
    const entrega = entregaCon(asiento, (nombre) => JSON.parse(archivos.get(nombre) ?? "null"));
    // Lo que hay en lo alto de `in/`, como lo vería quien abre la carpeta.
    const arriba = [...new Set([...archivos.keys()].map((ruta) => ruta.split("/")[0]))];
    const pasos = seisPasos(arriba, entrega);
    const texto = [...PASOS, ENTREGA].map((nombre) => `=== ${nombre} ===\n${pasos[nombre]}`).join("\n\n");
    return { texto: o.estropea?.(texto, asiento) ?? texto, fin: o.fin ?? "end", entrada: 12_000, salida: 3_000 };
  }) as Pensar & { llamadas: Llamada[] };
  pensar.llamadas = [];
  return pensar;
}

/** Apunta en lo consultado del run las páginas que abrió un puesto: como lo haría la casa con un asiento de verdad. */
export function guardarPaginas(run: string, id: string, paginas: string[]): void {
  const puesto = puestosDe(run).find((p) => p.id === id);
  if (puesto === undefined) throw new Error(`no existe el puesto ${id}`);
  guardarConsultado(puesto, {
    busquedas: [],
    paginas: paginas.map((url) => ({ url, final: null, titulo: null, cuando: null })),
    fallidas: [],
  });
}
