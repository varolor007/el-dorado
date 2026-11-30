// El camino de las acciones de la casa (16.2): el único por el que se hace una acción, la pida la web o el conductor.
// La lista de las acciones, con lo que pide cada una, lo que comprueba y si gasta, está en `agent/data/acciones.ts`;
// lo que hace cada una es el código que ya lo hacía (la puerta le da sus hechuras, `Hechuras`), sin pasar por HTTP.
//
// Lo que decide la casa, y nadie más: una acción que gasta no se hace sin el botón del viajero para ESA acción.
//
// - Por la web (`porLaWeb`), la petición es el botón: la web solo la manda cuando el viajero pulsa, con su sesión, y
//   las que tienen un paso antes (lo que costaría) lo llevan en su cuerpo (`go`, `go_ahead`), como siempre.
// - Por el conductor (`hacer`), nunca: lo que gasta no se hace. Se devuelve que espera tu botón, con lo que cambiaría y
//   lo que costaría, y queda guardado un botón para esa acción con eso mismo, que caduca y vale una sola vez.
// - El viajero lo pulsa (`pulsar`), con su techo si lo da: solo su dueño, solo si no ha caducado y solo si el viaje
//   sigue enseñando la versión que tenía. Entonces se hace, por el mismo camino que la web.
//
// Así, quien pide no se puede saltar la comprobación: el conductor no tiene cómo dar el botón, y el botón solo lo da
// quien tiene la sesión del viajero.
//
// La receta.
//
// Para añadir una acción:
// 1. Su fila en `ACCIONES` (`agent/data/acciones.ts`): su clave en inglés, qué hace en una línea en inglés (la lee el
//    conductor), lo que pide campo a campo con su forma, en qué momentos del viaje, lo que comprueba, si gasta y de
//    dónde sale lo que costaría, y lo que deja. Si aún no se construye: `estado: "to_build"` y su punto del plan.
// 2. Su hechura en la puerta (`hechuras` en `puerta_a_la_web.ts`): la función que la hace, que mira lo suyo y lanza un
//    `FalloDeAccion` con su clave si no vale. Si gasta, también lo que costaría, sin cambiar nada (`impacto`).
// 3. Si la pide la web, su ruta en `claveDeLaRuta` de la puerta, y su `ruta` en la lista.
// 4. Su prueba: la batería mira que toda acción construida tiene su hechura, que toda la que gasta tiene su impacto, y
//    que ninguna que gasta se hace por el conductor sin el botón (`tests/code/acciones.test.ts`).
//
// Cómo la usa quien venga después:
// - El conductor (16.3) recibe la lista (`ACCIONES` con `estado: "built"`, o `paraElConductor()`), elige una y la pide
//   con `puerta.acciones.hacer(clave, quien, { viaje, pedido })`. Antes puede preguntar si vale con `comprobar`. Lo que
//   vuelve es `hecho: true` con la respuesta (la misma que le daría la web), `hecho: false` con su clave (`por`), o que
//   espera tu botón (`por: "your_button"`), con el botón y el impacto: eso es lo que el conductor le dice al viajero.
// - El chat en la web (16.4) enseña ese impacto y el botón; al pulsarlo, la web manda el botón a la casa, que llama a
//   `pulsar(quien, boton, { techo })`. Lo que espera del viajero (también los botones) sale de la acción
//   `waiting_for_you`. Los mandos de la web siguen yendo por sus rutas, que pasan por `porLaWeb`.

import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { ACCIONES, accionDe, BOTONES, type Accion, type Campo, type Forma } from "../data/acciones.ts";
import type { Cuenta } from "./cuentas.ts";
import { guardarJson } from "./mesa.ts";

/** Por qué no se hace una acción: su estado (como el de HTTP) y su clave, y lo que se dice además. */
export class FalloDeAccion extends Error {
  estado: number;
  mas: Record<string, unknown>;
  constructor(estado: number, clave: string, mas: Record<string, unknown> = {}) {
    super(clave);
    this.estado = estado;
    this.mas = mas;
  }
}

export type Respuesta = { estado: number; cuerpo: unknown };

/** Quien pide: la cuenta del viajero (la de su sesión), y desde dónde, resumido, si se sabe. */
export type Quien = { cuenta: Cuenta; cliente?: string | null };

/** Dónde y con qué: el viaje, si la acción es de uno, y lo pedido, con los campos de su fila. */
export type Donde = { viaje?: string | null; pedido?: unknown };

/** Lo que cambiaría y lo que costaría una acción que gasta, sin gastar ni cambiar nada. */
export type Impacto = { gasta: boolean; impacto: Record<string, unknown> };

