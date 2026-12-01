// La forma común de un motor suelto (17.1): lo que comparten el de los requisitos, el del alojamiento y el de las
// actividades cuando se usan sin un viaje entero, para no hacerlo tres veces. Lo que hace cada motor está en su
// archivo (`requisitos.ts`, `alojamiento_suelto.ts` y `actividades.ts`); lo que comparten, aquí; y su fila, con lo
// mínimo que pide, su carpeta, su pantalla y su tope, en `MOTORES` (`agent/data/acciones.ts`).
//
// Lo común:
//
// - **Dónde vive una consulta.** En la mesa, aparte de los viajes y por su dueño, una carpeta por consulta, con la
//   forma de un run (sus puestos, sus sellos, sus trabajos con lo gastado):
//
//     consultas/<dueño>/<carpeta del motor>/<n>/
//       pedida.json   lo pedido, ya mirado por el motor, el sitio que eligió en el mapa (si lo dio) y cuándo
//       adelante.json el botón del viajero, con su techo
//       sellos/, puestos/, ordenes/, trabajos.json   lo que lanza el motor, como en un run
//       <lo que deja>  el resultado, con la forma de su parte de un viaje entero (el de los papeles, `papeles.json`)
//       parada.json   si se paró sin resultado, con su porqué por clave (`PorQueSeParo`)
//       viajes.json   los viajes a los que pasó
//
//   Se lista para su dueño (`consultasDeLaCuenta`), y solo su dueño la ve: la carpeta sale de su cuenta.
// - **Su estado.** `working` (por dónde va: el puesto que espera), `ready` (con su resultado) o `stopped`, con su
//   porqué por clave: `no_button`, `ceiling`, `house` o `cut` (la casa se cortó mientras trabajaba).
// - **Lo que gasta y su tope.** Lo que gastó cada trabajo, como en un run, cuenta en el gasto de la cuenta
//   (`gastoDeLasConsultas`, que usa `gasto.ts`); cuántas consultas de cada motor por cuenta en unas horas, en su fila
//   (`tope`). Lo que costaría, antes de pulsar, en dos números: lo que suele costar, cada asiento por las llamadas
//   normales que le hace el motor (`llamadas`), y lo más que puede costar, con la otra llamada y las vueltas de su
//   puerta (`llamadasComoMucho`); las dos, con lo que costó de media una llamada suya en esa cuenta, en sus viajes y en
//   sus consultas sueltas (`gastoPorLlamada`, en `gasto.ts`). Lo suma `loQueCostaria`, y la web igual
//   (`loQueCostariaUnaConsulta`).
// - **Las fuentes.** Lo que un motor hace con ellas (buscar, traer sitios, datos abiertos, fotos), que no gasta IA pero
//   espera a fuera, lo declara él (`conLasFuentes`): su paso desde el disco se queda trabajando sin puesto cuando le
//   falta algo de fuera, y lo común lo trae y sigue, antes de lanzar a nadie y entre un paso y otro. Si no contesta, se
//   para sin guardar lo que dijo. Es la única manera: ni la puerta ni nadie lleva una consulta de otro modo.
// - **Lo que va a la vez.** Un paso puede dar varios puestos que van a la vez (`aLaVez`), como las tandas de las
//   entradas en un viaje; lo común los lanza juntos, y el tope de asientos de la casa lo guarda cada lanzamiento. Con
//   techo, como en un run: lo que dicen que llevan los que trabajan cuenta, al llegar a él se les corta, y la consulta
//   se para por el techo; lo que no llegó a arrancar no cuenta como lanzado.
// - **Su botón.** Pedir una consulta gasta, así que es una acción de la casa con `cambia` y `gasta: "always"`: por la
//   web, su ruta es el botón; pedida por el conductor, espera el botón del viajero, con lo pedido campo a campo
//   (`agent/launcher/acciones.ts`). Nada se lanza sin `adelante.json`, ni por encima de su techo (`llevarConsulta`).
// - **Cómo pasa a un viaje.** Cuando empieza un viaje del mismo dueño que pide lo mismo, la casa lleva al run lo que
//   ya hizo la consulta antes de lanzar nada (`llevarLasConsultasAlRun`), y la investigación no vuelve a pagarlo. Lo
//   decide el motor (`pideLoMismo` y `alViaje`): qué es pedir lo mismo, qué pasa y si sigue valiendo (los días de
//   `tope.diasQueVale`); el sitio, las fechas y el grupo se comparan siempre igual (`mismoSitio`, `mismasFechas` y
//   `mismoGrupo`). Desde la pantalla de una consulta, «Hacer el viaje entero con esto» abre un viaje con lo pedido, y
//   al empezarlo pasa así; lo que pasa de verdad lo dice cada motor con su frase (`hacerEnteroTexto`, en la web).
//
// La receta, para añadir un motor:
//
// 1. Sus datos: su fila en `MOTORES` (de `to_build` a `built`, con su carpeta, su pantalla, lo que deja y su tope) y
//    sus dos acciones en `ACCIONES` (la que pide, que gasta, con `motor`, `cambia: true`, `necesita: "account"`, el
//    campo `place` y el techo; y la que mira su estado, que solo lee), con su `ruta` (`POST /<ruta>` y
//    `GET /<ruta>/<n>`). Su pantalla, en `PANTALLAS_DEL_CHAT` (`agent/data/chat.ts`).
// 2. Lo que lanza: su archivo en `agent/launcher/`, que exporta un `MotorSuelto` (abajo): cómo mira lo pedido, un paso
//    desde el disco (qué puesto monta, o cuáles a la vez, y cómo recoge su entrega por sus puertas), lo que enseña,
//    cuántas llamadas hace a cada asiento y lo que costaría, lo que hace con las fuentes si las usa, y, si puede,
//    cuándo pide lo mismo que un viaje y cómo pasa a él. Lo que lanza son los mismos asientos y puertas que en el viaje
//    entero.
// 3. Su línea en `MOTORES_SUELTOS` (`agent/launcher/motores.ts`). La puerta (`puerta_a_la_web.ts`) ya le da sus dos
//    rutas, su impacto, su tope, una consulta a la vez por cuenta, las fuentes de la casa y el paso al viaje que
//    empieza: solo hay que añadir sus dos claves a `hacer` e `impacto`, que llaman a lo común.
// 4. Sus rutas, abiertas en el servidor (`agent/arranque/Caddyfile`) y en la web (`ADMITIDO`, `web/src/lib/casa.ts`).
// 5. Su pantalla en la web: su fila en `web/src/lib/motores.ts` y su pieza, que pone lo suyo (lo que pide y lo que
//    sale) dentro de la forma común (`web/src/piezas/MotorSuelto.tsx`); sus textos, en inglés y en español, con su
//    frase de lo que pasa a un viaje entero.
// 6. Sus pruebas, con el caso inventado y asientos de mentira (`tests/code/motores.test.ts` tiene la forma).
//
// Lo que no se toca para añadir uno: este archivo, el camino de las acciones, el gasto de la cuenta, el cierre de lo
// cortado al arrancar y la forma común de la pantalla.
//
// Este archivo no llama a ninguna IA: lanza a los asientos con el lanzador que se le pase.

