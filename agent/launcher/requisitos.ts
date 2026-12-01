// El motor de los requisitos, suelto (16.2, sobre la forma común del 17.1): mirar los papeles para entrar en unos
// países con unos pasaportes y unas fechas, sin un viaje entero. Es el mismo asiento (el de los papeles), con el mismo
// material, la misma puerta 2 y las mismas cuentas de plazos que en la investigación (`papeles.ts`); solo cambia de
// dónde sale lo que se le da (lo pedido, en vez de lo entendido de un viaje) y dónde se guarda.
//
// Lo común a los motores sueltos (dónde vive una consulta, su estado, su tope, su botón y cómo pasa a un viaje) está en
// `motor.ts`, con su receta. Aquí va solo lo suyo, en `MOTOR_DE_LOS_REQUISITOS`:
//
//   consultas/<dueño>/requisitos/<n>/
//     pedida.json      lo pedido (pasaportes, edades de los niños, países y fechas), el sitio del mapa y cuándo
//     papeles.json     la tabla, con las cuentas del código y si algo bloquea; o por qué falta
//     sellos/, puestos el puesto del de los papeles, una vuelta por puesto, como en un run
//
// Cómo pasa a ser parte de un viaje: la tabla tiene la misma forma que la de un run (`papeles.json`). Si un viaje del
// mismo dueño pide lo mismo (las mismas filas de pasaporte y edad, los mismos países y las mismas fechas) y la
// consulta es reciente, se copia a su run al empezarlo, antes de lanzar nada (`llevarLasConsultasAlRun`, en
// `motor.ts`), y la investigación no vuelve a lanzar al de los papeles: es lo que ya hace con un run que conserva sus
// papeles (`deLosPapeles`, en `investigar.ts`). Si cambia algo, no vale, y se mira otra vez.
//
// Este archivo no llama a ninguna IA: lanza al asiento con el lanzador que se le pase.

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { REQUISITOS } from "../data/acciones.ts";
import type { Rojo } from "../gates/puerta_busqueda.ts";
import { puertaPapeles } from "../gates/puerta_papeles.ts";
import type { DeLosPapeles } from "../output/viaje.ts";
import type { Entendido, EntregaDeLosPapeles } from "../scripts/formas.ts";
import { ordenDeApertura, recogerAsiento, type Lanzador, type Tope } from "./asiento.ts";
import { diasEntre } from "./calendario.ts";
import { VUELTAS } from "./investigar.ts";
import { guardarJson } from "./mesa.ts";
import {
  carpetaDeLasConsultas,
  carpetaDeUnaConsulta,
  consultaDeCara as consultaDeCaraComun,
  datosDelMotor,
  FalloDelMotor,
  leer,
  llevarConsulta,
  comoMuchoDe,
  loQueCostaria,
  mismasFechas,
  numerosDe,
  pedirConsulta,
  sigueConsulta,
  type ConsultaDeCara as ConsultaDeCaraComun,
  type ConsultaPedida as ConsultaPedidaComun,
  type MotorSuelto,
  type Paso,
} from "./motor.ts";
import {
  celdasDe,
  filasDe,
  PAPELES,
  paraEnsenarPapeles,
  paisesDe,
  piezasDeLosPapeles,
  sinPapeles,
  type DeLosPapelesGuardado,
} from "./papeles.ts";
import { montarPuesto, puestosDe, type Pieza, type Puesto } from "./puesto.ts";
import { acaboSinEntregar } from "./trabajos.ts";

/** Lo que pide el motor: lo mínimo para llenar la tabla de los papeles. */
export type PedidoDeRequisitos = {
  /** El pasaporte de cada viajero, en dos letras: primero los adultos y luego los niños. */
  passports: string[];
  /** La edad de cada niño, en el orden de los últimos pasaportes. */
  children: number[];
  /** Los países, en dos letras: el primero es el destino. */
  countries: string[];
  dates: { check_in: string; check_out: string };
};

export type ConsultaPedida = ConsultaPedidaComun<PedidoDeRequisitos>;

/** Por qué no vale lo pedido, o por qué no se puede ahora, por su clave. */
export class FalloDeLosRequisitos extends FalloDelMotor {}

const PAIS = /^[A-Za-z]{2}$/;
const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const esFecha = (v: unknown): v is string =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

/**
 * Lo pedido, mirado campo a campo. Lo que no vale lanza `FalloDeLosRequisitos` con la clave de su campo, y fuera de
 * estos campos (y del techo) no se acepta nada. El sitio del mapa lo mira lo común (`motor.ts`).
 */
