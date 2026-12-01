// Los motores sueltos, vistos desde la web (17.1): cada uno con su ruta en la casa, su pantalla y si ya está hecho; lo
// que da la casa de una consulta, comprobado; y su dirección. Sin React y sin nada de Node: los ganchos para pedirla,
// seguirla y listar las tuyas están en `usarMotores.ts`. La pantalla común está en `piezas/MotorSuelto.tsx`; lo de cada
// motor, en su pieza (`piezas/LosRequisitos.tsx`).
//
// Para añadir un motor (la receta entera, en `agent/launcher/motor.ts`): su fila en `MOTORES_DE_LA_WEB`, su pieza con
// lo que pide y lo que sale, y sus textos en `motores` (`lib/textos.ts`), en inglés y en español.

import { MOTORES, type ClaveDeMotor } from "../../../agent/data/acciones.ts";
import { cartasQueValen, type Carta } from "../../../agent/scripts/carrusel.ts";
import { CLASES_DE_DESTINO } from "../../../agent/scripts/formas.ts";
import type { SitioElegido } from "../../../agent/scripts/empezar.ts";
import type { DeLosPapeles } from "../../../agent/output/viaje.ts";
import type { DelAlojamiento } from "../../../agent/output/alojamiento_suelto.ts";
import { actividadesQueValen, type DeLasActividades } from "./actividades.ts";

/** Un motor, como lo ve la web: su ruta en la casa, su pantalla y lo que deja, de su fila en `MOTORES`. */
export type MotorDeLaWeb = { clave: ClaveDeMotor; ruta: string; pantalla: string; deja: string; hecho: boolean };

/** Su ruta en la casa: la de la acción que pide una consulta (`POST /<ruta>`). */
const RUTA: Record<ClaveDeMotor, string> = {
  requirements: "requisitos",
  lodging: "alojamiento",
  activities: "actividades",
};

export const MOTORES_DE_LA_WEB: readonly MotorDeLaWeb[] = MOTORES.map((m) => ({
  clave: m.clave,
  ruta: RUTA[m.clave],
  pantalla: m.pantalla,
  deja: m.deja,
  hecho: m.estado === "built",
}));

export const motorDeLaWeb = (clave: string | null): MotorDeLaWeb | null =>
  MOTORES_DE_LA_WEB.find((m) => m.clave === clave) ?? null;

/** El sitio que elegiste en el mapa, como lo guarda la casa con tu consulta. */
export type LugarDeLaConsulta = {
  name: string;
  country: string | null;
  kind: (typeof CLASES_DE_DESTINO)[number];
  centre: { lat: number; lon: number };
  box: { west: number; south: number; east: number; north: number } | null;
};

/** Del sitio del buscador al de la casa, y al revés: con él se hace el viaje entero. */
export const lugarDe = (s: SitioElegido): LugarDeLaConsulta => ({
  name: s.nombre.slice(0, 120),
  country: s.pais,
  kind: s.clase,
  centre: { lat: s.centro.lat, lon: s.centro.lon },
  box: s.caja,
});
export const sitioDelLugar = (l: LugarDeLaConsulta): SitioElegido => ({
  nombre: l.name,
  pais: l.country,
  clase: l.kind,
  centro: l.centre,
  caja: l.box,
});

/** Por qué se paró una consulta, por su clave. */
export type PorQueSeParo = "no_button" | "ceiling" | "house" | "cut";

/**
 * Si la paró la casa, por qué: la lista cerrada de la casa (`CLAVES_DE_PARADA`, en `agent/launcher/motor.ts`), copiada
 * aquí porque la web no importa lo que lleva Node; la prueba de la web comprueba que son las mismas.
 */
export const PARADAS_EN_LA_WEB = [
  "currency_not_offered",
  "lodging_search_rejected",
  "source_down",
  "asked_missing",
  "no_place",
  "seat_failed",
  "pick_rejected",
  "days_rejected",
  "too_many_steps",
] as const;
export type ClaveDeParada = (typeof PARADAS_EN_LA_WEB)[number];

/** Por dónde va una consulta que trabaja: el asiento de ahora (null, entre pasos), y sus llamadas hechas y las más. */
export type PasoDeLaConsulta = { seat: string | null; calls_done: number; calls_at_most: number };

/** Una consulta, como la da la casa: lo común, y lo que deja su motor bajo su campo. */
export type Consulta = {
  engine: ClaveDeMotor;
  n: number;
  asked: Record<string, unknown>;
  place: LugarDeLaConsulta | null;
  when: string;
  state: "working" | "ready" | "stopped";
  why: PorQueSeParo | null;
  /** Si la paró la casa, su clave; null si no la dice. */
  stop_reason: ClaveDeParada | null;
  /** Mientras trabaja, por dónde va; null si no lo dice. */
  step: PasoDeLaConsulta | null;
  spent: { usd: number; known: boolean };
  trips: string[];
  /**
   * Mientras trabaja, las cartas para mirar (el PM, 27-nov): sitios de verdad del sitio, con su foto, su autor y una
   * curiosidad, como el carrusel de un viaje. Las da la casa si las tiene; si no, ninguna.
   */
  cards: Carta[];
  /** Lo del de los requisitos: su tabla, con la forma de la de un viaje. */
  papers?: DeLosPapeles | null;
  /** Lo del alojamiento (17.3): cada alojamiento con su ficha, como en un viaje, y lo que se quedó fuera. */
  lodgings?: DelAlojamiento | null;
  /** Lo del de las actividades (17.4): sus días, con la forma de los de un viaje. */
  activities?: DeLasActividades | null;
};

const objeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

function lugarQueVale(x: unknown): LugarDeLaConsulta | null {
  if (!objeto(x) || typeof x.name !== "string" || !objeto(x.centre)) return null;
  if (!(CLASES_DE_DESTINO as readonly unknown[]).includes(x.kind)) return null;
  const { lat, lon } = x.centre;
  if (typeof lat !== "number" || typeof lon !== "number") return null;
  const b = x.box;
  const box =
    objeto(b) && [b.west, b.south, b.east, b.north].every((v) => typeof v === "number")
      ? { west: b.west as number, south: b.south as number, east: b.east as number, north: b.north as number }
      : null;
  return {
    name: x.name.slice(0, 120),
    country: typeof x.country === "string" && /^[A-Z]{2}$/.test(x.country) ? x.country : null,
    kind: x.kind as LugarDeLaConsulta["kind"],
    centre: { lat, lon },
    box,
  };
}

const cuenta = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 10_000;

/** Por dónde va, con su forma: un asiento por su clave de la casa, y dos cuentas; si no, nada. */
function pasoQueVale(x: unknown): PasoDeLaConsulta | null {
  if (!objeto(x) || !cuenta(x.calls_done) || !cuenta(x.calls_at_most)) return null;
  const seat = typeof x.seat === "string" && /^[a-z][a-z-]{0,39}$/.test(x.seat) ? x.seat : null;
  return { seat, calls_done: x.calls_done, calls_at_most: Math.max(x.calls_at_most, x.calls_done) };
}

/** Una consulta que da la casa, comprobada; null si no tiene su forma. */
export function consultaQueVale(x: unknown): Consulta | null {
  if (!objeto(x) || motorDeLaWeb(typeof x.engine === "string" ? x.engine : null) === null) return null;
  if (typeof x.n !== "number" || !Number.isInteger(x.n) || x.n < 1) return null;
  if (!["working", "ready", "stopped"].includes(x.state as string) || typeof x.when !== "string") return null;
  const spent = objeto(x.spent) && typeof x.spent.usd === "number" ? x.spent : { usd: 0, known: true };
  return {
    engine: x.engine as ClaveDeMotor,
    n: x.n,
    asked: objeto(x.asked) ? x.asked : {},
    place: lugarQueVale(x.place),
    when: x.when,
    state: x.state as Consulta["state"],
    why: ["no_button", "ceiling", "house", "cut"].includes(x.why as string) ? (x.why as PorQueSeParo) : null,
    stop_reason: (PARADAS_EN_LA_WEB as readonly unknown[]).includes(x.stop_reason)
      ? (x.stop_reason as ClaveDeParada)
      : null,
    step: x.state === "working" ? pasoQueVale(x.step) : null,
    spent: { usd: spent.usd as number, known: spent.known !== false },
    trips: Array.isArray(x.trips) ? x.trips.filter((t): t is string => typeof t === "string" && ID.test(t)) : [],
    // Lo que llega se vuelve a mirar aquí, como en un viaje: solo cartas con su forma, con fotos y enlaces https.
    cards: x.state === "working" ? cartasQueValen({ cartas: x.cards }) : [],
    ...(objeto(x.papers) ? { papers: x.papers as unknown as DeLosPapeles } : {}),
    ...(objeto(x.lodgings) && Array.isArray(x.lodgings.lodgings) && objeto(x.lodgings.stay)
      ? { lodgings: x.lodgings as unknown as DelAlojamiento }
      : {}),
    ...(objeto(x.activities) ? { activities: actividadesQueValen(x.activities) } : {}),
  };
}

/** La dirección de la pantalla de una consulta: sobre el mapa, en la misma página, con tu idioma si lo das. */
export function dondeSeVeLaConsulta(motor: ClaveDeMotor, n: number | null, lang: string | null = null): string {
  const q = new URLSearchParams({ engine: motor });
  if (n !== null) q.set("check", String(n));
  if (lang !== null) q.set("lang", lang);
  return `/plan?${q.toString()}`;
}

/**
 * Lo que costó de media una llamada de cada asiento de un motor en tu cuenta (`usd` null si aún no se sabe), cuántas
 * le hace el motor normalmente (`calls`) y cuántas como mucho de verdad, con su otra llamada y sus vueltas
 * (`calls_at_most`).
 */
export type CosteDeUnMotor = {
  seat: string;
  usd: number | null;
  from: number;
  calls: number;
  calls_at_most?: number;
}[];

/**
 * Lo que costaría una consulta: cada asiento, por sus llamadas, con lo que costó una suya. Con `calls`, lo que suele
 * costar; con `calls_at_most`, lo más que puede costar. Si de uno que llama no se sabe, no se sabe (null). La misma
 * cuenta que la casa (`loQueCostaria`, en `agent/launcher/motor.ts`, con `seat` y `seat_at_most`).
 */
export function loQueCostariaUnaConsulta(
  coste: CosteDeUnMotor | undefined,
  cuales: "calls" | "calls_at_most" = "calls",
): number | null {
  if (coste === undefined || coste.length === 0) return null;
  let usd = 0;
  for (const c of coste) {
    const n = c[cuales];
    const veces = typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0;
    if (veces === 0) continue;
    if (typeof c.usd !== "number" || !Number.isFinite(c.usd)) return null;
    usd += c.usd * veces;
  }
  return usd;
}
