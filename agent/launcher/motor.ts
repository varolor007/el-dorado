// La forma común de un motor suelto (17.1): lo que comparten el de los requisitos, el del alojamiento y el de las
// actividades cuando se usan sin un viaje entero, para no hacerlo tres veces. Lo que hace cada motor está en su
// archivo (`requisitos.ts`; el del alojamiento y el de las actividades, por construir: 17.3 y 17.4); lo que comparten,
// aquí; y su fila, con lo mínimo que pide, su carpeta, su pantalla y su tope, en `MOTORES` (`agent/data/acciones.ts`).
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
//   (`tope`). Lo que costaría, antes de pulsar, lo dice el motor (`impacto`) con lo que gastó de media cada asiento en
//   esa cuenta.
// - **Su botón.** Pedir una consulta gasta, así que es una acción de la casa con `cambia` y `gasta: "always"`: por la
//   web, su ruta es el botón; pedida por el conductor, espera el botón del viajero, con lo pedido campo a campo
//   (`agent/launcher/acciones.ts`). Nada se lanza sin `adelante.json`, ni por encima de su techo (`llevarConsulta`).
// - **Cómo pasa a un viaje.** Cuando empieza un viaje del mismo dueño que pide lo mismo, la casa lleva al run lo que
//   ya hizo la consulta antes de lanzar nada (`llevarLasConsultasAlRun`), y la investigación no vuelve a pagarlo. Lo
//   decide el motor (`alViaje`): qué es pedir lo mismo, y si sigue valiendo (los días de `tope.diasQueVale`). Desde la
//   pantalla de una consulta, «Hacer el viaje entero con esto» abre un viaje con lo pedido, y al empezarlo pasa así.
//
// La receta, para añadir un motor (17.3, 17.4):
//
// 1. Sus datos: su fila en `MOTORES` (de `to_build` a `built`, con su carpeta, su pantalla, lo que deja y su tope) y
//    sus dos acciones en `ACCIONES` (la que pide, que gasta, con `motor`, `cambia: true`, `necesita: "account"`, el
//    campo `place` y el techo; y la que mira su estado, que solo lee), con su `ruta` (`POST /<ruta>` y
//    `GET /<ruta>/<n>`). Su pantalla, en `PANTALLAS_DEL_CHAT` (`agent/data/chat.ts`).
// 2. Lo que lanza: su archivo en `agent/launcher/`, que exporta un `MotorSuelto` (abajo): cómo mira lo pedido, un paso
//    desde el disco (qué puesto monta y cómo recoge su entrega por sus puertas), lo que enseña, lo que costaría y, si
//    puede, cómo pasa a un viaje. Lo que lanza son los mismos asientos y puertas que en el viaje entero.
// 3. Su línea en `MOTORES_SUELTOS` (`agent/launcher/motores.ts`). La puerta (`puerta_a_la_web.ts`) ya le da sus dos
//    rutas, su impacto, su tope, una consulta a la vez por cuenta y el paso al viaje que empieza: solo hay que añadir
//    sus dos claves a `hacer` e `impacto`, que llaman a lo común.
// 4. Sus rutas, abiertas en el servidor (`agent/arranque/Caddyfile`) y en la web (`ADMITIDO`, `web/src/lib/casa.ts`).
// 5. Su pantalla en la web: su fila en `web/src/lib/motores.ts` y su pieza, que pone lo suyo (lo que pide y lo que
//    sale) dentro de la forma común (`web/src/piezas/MotorSuelto.tsx`); sus textos, en inglés y en español.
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
import { TOPE_DE_UN_ASIENTO, topeDe } from "../data/pasos.ts";
import type { Rojo } from "../gates/puerta_busqueda.ts";
import type { Lanzador, Tope } from "./asiento.ts";
import { adelanteDe, darElAdelante } from "./casa.ts";
import { lanzarConOtraLlamada } from "./llamadas.ts";
import { guardarJson } from "./mesa.ts";
import { puestosDe } from "./puesto.ts";
import { gastoDe, trabajosDe } from "./trabajos.ts";

/** Por qué no vale lo pedido, o por qué no se puede ahora, por su clave. */
export class FalloDelMotor extends Error {}

/** El sitio que el viajero eligió en el mapa: para enseñarlo y para hacer con él el viaje entero. No lo lee la IA. */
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

