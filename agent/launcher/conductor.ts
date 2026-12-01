// El conductor en el run: cuándo se le llama, qué se le da, cómo se recoge lo que entrega y cómo hace la casa lo que
// elige. Se le llama cuando un run para porque un asiento entregó en rojo en todas sus vueltas, o porque no entregó
// ni con la segunda llamada de la casa (16.1). Desde el 16.7, en cada parada de un asiento, en cualquier paso, con
// dos topes en datos (`agent/data/conductor.ts`): dos vueltas de más por paso y cuatro llamadas por run. Cuando en un
// paso ya no le quedan vueltas, o al run llamadas, no se le llama, y la parada la dice el código por claves. Tampoco
// en un paso del que el viajero ya pidió otra vuelta: ese paso es suyo. Elige una de dos salidas, y la ejecuta el
// código:
//
// - «retry_with_hint»: una vuelta más del dueño, una sola, con su indicación dentro de lo devuelto. La entrega nueva
//   pasa las mismas puertas que cualquiera; si sale en rojo, el run vuelve a pararse y, si le queda, se le llama otra
//   vez a esa parada nueva.
// - «stop_and_tell»: el run sigue parado, y lo que dice (qué clase de parada es y qué puede hacer el viajero, por
//   claves; y una frase, si pasa la puerta de palabras) es lo que enseña la web.
//
// Lo que no puede nunca, y no tiene cómo: cambiar una entrega (no toca ningún puesto; el de la vuelta nueva lo monta
// la casa con el material del anterior), dar una puerta por buena (la vuelta nueva pasa las mismas), saltarse un paso
// (no hay salida para eso), lanzar más de una vuelta por llamada, pasar de sus topes (los cuenta la casa, no él) ni
// gastar por encima del techo (no se le lanza si no hay adelante o se llegó al techo, y su vuelta la lanza la casa
// con el mismo freno). Si falla o desobedece, el run se queda parado como estaba, con su acta.
//
// El cuaderno de arreglos (16.7): cuando una vuelta de más que pidió pasa todas sus puertas, `apuntarArreglos` guarda
// en el cuaderno de ese asiento el rojo que era y su indicación, si pasan la puerta del cuaderno. Lo llama la casa al
// acabar de llevar un run.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import {
  CONDUCTOR,
  LLAMADAS_AL_CONDUCTOR_POR_RUN,
  PASOS_QUE_SE_PUEDEN_SALTAR,
  SALIDAS_DEL_VIAJERO,
  VUELTAS_DEL_CONDUCTOR_POR_PASO,
  type SalidaDelViajero,
} from "../data/conductor.ts";
import { EN_EL_DEL_CONDUCTOR, ROJOS_POR_ARREGLO, type AlCuaderno } from "../data/cuaderno.ts";
import { PARADO } from "../data/pasos.ts";
import type { Rojo } from "../gates/puerta_busqueda.ts";
import { puertaConductor } from "../gates/puerta_conductor.ts";
import { pegasDeLaIndicacion, rojoLimpio, vocabulario, type Vocabularios } from "../gates/puerta_cuaderno.ts";
import {
  actaDe,
  ASIENTO_DEL_CONDUCTOR,
  baseDe,
  causaDe,
  conductorDeLaParada,
  conductoresDe,
  reintentosDe,
  veredictoDe,
  vueltaDe,
  vueltasDelConductorEn,
  type DelConductor,
  type ParadaDelActa,
} from "./acta.ts";
import { ordenDeApertura, recogerAsiento } from "./asiento.ts";
import { loQueNoPuedeSalir } from "./consultado.ts";
import { apuntarArreglo, contarNoGuardada, cuadernoParaElAsiento, mesaDe } from "./cuaderno.ts";
import { conSuLinea } from "./investigar.ts";
import { guardarJson, viajeDelRun } from "./mesa.ts";
import { montarPuesto, puestosDe, type Pieza, type Puesto } from "./puesto.ts";
import { trabajosDe } from "./trabajos.ts";
import { contar } from "./vivo.ts";

/** El puesto de cada llamada al conductor en un run: `conductor-1`, `conductor-2`... */
export const puestoDelConductor = (n: number): string => `conductor-${n}`;
/** El de la primera llamada, como se llamaba cuando era una por run. */
export const PUESTO_DEL_CONDUCTOR = puestoDelConductor(1);
const CONTRATOS = resolve(import.meta.dirname, "..", "contracts");