export function comprobarPedidoDeRequisitos(crudo: unknown, hoy: string): PedidoDeRequisitos {
  if (!objeto(crudo)) throw new FalloDeLosRequisitos("bad_request");
  const conocidos = new Set(["passports", "children", "countries", "dates", "ceiling"]);
  if (Object.keys(crudo).some((k) => !conocidos.has(k))) throw new FalloDeLosRequisitos("bad_request");
  const { passports, children = [], countries, dates } = crudo;
  if (
    !Array.isArray(passports) ||
    passports.length === 0 ||
    passports.length > REQUISITOS.viajeros ||
    !passports.every((p) => typeof p === "string" && PAIS.test(p))
  )
    throw new FalloDeLosRequisitos("bad_passports");
  if (
    !Array.isArray(children) ||
    children.length >= passports.length ||
    !children.every((e) => typeof e === "number" && Number.isInteger(e) && e >= 0 && e <= 17)
  )
    throw new FalloDeLosRequisitos("bad_children");
  if (
    !Array.isArray(countries) ||
    countries.length === 0 ||
    countries.length > REQUISITOS.paises ||
    !countries.every((p) => typeof p === "string" && PAIS.test(p)) ||
    new Set(countries.map((p) => (p as string).toUpperCase())).size !== countries.length
  )
    throw new FalloDeLosRequisitos("bad_countries");
  if (!objeto(dates) || !esFecha(dates.check_in) || !esFecha(dates.check_out))
    throw new FalloDeLosRequisitos("bad_dates");
  const dias = diasEntre(dates.check_in, dates.check_out);
  if (dates.check_in < hoy || dias < 1 || dias > REQUISITOS.diasDeViaje) throw new FalloDeLosRequisitos("bad_dates");
  return {
    passports: passports.map((p) => (p as string).toUpperCase()),
    children: children as number[],
    countries: countries.map((p) => (p as string).toUpperCase()),
    dates: { check_in: dates.check_in, check_out: dates.check_out },
  };
}

/**
 * Lo entendido que necesitan los papeles, sacado de lo pedido: el destino (el primer país), las fechas y quién viaja.
 * El de los papeles, su material, su puerta y sus cuentas leen solo eso (una prueba lo mira); lo demás de un viaje no
 * hace falta y no se inventa: va vacío.
 */
export function entendidoDeLosRequisitos(p: PedidoDeRequisitos): Entendido {
  const [destino] = p.countries;
  return {
    destination: { name: destino, country: destino },
    origin: null,
    dates: { check_in: p.dates.check_in, check_out: p.dates.check_out, flexible: false },
    travellers: {
      adults: p.passports.length - p.children.length,
      children: [...p.children],
      rooms: 1,
      passports: [...p.passports],
    },
  } as unknown as Entendido;
}

/** Los países de más que se miran, además del destino: los demás de lo pedido. */
const deMasDe = (p: PedidoDeRequisitos): string[] => p.countries.slice(1);

const ID_DEL_PUESTO = /^papeles-v\d+$/;

function puestoDe(carpeta: string): Puesto | null {
  const suyos = puestosDe(carpeta).filter((p) => ID_DEL_PUESTO.test(p.id));
  return suyos.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })).pop() ?? null;
}

function montar(carpeta: string, piezas: Pieza[], vuelta: number): Puesto {
  const puesto = montarPuesto(carpeta, `papeles-v${vuelta}`, "papers", piezas);
  mkdirSync(join(carpeta, "ordenes"), { recursive: true });
  writeFileSync(join(carpeta, "ordenes", `${puesto.id}.txt`), ordenDeApertura());
  return puesto;
}

const json = (dato: unknown): string => JSON.stringify(dato, null, 2);

/**
 * Un paso de la consulta, desde lo que hay en el disco, como en la investigación: sin nada que preguntar (todos
 * viajan por el país de su pasaporte), la tabla vacía; si no, el puesto del de los papeles, su entrega por la puerta
 * de todos y la puerta 2, y de vuelta a su asiento con lo que estaba mal, dos veces como mucho. Si no entrega, o no
 * pasa tras sus vueltas, se guarda que falta: sin saber, no se dice que nada bloquee.
 */
