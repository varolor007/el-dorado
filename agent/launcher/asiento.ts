// Cómo se lanza un asiento: la casa le monta su puesto, le manda la orden que lo abre, espera hasta su tope y, al
// volver, pasa la puerta de todos. Quién piensa en el asiento se le pasa de fuera (el lanzador): así se prueba con uno
// inventado, sin gastar, y el de verdad se enchufa cuando el PM lo decida.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { LANZAMIENTOS_A_LA_VEZ, VARIABLE_DE_LOS_LANZAMIENTOS } from "../data/pasos.ts";
import { puertaMetodo, type VeredictoDelMetodo } from "../gates/puerta_metodo.ts";
import { abiertas, intentadas, leerConsultadoEnSusVueltas } from "./consultado.ts";
import { leerSello, type Puesto } from "./puesto.ts";

const ORDEN = resolve(import.meta.dirname, "..", "contracts", "common", "LAUNCH.md");

/**
 * Lo que gasta un asiento de la clave del viajero: sus turnos, lo que leyó y escribió la IA, y lo que cuesta. Si es
 * de un asiento cortado (`cortado`), es lo que se contó hasta el corte: lo de la vuelta que estaba en marcha puede
 * no estar dentro (14.7).
 */
export type Gasto = { turnos: number; entrada: number; salida: number; usd: number; cortado?: true };

/**
 * Lo que dice un lanzador mientras trabaja (14.7): lo gastado hasta ahora y lo más que puede estar gastando aún sin
 * que se haya contado (la vuelta en marcha), en dólares; `cota` es null si eso no se puede acotar.
 */
export type AlContar = (gasto: Gasto, cota: number | null) => void;

/**
 * Lo que hace trabajar al asiento: recibe la orden y vuelve cuando el asiento ha acabado, con lo que gastó si lo
 * sabe. Si falla, lanza un error, que puede llevar en `gasto` lo que gastó hasta entonces. Si se le acaba el tope,
 * la casa se lo avisa por la señal, para que corte y no siga gastando. Si sabe, va diciendo lo gastado por `alContar`.
 */
export type Lanzador = (
  orden: string,
  puesto: Puesto,
  corte?: AbortSignal,
  alContar?: AlContar,
) => Promise<Gasto | void>;

/**
 * El tope de un asiento, y lo que se le deja, después de cortarlo, para acabar de cerrar y decir lo que gastó: unos
 * segundos (`gracia`), y no más. Lo que diga después ya no se espera.
 */
export type Tope = { segundos: number; gracia?: number };

/** Lo que se espera a un asiento cortado para que diga lo que gastó, si su tope no dice otra cosa (14.7). */
export const GRACIA_AL_CORTAR = { segundos: 8 };

/**
 * El error con el que acaba un lanzador cortado (por tiempo, por el aviso de la casa o por pasar de su tope de
 * internet): lleva lo gastado hasta el corte, marcado como de un asiento cortado, y, si se puede acotar, lo más que
 * pudo quedar sin contar (`cota`, en dólares). Sin gasto que valga, es un error como cualquiera.
 */
export function errorDeUnCortado(mensaje: string, gasto: Gasto | null, cota: number | null): Error {
  if (gasto === null || !gastoQueVale(gasto)) return new Error(mensaje);
  const vale = typeof cota === "number" && Number.isFinite(cota) && cota >= 0;
  return Object.assign(new Error(mensaje), { gasto: { ...gasto, cortado: true as const }, cota: vale ? cota : null });
}

/**
 * Un fallo que no se pasa solo (16.1): volver a llamar al asiento daría lo mismo. Lo dice quien lo lanza, marcando su
 * error, y no se adivina por el texto: falta el token o no se admite, se acabó el límite de uso de la cuenta, no se
 * conoce el modelo, el material no se sabe mandar, falta el precio, salió a internet sin tenerlo o pasó de sus topes.
 * Lo que no lleva la marca (no contestó, el proceso murió, se le acabó el tiempo, el filtro del modelo) se pasa solo.
 */
export function sinRemedio<E extends Error>(e: E): E {
  return Object.assign(e, { sinRemedio: true as const });
}