const entregado = (p: Puesto): boolean => existsSync(join(p.carpeta, "out", "delivery.json"));
const puestoDe = (run: string, id: string): Puesto | undefined => puestosDe(run).find((p) => p.id === id);

/** Guarda una llamada del conductor en su sitio de la lista, de una vez. */
function guardar(run: string, c: DelConductor): void {
  const todas = conductoresDe(run).filter((x) => x.n !== c.n);
  guardarJson(
    join(run, CONDUCTOR),
    [...todas, c].sort((a, b) => a.n - b.n),
  );
  contar(run);
}

/** Las vueltas de más que le quedan al conductor en el paso de una parada. */
const vueltasQueQuedan = (run: string, causa: ParadaDelActa): number =>
  Math.max(0, VUELTAS_DEL_CONDUCTOR_POR_PASO - vueltasDelConductorEn(run, causa.en));

/**
 * La parada a la que le toca el conductor, si le toca: un run parado por un asiento (en rojo en su última vuelta, o
 * sin entregar), aún sin viaje. Si ya se le llamó a esta parada, es la suya, para acabar lo que empezó o hacer lo que
 * eligió. Si no, se le llama solo con vueltas de más en ese paso y llamadas en el run, y si el viajero no ha pedido
 * ya otra vuelta de ese paso.
 */
export function paradaParaElConductor(run: string): ParadaDelActa | null {
  if (existsSync(join(run, "viaje.json"))) return null;
  const causa = causaDe(run);
  if (causa === null || causa.puesto === null || causa.asiento === null) return null;
  if (causa.clase !== "seat_kept_failing" && causa.clase !== "seat_did_not_finish") return null;
  if (causa.asiento === ASIENTO_DEL_CONDUCTOR) return null;
  if (conductorDeLaParada(run, causa.puesto) !== null) return causa;
  // Un paso del que el viajero pidió otra vuelta es suyo: lo que sigue en él lo dice el código.
  if (reintentosDe(run).some((r) => r.en === causa.en)) return null;
  const llamadas = conductoresDe(run);
  if (llamadas.length >= LLAMADAS_AL_CONDUCTOR_POR_RUN) return null;
  if (vueltasQueQuedan(run, causa) === 0) return null;
  // Si la casa se cortó tras montar su puesto y antes de apuntarlo, el puesto ya dice que se le llamó.
  if (puestoDe(run, puestoDelConductor(llamadas.length + 1)) !== undefined) return null;
  return causa;
}

/** Lo que puede hacer el viajero con esta parada: seguir sin esa parte, solo si ese paso se puede saltar. */
function salidasDe(causa: ParadaDelActa): SalidaDelViajero[] {
  return SALIDAS_DEL_VIAJERO.filter(
    (s) => s !== "continue_without" || (causa.en !== null && PASOS_QUE_SE_PUEDEN_SALTAR.includes(causa.en)),
  );
}

/** El idioma del viajero, y nada más de él: es en el que se le escribe la frase. */
function idiomaDe(run: string): string {
  try {
    const e = JSON.parse(readFileSync(join(run, "entendido.json"), "utf8")) as { language?: unknown };
    return typeof e.language === "string" && /^[a-z]{2}$/.test(e.language) ? e.language : "en";
  } catch {
    return "en";
  }
}

/** Cada vuelta del trabajo que paró el run, con sus rojos y la línea que señala cada uno. */
function vueltasDe(run: string, causa: ParadaDelActa): unknown[] {
  const base = baseDe(causa.puesto as string);
  const trabajos = trabajosDe(run);
  return puestosDe(run)
    .filter((p) => baseDe(p.id) === base && p.asiento === causa.asiento)
    .sort((a, b) => vueltaDe(a.id) - vueltaDe(b.id))
    .map((p) => {
      const t = trabajos.find((x) => x.puesto === p.id);
      const v = veredictoDe(run, p.id);
      const rojos: Rojo[] =
        v !== null ? v.rojos : t?.fallo ? [{ donde: "delivery", que: `no entregó: ${t.fallo}` }] : [];
      return {
        pass: vueltaDe(p.id),
        state: t?.estado ?? "by_hand",
        checks: v === null ? "none" : v.verde ? "green" : "red",
        reds: conSuLinea(p, rojos),
      };
    });
}

