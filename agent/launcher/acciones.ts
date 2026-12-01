// El camino de las acciones de la casa (16.2): el único por el que se hace una acción, la pida la web o el conductor.
// La lista de las acciones, con lo que pide cada una, lo que comprueba y si gasta, está en `agent/data/acciones.ts`;
// lo que hace cada una es el código que ya lo hacía (la puerta le da sus hechuras, `Hechuras`), sin pasar por HTTP.
//
// Lo que decide la casa, y nadie más: una acción que gasta o cambia el viaje no se hace sin el botón del viajero para
// ESA acción.
//
// - Por la web (`porLaWeb`), la petición es el botón: la web solo la manda cuando el viajero pulsa, con su sesión, y
//   las que tienen un paso antes (lo que costaría) lo llevan en su cuerpo (`go`, `go_ahead`), como siempre.
// - Por el conductor (`hacer`), nunca: lo que gasta o cambia el viaje (`cambia` en su fila) no se hace, gaste o no. Se
//   devuelve que espera tu botón, con lo pedido campo a campo (`asked`, que hace el código, con tus palabras como tu
//   cita), lo que cambiaría y lo que costaría, y queda guardado un botón para esa acción con eso mismo, que caduca y
//   vale una sola vez. Lo que solo lee o solo abre algo se hace sin botón. Lo que es solo de la web (`soloWeb`, la
//   imagen de una captura) no lo pide nunca.
// - El viajero lo pulsa (`pulsar`), con su techo y lo que es suyo decir si lo da (para cuántos es el precio de su
//   vuelo) y, de un motor suelto pedido con el nombre de un sitio, el sitio que eligió en la web con ese nombre: solo
//   su dueño, solo si no ha caducado y solo si no ha cambiado nada de lo que depende (la huella del viaje: su versión,
//   lo entendido, lo elegido y su diario). Entonces se hace, por el mismo camino que la web.
//
// Así, quien pide no se puede saltar la comprobación: el conductor no tiene cómo dar el botón, y el botón solo lo da
// quien tiene la sesión del viajero.
//
// La receta.
//
// Para añadir una acción:
// 1. Su fila en `ACCIONES` (`agent/data/acciones.ts`): su clave en inglés, qué hace en una línea en inglés (la lee el
//    conductor), lo que pide campo a campo con su forma, en qué momentos del viaje, lo que comprueba, si gasta y de
//    dónde sale lo que costaría, si cambia el viaje (`cambia`: entonces el conductor la deja en un botón), si es solo
//    de la web (`soloWeb`), el campo que es la cita del viajero (`cita`), y lo que deja. Si aún no se construye:
//    `estado: "to_build"` y su punto del plan. Lo que es del viajero y va con su botón, en `CAMPOS_DEL_VIAJERO`.
// 2. Su hechura en la puerta (`hechuras` en `puerta_a_la_web.ts`): la función que la hace, que mira lo suyo y lanza un
//    `FalloDeAccion` con su clave si no vale. Si gasta, también lo que costaría, sin cambiar nada (`impacto`).
// 3. Si la pide la web, su ruta en `claveDeLaRuta` de la puerta, y su `ruta` en la lista.
// 4. Su prueba: la batería mira que toda acción construida tiene su hechura, que toda la que gasta tiene su impacto, y
//    que ninguna que gasta o cambia el viaje se hace por el conductor sin el botón (`tests/code/acciones.test.ts` y
//    `tests/code/botones_del_chat.test.ts`).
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
import {
  ACCIONES,
  accionDe,
  BOTONES,
  CAMPOS_DEL_VIAJERO,
  resumenDeLoPedido,
  TODAS_LAS_BASES,
  type Accion,
  type Campo,
  type Forma,
  type LineaDelResumen,
} from "../data/acciones.ts";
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
  /**
   * La huella de todo lo que una acción del viaje lee para hacerse (su versión, lo entendido, lo elegido y su diario):
   * un botón no vale si cambió. Null sin viaje.
   */
  huellaDe: (p: P) => string | null;
  /** Los nombres de lo que se pide por su identificador (los alojamientos y los sitios del viaje), para el resumen. */
  nombres?: (p: P) => Readonly<Record<string, string>>;
  /**
   * Las bases del viaje de la acción, en su orden, con su nombre sacado del viaje (15.7): vacío en un viaje de una
   * base o sin viaje. Con ellas, la que es de una base (`deUnaBase`) la lleva y se comprueba.
   */
  bases?: (p: P) => readonly { id: string; nombre: string }[];
};