/** Lo que el camino sabe hacer, dado por quien tiene la casa (la puerta a la web). */
export type Hechuras<P> = {
  mesa: string;
  hoy: () => Date;
  /** La petición de una acción, como la haría la web por su ruta, sin HTTP. */
  peticion: (a: Accion, quien: Quien, viaje: string | null, cuerpo: Record<string, unknown>) => P;
  /** Lo que hace cada acción construida: lo mismo que hoy llaman las rutas. */
  hacer: Record<string, (p: P) => Respuesta | Promise<Respuesta>>;
  /** Lo que cambiaría y costaría cada acción que gasta. */
  impacto: Record<string, (p: P) => Impacto>;
  /** Lo que la casa comprueba antes, de lo que dice su fila: lanza `FalloDeAccion`. */
  comprobar: (a: Accion, p: P) => void;
  /** La versión del viaje que se enseña, para que un botón no valga sobre otra; null sin viaje. */
  versionDe: (p: P) => number | null;
};

/** Lo que vuelve de pedir una acción por el camino. */
export type Hecho =
  | { hecho: true; clave: string; respuesta: Respuesta }
  | { hecho: false; clave: string; por: string; estado: number; mas: Record<string, unknown> }
  | { hecho: false; clave: string; por: "your_button"; estado: 202; espera: BotonDeCara };

/** Un botón que espera al viajero: de qué acción, de qué viaje, lo que cambiaría y costaría, y hasta cuándo vale. */
export type BotonDeCara = {
  button: string;
  action: string;
  trip: string | null;
  impact: Record<string, unknown>;
  expires: string;
};

type BotonGuardado = {
  id: string;
  dueno: string;
  clave: string;
  viaje: string | null;
  pedido: Record<string, unknown>;
  version: number | null;
  impacto: Record<string, unknown>;
  cuando: string;
  caduca: string;
};

export type Camino<P> = {
  /** Las claves de las acciones construidas, en el orden de la lista. */
  claves: () => string[];
  /** Si una acción vale ahora, sin hacerla: lo que mira el camino y lo que mira la casa antes de cualquier acción. */
  comprobar: (
    clave: string,
    quien: Quien,
    donde?: Donde,
  ) => { vale: true; gasta: boolean } | { vale: false; por: string; estado: number; mas: Record<string, unknown> };
  /** Pide una acción, como el conductor: lo que gasta no se hace, y espera el botón del viajero. */
  hacer: (clave: string, quien: Quien, donde?: Donde) => Promise<Hecho>;
  /** El botón del viajero para una acción que esperaba: se hace por el mismo camino que la web. */
  pulsar: (quien: Quien, boton: string, o?: { techo?: number | null }) => Promise<Hecho>;
  /** Los botones que esperan al viajero, de un viaje o de todos. */
  botones: (quien: Quien, viaje?: string | null) => BotonDeCara[];
  /** Por la web: la ruta es el botón. Lanza `FalloDeAccion`, que la puerta dice con su estado. */
  porLaWeb: (clave: string, p: P) => Respuesta | Promise<Respuesta>;
};

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function deLaForma(v: unknown, forma: Forma): boolean {
  switch (forma) {
    case "text":
      return typeof v === "string";
    case "number":
      return typeof v === "number" && Number.isFinite(v);
    case "integer":
      return typeof v === "number" && Number.isInteger(v);
    case "boolean":
      return typeof v === "boolean";
    case "object":
      return objeto(v);
    case "list":
      return Array.isArray(v);
    case "country":
      return typeof v === "string" && /^[A-Za-z]{2}$/.test(v);
    case "date":
      return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
    case "any":
      return true;
  }
}

/** El primer campo de lo pedido que no cuadra con lo que pide la acción: de más, que falta o de otra forma. */
export function campoQueNoVale(a: Accion, pedido: Record<string, unknown>): string | null {
  const campos = new Map<string, Campo>(a.pide.map((c) => [c.campo, c]));
  for (const k of Object.keys(pedido)) if (!campos.has(k)) return k;
  for (const c of a.pide) {
    const v = pedido[c.campo];
    if (v === undefined || (v === null && c.nulo === true)) {
      if (c.obligatorio) return c.campo;
      continue;
    }
    if (!deLaForma(v, c.forma)) return c.campo;
    if (c.forma === "list" && c.de !== undefined && !(v as unknown[]).every((x) => deLaForma(x, c.de as Forma)))
      return c.campo;
  }
  return null;
}

/** Lo que el conductor no puede poner en lo pedido: el techo y el botón son del viajero, y van con su botón. */
const DEL_VIAJERO = new Set(["ceiling", "go", "go_ahead"]);

/** Lo más que pesa lo pedido en una acción, como lo que manda la web en una petición. */
const PESO_DE_LO_PEDIDO = 64 * 1024;

const ID_DE_BOTON = /^[0-9a-f]{24}$/;
const DUENO = /^[A-Za-z0-9_-]{1,128}$/;