/** Si un error lleva la marca de los que no se pasan solos. */
export function esSinRemedio(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { sinRemedio?: unknown }).sinRemedio === true;
}

/** Un error nuevo que lleva la marca del de antes, si la llevaba: al envolver un fallo, su clase no se pierde. */
export function conSuClase<E extends Error>(nuevo: E, antes: unknown): E {
  return esSinRemedio(antes) ? sinRemedio(nuevo) : nuevo;
}

// Lo que tiene en marcha esta casa, contando todo lo que lanza, por delante y por detrás (16.1): quien llega cuando
// no hay hueco, espera a que alguien acabe. El hueco se pasa de mano en mano, en el orden en que se pidió.
//
// La cuenta vive en este módulo: es de cada proceso, no de toda la casa. La orden de la terminal y el servidor, si
// corren a la vez sobre la misma máquina, llevan cada uno la suya, y entre los dos pueden lanzar el doble. No se lleva
// a la mesa con un cerrojo: lo que se pide es no correr los dos a la vez.
let enMarcha = 0;
const enCola: (() => void)[] = [];

/** Cuántos lanzamientos a la vez deja la casa: los de partida, o menos si lo dice el entorno. Nunca más. */
export function lanzamientosALaVez(entorno: Record<string, string | undefined> = process.env): number {
  const dicho = Number(entorno[VARIABLE_DE_LOS_LANZAMIENTOS]);
  return Number.isInteger(dicho) && dicho >= 1 ? Math.min(dicho, LANZAMIENTOS_A_LA_VEZ) : LANZAMIENTOS_A_LA_VEZ;
}

/** Espera su hueco; dice si tuvo que esperarlo (otro se lo pasó al acabar) o lo tuvo al llegar. */
async function suHueco(): Promise<boolean> {
  if (enMarcha < lanzamientosALaVez()) {
    enMarcha++;
    return false;
  }
  await new Promise<void>((r) => enCola.push(r));
  return true;
}

function dejarSuHueco(): void {
  const siguiente = enCola.shift();
  if (siguiente !== undefined) siguiente();
  else enMarcha = Math.max(0, enMarcha - 1);
}

export type Resultado = {
  puesto: Puesto;
  tardoMs: number;
  fueraDeTope: boolean;
  error: string | null;
  /** Lo que gastó, si el lanzador lo dijo y son números que valen; si no, null: no se sabe. */
  gasto: Gasto | null;
  /** De un asiento cortado: lo más que pudo quedar sin contar, en dólares, si el lanzador lo dijo; si no, null. */
  cota: number | null;
  /** Se le cortó desde fuera, por la señal que se le pasó (la casa, al llegar al techo): no por su tope. */
  cortadoDeFuera: boolean;
  /**
   * Si no acabó bien por algo que puede pasarse solo (16.1): no contestó, falló sin la marca de los que no tienen
   * remedio, o se le acabó su tope de tiempo. Lo que cortó la casa por el techo del viajero no se pasa solo.
   */
  sePasaSolo: boolean;
  metodo: VeredictoDelMetodo;
};

const cuenta = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

/** Un gasto vale si cada número suyo es un número de verdad y no baja de cero. */
export function gastoQueVale(g: unknown): g is Gasto {
  if (typeof g !== "object" || g === null) return false;
  const x = g as Record<string, unknown>;
  return cuenta(x.turnos) && cuenta(x.entrada) && cuenta(x.salida) && cuenta(x.usd);
}

/**
 * La orden que abre un asiento: el texto fijo del contrato común, que va entre su contrato y su material. Es la
 * misma para todos: de qué puesto es lo dice lo que la acompaña.
 */
export function ordenDeApertura(): string {
  const texto = readFileSync(ORDEN, "utf8");
  const corte = texto.indexOf("\n---\n");
  if (corte < 0) throw new Error("la orden de apertura no tiene su raya de corte");
  return texto.slice(corte + 5).trim();
}