/** Todo lo que hay dentro de una carpeta, con su ruta desde ella. */
function archivos(carpeta: string): string[] {
  if (!existsSync(carpeta)) return [];
  return readdirSync(carpeta).flatMap((nombre) => {
    const ruta = join(carpeta, nombre);
    return statSync(ruta).isDirectory() ? archivos(ruta) : [ruta];
  });
}

function piezasDelConductor(run: string, causa: ParadaDelActa): Pieza[] {
  const json = (d: unknown): string => JSON.stringify(d, null, 2);
  const contrato = join(CONTRATOS, causa.asiento as string);
  const mesa = mesaDe(run);
  // El cuaderno del asiento que paró, si tiene: lo que ya funcionó otras veces con rojos como estos.
  const cuaderno = mesa === null ? null : cuadernoParaElAsiento(mesa, causa.asiento as string, { conInternet: false });
  return [
    {
      ruta: "stop.json",
      contenido: json({
        step: causa.en,
        house_kind: causa.clase,
        seat: causa.asiento,
        can_retry: vueltasQueQuedan(run, causa) > 0,
        passes_left_in_step: vueltasQueQuedan(run, causa),
        allowed_options: salidasDe(causa),
        language: idiomaDe(run),
      }),
    },
    { ruta: "record.json", contenido: json(actaDe(run)) },
    { ruta: "rounds.json", contenido: json(vueltasDe(run, causa)) },
    ...archivos(contrato).map((a) => ({ ruta: `seat-contract/${relative(contrato, a)}`, copiaDe: a })),
    ...(cuaderno === null ? [] : [{ ruta: EN_EL_DEL_CONDUCTOR, contenido: cuaderno }]),
  ];
}

/**
 * La vuelta de más del dueño: su puesto siguiente, montado por la casa con el mismo material del anterior y, en lo
 * devuelto, lo que estaba mal, la entrega que se devuelve (si la hubo) y la indicación del conductor. No toca el
 * puesto anterior: lo que entregó sigue como estaba.
 */
function montarLaVueltaDeMas(run: string, c: DelConductor): void {
  const extra = c.vuelta_extra as string;
  if (puestoDe(run, extra) !== undefined) return;
  const antes = puestoDe(run, c.para.puesto);
  if (antes === undefined) throw new Error(`falta el puesto ${c.para.puesto}`);
  const material = join(antes.carpeta, "in");
  const piezas: Pieza[] = archivos(material)
    .map((a) => ({ ruta: relative(material, a), copiaDe: a }))
    .filter((p) => p.ruta !== "returned.json");
  const v = veredictoDe(run, antes.id);
  const fallo = trabajosDe(run).find((t) => t.puesto === antes.id)?.fallo ?? "acabó sin dejar su entrega";
  const rojos: Rojo[] = v !== null ? v.rojos : [{ donde: "delivery", que: `no entregó: ${fallo}` }];
  let entrega: unknown = null;
  if (entregado(antes))
    try {
      entrega = JSON.parse(readFileSync(join(antes.carpeta, "out", "delivery.json"), "utf8"));
    } catch {
      entrega = null;
    }
  const devuelto = { what_was_wrong: conSuLinea(antes, rojos), delivery: entrega, from_the_conductor: c.hint };
  piezas.push({ ruta: "returned.json", contenido: JSON.stringify(devuelto, null, 2) });
  const puesto = montarPuesto(run, extra, antes.asiento, piezas);
  mkdirSync(join(run, "ordenes"), { recursive: true });
  writeFileSync(join(run, "ordenes", `${puesto.id}.txt`), ordenDeApertura());
}

/**
 * Hace lo que eligió el conductor, si eligió la vuelta de más: monta su puesto y quita la parada. Se puede llamar las
 * veces que haga falta: la parada solo se quita mientras esa vuelta no ha empezado. Si ya trabajó, lo que diga el run
 * es lo suyo. Devuelve verdadero si el run vuelve a andar.
 */
function aplicar(run: string, c: DelConductor): boolean {
  if (c.estado !== "retry" || c.vuelta_extra === null) return false;
  montarLaVueltaDeMas(run, c);
  const extra = puestoDe(run, c.vuelta_extra);
  const empezada =
    trabajosDe(run).some((t) => t.puesto === c.vuelta_extra) || (extra !== undefined && entregado(extra));
  if (empezada || !existsSync(join(run, PARADO))) return false;
  rmSync(join(run, PARADO));
  contar(run);
  return true;
}