function siguePaso(carpeta: string, pedida: ConsultaPedida, hoy: Date): Paso {
  if (existsSync(join(carpeta, PAPELES))) return { estado: "ready" };
  const viaje = entendidoDeLosRequisitos(pedida.pedido);
  const deMas = deMasDe(pedida.pedido);
  const dia = hoy.toISOString().slice(0, 10);
  const guardar = (tabla: DeLosPapelesGuardado): Paso => {
    guardarJson(join(carpeta, PAPELES), tabla);
    return { estado: "ready" };
  };
  if (celdasDe(viaje, deMas).length === 0)
    return guardar({
      ...paraEnsenarPapeles({ seat: "papers", cells: [], unknowns: [] }, viaje, dia, deMas),
      entrega: null,
      cuando: hoy.toISOString(),
    });
  const piezas = piezasDeLosPapeles(viaje, dia, deMas);
  const puesto = puestoDe(carpeta);
  if (puesto === null) return { estado: "working", espera: montar(carpeta, piezas, 1).id };
  if (!existsSync(join(puesto.carpeta, "out", "delivery.json"))) {
    if (acaboSinEntregar(carpeta, puesto.id)) return guardar(sinPapeles(viaje, "failed", hoy));
    return { estado: "working", espera: puesto.id };
  }
  const metodo = recogerAsiento(puesto);
  let rojos: Rojo[] = [...metodo.rojos];
  if (metodo.entrega !== null) {
    try {
      rojos.push(...puertaPapeles(metodo.entrega, { viaje, paises: deMas }).rojos);
    } catch {
      rojos.push({ donde: "delivery", que: "la entrega no tiene la forma de su contrato: la puerta no la pudo leer" });
    }
  }
  guardarJson(join(carpeta, `${puesto.id}.puertas.json`), { verde: rojos.length === 0, rojos });
  if (rojos.length === 0)
    return guardar({
      ...paraEnsenarPapeles(metodo.entrega as EntregaDeLosPapeles, viaje, dia, deMas),
      entrega: metodo.entrega as EntregaDeLosPapeles,
      cuando: hoy.toISOString(),
    });
  const vuelta = Number(/-v(\d+)$/.exec(puesto.id)?.[1] ?? 1);
  if (vuelta > VUELTAS) return guardar(sinPapeles(viaje, "rejected", hoy));
  rojos = rojos.slice(0, 40);
  const devuelto: Pieza = {
    ruta: "returned.json",
    contenido: json({ what_was_wrong: rojos, delivery: metodo.entrega }),
  };
  return { estado: "working", espera: montar(carpeta, [...piezas, devuelto], vuelta + 1).id };
}

/** La tabla de una consulta, como la enseña la web: sin lo que entregó el asiento ni cuándo. */
function tablaDeCara(carpeta: string): DeLosPapeles | null {
  const tabla = leer<DeLosPapelesGuardado>(carpeta, PAPELES);
  if (tabla === null) return null;
  const { entrega: _entrega, cuando: _cuando, ...suya } = tabla;
  return suya;
}

/**
 * La tabla de una consulta, si vale para un viaje: la consulta acabó con tabla (no falta), es de hace menos de
 * `REQUISITOS.diasQueVale` días, y pide lo mismo que ese viaje: las mismas filas de pasaporte y edad, los mismos países
 * y las mismas fechas. Si no, null, y el viaje mira los suyos.
 */
export function papelesParaElViaje(
  carpeta: string,
  viaje: Entendido,
  deMas: readonly string[],
  hoy: Date,
): DeLosPapelesGuardado | null {
  const pedida = leer<ConsultaPedida>(carpeta, "pedida.json");
  const tabla = leer<DeLosPapelesGuardado>(carpeta, PAPELES);
  if (pedida === null || tabla === null || tabla.falta !== null || tabla.entrega === null) return null;
  if (hoy.getTime() - Date.parse(tabla.cuando) > REQUISITOS.diasQueVale * 86_400_000) return null;
  if (!pideLoMismo(pedida, viaje, deMas)) return null;
  // Cuántos viajan en cada fila es del viaje: se cuenta con el suyo, como cuando un run conserva sus papeles.
  const viajeros = filasDe(viaje).map((f) => ({
    pasaporte: f.passport,
    edad: f.age === "adult" ? null : f.age,
    cuantos: f.count,
  }));
  return { ...tabla, viajeros, sigue: false };
}

/**
 * Si una consulta pide lo mismo que un viaje: las mismas fechas, como en los otros motores (`motor.ts`); el mismo
 * grupo, aquí por sus filas (cada pasaporte con cada edad), porque lo que se pide para entrar es de cada viajero y no
 * de cuántos van; y los mismos países, que son su sitio: no tiene un punto en el mapa.
 */
export function pideLoMismo(pedida: ConsultaPedida, viaje: Entendido, deMas: readonly string[] = []): boolean {
  const suyo = entendidoDeLosRequisitos(pedida.pedido);
  const mismo = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
  const filas = (e: Entendido) =>
    filasDe(e)
      .map((f) => JSON.stringify([f.passport, f.age]))
      .sort();
  const paises = (e: Entendido, mas: readonly string[]) => [...paisesDe(e, mas)].sort();
  return (
    mismasFechas(suyo.dates, viaje) &&
    mismo(filas(suyo), filas(viaje)) &&
    mismo(paises(suyo, deMasDe(pedida.pedido)), paises(viaje, deMas))
  );
}