/** Un paso de una consulta: trabajando (el puesto que espera), con su resultado, o parada con su porqué. */
export type Paso =
  | { estado: "working"; espera: string | null }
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
  /** Lo que costaría, sin gastar: con lo que gastó de media cada asiento en esa cuenta. */
  impacto: (
    pedido: P,
    deUnAsiento: (asiento: string) => { usd: number | null; from: number },
  ) => Record<string, unknown>;
  /** Cuántos pasos como mucho, para que una consulta nunca dé vueltas sin fin. */
  pasos: number;
  /**
   * Si lo que hizo una consulta vale para un viaje que empieza (pide lo mismo y es reciente), lo lleva a su run, donde
   * la investigación lo encuentra hecho y no lo vuelve a pagar. Devuelve si lo llevó. Sin esto, no pasa.
   */
  alViaje?: (carpeta: string, pedida: ConsultaPedida<P>, run: string, viaje: Entendido, hoy: Date) => boolean;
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
 * si la da, su caja. Si no lo da, null; si lo da mal, `bad_place`.
 */
export function lugarQueVale(crudo: unknown): Lugar | null {
  if (crudo === undefined || crudo === null) return null;
  if (!objeto(crudo)) throw new FalloDelMotor("bad_place");
  const { name, country = null, kind, centre, box = null } = crudo;
  const conocidos = new Set(["name", "country", "kind", "centre", "box"]);
  if (Object.keys(crudo).some((k) => !conocidos.has(k))) throw new FalloDelMotor("bad_place");
  const nombre = typeof name === "string" ? name.trim() : "";
  if (nombre === "" || nombre.length > 120 || /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e]/u.test(nombre))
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
      !(box.south < box.north)
    )
      throw new FalloDelMotor("bad_place");
    caja = { west: box.west, south: box.south, east: box.east, north: box.north };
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

/** Para una consulta sin resultado, con su porqué. */
export function pararConsulta(carpeta: string, rojos: Rojo[], por: PorQueSeParo): Paso {
  guardarJson(join(carpeta, "parada.json"), { rojos, por });
  return { estado: "stopped", rojos, por };
}

/** Un paso de una consulta, desde el disco: si se paró, parada; si no, lo que diga su motor. */
export function sigueConsulta<P>(motor: MotorSuelto<P>, carpeta: string, hoy: Date): Paso {
  const parada = leer<{ rojos: Rojo[]; por?: PorQueSeParo }>(carpeta, "parada.json");
  if (parada !== null) return { estado: "stopped", rojos: parada.rojos, por: parada.por ?? "house" };
  const pedida = leer<ConsultaPedida<P>>(carpeta, "pedida.json");
  if (pedida === null) return pararConsulta(carpeta, [{ donde: "house", que: "falta lo pedido" }], "house");
  return motor.sigue(carpeta, pedida, hoy);
}

export type AlLlevarUnaConsulta = { tope?: Tope; hoy?: () => Date };

/**
 * Lleva una consulta hasta su resultado o hasta que se para: lanza lo que pide su motor con el adelante del viajero,
 * sin pasar de su techo, y lo recoge. Se puede llamar las veces que haga falta: sigue desde lo que hay en el disco.
 */
export async function llevarConsulta<P>(
  motor: MotorSuelto<P>,
  carpeta: string,
  lanzador: Lanzador,
  o: AlLlevarUnaConsulta = {},
): Promise<Paso> {
  const ahora = o.hoy ?? ((): Date => new Date());
  for (let vuelta = 0; vuelta < motor.pasos; vuelta++) {
    const e = sigueConsulta(motor, carpeta, ahora());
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
    const puesto = puestosDe(carpeta).find((p) => p.id === e.espera);
    if (puesto === undefined) throw new Error(`falta el puesto ${e.espera}`);
    // Si no entrega por algo que se pasa solo, se le llama otra vez, con lo mismo y bajo el mismo techo (16.1).
    const puedeGastar = (): boolean => {
      const g = gastoDe(carpeta);
      return adelante.techo === null || (g.sabido && g.usd < adelante.techo);
    };
    await lanzarConOtraLlamada(carpeta, puesto, lanzador, {
      ahora,
      tope: o.tope ?? topeDe(puesto.asiento, TOPE_DE_UN_ASIENTO),
      puedeGastar,
    });
  }
  const e = sigueConsulta(motor, carpeta, ahora());
  return e.estado === "working"
    ? pararConsulta(carpeta, [{ donde: "house", que: "no salió en sus vueltas" }], "house")
    : e;
}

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
  spent: { usd: number; known: boolean };
  /** Los viajes a los que pasó lo que hizo. */
  trips: string[];
};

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
  const parada = leer<{ por?: PorQueSeParo }>(carpeta, "parada.json");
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
    spent: { usd: gasto.usd, known: gasto.sabido },
    trips: Array.isArray(viajes) ? [...new Set(viajes.map((v) => v.viaje))] : [],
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
      const { [motor.datos.deja]: _resultado, ...sinResultado } = c;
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