export type AlConducir = {
  /** Lanza un puesto y apunta su trabajo, como cualquier asiento de la casa. */
  lanzar: (puesto: string) => Promise<void>;
  /** Si se puede gastar ahora: con el adelante del viajero y por debajo de su techo. */
  puedeGastar: () => boolean;
};

/**
 * Lleva al conductor en un run parado, si le toca: lo monta, lo lanza, recoge lo que entrega, pasa su puerta y hace
 * lo que eligió. Devuelve verdadero si el run vuelve a andar (una vuelta más del dueño); falso si sigue parado.
 */
export async function conducir(run: string, o: AlConducir): Promise<boolean> {
  const causa = paradaParaElConductor(run);
  if (causa === null) return false;
  let c = conductorDeLaParada(run, causa.puesto);
  if (c !== null && c.estado !== "working") return aplicar(run, c);
  if (c === null) {
    // Sin adelante o en el techo no se le llama: el run se queda parado como estaba.
    if (!o.puedeGastar()) return false;
    const n = conductoresDe(run).length + 1;
    c = {
      n,
      puesto: puestoDelConductor(n),
      para: {
        puesto: causa.puesto as string,
        asiento: causa.asiento as string,
        vuelta: causa.vuelta ?? 1,
        clase: causa.clase,
        en: causa.en,
      },
      estado: "working",
      rojos: [],
      decision: null,
      kind: null,
      options: [],
      message: null,
      hint: "",
      vuelta_extra: null,
    };
    guardar(run, c);
  }
  const acabar = (estado: DelConductor["estado"], rojos: Rojo[], mas: Partial<DelConductor> = {}): DelConductor => {
    const hecho: DelConductor = { ...(c as DelConductor), estado, rojos, ...mas };
    guardar(run, hecho);
    return hecho;
  };

  const puesto =
    puestoDe(run, c.puesto) ?? montarPuesto(run, c.puesto, ASIENTO_DEL_CONDUCTOR, piezasDelConductor(run, causa));
  if (!entregado(puesto)) {
    const trabajo = trabajosDe(run).find((t) => t.puesto === puesto.id);
    if (trabajo === undefined) {
      if (!o.puedeGastar()) {
        acabar("failed", [{ donde: "spend", que: "no se lanzó: sin el adelante del viajero o en su techo" }]);
        return false;
      }
      await o.lanzar(puesto.id);
    }
    if (!entregado(puesto)) {
      const fallo = trabajosDe(run).find((t) => t.puesto === puesto.id)?.fallo ?? "acabó sin dejar su entrega";
      acabar("failed", [{ donde: puesto.id, que: fallo }]);
      return false;
    }
  }

  // Su entrega pasa la puerta de todos y la suya. En rojo no se hace nada: el run sigue parado como estaba.
  const metodo = recogerAsiento(puesto);
  const suya =
    metodo.entrega === null
      ? null
      : puertaConductor(metodo.entrega, {
          puedeOtraVuelta: vueltasQueQuedan(run, causa) > 0,
          salidas: salidasDe(causa),
        });
  const rojos = [...metodo.rojos, ...(suya?.rojos ?? [])];
  guardarJson(join(run, `${puesto.id}.puertas.json`), { verde: rojos.length === 0 && suya !== null, rojos });
  if (suya === null || suya.salida === null || rojos.length > 0) {
    acabar("red", rojos.length > 0 ? rojos : [{ donde: "delivery", que: "no hay entrega que mirar" }]);
    return false;
  }
  const s = suya.salida;
  const comun = { decision: s.decision, kind: s.kind, options: s.options };
  if (s.decision === "stop_and_tell") {
    const message = s.message === "" ? null : { text: s.message, lang: idiomaDe(run) };
    acabar("told", [], { ...comun, message });
    return false;
  }
  const extra = `${baseDe(causa.puesto as string)}-v${(causa.vuelta ?? 1) + 1}`;
  return aplicar(run, acabar("retry", [], { ...comun, hint: s.hint, vuelta_extra: extra }));
}