/** Lo que vuelve de pedir una acción por el camino. */
export type Hecho =
  | { hecho: true; clave: string; respuesta: Respuesta }
  | { hecho: false; clave: string; por: string; estado: number; mas: Record<string, unknown> }
  | { hecho: false; clave: string; por: "your_button"; estado: 202; espera: BotonDeCara };

/**
 * Un botón que espera al viajero: de qué acción, de qué viaje, lo pedido campo a campo (hecho por el código), lo que
 * cambiaría y costaría, y hasta cuándo vale.
 */
export type BotonDeCara = {
  button: string;
  action: string;
  trip: string | null;
  asked: LineaDelResumen[];
  impact: Record<string, unknown>;
  expires: string;
};

type BotonGuardado = {
  id: string;
  dueno: string;
  clave: string;
  viaje: string | null;
  pedido: Record<string, unknown>;
  resumen: LineaDelResumen[];
  huella: string | null;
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
  /**
   * El botón del viajero para una acción que esperaba: se hace por el mismo camino que la web. Con su techo y, de un
   * vuelo suyo, para cuántos es el precio, si los da: son suyos.
   */
  pulsar: (
    quien: Quien,
    boton: string,
    o?: { techo?: number | null; paraCuantos?: number | null; lugar?: unknown },
  ) => Promise<Hecho>;
  /** Los botones que esperan al viajero, de un viaje o de todos. */
  botones: (quien: Quien, viaje?: string | null) => BotonDeCara[];
  /** Por la web: la ruta es el botón. Lanza `FalloDeAccion`, que la puerta dice con su estado. */
  porLaWeb: (clave: string, p: P) => Respuesta | Promise<Respuesta>;
};

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** La base de una acción de una base, ya comprobada: una de la lista del viaje, o todas; y cuántas tiene el viaje. */
type BaseDeLaAccion = { todas: true; de: number } | { todas: false; de: number; id: string; nombre: string };

/**
 * Lo que el botón dice de las bases (15.7): la única que se toca, por su nombre, y cuántas tiene el viaje (las demás
 * no se tocan); o que es en todas. Nada en un viaje de una base.
 */
const lasBasesDeCara = (b: BaseDeLaAccion | null): Record<string, unknown> =>
  b === null ? {} : { bases: b.todas ? { of: b.de, all: true } : { of: b.de, only: { id: b.id, name: b.nombre } } };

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
    if (c.lista !== undefined) {
      const lista = new Set(c.lista.map(comoEnLaLista));
      const valores = Array.isArray(v) ? v : [v];
      if (!valores.every((x) => typeof x === "string" && lista.has(comoEnLaLista(x)))) return c.campo;
    }
  }
  return null;
}

/** Un valor de una lista cerrada, para compararlo: sin mayúsculas ni espacios de más. */
const comoEnLaLista = (x: string): string => x.normalize("NFC").trim().toLocaleLowerCase();

/** Lo que el conductor no puede poner en lo pedido: lo que es del viajero va con su botón (`CAMPOS_DEL_VIAJERO`). */
const DEL_VIAJERO: ReadonlySet<string> = new Set(CAMPOS_DEL_VIAJERO);

/** Si un campo de una acción lo puede poner el conductor: ni lo del viajero ni lo que pone solo la web. */
const esDelConductor = (a: Accion, campo: string): boolean =>
  !DEL_VIAJERO.has(campo) && !a.pide.some((c) => c.campo === campo && c.web === true);

/** Lo pedido por el conductor, sin lo que no es suyo: la casa se lo quita. */
const soloLoSuyo = (a: Accion, crudo: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(crudo).filter(([k]) => esDelConductor(a, k)));

/** Lo más que pesa lo pedido en una acción, como lo que manda la web en una petición. */
const PESO_DE_LO_PEDIDO = 64 * 1024;