/**
 * Recoge un asiento que ya trabajó: pasa la puerta de todos sobre su puesto, con las páginas que abrió de verdad y
 * las que intentó abrir sin conseguirlo, de la memoria de lo consultado que guardó la casa en el run.
 */
export function recogerAsiento(p: Puesto): VeredictoDelMetodo {
  // Con lo que abrió en sus vueltas de antes: corregir una entrega no obliga a abrir otra vez la misma página.
  const consultado = leerConsultadoEnSusVueltas(p);
  return puertaMetodo(p.carpeta, leerSello(p), abiertas(consultado), intentadas(consultado));
}

/** El gasto que dice un lanzador, si vale: con su marca de cortado, si la lleva, y sin nada más. */
function gastoDicho(g: unknown): Gasto | null {
  if (!gastoQueVale(g)) return null;
  const limpio: Gasto = { turnos: g.turnos, entrada: g.entrada, salida: g.salida, usd: g.usd };
  return g.cortado === true ? { ...limpio, cortado: true } : limpio;
}

/** Lo que lleva colgado el error de un lanzador: su gasto y, si es de un cortado, su cota. */
function deSuError(e: unknown): { gasto: Gasto | null; cota: number | null } {
  const x = (typeof e === "object" && e !== null ? e : {}) as { gasto?: unknown; cota?: unknown };
  const gasto = gastoDicho(x.gasto);
  const cota = x.cota;
  const vale = gasto?.cortado === true && typeof cota === "number" && Number.isFinite(cota) && cota >= 0;
  return { gasto, cota: vale ? cota : null };
}

/**
 * Lo que se le puede pasar al lanzar: una señal para cortarlo desde fuera, que se trata como su tope (se le avisa y
 * se le deja la gracia para decir lo gastado), quién escucha lo que va gastando, y si aún se puede gastar, que se mira
 * otra vez si tuvo que esperar su hueco: mientras esperaba, otros pudieron llegar al techo del viajero.
 */
export type AlLanzar = {
  corte?: AbortSignal;
  alContar?: AlContar;
  puedeEmpezar?: () => boolean;
  /** Se le avisa cuando arranca de verdad, ya con su hueco: hasta entonces, espera su turno y no gasta. */
  alEmpezar?: () => void;
};

/** Por qué no arrancó un asiento que esperaba su hueco. */
export const SIN_EMPEZAR = "no arrancó: mientras esperaba su hueco, lo gastado llegó al techo del viajero";

export async function lanzarAsiento(p: Puesto, lanzador: Lanzador, tope: Tope, o: AlLanzar = {}): Promise<Resultado> {
  const salida = join(p.carpeta, "out");
  if (!existsSync(salida) || readdirSync(salida).length > 0)
    throw new Error(`el puesto ${p.id} ya se usó: cada puesto se lanza una sola vez`);
  // Espera su hueco en la casa antes de empezar: su tope cuenta desde que trabaja, no desde que espera.
  const espero = await suHueco();
  try {
    // Si esperó su hueco, se mira otra vez si se puede gastar: mientras esperaba, otros pudieron llegar al techo. Si
    // no, no arranca: no gasta nada, y es como si la casa le hubiera cortado por el techo, que no se pasa solo. Lo que
    // tuvo su hueco al llegar arranca con lo que se miró al lanzarlo, como los de su misma tanda.
    if (espero && o.puedeEmpezar !== undefined && !o.puedeEmpezar())
      return {
        puesto: p,
        tardoMs: 0,
        fueraDeTope: false,
        error: SIN_EMPEZAR,
        gasto: { turnos: 0, entrada: 0, salida: 0, usd: 0 },
        cota: null,
        cortadoDeFuera: true,
        sePasaSolo: false,
        metodo: recogerAsiento(p),
      };
    o.alEmpezar?.();
    return await lanzarEnSuHueco(p, lanzador, tope, o);
  } finally {
    dejarSuHueco();
  }
}