/** Las palabras de la casa: las de los contratos y las de las puertas. Se leen una vez. */
let deLaCasa: Set<string> | null = null;
function palabrasDeLaCasa(): Set<string> {
  if (deLaCasa !== null) return deLaCasa;
  const puertas = resolve(import.meta.dirname, "..", "gates");
  const textos = [...archivos(CONTRATOS), ...archivos(puertas)]
    .filter((a) => /\.(md|ts)$/.test(a))
    .map((a) => readFileSync(a, "utf8"));
  deLaCasa = vocabulario(textos);
  return deLaCasa;
}

/** Lo que se sabe leer como texto de un puesto: lo demás (las fotos) no lleva palabras. */
const DE_TEXTO = /\.(json|jsonl|md|txt|csv)$/i;

/**
 * Las palabras del viaje que se vieron en una parada: todo lo que hay en los puestos de ese trabajo (su material y
 * lo que escribió en cada vuelta), en el del conductor que la miró, y lo que la casa entendió del viajero.
 */
function palabrasDelViaje(run: string, c: DelConductor): Set<string> {
  const base = baseDe(c.para.puesto);
  const carpetas = puestosDe(run)
    .filter((p) => baseDe(p.id) === base || p.id === c.puesto)
    .map((p) => p.carpeta);
  const textos = [
    ...carpetas.flatMap((carpeta) => [...archivos(join(carpeta, "in")), ...archivos(join(carpeta, "out"))]),
    join(run, "entendido.json"),
  ]
    .filter((a) => DE_TEXTO.test(a) && existsSync(a))
    .map((a) => readFileSync(a, "utf8"));
  return vocabulario(textos);
}

/** Lo que pasa con el arreglo de una llamada, si ya se sabe: si no se ha juzgado su vuelta, todavía nada. */
function alCuadernoDe(run: string, c: DelConductor, ahora: Date): AlCuaderno | null {
  const extra = c.vuelta_extra as string;
  const v = veredictoDe(run, extra);
  if (v === null) {
    // Sin veredicto: o no ha trabajado aún, o trabajó y no entregó.
    const t = trabajosDe(run).find((x) => x.puesto === extra);
    return t !== undefined && t.estado !== "working" ? "not_fixed" : null;
  }
  if (!v.verde) return "not_fixed";
  if (c.para.clase !== "seat_kept_failing") return "not_from_a_gate";
  const mesa = mesaDe(run);
  if (mesa === null) return "no_table";
  const vocabularios: Vocabularios = { casa: palabrasDeLaCasa(), viaje: palabrasDelViaje(run, c) };
  if (pegasDeLaIndicacion(c.hint, vocabularios).length > 0 || loQueNoPuedeSalir([c.hint]) !== null) {
    contarNoGuardada(mesa, c.para.asiento, "hint_refused");
    return "hint_refused";
  }
  const limpios: Rojo[] = [];
  for (const rojo of veredictoDe(run, c.para.puesto)?.rojos ?? []) {
    const limpio = rojoLimpio(rojo, vocabularios);
    if (limpio !== null && !limpios.some((x) => x.donde === limpio.donde && x.que === limpio.que)) limpios.push(limpio);
  }
  if (limpios.length === 0) {
    contarNoGuardada(mesa, c.para.asiento, "red_refused");
    return "red_refused";
  }
  const delViaje = viajeDelRun(run);
  const origen = { viaje: delViaje?.viaje.ficha.id ?? "unknown", run: delViaje?.n ?? 0, puesto: extra };
  for (const rojo of limpios.slice(0, ROJOS_POR_ARREGLO))
    apuntarArreglo(mesa, c.para.asiento, rojo, c.hint.trim(), origen, ahora);
  return "saved";
}

/**
 * Lleva al cuaderno de arreglos lo que arregló el conductor en este run (16.7): cada vuelta de más que pidió y ya se
 * juzgó, una vez. Solo se guarda la que pasó todas sus puertas, de una parada de rojos de una puerta, y con lo que
 * pasa la puerta del cuaderno. Lo que pasó con cada una queda en su llamada, en `al_cuaderno`. Se puede llamar las
 * veces que haga falta.
 */
export function apuntarArreglos(run: string, ahora: Date = new Date()): void {
  for (const c of conductoresDe(run)) {
    if (c.estado !== "retry" || c.vuelta_extra === null || c.al_cuaderno !== undefined) continue;
    const al = alCuadernoDe(run, c, ahora);
    if (al !== null) guardar(run, { ...c, al_cuaderno: al });
  }
}
