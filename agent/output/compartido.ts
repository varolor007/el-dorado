// Un viaje compartido (11.5): la foto de solo lectura que ve quien abre el enlace. Es el contrato entre la casa y la
// página del viaje compartido. La arma la casa campo a campo, con la lista cerrada de lo que sale
// (`LO_QUE_SALE`, en `agent/data/compartir.ts`): nunca se copia el viaje entero, ni un objeto suyo tal cual. Lo que
// no está escrito aquí no sale, aunque el viaje lo traiga mañana.
//
// Tiene la forma de un viaje (`Viaje`) para que la web lo pinte con sus mismas cuentas (los días con el ritmo, las
// bases), pero con lo que no sale vacío o neutro: sin frases (el porqué de cada parada, lo que gana y pierde cada
// manera y las palancas van vacíos; de los avisos, solo los dos de siempre), sin las edades de los niños (`ninos` va
// vacío; cuántos son, en `ninos` de la foto), sin enlaces (salvo el de Google Maps de un traslado en coche o en
// transporte, que la foto arma con los puntos de las bases), sin lo marcado como tuyo, sin los papeles, el calendario,
// las capas ni el cierre, y sin el número del viaje ni el de su versión.
//
// Sin nada de Node: la web lo lee igual.

import type { Elecciones } from "../scripts/elecciones.ts";
import { MODOS_DE_TRASLADO } from "../data/bases.ts";
import { DIAS_DE_LA_SEMANA, FALTAS_DE_UNA_CAPA } from "../data/capas.ts";
import { FOTOS_DE_UN_ALOJAMIENTO } from "../data/compartir.ts";
import { MOTIVOS_DE_FUERA } from "../data/dias.ts";
import { avisosDe } from "../data/palabras.ts";
import { trasladoEnGoogleMaps } from "../tools/enlaces.ts";
import type {
  Alojamiento,
  BaseDelViaje,
  CaminoGuardado,
  DeLasEntradas,
  DeLaCasa,
  Dia,
  Foto,
  Horario,
  Manera,
  ManeraPorBases,
  ModoMedido,
  Parada,
  PorBases,
  Precio,
  Punto,
  Ritmo,
  Tramo,
  Transporte,
  Traslado,
  Viaje,
} from "./viaje.ts";
import { MANERAS, RITMOS, TRANSPORTES } from "./viaje.ts";

/** Lo que eligió el dueño encima de la versión: la manera, dónde duerme, cómo llega, el ritmo y sus paradas. */
export type ElegidoDelDueno = {
  manera: Manera["id"] | null;
  alojamiento: string | null;
  transporte: string | null;
  ritmo: Ritmo | null;
  quitadas: string[];
  anadidas: string[];
  fijadas: Record<string, number>;
};

/** El viaje cerrado, en corto: con qué manera, su total y el día que se cerró. Sin sus enlaces ni sus precios. */
export type CerradoDelViaje = { manera: Manera["id"]; total: number; moneda: string; cuando: string };

export type Compartido =
  | {
      formato: "compartido/1";
      /** Hay un viaje que enseñar: la versión que el dueño tiene ahora. */
      listo: true;
      viaje: Viaje;
      /** Cuántos niños van, sin sus edades. */
      ninos: number;
      elegido: ElegidoDelDueno;
      cerrado: CerradoDelViaje | null;
      /** Hasta cuándo vale el enlace. */
      caduca: string;
    }
  | {
      formato: "compartido/1";
      /** El viaje está a medias o aún no tiene mapa: se dice, y no se enseña nada más. */
      listo: false;
      caduca: string;
    };

/** El número del viaje que lleva la foto: ninguno de la casa. */
export const ID_DEL_COMPARTIDO = "shared";

// Cada hoja que sale pasa por una de estas ayudas, sin excepción: un texto recortado a su tope, un número finito, una
// fecha con su forma, una clave de su lista o un sí. Lo que no es eso sale vacío (null, cero, falso o nada): si un
// productor cambia de forma mañana y deja un objeto donde iba un texto, no sale lo que traiga.

/** Lo largo de cada clase de texto, como mucho. */
const TOPE = { clave: 120, codigo: 16, nombre: 300, url: 2048 } as const;