const ID_DE_BOTON = /^[0-9a-f]{24}$/;
const DUENO = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * Las acciones construidas, como se le dan al conductor: su clave, qué hace, lo que pide, si gasta y si cambia el
 * viaje (entonces espera el botón del viajero). Las que son solo de la web no las ve.
 */
export function paraElConductor(): Pick<
  Accion,
  "clave" | "que" | "necesita" | "pide" | "gasta" | "lee" | "cambia" | "deja"
>[] {
  return ACCIONES.filter((a) => a.estado === "built" && a.soloWeb !== true).map((a) => ({
    clave: a.clave,
    que: a.que,
    necesita: a.necesita,
    // El techo no lo pide el conductor: va con el botón del viajero; ni el sitio del mapa, que pone la web.
    pide: a.pide.filter((c) => esDelConductor(a, c.campo)),
    gasta: a.gasta,
    lee: a.lee,
    cambia: a.cambia,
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
    // Un botón guardado antes de que lo llevara no dice nada de más.
    asked: Array.isArray(b.resumen) ? b.resumen : [],
    impact: b.impacto,
    expires: b.caduca,
  });

  /** Lo de dentro de todo camino: lo que gasta o cambia, solo con el botón del viajero; y la acción, por su hechura. */
  function conSuBoton(a: Accion, p: P, boton: "web" | "pulsado" | null): Respuesta | Promise<Respuesta> {
    if (a.estado !== "built") throw new FalloDeAccion(501, "not_built");
    if ((a.gasta !== "never" || a.cambia) && boton === null) throw new FalloDeAccion(409, "your_button");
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
    // Lo que es solo de la web no lo pide nadie más (la imagen de una captura la sube el viajero, 1-dic).
    if (a.soloWeb === true) return { por: "web_only", estado: 403, mas: {} };
    const crudo = donde.pedido ?? {};
    if (!objeto(crudo)) return { por: "bad_request", estado: 400, mas: {} };
    const pedido = soloLoSuyo(a, crudo);
    if (JSON.stringify(pedido).length > PESO_DE_LO_PEDIDO) return { por: "too_large", estado: 413, mas: {} };
    const campo = campoQueNoVale(a, pedido);
    if (campo !== null) return { por: "bad_request", estado: 400, mas: { field: campo } };
    const viaje = a.necesita === "trip" ? (donde.viaje ?? null) : null;
    if (a.necesita === "trip" && (typeof viaje !== "string" || viaje === ""))
      return { por: "not_found", estado: 404, mas: {} };
    const p = h.peticion(a, quien, viaje, pedido);
    try {
      h.comprobar(a, p);
      laBaseQueVale(a, p, pedido);
    } catch (error) {
      if (error instanceof FalloDeAccion) return { por: error.message, estado: error.estado, mas: error.mas };
      throw error;
    }
    return { a, p };
  }

  /**
   * Con varias bases, la base de lo que es de una base (15.7): de la lista del viaje, nunca texto libre. Sin ella no
   * se hace y se dice que falta, con las bases por su id y su nombre para preguntar cuál (no se adivina ni se lanza en
   * todas); con una que no es del viaje, `bad_base`. Todas a la vez solo donde la fila lo deja. En un viaje de una base
   * no se dice ninguna. Lo que no es de una base no se mira. Devuelve la base, o null.
   */
  function laBaseQueVale(a: Accion, p: P, pedido: Record<string, unknown>): BaseDeLaAccion | null {
    const dicha = pedido.base;
    if (h.bases === undefined || !a.pide.some((c) => c.campo === "base")) return null;
    const bases = h.bases(p);
    if (dicha === undefined || dicha === null) {
      if (a.deUnaBase === undefined || bases.length <= 1) return null;
      throw new FalloDeAccion(400, "base_needed", {
        field: "base",
        candidates: bases.map((b) => ({ id: b.id, name: b.nombre })),
      });
    }
    if (bases.length > 1 && dicha === TODAS_LAS_BASES && a.deUnaBase === "una_o_todas")
      return { todas: true, de: bases.length };
    const base = bases.length > 1 ? bases.find((b) => b.id === dicha) : undefined;
    if (base === undefined) throw new FalloDeAccion(400, "bad_base", { field: "base" });
    return { todas: false, de: bases.length, id: base.id, nombre: base.nombre };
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
      // Lo que solo lee o solo abre algo se hace; lo que cambia el viaje, gaste o no, espera tu botón.
      if (a.gasta === "never" && !a.cambia) return hacerla(a, p, null);
      let imp: Impacto = { gasta: false, impacto: {} };
      try {
        if (a.gasta !== "never") imp = h.impacto[a.clave](p);
      } catch (error) {
        return rechazo(a.clave, error);
      }
      let huella: string | null;
      let nombres: Readonly<Record<string, string>>;
      let base: BaseDeLaAccion | null;
      try {
        huella = h.huellaDe(p);
        base = laBaseQueVale(a, p, soloLoSuyo(a, objeto(donde.pedido) ? donde.pedido : {}));
        // La base, por su nombre sacado del viaje.
        nombres = { ...(h.nombres?.(p) ?? {}), ...(base !== null && !base.todas ? { [base.id]: base.nombre } : {}) };
      } catch (error) {
        return rechazo(a.clave, error);
      }
      const dueno = quien.cuenta.id;
      if (vivos(dueno).length >= BOTONES.deUnaCuenta)
        return { hecho: false, clave, por: "too_many_buttons", estado: 429, mas: {} };
      const ahora = h.hoy();
      const pedido = soloLoSuyo(a, objeto(donde.pedido) ? donde.pedido : {});
      const b: BotonGuardado = {
        id: randomBytes(12).toString("hex"),
        dueno,
        clave,
        viaje: a.necesita === "trip" ? (donde.viaje ?? null) : null,
        pedido,
        resumen: resumenDeLoPedido(a, pedido, nombres),
        huella,
        // Lo que no gasta lo dice: un cambio que no rehace a ningún asiento, o una acción que nunca gasta.
        impacto: {
          action: clave,
          spends: imp.gasta,
          cost_from: a.gasta === "never" ? null : a.coste,
          ...imp.impacto,
          ...lasBasesDeCara(base),
        },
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
      // Pedido con el nombre de un sitio, el sitio lo eligió el viajero en la web con ese nombre: sin él no se hace, y
      // el botón sigue ahí. Sin nombre, no se pone ninguno: el de un viaje sale de ese viaje.
      const porSuNombre = typeof b.pedido.place_name === "string";
      const lugar = porSuNombre ? (o.lugar ?? null) : null;
      if (porSuNombre && lugar === null) return { hecho: false, clave: b.clave, por: "no_place", estado: 400, mas: {} };
      // Vale una sola vez: se quita antes de hacer nada.
      rmSync(ruta, { force: true });
      const a = accionDe(b.clave);
      if (a === null) return { ...nada, clave: b.clave };
      const techo = o.techo;
      if (techo !== undefined && techo !== null && !(typeof techo === "number" && Number.isFinite(techo) && techo > 0))
        return { hecho: false, clave: a.clave, por: "bad_ceiling", estado: 400, mas: {} };
      const para = o.paraCuantos;
      if (para !== undefined && para !== null && !(typeof para === "number" && Number.isInteger(para) && para > 0))
        return { hecho: false, clave: a.clave, por: "bad_price_for", estado: 400, mas: {} };
      const pide = (campo: string): boolean => a.pide.some((c) => c.campo === campo);
      const cuerpo: Record<string, unknown> = {
        ...b.pedido,
        ...(techo === undefined || !pide("ceiling") ? {} : { ceiling: techo }),
        ...(para === undefined || !pide("price_for") ? {} : { price_for: para }),
        ...(lugar === null || !pide("place") ? {} : { place: lugar }),
        ...(a.boton === undefined ? {} : { [a.boton]: true }),
      };
      const p = h.peticion(a, quien, b.viaje, cuerpo);
      let huella: string | null;
      try {
        huella = h.huellaDe(p);
      } catch (error) {
        return rechazo(a.clave, error);
      }
      // Si cambió algo de lo que depende (o es un botón de antes, sin huella), ya no vale.
      if (b.huella === undefined || huella !== b.huella)
        return { hecho: false, clave: a.clave, por: "stale_button", estado: 409, mas: {} };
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