import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { CLASES_DE_DESTINO } from "../scripts/formas.ts";
import type { Entendido } from "../scripts/formas.ts";
import { motorDe, type ClaveDeMotor, type Motor } from "../data/acciones.ts";
import { LLAMADAS_DE_MAS, TOPE_DE_UN_ASIENTO, topeDe } from "../data/pasos.ts";
import { TROZOS_DE_UNA_CAJA } from "../data/sitios.ts";
import { esNombre } from "../gates/puerta_entendido.ts";
import type { Rojo } from "../gates/puerta_busqueda.ts";
import { SIN_EMPEZAR, type Lanzador, type Tope } from "./asiento.ts";
import { enLineaRecta } from "../tools/distancias.ts";
import { trozosDeUnaCaja } from "../tools/sitios.ts";
import { adelanteDe, darElAdelante } from "./casa.ts";
import type { Fuentes } from "./investigar.ts";
import { lanzarConOtraLlamada } from "./llamadas.ts";
import { guardarJson } from "./mesa.ts";
import { puestosDe } from "./puesto.ts";
import { gastoDe, gastoParaElTecho, quitarTrabajo, trabajosDe, type EnMarcha } from "./trabajos.ts";

/** Por qué no vale lo pedido, o por qué no se puede ahora, por su clave. */
export class FalloDelMotor extends Error {}

/**
 * El sitio que el viajero eligió en el mapa: para enseñarlo, para hacer con él el viaje entero y, en las actividades,
 * para lo que leen sus asientos (su nombre va en lo entendido y en la zona). Su nombre se mira como el de un viaje.
 */
export type Lugar = {
  name: string;
  country: string | null;
  kind: (typeof CLASES_DE_DESTINO)[number];
  centre: { lat: number; lon: number };
  box: { west: number; south: number; east: number; north: number } | null;
};

export type ConsultaPedida<P = unknown> = {
  n: number;
  pedido: P;
  cuando: string;
  /** El motor; una consulta de antes del 17.1 no lo dice, y es de los requisitos. */
  motor?: ClaveDeMotor;
  lugar?: Lugar | null;
};

/** Por qué se paró una consulta sin su resultado. */
export type PorQueSeParo = "no_button" | "ceiling" | "house" | "cut";

/**
 * Por qué la paró la casa (`house`), por una clave de esta lista cerrada: la frase la pone la web. Nunca el texto de un
 * rojo ni de una fuente, que se quedan en la carpeta. La fuente no da precios en la moneda pedida
 * (`currency_not_offered`); la búsqueda de alojamiento no pasó su puerta 4 por otra cosa (`lodging_search_rejected`);
 * una fuente no contesta o falta algo de fuera que no se puede traer (`source_down`); falta lo pedido
 * (`asked_missing`); una consulta de actividades sin sitio (`no_place`); un asiento no entregó (`seat_failed`); lo que
 * eligió no pasó su puerta tras sus vueltas (`pick_rejected`); los días repartidos no pasaron la suya
 * (`days_rejected`); y no salió en las vueltas de la casa (`too_many_steps`).
 */