/** Un texto, recortado a su tope; null si no es un texto. */
export const texto = (x: unknown, tope: number): string | null => (typeof x === "string" ? x.slice(0, tope) : null);
/** Un número finito; null si no lo es. */
export const numero = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
/** Una fecha (`2027-02-12`) o una hora (`2027-02-12T10:00:00.000Z`) con su forma; null si no la tiene. */
const FECHA = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?)?$/;
export const fecha = (x: unknown): string | null => (typeof x === "string" && FECHA.test(x) ? x : null);
/** Una hora del día, `HH:MM`. */
const hora = (x: unknown): string | null => (typeof x === "string" && /^\d{2}:\d{2}$/.test(x) ? x : null);
/** Una clave de su lista cerrada; null si no es de ella. */
const de = <T extends string>(x: unknown, lista: readonly T[]): T | null =>
  typeof x === "string" && (lista as readonly string[]).includes(x) ? (x as T) : null;
const si = (x: unknown): boolean => x === true;
/** Una lista; vacía si no lo es. */
const lista = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
/** Una lista de textos: lo que no es un texto se cae. */
const textos = (x: unknown, tope: number): string[] =>
  lista(x).flatMap((y) => {
    const t = texto(y, tope);
    return t === null ? [] : [t];
  });
const clave = (x: unknown): string => texto(x, TOPE.clave) ?? "";
const nombre = (x: unknown): string => texto(x, TOPE.nombre) ?? "";
const nombreONull = (x: unknown): string | null => texto(x, TOPE.nombre);
const fechaONada = (x: unknown): string => fecha(x) ?? "";
const cero = (x: unknown): number => numero(x) ?? 0;
/** Un objeto, para leer sus campos sin romperse: lo que no es un objeto se lee vacío. */
const o = (x: unknown): Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : {};

const punto = (x: unknown): Punto => ({ lat: cero(o(x).lat), lon: cero(o(x).lon) });
const tramo = (x: unknown): Tramo | undefined =>
  x === undefined ? undefined : { metros: cero(o(x).metros), minutos: cero(o(x).minutos) };
const sinUndefined = <T extends Record<string, unknown>>(x: T): T =>
  Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as T;
/** Un campo que el viaje puede no traer: si no lo trae, no sale; si lo trae, pasa por su ayuda. */
const siLoTrae = <T>(x: unknown, como: (y: unknown) => T): T | undefined => (x === undefined ? undefined : como(x));

/** Un precio, sin su enlace: lo que cuesta, en qué moneda, quién lo vende y de cuándo es. */
const precio = (x: unknown): Precio => {
  const p = o(x);
  return {
    total: cero(p.total),
    moneda: texto(p.moneda, TOPE.codigo) ?? "",
    vendedor: nombreONull(p.vendedor),
    visto: fechaONada(p.visto),
    enlace: null,
  };
};

/** Una dirección de la web segura: un texto que empieza por `https:`. */
const https = (x: unknown): string | null => {
  const t = texto(x, TOPE.url);
  return t !== null && t.startsWith("https:") ? t : null;
};

function foto(x: unknown): Foto | null {
  if (x === null || x === undefined) return null;
  const f = o(x);
  const url = texto(f.url, TOPE.url);
  if (url === null) return null;
  return { url, autor: nombreONull(f.autor), licencia: nombreONull(f.licencia), pagina: texto(f.pagina, TOPE.url) };
}

function parada(x: unknown): Parada {
  const p = o(x);
  const origen = o(p.origen);
  return sinUndefined({
    id: clave(p.id),
    nombre: nombre(p.nombre),
    clase: clave(p.clase),
    punto: punto(p.punto),
    // El porqué lo escribe un asiento para el dueño, con sus gustos delante: no sale.
    porQue: "",
    minutos: cero(p.minutos),
    imprescindible: si(p.imprescindible),
    foto: foto(p.foto),
    origen: { fuente: clave(origen.fuente), visto: fechaONada(origen.visto), enlace: null },
    mejorHora: siLoTrae(p.mejorHora, (y) => texto(y, TOPE.codigo) ?? undefined),
    reservar: siLoTrae(p.reservar, (y) => (typeof y === "boolean" ? y : undefined)),
  });
}