async function lanzarEnSuHueco(p: Puesto, lanzador: Lanzador, tope: Tope, o: AlLanzar): Promise<Resultado> {
  const empieza = Date.now();
  let remedio = true;
  let error: string | null = null;
  let fueraDeTope = false;
  let gasto: Gasto | null = null;
  let cota: number | null = null;
  let reloj: NodeJS.Timeout | undefined;
  const corte = new AbortController();
  let deFuera = false;
  let alCortarDeFuera: (() => void) | undefined;
  const limite = new Promise<"tope">((resuelve) => {
    reloj = setTimeout(() => {
      fueraDeTope = true;
      // Al asiento se le avisa de que se acabó su tiempo: lo que gaste después ya no lo espera nadie.
      corte.abort();
      resuelve("tope");
    }, tope.segundos * 1000);
    alCortarDeFuera = () => {
      if (fueraDeTope) return;
      deFuera = true;
      corte.abort();
      resuelve("tope");
    };
    if (o.corte?.aborted) alCortarDeFuera();
    else o.corte?.addEventListener("abort", alCortarDeFuera, { once: true });
  });
  // Lo que diga mientras trabaja vale hasta que acaba o se le corta: lo de después ya no lo escucha nadie.
  let escucha = true;
  const alContar: AlContar | undefined =
    o.alContar === undefined
      ? undefined
      : (g, c) => {
          if (!escucha || corte.signal.aborted || !gastoQueVale(g)) return;
          try {
            o.alContar?.(g, typeof c === "number" && Number.isFinite(c) && c >= 0 ? c : null);
          } catch {
            // Quien escucha no rompe al asiento.
          }
        };
  // Lo que hace el lanzador, dicho siempre como un valor: así se le puede seguir esperando después del corte.
  type Acabado = { bien: true; dicho: Gasto | void } | { bien: false; e: unknown };
  const marcha: Promise<Acabado> = (async () => lanzador(ordenDeApertura(), p, corte.signal, alContar))().then(
    (dicho) => ({ bien: true, dicho }),
    (e: unknown) => ({ bien: false, e }),
  );
  try {
    let acabo = await Promise.race([marcha, limite]);
    if (acabo === "tope") {
      // Cortado: se le deja un poco para cerrar y decir lo que gastó hasta ahí (14.7), con su tope, y no más.
      let espera: NodeJS.Timeout | undefined;
      const gracia = new Promise<"tope">((resuelve) => {
        espera = setTimeout(() => resuelve("tope"), (tope.gracia ?? GRACIA_AL_CORTAR.segundos) * 1000);
      });
      acabo = await Promise.race([marcha, gracia]);
      clearTimeout(espera);
    }
    if (acabo !== "tope" && !fueraDeTope && !deFuera) {
      if (acabo.bien) gasto = gastoDicho(acabo.dicho);
      else {
        const e = acabo.e;
        error = e instanceof Error ? e.message : String(e);
        remedio = !esSinRemedio(e);
        // Un asiento que falla puede haber gastado antes de fallar: si el lanzador lo dice con su error, cuenta.
        ({ gasto, cota } = deSuError(e));
      }
    } else if (acabo !== "tope" && !acabo.bien) {
      // Tras el corte solo vale lo que el lanzador diga como gasto de un cortado: lo contado hasta el corte. Un
      // lanzador que vuelve como si hubiera acabado no dice qué quedó fuera, y no se le cree.
      const dicho = deSuError(acabo.e);
      if (dicho.gasto?.cortado === true) ({ gasto, cota } = dicho);
      // Si al cortarle dice que el fallo no tenía remedio (pasó de sus topes de internet), no se le vuelve a llamar.
      if (esSinRemedio(acabo.e)) remedio = false;
    }
  } finally {
    escucha = false;
    clearTimeout(reloj);
    if (alCortarDeFuera !== undefined) o.corte?.removeEventListener("abort", alCortarDeFuera);
  }
  if (fueraDeTope) error = `no acabó en su tope de ${tope.segundos} segundos`;
  if (deFuera) error = "se le cortó: lo gastado llegó al techo del viajero";
  return {
    puesto: p,
    tardoMs: Date.now() - empieza,
    fueraDeTope,
    error,
    gasto,
    cota,
    cortadoDeFuera: deFuera,
    sePasaSolo: !deFuera && remedio,
    metodo: recogerAsiento(p),
  };
}