/** Las acciones construidas, como se le dan al conductor: su clave, qué hace, lo que pide y si gasta. */
export function paraElConductor(): Pick<Accion, "clave" | "que" | "necesita" | "pide" | "gasta" | "lee" | "deja">[] {
  return ACCIONES.filter((a) => a.estado === "built").map((a) => ({
    clave: a.clave,
    que: a.que,
    necesita: a.necesita,
    // El techo no lo pide el conductor: va con el botón del viajero.
    pide: a.pide.filter((c) => !DEL_VIAJERO.has(c.campo)),
    gasta: a.gasta,
    lee: a.lee,
    deja: a.deja,
  }));
}

export function caminoDeLasAcciones<P>(h: Hechuras<P>): Camino<P> {
  const construidas = ACCIONES.filter((a) => a.estado === "built");
  for (const a of construidas) {
    if (h.hacer[a.clave] === undefined) throw new Error(`la acción ${a.clave} no tiene quien la haga`);
    if (a.gasta !== "never" && h.impacto[a.clave] === undefined)
      throw new Error(`la acción ${a.clave} gasta y no dice lo que costaría`);
  }

  const carpetaDeBotones = (dueno: string): string => {
    if (!DUENO.test(dueno)) throw new FalloDeAccion(404, "not_found");
    return join(resolve(h.mesa), "botones", dueno);
  };

  /** Los botones de un dueño que siguen valiendo; los caducados se quitan. */
  function vivos(dueno: string): BotonGuardado[] {
    const carpeta = carpetaDeBotones(dueno);
    if (!existsSync(carpeta)) return [];
    const ahora = h.hoy().getTime();
    const suyos: BotonGuardado[] = [];
    for (const nombre of readdirSync(carpeta)) {
      if (!/^[0-9a-f]{24}\.json$/.test(nombre)) continue;
      const ruta = join(carpeta, nombre);
      try {
        const b = JSON.parse(readFileSync(ruta, "utf8")) as BotonGuardado;
        if (Date.parse(b.caduca) > ahora && b.dueno === dueno) suyos.push(b);
        else rmSync(ruta, { force: true });
      } catch {
        rmSync(ruta, { force: true });
      }
    }
    return suyos.sort((a, b) => a.cuando.localeCompare(b.cuando));
  }

  const deCara = (b: BotonGuardado): BotonDeCara => ({
    button: b.id,
    action: b.clave,
    trip: b.viaje,
    impact: b.impacto,
    expires: b.caduca,
  });

  /** Lo de dentro de todo camino: lo que gasta, solo con el botón del viajero; y la acción, por su hechura. */
  function conSuBoton(a: Accion, p: P, boton: "web" | "pulsado" | null): Respuesta | Promise<Respuesta> {
    if (a.estado !== "built") throw new FalloDeAccion(501, "not_built");
    if (a.gasta !== "never" && boton === null) throw new FalloDeAccion(409, "your_button");
    return h.hacer[a.clave](p);
  }

  /** Lo pedido por el conductor, mirado contra su fila: un objeto, con sus campos y nada del viajero. */
  function preparar(
    clave: string,
    quien: Quien,
    donde: Donde,
  ): { a: Accion; p: P } | { por: string; estado: number; mas: Record<string, unknown> } {
    const a = accionDe(clave);
    if (a === null) return { por: "unknown_action", estado: 404, mas: {} };
    if (a.estado !== "built")
      return { por: "not_built", estado: 501, mas: a.punto === undefined ? {} : { point: a.punto } };
    const crudo = donde.pedido ?? {};
    if (!objeto(crudo)) return { por: "bad_request", estado: 400, mas: {} };
    const pedido = Object.fromEntries(Object.entries(crudo).filter(([k]) => !DEL_VIAJERO.has(k)));
    if (JSON.stringify(pedido).length > PESO_DE_LO_PEDIDO) return { por: "too_large", estado: 413, mas: {} };
    const campo = campoQueNoVale(a, pedido);
    if (campo !== null) return { por: "bad_request", estado: 400, mas: { field: campo } };
    const viaje = a.necesita === "trip" ? (donde.viaje ?? null) : null;
    if (a.necesita === "trip" && (typeof viaje !== "string" || viaje === ""))
      return { por: "not_found", estado: 404, mas: {} };
    const p = h.peticion(a, quien, viaje, pedido);
    try {
      h.comprobar(a, p);
    } catch (error) {
      if (error instanceof FalloDeAccion) return { por: error.message, estado: error.estado, mas: error.mas };
      throw error;
    }
    return { a, p };
  }

  const rechazo = (clave: string, error: unknown): Hecho => {
    if (error instanceof FalloDeAccion)
      return { hecho: false, clave, por: error.message, estado: error.estado, mas: error.mas };
    throw error;
  };

  async function hacerla(a: Accion, p: P, boton: "pulsado" | null): Promise<Hecho> {
    try {
      return { hecho: true, clave: a.clave, respuesta: await conSuBoton(a, p, boton) };
    } catch (error) {
      return rechazo(a.clave, error);
    }
  }

  return {
    claves: () => construidas.map((a) => a.clave),

    comprobar(clave, quien, donde = {}) {
      const r = preparar(clave, quien, donde);
      if ("por" in r) return { vale: false, ...r };
      if (r.a.gasta !== "always" && r.a.gasta !== "per_impact") return { vale: true, gasta: false };
      try {
        return { vale: true, gasta: h.impacto[r.a.clave](r.p).gasta };
      } catch (error) {
        if (error instanceof FalloDeAccion)
          return { vale: false, por: error.message, estado: error.estado, mas: error.mas };
        throw error;
      }
    },

    async hacer(clave, quien, donde = {}) {
      const r = preparar(clave, quien, donde);
      if ("por" in r) return { hecho: false, clave, ...r };
      const { a, p } = r;
      if (a.gasta === "never") return hacerla(a, p, null);
      let imp: Impacto;
      try {
        imp = h.impacto[a.clave](p);
      } catch (error) {
        return rechazo(a.clave, error);
      }
      // Un cambio que no rehace a ningún asiento no gasta: se hace sin botón, como por la web.
      if (a.gasta === "per_impact" && !imp.gasta) return hacerla(a, p, "pulsado");
      const dueno = quien.cuenta.id;
      if (vivos(dueno).length >= BOTONES.deUnaCuenta)
        return { hecho: false, clave, por: "too_many_buttons", estado: 429, mas: {} };
      const ahora = h.hoy();
      const crudo = objeto(donde.pedido) ? donde.pedido : {};
      const b: BotonGuardado = {
        id: randomBytes(12).toString("hex"),
        dueno,
        clave,
        viaje: a.necesita === "trip" ? (donde.viaje ?? null) : null,
        pedido: Object.fromEntries(Object.entries(crudo).filter(([k]) => !DEL_VIAJERO.has(k))),
        version: h.versionDe(p),
        impacto: { action: clave, spends: true, cost_from: a.coste, ...imp.impacto },
        cuando: ahora.toISOString(),
        caduca: new Date(ahora.getTime() + BOTONES.minutos * 60_000).toISOString(),
      };
      mkdirSync(carpetaDeBotones(dueno), { recursive: true, mode: 0o700 });
      guardarJson(join(carpetaDeBotones(dueno), `${b.id}.json`), b);
      return { hecho: false, clave, por: "your_button", estado: 202, espera: deCara(b) };
    },

    async pulsar(quien, boton, o = {}) {
      const dueno = quien.cuenta.id;
      const nada: Hecho = { hecho: false, clave: "", por: "no_button", estado: 404, mas: {} };
      if (typeof boton !== "string" || !ID_DE_BOTON.test(boton)) return nada;
      const ruta = join(carpetaDeBotones(dueno), `${boton}.json`);
      // Lo que no es suyo, o ya no está, es lo mismo para quien pulsa: no hay tal botón.
      const b = vivos(dueno).find((x) => x.id === boton);
      if (b === undefined) return nada;
      // Vale una sola vez: se quita antes de hacer nada.
      rmSync(ruta, { force: true });
      const a = accionDe(b.clave);
      if (a === null) return { ...nada, clave: b.clave };
      const techo = o.techo;
      if (techo !== undefined && techo !== null && !(typeof techo === "number" && Number.isFinite(techo) && techo > 0))
        return { hecho: false, clave: a.clave, por: "bad_ceiling", estado: 400, mas: {} };
      const cuerpo: Record<string, unknown> = {
        ...b.pedido,
        ...(techo === undefined || !a.pide.some((c) => c.campo === "ceiling") ? {} : { ceiling: techo }),
        ...(a.boton === undefined ? {} : { [a.boton]: true }),
      };
      const p = h.peticion(a, quien, b.viaje, cuerpo);
      let version: number | null;
      try {
        version = h.versionDe(p);
      } catch (error) {
        return rechazo(a.clave, error);
      }
      if (version !== b.version) return { hecho: false, clave: a.clave, por: "stale_button", estado: 409, mas: {} };
      return hacerla(a, p, "pulsado");
    },

    botones(quien, viaje = null) {
      return vivos(quien.cuenta.id)
        .filter((b) => viaje === null || b.viaje === viaje)
        .map(deCara);
    },

    porLaWeb(clave, p) {
      const a = accionDe(clave);
      if (a === null) throw new FalloDeAccion(404, "not_found");
      return conSuBoton(a, p, "web");
    },
  };
}