export const CLAVES_DE_PARADA = [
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
export type ClaveDeParada = (typeof CLAVES_DE_PARADA)[number];

/**
 * Un paso de una consulta: trabajando (el puesto que espera, y los que pueden ir a la vez con él), con su resultado, o
 * parada con su porqué. Trabajando sin puesto es que le falta algo de fuera: lo trae su motor (`conLasFuentes`).
 */
export type Paso =
  | { estado: "working"; espera: string | null; aLaVez?: string[] }
  | { estado: "ready" }
  | { estado: "stopped"; rojos: Rojo[]; por?: PorQueSeParo };

/** Lo que tiene que escribir cada motor suelto: lo suyo. Lo común está en este archivo. */
export type MotorSuelto<P = unknown> = {
  /** Su fila en `MOTORES`. */
  datos: Motor;
  /** Lo pedido, mirado campo a campo (sin el techo ni el sitio, que mira lo común): lanza `FalloDelMotor`. */
  comprobar: (crudo: Record<string, unknown>, hoy: string) => P;
  /**
   * Un paso desde lo que hay en el disco: monta el puesto que toca, recoge una entrega por sus puertas y guarda su
   * resultado. No lanza nada: eso lo hace lo común, con el botón y el techo.
   */
  sigue: (carpeta: string, pedida: ConsultaPedida<P>, hoy: Date) => Paso;
  /** Lo que se enseña de su resultado, con la forma de su parte de un viaje entero; null si aún no está. */
  resultado: (carpeta: string) => unknown | null;
  /**
   * Cuántas llamadas como mucho hace a cada asiento suyo, para lo pedido; sin lo pedido, las más que puede hacer. Con
   * esto, y lo que costó de media una llamada de cada asiento en esa cuenta, sale lo que costaría (`loQueCostaria`).
   */
  llamadas: (pedido: P | null) => Record<string, number>;
  /**
   * Cuántas llamadas puede hacer a cada asiento suyo, como mucho de verdad: las de `llamadas`, cada una con su otra
   * llamada si no entrega por algo que se pasa solo (`LLAMADAS_DE_MAS`) y, al que su puerta devuelve, con sus vueltas.
   * Con esto sale lo más que puede costar (`comoMuchoDe` las arma igual en los tres).
   */
  llamadasComoMucho: (pedido: P | null) => Record<string, number>;
  /**
   * Lo que costaría, sin gastar: lo que dice su motor de lo pedido, con lo que costó de media una llamada de cada
   * asiento en esa cuenta. Su `seat` es lo que suele costar (las llamadas de `llamadas`, `loQueCostaria`), y su
   * `seat_at_most`, lo más que puede costar (las de `llamadasComoMucho`).
   */
  impacto: (pedido: P, deUnaLlamada: (asiento: string) => DeUnaLlamada) => Record<string, unknown>;
  /** Cuántos pasos como mucho, para que una consulta nunca dé vueltas sin fin. */
  pasos: number;
  /**
   * Lo que hace con las fuentes de la casa (buscar, traer sitios, datos abiertos, fotos), que es código y no gasta IA
   * pero espera a fuera. Lo llama lo común (`llevarConsulta`) cada vez que un paso se queda trabajando sin un puesto
   * que esperar: antes de lanzar a nadie y entre un paso y otro. Sigue desde el disco, y lo que no contesta lo guarda
   * como tal o para la consulta. `veces`, cuántas veces como mucho en una consulta. Sin esto, no usa las fuentes.
   */
  conLasFuentes?: { traer: (carpeta: string, fuentes: Fuentes) => Promise<void>; veces: number };
  /**
   * Si lo pedido en una consulta vale para un viaje que empieza: lo decide cada motor con lo suyo, pero el sitio, las
   * fechas y el grupo se comparan siempre igual (`mismoSitio`, `mismasFechas` y `mismoGrupo`).
   */
  pideLoMismo?: (pedida: ConsultaPedida<P>, viaje: Entendido) => boolean;
  /**
   * Si lo que hizo una consulta vale para un viaje que empieza (pide lo mismo y es reciente), lo lleva a su run, donde
   * la investigación lo encuentra hecho y no lo vuelve a pagar. Devuelve si lo llevó. Sin esto, no pasa.
   */
  alViaje?: (carpeta: string, pedida: ConsultaPedida<P>, run: string, viaje: Entendido, hoy: Date) => boolean;
  /**
   * Lo que se enseña mientras trabaja, para que haya algo que mirar (el PM, 27-nov): las cartas del carrusel, con la
   * forma de las de un viaje (`cartasQueValen`). Lo común lo da como `cards` solo trabajando. Sin esto, ninguna.
   */
  mientras?: (carpeta: string) => unknown;
};

const DUENO = /^[A-Za-z0-9_-]{1,128}$/;
const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const numero = (v: unknown, de: number, a: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= de && v <= a;

export function leer<T>(carpeta: string, nombre: string): T | null {
  try {
    return JSON.parse(readFileSync(join(carpeta, nombre), "utf8")) as T;
  } catch {
    return null;
  }
}

/** La carpeta de las consultas de un motor de un dueño. Un dueño que no cabe en una ruta del disco no tiene. */
export function carpetaDeLasConsultas(mesa: string, dueno: string, motor: Motor): string {
  if (!DUENO.test(dueno) || !/^[a-z]+$/.test(motor.carpeta)) throw new FalloDelMotor("not_found");
  return join(resolve(mesa), "consultas", dueno, motor.carpeta);
}

export function carpetaDeUnaConsulta(mesa: string, dueno: string, motor: Motor, n: number): string {
  if (!Number.isInteger(n) || n < 1) throw new FalloDelMotor("not_found");
  return join(carpetaDeLasConsultas(mesa, dueno, motor), String(n));
}

/** Las consultas de un motor de un dueño, de la primera a la última. */
export function numerosDe(mesa: string, dueno: string, motor: Motor): number[] {
  const carpeta = carpetaDeLasConsultas(mesa, dueno, motor);
  if (!existsSync(carpeta)) return [];
  return readdirSync(carpeta)
    .filter((x) => /^[1-9]\d*$/.test(x) && existsSync(join(carpeta, x, "pedida.json")))
    .map(Number)
    .sort((a, b) => a - b);
}

/**
 * El sitio que eligió en el mapa, mirado: un nombre corto, su país en dos letras (o ninguno), su clase, su centro y,
 * si la da, su caja. Si no lo da, null; si lo da mal, `bad_place`; con una caja más grande que lo que se deja pedir,
 * `too_wide`.
 */
export function lugarQueVale(crudo: unknown): Lugar | null {
  if (crudo === undefined || crudo === null) return null;
  if (!objeto(crudo)) throw new FalloDelMotor("bad_place");
  const { name, country = null, kind, centre, box = null } = crudo;
  const conocidos = new Set(["name", "country", "kind", "centre", "box"]);
  if (Object.keys(crudo).some((k) => !conocidos.has(k))) throw new FalloDelMotor("bad_place");
  const nombre = typeof name === "string" ? name.trim() : "";
  if (!esNombre(nombre) || /[\u007f-\u009f\u200b-\u200f\u202a-\u202e]/u.test(nombre))
    throw new FalloDelMotor("bad_place");
  if (country !== null && !(typeof country === "string" && /^[A-Za-z]{2}$/.test(country)))
    throw new FalloDelMotor("bad_place");
  if (!(CLASES_DE_DESTINO as readonly unknown[]).includes(kind)) throw new FalloDelMotor("bad_place");
  if (!objeto(centre) || !numero(centre.lat, -90, 90) || !numero(centre.lon, -180, 180))
    throw new FalloDelMotor("bad_place");
  let caja: Lugar["box"] = null;
  if (box !== null) {
    if (
      !objeto(box) ||
      !numero(box.west, -180, 180) ||
      !numero(box.east, -180, 180) ||
      !numero(box.south, -90, 90) ||
      !numero(box.north, -90, 90) ||
      !(box.south < box.north) ||
      box.west === box.east
    )
      throw new FalloDelMotor("bad_place");
    // Puede cruzar el meridiano 180 (su oeste mayor que su este). Un país es una caja grande, y vale; el mundo entero
    // no: se mide por los trozos que pediría a los datos abiertos, como en la puerta de lo entendido de un viaje.
    caja = { west: box.west, south: box.south, east: box.east, north: box.north };
    if (trozosDeUnaCaja(caja) > TROZOS_DE_UNA_CAJA) throw new FalloDelMotor("too_wide");
  }
  return {
    name: nombre,
    country: country === null ? null : (country as string).toUpperCase(),
    kind: kind as Lugar["kind"],
    centre: { lat: centre.lat, lon: centre.lon },
    box: caja,
  };
}

/**
 * Abre una consulta con el botón del viajero: mira lo pedido (el motor lo suyo; aquí, el sitio y nada más que lo
 * suyo), su tope por cuenta, guarda lo pedido y el adelante con su techo, y devuelve su número. No lanza nada: eso es
 * `llevarConsulta`.
 */
export function pedirConsulta<P>(o: {
  motor: MotorSuelto<P>;
  mesa: string;
  dueno: string;
  pedido: unknown;
  techo: number | null;
  hoy: Date;
}): ConsultaPedida<P> {
  if (!objeto(o.pedido)) throw new FalloDelMotor("bad_request");
  const { ceiling: _techo, place, ...suyo } = o.pedido;
  const lugar = lugarQueVale(place);
  const pedido = o.motor.comprobar(suyo, o.hoy.toISOString().slice(0, 10));
  const m = o.motor.datos;
  const desde = o.hoy.getTime() - m.tope.horas * 3_600_000;
  const hechas = numerosDe(o.mesa, o.dueno, m).map((n) =>
    leer<ConsultaPedida>(carpetaDeUnaConsulta(o.mesa, o.dueno, m, n), "pedida.json"),
  );
  if (hechas.filter((c) => c !== null && Date.parse(c.cuando) >= desde).length >= m.tope.deUnaCuenta)
    throw new FalloDelMotor("too_many_checks");
  const n = (numerosDe(o.mesa, o.dueno, m).at(-1) ?? 0) + 1;
  const carpeta = carpetaDeUnaConsulta(o.mesa, o.dueno, m, n);
  mkdirSync(carpeta, { recursive: true, mode: 0o700 });
  const pedida: ConsultaPedida<P> = { n, motor: m.clave, pedido, cuando: o.hoy.toISOString(), lugar };
  darElAdelante(carpeta, o.techo, o.hoy);
  guardarJson(join(carpeta, "pedida.json"), pedida);
  return pedida;
}

/** Para una consulta sin resultado, con su porqué; si la paró la casa, con su clave (`CLAVES_DE_PARADA`). */
export function pararConsulta(carpeta: string, rojos: Rojo[], por: PorQueSeParo, clave?: ClaveDeParada): Paso {
  guardarJson(join(carpeta, "parada.json"), { rojos, por, ...(clave === undefined ? {} : { clave }) });
  return { estado: "stopped", rojos, por };
}

/** Un paso de una consulta, desde el disco: si se paró, parada; si no, lo que diga su motor. */
export function sigueConsulta<P>(motor: MotorSuelto<P>, carpeta: string, hoy: Date): Paso {
  const parada = leer<{ rojos: Rojo[]; por?: PorQueSeParo }>(carpeta, "parada.json");
  if (parada !== null) return { estado: "stopped", rojos: parada.rojos, por: parada.por ?? "house" };
  const pedida = leer<ConsultaPedida<P>>(carpeta, "pedida.json");
  if (pedida === null)
    return pararConsulta(carpeta, [{ donde: "house", que: "falta lo pedido" }], "house", "asked_missing");
  return motor.sigue(carpeta, pedida, hoy);
}

export type AlLlevarUnaConsulta = {
  tope?: Tope;
  hoy?: () => Date;
  /** Las fuentes de la casa, para el motor que las usa (`conLasFuentes`). */
  fuentes?: Fuentes;
};

/**
 * Lleva una consulta hasta su resultado o hasta que se para: trae de las fuentes lo que le falte (si su motor las usa),
 * lanza lo que pide su motor con el adelante del viajero, sin pasar de su techo, a la vez lo que puede ir a la vez
 * (dentro del tope de asientos de la casa, que guarda cada lanzamiento), y lo recoge. Se puede llamar las veces que
 * haga falta: sigue desde lo que hay en el disco.
 */
export async function llevarConsulta<P>(
  motor: MotorSuelto<P>,
  carpeta: string,
  lanzador: Lanzador,
  o: AlLlevarUnaConsulta = {},
): Promise<Paso> {
  const ahora = o.hoy ?? ((): Date => new Date());
  let traidas = 0;
  for (let vuelta = 0; vuelta < motor.pasos; vuelta++) {
    let e = sigueConsulta(motor, carpeta, ahora());
    // Lo que le falta de fuera, sin gastar IA: lo trae su motor, y se mira otra vez.
    while (e.estado === "working" && e.espera === null && motor.conLasFuentes !== undefined) {
      if (o.fuentes === undefined || traidas >= motor.conLasFuentes.veces)
        return pararConsulta(
          carpeta,
          [{ donde: "source", que: "le falta algo de fuera y no se puede traer" }],
          "house",
          "source_down",
        );
      traidas++;
      try {
        await motor.conLasFuentes.traer(carpeta, o.fuentes);
      } catch {
        // El mensaje de un fallo puede traer un trozo de lo que contestó la fuente: no se guarda.
        return pararConsulta(carpeta, [{ donde: "source", que: "una fuente no contesta" }], "house", "source_down");
      }
      e = sigueConsulta(motor, carpeta, ahora());
    }
    if (e.estado !== "working" || e.espera === null) return e;
    // Nada que gaste arranca sin el botón del viajero, ni por encima de lo que aceptó gastar.
    const adelante = adelanteDe(carpeta);
    if (adelante === null)
      return pararConsulta(carpeta, [{ donde: "button", que: "no hay adelante del viajero" }], "no_button");
    const gastado = gastoDe(carpeta);
    if (adelante.techo !== null && (!gastado.sabido || gastado.usd >= adelante.techo))
      return pararConsulta(
        carpeta,
        [{ donde: "spend", que: "lo gastado llegó al techo que aceptó el viajero, o no se sabe" }],
        "ceiling",
      );
    const ids = [...new Set([e.espera, ...(e.aLaVez ?? [])])];
    const todos = puestosDe(carpeta);
    const puestos = ids.map((id) => {
      const puesto = todos.find((p) => p.id === id);
      if (puesto === undefined) throw new Error(`falta el puesto ${id}`);
      return puesto;
    });
    // Como en un run (`casa.ts`): lo que dicen que llevan los que trabajan cuenta para el techo, y al llegar a él se
    // les corta a todos; el que esperaba su hueco ya no arranca. Si no entrega por algo que se pasa solo, se le llama
    // otra vez, con lo mismo y bajo el mismo techo (16.1).
    const techo = adelante.techo;
    const enMarcha = new Map<string, EnMarcha>();
    const corte = new AbortController();
    const contado = (): number | null => gastoParaElTecho(carpeta, enMarcha);
    const puedeGastar = (): boolean => {
      if (techo === null) return true;
      const c = contado();
      return c !== null && c < techo;
    };
    const lanzamientos = await Promise.allSettled(
      puestos.map((puesto) =>
        lanzarConOtraLlamada(carpeta, puesto, lanzador, {
          ahora,
          tope: o.tope ?? topeDe(puesto.asiento, TOPE_DE_UN_ASIENTO),
          puedeGastar,
          corte: corte.signal,
          alContar: (g, cota) => {
            enMarcha.set(puesto.id, { usd: g.usd, cota });
            if (techo !== null && !puedeGastar()) corte.abort();
          },
          alAcabarUna: () => enMarcha.delete(puesto.id),
        }),
      ),
    );
    // Lo que no arrancó porque se llegó al techo mientras esperaba su hueco queda como si no se hubiera lanzado: ni es
    // una llamada ni gastó.
    let sinEmpezar = false;
    lanzamientos.forEach((l, i) => {
      if (l.status === "fulfilled" && l.value.r.error === SIN_EMPEZAR) {
        quitarTrabajo(carpeta, l.value.puesto.id);
        sinEmpezar = true;
      }
      // Lo que se rompió antes de arrancar (esperaba su turno) tampoco se lanzó.
      const suyo = trabajosDe(carpeta).find((t) => t.puesto === puestos[i].id);
      if (l.status === "rejected" && suyo?.estado === "queued") quitarTrabajo(carpeta, puestos[i].id);
    });
    // Se espera a todos antes de soltar: lo que va a la vez no sigue gastando por detrás con la cuenta ya suelta.
    const roto = lanzamientos.find((l) => l.status === "rejected");
    if (roto !== undefined) throw (roto as PromiseRejectedResult).reason;
    // Cortado o sin arrancar por el techo, lo que sale estaría a medias: se para y se dice, como en un run.
    if (corte.signal.aborted || sinEmpezar)
      return pararConsulta(
        carpeta,
        [{ donde: "spend", que: "lo gastado llegó al techo que aceptó el viajero mientras trabajaban a la vez" }],
        "ceiling",
      );
  }
  const e = sigueConsulta(motor, carpeta, ahora());
  return e.estado === "working"
    ? pararConsulta(carpeta, [{ donde: "house", que: "no salió en sus vueltas" }], "house", "too_many_steps")
    : e;
}

/** Lo que costó de media una llamada de un asiento en una cuenta, y de cuántas sale; sin ninguna, no se sabe. */
export type DeUnaLlamada = { usd: number | null; from: number };

/**
 * Lo que costaría una consulta entera: cada asiento, por las llamadas que le hace su motor como mucho (`llamadas`), con
 * lo que costó de media una suya. Si de uno no se sabe, no se sabe; `from`, de cuántas llamadas sale lo menos sabido.
 */
export function loQueCostaria(
  llamadas: Record<string, number>,
  deUnaLlamada: (asiento: string) => DeUnaLlamada,
): DeUnaLlamada {
  let usd: number | null = 0;
  let from = Infinity;
  for (const [asiento, veces] of Object.entries(llamadas)) {
    if (veces <= 0) continue;
    const una = deUnaLlamada(asiento);
    usd = usd === null || una.usd === null ? null : usd + una.usd * veces;
    from = Math.min(from, una.from);
  }
  return { usd, from: from === Infinity ? 0 : from };
}

/**
 * Las llamadas como mucho de verdad, de las normales: cada una con su otra llamada (`LLAMADAS_DE_MAS`, 16.1) y, al
 * asiento que su puerta devuelve, por sus vueltas (la primera y las de vuelta, `vueltas` por asiento).
 */
export function comoMuchoDe(
  normales: Record<string, number>,
  vueltas: Record<string, number> = {},
): Record<string, number> {
  return Object.fromEntries(
    Object.entries(normales).map(([asiento, veces]) => [
      asiento,
      veces * (1 + LLAMADAS_DE_MAS) * (1 + (vueltas[asiento] ?? 0)),
    ]),
  );
}

// ---------- pedir lo mismo: lo que comparan igual los tres motores para pasar a un viaje

/** Lo más lejos que puede estar el centro del viaje del de la consulta para ser el mismo sitio, en metros. */
export const MISMO_SITIO = 1000;

/** El mismo sitio: el mismo país y su centro a menos de `MISMO_SITIO`. El nombre no cuenta: cambia con el idioma. */
export function mismoSitio(
  l: { country: string | null; centre: { lat: number; lon: number } },
  viaje: Entendido,
): boolean {
  const d = viaje.destination;
  return (
    (l.country ?? "").toUpperCase() === (d.country ?? "").toUpperCase() &&
    enLineaRecta(l.centre, d.centre) <= MISMO_SITIO
  );
}

/** Las mismas fechas: la misma entrada y la misma salida. */
export const mismasFechas = (f: { check_in: string; check_out: string }, viaje: Entendido): boolean =>
  f.check_in === viaje.dates.check_in && f.check_out === viaje.dates.check_out;

/** El mismo grupo: los mismos adultos y las mismas edades de los niños, en cualquier orden. */
export const mismoGrupo = (g: { adults: number; children: readonly number[] }, viaje: Entendido): boolean =>
  g.adults === viaje.travellers.adults &&
  JSON.stringify([...g.children].sort((a, b) => a - b)) ===
    JSON.stringify([...viaje.travellers.children].sort((a, b) => a - b));

/** Cómo está una consulta, para su dueño: lo pedido, por dónde va y lo gastado. Ningún rojo ni frase. */
export type ConsultaEnLaLista = {
  engine: ClaveDeMotor;
  n: number;
  asked: unknown;
  place: Lugar | null;
  when: string;
  state: "working" | "ready" | "stopped";
  /** Por qué se paró, por su clave; null si no se paró. */
  why: PorQueSeParo | null;
  /** Si la paró la casa, por qué, con una clave de su lista cerrada (`CLAVES_DE_PARADA`); null si no, o no se sabe. */
  stop_reason: ClaveDeParada | null;
  spent: { usd: number; known: boolean };
  /** Los viajes a los que pasó lo que hizo. */
  trips: string[];
};

/**
 * Por dónde va una consulta que trabaja, solo con claves de la casa: el asiento que trabaja ahora (null si trae algo
 * de fuera o va entre un paso y otro), cuántas llamadas han acabado y cuántas puede hacer como mucho
 * (`llamadasComoMucho`).
 */
export type PasoDeCara = { seat: string | null; calls_done: number; calls_at_most: number };

/** Por dónde va, de lo que hay en el disco: sus trabajos, como en un run. */
function pasoDeCara<P>(motor: MotorSuelto<P>, carpeta: string, pedido: P | null): PasoDeCara {
  const trabajos = trabajosDe(carpeta);
  const ahora = trabajos.filter((t) => t.estado === "working" || t.estado === "queued").at(-1);
  const seat = ahora !== undefined && motor.datos.asientos.includes(ahora.asiento) ? ahora.asiento : null;
  const comoMucho = Object.values(motor.llamadasComoMucho(pedido)).reduce((a, b) => a + b, 0);
  const hechas = trabajos.filter((t) => t.estado !== "working" && t.estado !== "queued").length;
  return { seat, calls_done: hechas, calls_at_most: Math.max(comoMucho, hechas) };
}

/** Y con su resultado, bajo el campo de lo que deja su motor (`papers`, para los requisitos). */
export type ConsultaDeCara = ConsultaEnLaLista & Record<string, unknown>;

/** El motor de una consulta guardada: lo dice ella; una de antes del 17.1, de los requisitos. */
const motorDeLaPedida = (p: ConsultaPedida): ClaveDeMotor => p.motor ?? "requirements";

/**
 * Una consulta, como la ve su dueño. Con lo que deja su motor bajo su campo (`papers`, para los requisitos). Sin
 * marcha en esta casa y sin resultado ni parada, se cortó: parada por `cut`.
 */
export function consultaDeCara<P>(
  motor: MotorSuelto<P>,
  mesa: string,
  dueno: string,
  n: number,
  enMarcha: boolean,
): ConsultaDeCara | null {
  const m = motor.datos;
  if (!numerosDe(mesa, dueno, m).includes(n)) return null;
  const carpeta = carpetaDeUnaConsulta(mesa, dueno, m, n);
  const pedida = leer<ConsultaPedida<P>>(carpeta, "pedida.json") as ConsultaPedida<P>;
  const resultado = motor.resultado(carpeta);
  const parada = leer<{ por?: PorQueSeParo; clave?: unknown }>(carpeta, "parada.json");
  const state = resultado !== null ? "ready" : parada !== null || !enMarcha ? "stopped" : "working";
  const gasto = gastoDe(carpeta);
  const viajes = leer<{ viaje: string }[]>(carpeta, "viajes.json");
  return {
    engine: m.clave,
    n,
    asked: pedida.pedido,
    place: pedida.lugar ?? null,
    when: pedida.cuando,
    state,
    why: state !== "stopped" ? null : parada === null ? "cut" : (parada.por ?? "house"),
    // Solo una clave de la lista: lo que haya en el disco que no lo sea no se enseña.
    stop_reason:
      state === "stopped" && (parada?.por ?? "house") === "house" && CLAVES_DE_PARADA.includes(parada?.clave as never)
        ? (parada?.clave as ClaveDeParada)
        : null,
    spent: { usd: gasto.usd, known: gasto.sabido },
    trips: Array.isArray(viajes) ? [...new Set(viajes.map((v) => v.viaje))] : [],
    // Mientras trabaja: por dónde va, y lo que se enseña para mirar si el motor lo tiene.
    ...(state === "working"
      ? {
          step: pasoDeCara(motor, carpeta, pedida.pedido ?? null),
          cards: motor.mientras === undefined ? [] : motor.mientras(carpeta),
        }
      : {}),
    [m.deja]: resultado,
  };
}

/** Lo que gastaron las consultas de un dueño, de todos los motores: lo que apuntó cada trabajo, como en un run. */
export function gastoDeLasConsultas(
  mesa: string,
  dueno: string,
  motores: readonly MotorSuelto<never>[],
): { usd: number; llamadas: number; sabido: boolean; deCortados: number } {
  const suma = { usd: 0, llamadas: 0, sabido: true, deCortados: 0 };
  if (!DUENO.test(dueno)) return suma;
  for (const motor of motores)
    for (const n of numerosDe(mesa, dueno, motor.datos)) {
      const carpeta = carpetaDeUnaConsulta(mesa, dueno, motor.datos, n);
      const g = gastoDe(carpeta);
      suma.usd += g.usd;
      suma.llamadas += trabajosDe(carpeta).filter((t) => t.estado !== "queued").length;
      suma.sabido &&= g.sabido;
      suma.deCortados += g.deCortados;
    }
  return suma;
}

/** Las consultas de un dueño, de todos los motores, de la más nueva a la más vieja, sin su resultado. */
export function consultasDeLaCuenta(
  mesa: string,
  dueno: string,
  motores: readonly MotorSuelto<never>[],
  enMarcha: (motor: ClaveDeMotor, n: number) => boolean,
): ConsultaEnLaLista[] {
  if (!DUENO.test(dueno)) return [];
  const todas: ConsultaEnLaLista[] = [];
  for (const motor of motores)
    for (const n of numerosDe(mesa, dueno, motor.datos)) {
      const c = consultaDeCara(motor, mesa, dueno, n, enMarcha(motor.datos.clave, n));
      if (c === null) continue;
      // En la lista, sin su resultado ni las cartas de su espera: solo por dónde va.
      const { [motor.datos.deja]: _resultado, cards: _cartas, ...sinResultado } = c;
      todas.push(sinResultado as unknown as ConsultaEnLaLista);
    }
  return todas.sort((a, b) => b.when.localeCompare(a.when) || b.n - a.n);
}

/**
 * Al empezar un viaje: de cada motor que sabe pasar a un viaje, la consulta más reciente del mismo dueño que vale
 * para él (pide lo mismo y no ha caducado) lleva lo suyo a su run, antes de lanzar nada. Devuelve lo que llevó, para
 * apuntarlo en cada consulta (`apuntarElViaje`).
 */
export function llevarLasConsultasAlRun(
  motores: readonly MotorSuelto<never>[],
  o: { mesa: string; dueno: string; run: string; viaje: Entendido; hoy: Date },
): { motor: ClaveDeMotor; n: number }[] {
  const llevadas: { motor: ClaveDeMotor; n: number }[] = [];
  if (!DUENO.test(o.dueno)) return llevadas;
  for (const motor of motores) {
    if (motor.alViaje === undefined) continue;
    for (const n of numerosDe(o.mesa, o.dueno, motor.datos).reverse()) {
      const carpeta = carpetaDeUnaConsulta(o.mesa, o.dueno, motor.datos, n);
      const pedida = leer<ConsultaPedida<never>>(carpeta, "pedida.json");
      if (pedida === null || motorDeLaPedida(pedida) !== motor.datos.clave) continue;
      if (o.hoy.getTime() - Date.parse(pedida.cuando) > motor.datos.tope.diasQueVale * 86_400_000) break;
      if (motor.alViaje(carpeta, pedida, o.run, o.viaje, o.hoy)) {
        llevadas.push({ motor: motor.datos.clave, n });
        break;
      }
    }
  }
  return llevadas;
}

/** Apunta en una consulta el viaje al que pasó lo que hizo. */
export function apuntarElViaje(mesa: string, dueno: string, motor: Motor, n: number, viaje: string, hoy: Date): void {
  const carpeta = carpetaDeUnaConsulta(mesa, dueno, motor, n);
  const antes = leer<{ viaje: string; cuando: string }[]>(carpeta, "viajes.json");
  guardarJson(join(carpeta, "viajes.json"), [
    ...(Array.isArray(antes) ? antes : []),
    { viaje, cuando: hoy.toISOString() },
  ]);
}

/** La fila de un motor, por su clave; lanza si no está. */
export function datosDelMotor(clave: ClaveDeMotor): Motor {
  const m = motorDe(clave);
  if (m === null) throw new Error(`no hay motor ${clave}`);
  return m;
}