const dia = (x: unknown): Dia => {
  const d = o(x);
  return {
    fecha: fechaONada(d.fecha),
    titulo: nombre(d.titulo),
    paradas: textos(d.paradas, TOPE.clave),
    metros: lista(d.metros).map(cero),
  };
};

function alojamiento(x: unknown): Alojamiento {
  const a = o(x);
  // Las fotos, solo direcciones seguras: lo que no empieza por `https:` se cae.
  const fotos = lista(a.fotos)
    .slice(0, FOTOS_DE_UN_ALOJAMIENTO)
    .flatMap((f) => {
      const u = https(f);
      return u === null ? [] : [u];
    });
  return sinUndefined({
    id: clave(a.id),
    nombre: nombre(a.nombre),
    punto: punto(a.punto),
    estrellas: numero(a.estrellas),
    nota: numero(a.nota),
    opiniones: numero(a.opiniones),
    habitacion: nombreONull(a.habitacion),
    metros: numero(a.metros),
    precio: precio(a.precio),
    otrasOfertas: [],
    fotos,
    fotosDeHabitacion: Math.max(0, Math.min(cero(a.fotosDeHabitacion), fotos.length)),
    // Cómo es, lo que se dice y sus avisos son de la ficha que mira el dueño: no salen.
    comoEs: [],
    seDice: [],
    avisos: [],
    zona: siLoTrae(a.zona, nombreONull),
    andando: siLoTrae(a.andando, numero),
    aPie: siLoTrae(a.aPie, (y) => (typeof y === "boolean" ? y : undefined)),
    puntos: siLoTrae(a.puntos, numero),
    descartado: null,
  });
}

const transporte = (x: unknown): Transporte => {
  const t = o(x);
  return {
    id: clave(t.id),
    clase: de(t.clase, TRANSPORTES) ?? "flight",
    de: nombre(t.de),
    a: nombre(t.a),
    sale: fechaONada(t.sale),
    vuelve: fecha(t.vuelve),
    escalas: numero(t.escalas),
    precio: precio(t.precio),
    guardado: si(t.guardado),
  };
};

const claveONull = (x: unknown): string | null => texto(x, TOPE.clave);

function porBasesDeLaManera(x: unknown): ManeraPorBases {
  const p = o(x);
  const partes = o(p.partes);
  return {
    alojamientos: lista(p.alojamientos).map((y) => ({ base: clave(o(y).base), alojamiento: clave(o(y).alojamiento) })),
    vuelta: claveONull(p.vuelta),
    traslados: lista(p.traslados).map((y) => ({
      traslado: clave(o(y).traslado),
      modo: de(o(y).modo, MODOS_DE_TRASLADO),
    })),
    partes: {
      dormir: lista(partes.dormir).map((y) => ({ base: clave(o(y).base), total: cero(o(y).total) })),
      llegar: numero(partes.llegar),
      volver: numero(partes.volver),
      traslados: numero(partes.traslados),
      ...(Array.isArray(partes.trasladosSinSumar)
        ? { trasladosSinSumar: lista(partes.trasladosSinSumar).map(clave) }
        : {}),
    },
  };
}

function manera(x: unknown): Manera {
  const m = o(x);
  return sinUndefined({
    id: de(m.id, MANERAS) ?? "cheapest",
    alojamiento: clave(m.alojamiento),
    transporte: claveONull(m.transporte),
    total: cero(m.total),
    moneda: texto(m.moneda, TOPE.codigo) ?? "",
    // Lo que gana y pierde cada manera, y su porqué, lo escribe el que explica para el dueño: no sale.
    gana: "",
    pierde: "",
    porBases: siLoTrae(m.porBases, porBasesDeLaManera),
  });
}

const base = (x: unknown): BaseDelViaje => {
  const b = o(x);
  return {
    id: clave(b.id),
    nombre: nombre(b.nombre),
    punto: punto(b.punto),
    noches: cero(b.noches),
    entrada: fechaONada(b.entrada),
    salida: fechaONada(b.salida),
    zonas: textos(b.zonas, TOPE.clave),
    dias: lista(b.dias).flatMap((d) => (fecha(d) === null ? [] : [d as string])),
  };
};