/**
 * Lleva la tabla de una consulta al run de un viaje, si vale para él (`papelesParaElViaje`) y el run no tiene ya la
 * suya: la investigación la encuentra hecha y no vuelve a lanzar al de los papeles. Devuelve si la llevó.
 */
export function llevarAlRun(
  carpeta: string,
  run: string,
  viaje: Entendido,
  deMas: readonly string[],
  hoy: Date,
): boolean {
  if (existsSync(join(run, PAPELES))) return false;
  const tabla = papelesParaElViaje(carpeta, viaje, deMas, hoy);
  if (tabla === null) return false;
  guardarJson(join(run, PAPELES), tabla);
  return true;
}

/** El motor de los requisitos, con la forma común de un motor suelto (`motor.ts`). */
export const MOTOR_DE_LOS_REQUISITOS: MotorSuelto<PedidoDeRequisitos> = {
  datos: datosDelMotor("requirements"),
  comprobar: comprobarPedidoDeRequisitos,
  sigue: siguePaso,
  resultado: tablaDeCara,
  // Una llamada al de los papeles.
  llamadas: () => ({ papers: 1 }),
  // Con su otra llamada y sus vueltas, si su puerta lo devuelve.
  llamadasComoMucho: () => comoMuchoDe({ papers: 1 }, { papers: VUELTAS }),
  impacto: (pedido, deUnaLlamada) => ({
    seat: loQueCostaria({ papers: 1 }, deUnaLlamada),
    seat_at_most: loQueCostaria(comoMuchoDe({ papers: 1 }, { papers: VUELTAS }), deUnaLlamada),
    questions: celdasDe(entendidoDeLosRequisitos(pedido), deMasDe(pedido)).length,
  }),
  // Una vuelta por puesto (la primera y dos de vuelta) y una más para recoger.
  pasos: VUELTAS + 2,
  // Un viaje que empieza no tiene aún transporte elegido: sin países de más.
  pideLoMismo: (pedida, viaje) => pideLoMismo(pedida, viaje),
  alViaje: (carpeta, _pedida, run, viaje, hoy) => llevarAlRun(carpeta, run, viaje, [], hoy),
};

// ---------- lo de antes del 17.1, con su nombre: las pruebas y la puerta lo llaman así

export function carpetaDeConsultas(mesa: string, dueno: string): string {
  return carpetaDeLasConsultas(mesa, dueno, MOTOR_DE_LOS_REQUISITOS.datos);
}

export function carpetaDeLaConsulta(mesa: string, dueno: string, n: number): string {
  return carpetaDeUnaConsulta(mesa, dueno, MOTOR_DE_LOS_REQUISITOS.datos, n);
}

/** Las consultas de un dueño, de la primera a la última. */
export const consultasDe = (mesa: string, dueno: string): number[] =>
  numerosDe(mesa, dueno, MOTOR_DE_LOS_REQUISITOS.datos);

/**
 * Abre una consulta con el adelante del viajero: mira lo pedido y su tope al día, guarda lo pedido y el botón con su
 * techo, y devuelve su número. No lanza nada: eso es `llevarRequisitos`.
 */
export function pedirRequisitos(o: {
  mesa: string;
  dueno: string;
  pedido: unknown;
  techo: number | null;
  hoy: Date;
}): ConsultaPedida {
  return pedirConsulta({ motor: MOTOR_DE_LOS_REQUISITOS, ...o });
}

export type EstadoDeLaConsulta = Paso;

export const sigueRequisitos = (carpeta: string, hoy: Date): Paso =>
  sigueConsulta(MOTOR_DE_LOS_REQUISITOS, carpeta, hoy);

export type AlLlevarLosRequisitos = { tope?: Tope; hoy?: () => Date };

/** Lleva una consulta hasta su tabla o hasta que se para (`llevarConsulta`). */
export const llevarRequisitos = (carpeta: string, lanzador: Lanzador, o: AlLlevarLosRequisitos = {}): Promise<Paso> =>
  llevarConsulta(MOTOR_DE_LOS_REQUISITOS, carpeta, lanzador, o);

/** Cómo está una consulta, para su dueño: lo pedido, por dónde va, su tabla (`papers`) y lo gastado. */
export type ConsultaDeCara = ConsultaDeCaraComun & { asked: PedidoDeRequisitos; papers: DeLosPapeles | null };

export const consultaDeCara = (mesa: string, dueno: string, n: number, enMarcha: boolean): ConsultaDeCara | null =>
  consultaDeCaraComun(MOTOR_DE_LOS_REQUISITOS, mesa, dueno, n, enMarcha) as ConsultaDeCara | null;
