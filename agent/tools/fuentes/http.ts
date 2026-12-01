// La única salida a internet de las fuentes. Las claves no están en el código ni en el repositorio: se leen del
// entorno y, donde un proxy las pone solo, viaja un valor de relleno que el proxy cambia por la de verdad.

import { OTRA_VEZ_A_UNA_FUENTE } from "../../data/fuentes.ts";

export type Pedido = {
  metodo?: "GET" | "POST";
  cuerpo?: unknown;
  cabeceras?: Record<string, string>;
  esperaMs?: number;
  /**
   * De un POST, si solo pregunta y pedirlo dos veces no cobra ni hace nada dos veces: entonces se repite tras un corte,
   * un tiempo agotado o un 5xx, como un GET. Cada POST lo dice con su marca de `POST_QUE_SE_REPITEN` (16.1).
   */
  soloPregunta?: boolean;
};

export class ErrorDeFuente extends Error {
  fuente: string;
  estado: number;

  constructor(fuente: string, estado: number, mensaje: string) {
    super(`${fuente}: ${mensaje}`);
    this.name = "ErrorDeFuente";
    this.fuente = fuente;
    this.estado = estado;
  }
}

/** La clave de una fuente, de su variable del entorno; sin ella, el relleno que cambia el proxy. */
export function clave(variable: string): string {
  return process.env[variable] || "proxy-injected";
}

export function ahora(): string {
  return new Date().toISOString();
}

/** Cuántas veces se vuelve a pedir si la fuente dice que se espere, y cuánto se espera si no dice cuánto. */
export const REINTENTOS = { veces: 3, segundos: [2, 6, 15], tope: 30 };

/** Para las pruebas: cómo se espera. */
export const reloj = { dormir: (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms)) };

/** Si la red no siguió una redirección porque se le dijo que no (con la clave dentro): no es un corte. */
function esUnaRedireccion(e: unknown): boolean {
  const causa = (e as { cause?: { message?: unknown } } | null)?.cause;
  return typeof causa?.message === "string" && /redirect/i.test(causa.message);
}

export async function pedirJson(fuente: string, url: string, p: Pedido = {}): Promise<unknown> {
  // Un pedido con cabeceras lleva la clave de su fuente: los tres enchufes la mandan así en cada pedido, y son los
  // únicos que mandan alguna (los datos abiertos salen por su propia puerta, en `tools/sitios.ts`, y sin clave). Si
  // la fuente redirigiera a otra máquina, la clave iría detrás: la red solo quita la cabecera Authorization, y estas
  // llevan su propio nombre. Por eso, con cabeceras, una redirección no se sigue: es un fallo de la fuente. Sin
  // cabeceras no viaja nada que guardar, y se pide como siempre, redirija o no.
  const conClave = Object.keys(p.cabeceras ?? {}).length > 0;
  // Las veces de más que se le ha pedido por un fallo que se pasa solo (16.1): un corte, un tiempo agotado o un 5xx.
  // Tras uno de esos, la fuente pudo hacer lo pedido aunque no llegara la respuesta: se repite un GET, o un POST que
  // solo pregunta; otro POST, no, que podría cobrarse o hacerse dos veces. Un 429 o un 503 dicen que no se hizo, y esos
  // se esperan y se repiten siempre.
  const repetible = (p.metodo ?? "GET") === "GET" || p.soloPregunta === true;
  let otra = 0;
  const otraVez = async (): Promise<boolean> => {
    if (!repetible || otra >= OTRA_VEZ_A_UNA_FUENTE.veces) return false;
    otra++;
    await reloj.dormir(OTRA_VEZ_A_UNA_FUENTE.segundos * 1000);
    return true;
  };
  for (let intento = 0; ; intento++) {
    let respuesta: Response;
    let texto: string;
    try {
      respuesta = await fetch(url, {
        method: p.metodo ?? "GET",
        headers: { "Content-Type": "application/json", ...p.cabeceras },
        body: p.cuerpo === undefined ? undefined : JSON.stringify(p.cuerpo),
        signal: AbortSignal.timeout(p.esperaMs ?? 60_000),
        ...(conClave ? { redirect: "error" as const } : {}),
      });
      texto = await respuesta.text();
    } catch (e) {
      // Una redirección que no se sigue no es un corte: pedirla otra vez daría lo mismo.
      if (!esUnaRedireccion(e) && (await otraVez())) continue;
      throw new ErrorDeFuente(fuente, 0, `no responde (${(e as Error).message})`);
    }
    // Si la fuente dice que se le pide demasiado seguido, se espera lo que diga, o un poco más cada vez, y se repite.
    if ((respuesta.status === 429 || respuesta.status === 503) && intento < REINTENTOS.veces) {
      const dicho = Number(respuesta.headers.get("retry-after"));
      const segundos = Number.isFinite(dicho) && dicho > 0 ? dicho : REINTENTOS.segundos[intento];
      await reloj.dormir(Math.min(segundos, REINTENTOS.tope) * 1000);
      continue;
    }
    // Un fallo suyo (un 5xx; el 503 ya se esperó arriba) se pide otra vez, una sola. Un 4xx no: se le pidió mal.
    if (respuesta.status >= 500 && respuesta.status !== 503 && (await otraVez())) continue;
    if (!respuesta.ok) throw new ErrorDeFuente(fuente, respuesta.status, texto.slice(0, 300));
    try {
      return JSON.parse(texto);
    } catch {
      throw new ErrorDeFuente(fuente, respuesta.status, "la respuesta no es JSON");
    }
  }
}

// Ayudas para leer respuestas de fuera sin fiarse de su forma.
export type Objeto = Record<string, unknown>;

export function objeto(v: unknown): Objeto {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Objeto) : {};
}

export function lista(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

export function texto(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}

export function numero(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/**
 * Un enlace que manda una fuente, para ponerlo delante del viajero: solo una dirección https entera, sin usuario ni
 * clave dentro. Cualquier otra cosa (otro protocolo, una dirección a medias, algo que no es un texto) no es un
 * enlace: null. Vuelve como la entiende quien la abre, no como venía escrita.
 */
export function enlace(v: unknown): string | null {
  if (typeof v !== "string") return null;
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return null;
  }
  return u.protocol === "https:" && u.username === "" && u.password === "" ? u.href : null;
}