/**
 * Un modo de un traslado. Su enlace no se copia nunca: en coche y en transporte público, si se midió, la foto arma el
 * del trayecto en Google Maps con los dos puntos de las bases, como lo arma la casa; el del avión (una búsqueda donde
 * se compra) y el del ferri (una página de fuera) no salen.
 */
const modo = (x: unknown, desde: Punto | null, hasta: Punto | null): ModoMedido => {
  const m = o(x);
  const coste = o(m.coste);
  const origen = o(m.origen);
  const cual = de(m.modo, MODOS_DE_TRASLADO) ?? "car";
  const enlace =
    (cual === "car" || cual === "transit") && desde !== null && hasta !== null
      ? trasladoEnGoogleMaps(desde, hasta, cual)
      : null;
  return {
    modo: cual,
    minutos: numero(m.minutos),
    coste:
      m.coste === null || m.coste === undefined
        ? null
        : { importe: cero(coste.importe), moneda: texto(coste.moneda, TOPE.codigo) ?? "" },
    ...(m.media == null
      ? {}
      : { media: { importe: cero(o(m.media).importe), moneda: texto(o(m.media).moneda, TOPE.codigo) ?? "" } }),
    origen:
      m.origen === null || m.origen === undefined
        ? null
        : { fuente: clave(origen.fuente), visto: fechaONada(origen.visto), enlace },
  };
};

const traslado = (x: unknown, bases: readonly BaseDelViaje[]): Traslado => {
  const t = o(x);
  const id = (y: unknown): string => clave(y);
  const punto = (y: unknown): Punto | null => bases.find((b) => b.id === id(y))?.punto ?? null;
  return {
    id: clave(t.id),
    de: id(t.de),
    a: id(t.a),
    fecha: fechaONada(t.fecha),
    modos: lista(t.modos).map((y) => modo(y, punto(t.de), punto(t.a))),
  };
};

const extremo = (x: unknown): PorBases["llegar"] => {
  const e = o(x);
  return { base: clave(e.base), fecha: fechaONada(e.fecha), transportes: textos(e.transportes, TOPE.clave) };
};

/** Un diccionario de claves a lo que dé su ayuda: lo que no pasa por ella, o una clave que no es un texto, se cae. */
const diccionario = <T>(x: unknown, como: (y: unknown) => T | undefined): Record<string, T> =>
  Object.fromEntries(
    Object.entries(o(x)).flatMap(([k, y]) => {
      const v = como(y);
      return k.length > TOPE.clave || v === undefined ? [] : [[k, v]];
    }),
  );

/**
 * Lo que sabe la casa de cada base, para que quien abre el enlace reparta los días como el dueño: de qué base es cada
 * parada y cada alojamiento (claves) y lo que tarda cada traslado (un número, o null si se le quitó medio día).
 */
const deLaCasa = (x: unknown): DeLaCasa => {
  const d = o(x);
  return {
    paradas: diccionario(d.paradas, (y) => texto(y, TOPE.clave) ?? undefined),
    alojamientos: diccionario(d.alojamientos, (y) => texto(y, TOPE.clave) ?? undefined),
    minutos: diccionario(d.minutos, (y) => (y === null ? null : (numero(y) ?? undefined))),
  };
};

const porBases = (x: unknown): PorBases => {
  const p = o(x);
  const bases = lista(p.bases).map(base);
  return sinUndefined({
    bases,
    traslados: lista(p.traslados).map((t) => traslado(t, bases)),
    llegar: extremo(p.llegar),
    volver: extremo(p.volver),
    deLaCasa: siLoTrae(p.deLaCasa, deLaCasa),
  });
};

const camino = (x: unknown): CaminoGuardado => {
  const c = o(x);
  return sinUndefined({ de: punto(c.de), a: punto(c.a), aPie: tramo(c.aPie), enCoche: tramo(c.enCoche) });
};

const horario = (x: unknown): Horario => {
  const h = o(x);
  const fuente = o(h.fuente);
  return {
    desde: fecha(h.desde),
    hasta: fecha(h.hasta),
    franjas: lista(h.franjas).map((y) => ({
      dias: lista(o(y).dias).flatMap((d) => {
        const dd = de(d, DIAS_DE_LA_SEMANA);
        return dd === null ? [] : [dd];
      }),
      abre: hora(o(y).abre) ?? "",
      cierra: hora(o(y).cierra) ?? "",
    })),
    cierra: lista(h.cierra).flatMap((d) => (fecha(d) === null ? [] : [d as string])),
    fuente: { url: texto(fuente.url, TOPE.url) ?? "", visto: fechaONada(fuente.visto) },
  };
};

/**
 * De las entradas, solo los horarios de las paradas que salen: con ellos la web sabe qué día cierra cada sitio y
 * reparte los días como la casa. Ni sus precios (para quién y a qué edad), ni dónde se reserva, ni su web.
 */
function entradas(x: unknown, paradas: ReadonlySet<string>): DeLasEntradas {
  const e = o(x);
  return {
    sitios: lista(e.sitios)
      .map(o)
      .filter((s) => typeof s.parada === "string" && paradas.has(s.parada))
      .map((s) => ({
        parada: clave(s.parada),
        precios: null,
        horarios: s.horarios === null ? null : lista(s.horarios).map(horario),
        reservar: null,
        web: null,
        mirado: si(s.mirado),
      })),
    falta: de(e.falta, FALTAS_DE_UNA_CAPA),
  };
}

/** Los alojamientos y transportes que hacen falta para enseñar las tres maneras y lo que eligió el dueño. */
function usados(
  maneras: readonly Manera[],
  pb: PorBases | undefined,
  e: ElegidoDelDueno,
): { alojamientos: Set<string>; transportes: Set<string> } {
  const alojamientos = new Set<string>();
  const transportes = new Set<string>();
  for (const m of maneras) {
    alojamientos.add(m.alojamiento);
    if (m.transporte !== null) transportes.add(m.transporte);
    for (const x of m.porBases?.alojamientos ?? []) alojamientos.add(x.alojamiento);
    if (m.porBases?.vuelta) transportes.add(m.porBases.vuelta);
  }
  for (const id of [...(pb?.llegar.transportes ?? []), ...(pb?.volver.transportes ?? [])]) transportes.add(id);
  if (e.alojamiento !== null) alojamientos.add(e.alojamiento);
  if (e.transporte !== null) transportes.add(e.transporte);
  return { alojamientos, transportes };
}

/** Lo elegido por el dueño, solo con lo que es de este viaje; sin sus gustos. */
function elegidoDe(
  v: { paradas: Set<string>; dias: number; maneras: Set<string>; alojamientos: Set<string>; transportes: Set<string> },
  e: Elecciones | null,
): ElegidoDelDueno {
  const x = o(e);
  const deLas = (id: unknown, ids: Set<string>): string | null => (typeof id === "string" && ids.has(id) ? id : null);
  const deParadas = (ids: unknown): string[] => [
    ...new Set(lista(ids).flatMap((id) => (typeof id === "string" && v.paradas.has(id) ? [id] : []))),
  ];
  return {
    manera: deLas(x.way, v.maneras) as Manera["id"] | null,
    alojamiento: deLas(x.lodging, v.alojamientos),
    transporte: deLas(x.transport, v.transportes),
    ritmo: de(x.pace, RITMOS),
    quitadas: deParadas(x.removed),
    anadidas: deParadas(x.added),
    fijadas: Object.fromEntries(
      Object.entries(o(x.moved)).filter(
        (par): par is [string, number] =>
          v.paradas.has(par[0]) &&
          typeof par[1] === "number" &&
          Number.isInteger(par[1]) &&
          par[1] >= 0 &&
          par[1] < Math.max(v.dias, 64),
      ),
    ),
  };
}

/** El cierre, en corto: con qué manera, su total, su moneda y el día. Si algo no tiene su forma, no se dice. */
function cerradoDe(x: unknown): CerradoDelViaje | null {
  if (x === undefined || x === null) return null;
  const c = o(x);
  const t = o(c.total);
  const total = numero(t.hoy) ?? numero(t.antes);
  const manera = de(c.manera, MANERAS);
  const moneda = texto(c.moneda, TOPE.codigo);
  const cuando = fecha(c.cuando);
  if (total === null || manera === null || moneda === null || cuando === null) return null;
  return { manera, total, moneda, cuando: cuando.slice(0, 10) };
}

/**
 * La foto de un viaje para quien lo abre con su enlace: la versión que el dueño tiene ahora, con lo que eligió, armada
 * campo a campo. `caduca` es hasta cuándo vale el enlace.
 */
export function fotoCompartida(v: Viaje, elecciones: Elecciones | null, caduca: string): Compartido {
  const x = o(v);
  const destino = o(x.destino);
  const encuadre = o(destino.encuadre);
  const paradas = lista(x.paradas).map(parada);
  const deLasParadas = new Set(paradas.map((p) => p.id));
  const dias = lista(x.dias).map(dia);
  const maneras = lista(x.maneras).map(manera);
  const pb = siLoTrae(x.porBases, porBases);
  const todosLosAlojamientos = lista(x.alojamientos).map(alojamiento);
  const todosLosTransportes = lista(x.transportes).map(transporte);
  const elegido = elegidoDe(
    {
      paradas: deLasParadas,
      dias: dias.length,
      maneras: new Set(maneras.map((m) => m.id)),
      alojamientos: new Set(todosLosAlojamientos.map((a) => a.id)),
      transportes: new Set(todosLosTransportes.map((t) => t.id)),
    },
    elecciones,
  );
  const usa = usados(maneras, pb, elegido);
  const idioma = texto(x.idioma, TOPE.codigo) ?? "en";
  const caminos = o(x.caminos);
  const viaje: Viaje = sinUndefined({
    id: ID_DEL_COMPARTIDO,
    version: 1,
    muestra: si(x.muestra),
    idioma,
    destino: {
      nombre: nombre(destino.nombre),
      pais: texto(destino.pais, TOPE.codigo) ?? "",
      punto: punto(destino.punto),
      encuadre: {
        oeste: cero(encuadre.oeste),
        sur: cero(encuadre.sur),
        este: cero(encuadre.este),
        norte: cero(encuadre.norte),
      },
    },
    entrada: fechaONada(x.entrada),
    salida: fechaONada(x.salida),
    adultos: cero(x.adultos),
    // Las edades de los niños no salen: cuántos son va en la foto (`ninos`).
    ninos: [],
    habitaciones: cero(x.habitaciones),
    ritmo: de(x.ritmo, RITMOS) ?? "normal",
    paradas,
    dias,
    fuera: lista(x.fuera).flatMap((id) => (typeof id === "string" && deLasParadas.has(id) ? [id] : [])),
    porQueFuera: Object.fromEntries(
      Object.entries(o(x.porQueFuera)).flatMap(([id, m]) => {
        const motivo = de(m, MOTIVOS_DE_FUERA);
        return deLasParadas.has(id) && motivo !== null ? [[id, motivo]] : [];
      }),
    ),
    alojamientos: todosLosAlojamientos.filter((a) => usa.alojamientos.has(a.id)),
    transportes: todosLosTransportes.filter((t) => usa.transportes.has(t.id)),
    maneras,
    palancas: [],
    // De los avisos, solo los dos de siempre, en el idioma del viaje: nunca sin ellos, y nunca uno de la casa.
    avisos: [avisosDe(idioma).ia, avisosDe(idioma).precios],
    vistazo: null,
    caminos:
      x.caminos === undefined
        ? undefined
        : {
            fuente: clave(caminos.fuente),
            visto: fechaONada(caminos.visto),
            caminos: lista(caminos.caminos).map(camino),
          },
    zonasDeLaRuta: siLoTrae(x.zonasDeLaRuta, (z) =>
      lista(z).map((y) => ({ id: clave(o(y).id), nombre: nombre(o(y).nombre) })),
    ),
    entradas: siLoTrae(x.entradas, (e) => entradas(e, deLasParadas)),
    porBases: pb,
  });
  return {
    formato: "compartido/1",
    listo: true,
    viaje,
    ninos: lista(x.ninos).length,
    elegido,
    cerrado: cerradoDe(x.cierre),
    caduca,
  };
}

/** Lo que se ve de un viaje que aún no está en el mapa, o que está a medias: solo eso, y hasta cuándo vale. */
export const sinMapa = (caduca: string): Compartido => ({ formato: "compartido/1", listo: false, caduca });
