// Llegar y volver en un viaje de varias bases (15.3): código, sin IA. Se llega a la primera base y se vuelve desde la
// última, con dos vuelos de solo ida, y no con una ida y vuelta al mismo sitio. Es la búsqueda de transporte de
// siempre (`transporte.ts`), puesta en las dos puntas: de donde sale el viajero a los aeropuertos de cerca de la
// primera base, el día que se llega, y de los de cerca de la última a donde sale, el último día.
//
// Lo que no cambia de `transporte.ts`: los aeropuertos salen de los datos de la fuente, los precios son los que guarda
// (no hay fuente en vivo, el PM, 30-nov), los días de alrededor se miran siempre, y si una punta no tiene precio para
// su día se da la media de los de alrededor (`mediaDeAlrededor`), dicha como una cuenta y no como un precio. Siempre
// se pide verificarlo, con su enlace.
//
// Si la primera y la última base comparten aeropuerto, se pide además la ida y vuelta a él: si lo guardado la trae y
// sale más barata que las dos idas, vale ella, como dice la forma (`agent/output/bases.ts`): entera en llegar, y volver
// a cero.
//
// Y las dos palancas que esto abre: entrar por un sitio y salir por otro (qué pasa con lo que cuestan los billetes si
// se llega o se vuelve por otro aeropuerto de cerca, o con una ida y vuelta), y cambiar el orden de la ruta (llegar a
// la última base y volver desde la primera). Lo que ahorra cada una lo cuenta el código con los precios que tiene; lo
// que no tiene no se inventa: se dice que no se sabe, y lo que no cuenta, se dice aparte.
//
// Un viaje de una base no pasa por aquí: sigue con la parrilla de siempre (`buscarTransporte`).

import { PARES_AL_REVES, PARES_POR_PUNTA } from "../data/bases.ts";
import { DIAS_ALREDEDOR, ESCALAS_MAXIMAS, LUGARES_DE_LLEGADA } from "../data/transporte.ts";
import { MEDIA_DE_ALREDEDOR } from "../data/tuyo.ts";
import type { BaseDelViaje, PorBases } from "../output/bases.ts";
import type { MediaDelTransporte, Transporte } from "../output/viaje.ts";
import { vueloParaComprobar } from "../tools/enlaces.ts";
import type { FuenteTransporte, LugaresDeVuelo, Trayecto, Vuelo } from "../tools/fuentes/tipos.ts";
import { paraElGrupo } from "../tools/fuentes/tipos.ts";
import type { Entendido, FilaDePalanca } from "./formas.ts";
import { SIN_SABER } from "./formas.ts";
import { transporteDe } from "./monta_viaje.ts";
import {
  alrededorDe,
  elTransporte,
  lugaresDeSalida,
  mediaDeAlrededor,
  paresDe,
  type AlBuscar,
  type Contesta,
  type LugarDeVuelo,
  type MediaDeAlrededor,
  type ParDeVuelo,
} from "./transporte.ts";

/**
 * Una ida no tiene vuelta: en las cuentas de `transporte.ts`, que comparan el día de la vuelta, su vuelta es la
 * cadena vacía (el día de un `vuelve` null es ""). Así se usan tal cual, sin otra manera de contar.
 */
const SIN_VUELTA = "";

const dia = (fecha: string | null): string => (fecha ?? "").slice(0, 10);
const diasEntre = (a: string, b: string): number =>
  Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);
const dinero = (n: number): number => Math.round(n * 100) / 100;

/** Una de las dos puntas del viaje: llegar a una base o volver desde ella. */
export type CualPunta = "llegar" | "volver";

/** Lo que se pidió y se vio de una punta: un vuelo de solo ida, de dónde a dónde, qué día y lo que dijo la fuente. */
export type Punta = {
  cual: CualPunta;
  /** El id de la base a la que se llega o desde la que se vuelve. */
  base: string;
  fecha: string;
  de: LugarDeVuelo[];
  a: LugarDeVuelo[];
  pares: ParDeVuelo[];
  /** Las idas de ese día y de los de alrededor, la más barata primero. */
  opciones: Vuelo[];
  /** La más barata por viajero de su día y en la moneda del viaje, o ninguna. */
  elegido: Vuelo | null;
  /** Si su día no tiene precio guardado, la media de los de alrededor: una cuenta, no un precio. */
  media: MediaDeAlrededor | null;
  /** El enlace para que el viajero lo verifique, siempre, con su día y cuántos viajan. */
  verificar: string | null;
};

/** La ida y vuelta al aeropuerto que comparten la primera y la última base, si lo comparten. */
export type IdaYVuelta = { par: ParDeVuelo; opciones: Vuelo[]; elegido: Vuelo | null };

/** Lo que se pidió para recorrer la ruta al revés: llegar a la última base y volver desde la primera. */
export type AlReves = { orden: string[]; llegar: Punta; volver: Punta };

/** Todo lo de llegar y volver de un viaje de varias bases, como se guarda en el run. */
export type LlegarYVolver = {
  fuente: string;
  /** Cuántos viajan: con ellos se cuenta lo que cuesta un billete para el grupo. */
  viajeros: number;
  moneda: string;
  llegar: Punta;
  volver: Punta;
  idaYVuelta: IdaYVuelta | null;
  alReves: AlReves | null;
  /** Los días de alrededor que se miraron: cero si la fuente no los sabe dar. */
  dias: number;
  peticiones: number;
  /** Lo que la fuente dio y no entra: más escalas de las que valen, otra moneda o un día que ya no se puede. */
  fuera: { escalas: number; moneda: number; antes: number };
  avisos: string[];
};

type Lo = { peticiones: number; fuera: LlegarYVolver["fuera"] };

/** Pide a la fuente los vuelos de unos pares, con lo que contesta cada uno. Lo que falla no para nada: se dice. */
async function pedir(
  pares: [string, string][],
  ida: string,
  vuelta: string | null,
  viaje: Entendido,
  fuente: FuenteTransporte,
  conAlrededor: boolean,
  lo: Lo,
): Promise<{ pares: ParDeVuelo[]; vuelos: Vuelo[] }> {
  const moneda = viaje.currency.toUpperCase();
  const mercado = (viaje.origin?.country ?? "").toLowerCase();
  const vuelos: Vuelo[] = [];
  const dichos: ParDeVuelo[] = [];
  for (const [de, a] of pares) {
    const t: Trayecto = { origen: de, destino: a, ida, vuelta, moneda, mercado };
    const par: ParDeVuelo = { de, a, fechas: "not_asked", alrededor: "not_asked" };
    const una = async (como: (t: Trayecto) => Promise<Vuelo[]>): Promise<Contesta> => {
      lo.peticiones++;
      try {
        const v = await como(t);
        vuelos.push(...v);
        return v.length > 0 ? "prices" : "none";
      } catch {
        // El mensaje de un fallo lleva un trozo de lo que contestó la fuente: no se guarda.
        return "failed";
      }
    };
    par.fechas = await una((x) => fuente.fechas(x));
    if (conAlrededor && fuente.alrededor !== undefined) par.alrededor = await una((x) => fuente.alrededor!(x));
    dichos.push(par);
  }
  return { pares: dichos, vuelos };
}

/**
 * Lo que vale de lo que dio la fuente: de su día o de los de alrededor (si se miraron), de solo ida o con su vuelta
 * (según se pidiera), con las escalas que valen, en la moneda del viaje y no antes del primer día en que se puede.
 * La misma opción dicha dos veces se queda una. La más barata primero.
 */
function queValen(
  vuelos: Vuelo[],
  ida: string,
  vuelta: string | null,
  dias: number,
  moneda: string,
  o: AlBuscar,
  lo: Lo,
): Vuelo[] {
  const vistas = new Set<string>();
  const salida: Vuelo[] = [];
  for (const v of vuelos) {
    const sale = dia(v.sale);
    const enLaVentana =
      vuelta === null
        ? v.vuelve === null && Math.abs(diasEntre(ida, sale)) <= dias
        : v.vuelve !== null &&
          Math.abs(diasEntre(ida, sale)) <= dias &&
          Math.abs(diasEntre(vuelta, dia(v.vuelve))) <= dias &&
          diasEntre(sale, dia(v.vuelve)) > 0;
    if (!enLaVentana) continue;
    if ((v.escalasIda ?? 0) > ESCALAS_MAXIMAS || (v.escalasVuelta ?? 0) > ESCALAS_MAXIMAS) {
      lo.fuera.escalas++;
      continue;
    }
    if (v.moneda !== moneda) {
      lo.fuera.moneda++;
      continue;
    }
    if (o.desde !== undefined && sale < o.desde) {
      lo.fuera.antes++;
      continue;
    }
    const huella = [v.origen, v.destino, v.sale, v.vuelve, v.aerolinea, v.numero, v.precio].join("|");
    if (vistas.has(huella)) continue;
    vistas.add(huella);
    salida.push(v);
  }
  return salida.sort((x, y) => paraElGrupo(x, 1) - paraElGrupo(y, 1) || x.sale.localeCompare(y.sale));
}

/** El nombre con el que se busca un sitio en el enlace para verificar: su código si se sabe, o su nombre. */
const paraBuscar = (l: LugarDeVuelo[], nombre: string): string => l[0]?.codigo ?? nombre;

/** Una punta, pedida y contada: sus idas, la más barata de su día y, si su día no tiene precio, la media. */
async function unaPunta(
  cual: CualPunta,
  base: BaseDelViaje,
  fecha: string,
  de: LugarDeVuelo[],
  a: LugarDeVuelo[],
  tope: number,
  conAlrededor: boolean,
  viaje: Entendido,
  fuente: FuenteTransporte,
  o: AlBuscar,
  lo: Lo,
  nombres: { de: string; a: string },
): Promise<Punta> {
  const moneda = viaje.currency.toUpperCase();
  const dias = conAlrededor && fuente.alrededor !== undefined ? DIAS_ALREDEDOR : 0;
  const pedido = await pedir(paresDe(de, a, tope), fecha, null, viaje, fuente, conAlrededor, lo);
  const opciones = queValen(pedido.vuelos, fecha, null, dias, moneda, o, lo);
  const elegido = elTransporte(opciones, moneda, fecha, SIN_VUELTA);
  return {
    cual,
    base: base.id,
    fecha,
    de,
    a,
    pares: pedido.pares,
    opciones,
    elegido,
    media: mediaDeIda(opciones, moneda, fecha),
    verificar: vueloParaComprobar({
      de: elegido?.origen ?? paraBuscar(de, nombres.de),
      a: elegido?.destino ?? paraBuscar(a, nombres.a),
      ida: fecha,
      vuelta: null,
      viajeros: viaje.travellers.adults + viaje.travellers.children.length,
    }),
  };
}

/**
 * La media de los días de alrededor de una ida (3.7), con la misma cuenta que la de un viaje de una base: si su día
 * no tiene precio guardado, la del más barato de cada día de alrededor, con dos días como mínimo.
 */
export function mediaDeIda(opciones: Vuelo[], moneda: string, fecha: string): MediaDeAlrededor | null {
  return mediaDeAlrededor({ opciones }, moneda, fecha, SIN_VUELTA, MEDIA_DE_ALREDEDOR.minimoDeDias);
}

/** Los sitios con vuelos de cerca de una base: el más cercano y el más grande de alrededor, como en una ciudad. */
export function cercaDeLaBase(base: BaseDelViaje, datos: LugaresDeVuelo): LugarDeVuelo[] {
  return alrededorDe(base.punto, datos.aeropuertos, LUGARES_DE_LLEGADA.city);
}

/** Los sitios con vuelos que están cerca de dos bases a la vez: por su código o por un aeropuerto suyo. */
export function compartidos(x: LugarDeVuelo[], y: LugarDeVuelo[]): LugarDeVuelo[] {
  return x.filter((l) => y.some((m) => m.codigo === l.codigo || m.aeropuertos.some((a) => l.aeropuertos.includes(a))));
}

const sinRepetir = (avisos: string[]): string[] => avisos.filter((a, i) => avisos.indexOf(a) === i);

/**
 * Llegar a la primera base y volver desde la última, con dos vuelos de ida, en un viaje de varias bases. Pide los
 * aeropuertos a la fuente una vez; después, a cada punta, sus pares por su día y por los de alrededor; si la primera y
 * la última base comparten aeropuerto, la ida y vuelta a él; y, para la palanca del orden, la ruta al revés, solo por
 * su día. Lo que falla no para nada: se dice. Con una sola base no hace nada y da null: va por la parrilla de siempre.
 */
export async function buscarLlegarYVolver(
  viaje: Entendido,
  pb: PorBases,
  fuente: FuenteTransporte,
  o: AlBuscar = {},
): Promise<LlegarYVolver | null> {
  if (pb.bases.length < 2) return null;
  const primera = pb.bases[0];
  const ultima = pb.bases[pb.bases.length - 1];
  const moneda = viaje.currency.toUpperCase();
  const viajeros = viaje.travellers.adults + viaje.travellers.children.length;
  const lo: Lo = { peticiones: 0, fuera: { escalas: 0, moneda: 0, antes: 0 } };
  const avisos: string[] = [];

  let datos: LugaresDeVuelo | null = null;
  if (viaje.origin !== null) {
    try {
      datos = await fuente.lugares();
    } catch {
      datos = null;
    }
  }
  const salida = lugaresDeSalida(viaje, datos);
  if (salida.aviso !== null) avisos.push(salida.aviso);
  if (viaje.origin !== null && datos === null && salida.aviso === null)
    avisos.push("llegar y volver: la fuente no dice sus aeropuertos");
  const origen = salida.lugares;
  // Si el viajero dijo a qué aeropuerto llega, se llega por él; volver es desde los de cerca de la última base.
  const dicho = viaje.destination.airport;
  const cercaPrimera =
    dicho !== null && dicho !== "" ? delDicho(dicho, datos) : datos ? cercaDeLaBase(primera, datos) : [];
  const cercaUltima = datos === null ? [] : cercaDeLaBase(ultima, datos);
  const nombreDeOrigen = viaje.origin?.name ?? "";

  const llegar = await unaPunta(
    "llegar",
    primera,
    pb.llegar.fecha,
    origen,
    cercaPrimera,
    PARES_POR_PUNTA,
    true,
    viaje,
    fuente,
    o,
    lo,
    { de: nombreDeOrigen, a: primera.nombre },
  );
  const volver = await unaPunta(
    "volver",
    ultima,
    pb.volver.fecha,
    cercaUltima,
    origen,
    PARES_POR_PUNTA,
    true,
    viaje,
    fuente,
    o,
    lo,
    { de: ultima.nombre, a: nombreDeOrigen },
  );

  // La ida y vuelta, solo si la primera y la última base comparten aeropuerto: si no, no sirve para las dos puntas.
  let idaYVuelta: IdaYVuelta | null = null;
  const comunes = compartidos(cercaPrimera, cercaUltima);
  const parComun = paresDe(origen, comunes, 1)[0];
  if (parComun !== undefined) {
    const pedido = await pedir([parComun], pb.llegar.fecha, pb.volver.fecha, viaje, fuente, false, lo);
    const opciones = queValen(pedido.vuelos, pb.llegar.fecha, pb.volver.fecha, 0, moneda, o, lo);
    idaYVuelta = {
      par: pedido.pares[0],
      opciones,
      elegido: elTransporte(opciones, moneda, pb.llegar.fecha, pb.volver.fecha),
    };
  }

  // La ruta al revés, para su palanca: llegar a la última y volver desde la primera, los mismos días, sin alrededor.
  const alReves: AlReves = {
    orden: [...pb.bases].reverse().map((b) => b.id),
    llegar: await unaPunta(
      "llegar",
      ultima,
      pb.llegar.fecha,
      origen,
      datos === null ? [] : cercaDeLaBase(ultima, datos),
      PARES_AL_REVES,
      false,
      viaje,
      fuente,
      o,
      lo,
      { de: nombreDeOrigen, a: ultima.nombre },
    ),
    volver: await unaPunta(
      "volver",
      primera,
      pb.volver.fecha,
      datos === null ? [] : cercaDeLaBase(primera, datos),
      origen,
      PARES_AL_REVES,
      false,
      viaje,
      fuente,
      o,
      lo,
      { de: primera.nombre, a: nombreDeOrigen },
    ),
  };

  for (const p of [llegar, volver]) {
    const que = p.cual === "llegar" ? `llegar a ${primera.nombre}` : `volver desde ${ultima.nombre}`;
    const callada = (c: Contesta): boolean => c === "failed" || c === "not_asked";
    if (p.pares.length === 0) {
      if (origen.length > 0 && p.de.length > 0 && p.a.length > 0)
        avisos.push(`${que}: se sale y se llega por el mismo aeropuerto, y no hay vuelo que buscar`);
      else if (viaje.origin !== null && datos !== null) avisos.push(`${que}: no hay aeropuerto con vuelos`);
    } else if (p.pares.every((x) => x.fechas === "failed" && callada(x.alrededor)))
      avisos.push(`${que}: la fuente no contesta`);
    else {
      for (const x of p.pares.filter((y) => y.fechas === "failed" || y.alrededor === "failed"))
        avisos.push(`${que}: la fuente no contesta de ${x.de} a ${x.a}`);
      if (p.elegido === null) avisos.push(`${que}: no hay ningún precio guardado para ese día`);
    }
  }

  return {
    fuente: fuente.nombre,
    viajeros,
    moneda,
    llegar,
    volver,
    idaYVuelta,
    alReves,
    dias: fuente.alrededor !== undefined ? DIAS_ALREDEDOR : 0,
    peticiones: lo.peticiones,
    fuera: lo.fuera,
    avisos: sinRepetir(avisos),
  };
}

/** El aeropuerto que dijo el viajero, como sitio con vuelos: el de los datos si está, o tal cual. */
function delDicho(codigo: string, datos: LugaresDeVuelo | null): LugarDeVuelo[] {
  const suyos = datos?.aeropuertos.filter((a) => a.codigo === codigo || a.ciudad === codigo) ?? [];
  const primero = suyos[0];
  return [
    {
      codigo,
      nombre: primero?.nombre ?? codigo,
      pais: primero?.pais ?? null,
      punto: primero === undefined ? null : { lat: primero.lat, lon: primero.lon },
      aeropuertos: suyos.length === 0 ? [codigo] : suyos.map((a) => a.codigo).sort(),
      rutas: suyos.reduce((s, a) => s + a.rutas, 0),
      km: null,
      porQue: "given",
    },
  ];
}

// ---------- lo que entra en el viaje

/** Los ids de los billetes de llegar y volver en `transportes` del viaje. */
export const ID_DE_LLEGAR = "t-llegar";
export const ID_DE_VOLVER = "t-volver";
export const ID_DE_IDA_Y_VUELTA = "t-ida-y-vuelta";

/**
 * Lo que entra en el viaje: los billetes (en `transportes`), cuáles sirven para llegar y cuáles para volver, la media
 * de la punta que no tiene precio y el enlace para verificar cada una. Una ida y vuelta va en las dos, entera en
 * llegar, como dice la forma.
 */
export type BilletesDeLlegarYVolver = {
  transportes: Transporte[];
  llegar: string[];
  volver: string[];
  /** Cómo se llega y se vuelve: con dos idas, con una ida y vuelta, o sin ningún billete con precio. */
  como: "one_ways" | "round_trip" | "none";
  /** La media de los días de alrededor de la punta que no tiene billete: una cuenta, en ningún total. */
  media: { llegar: MediaDelTransporte | null; volver: MediaDelTransporte | null };
  verificar: { llegar: string | null; volver: string | null };
};

const paraTodos = (v: Vuelo | null, viajeros: number): number | null => (v === null ? null : paraElGrupo(v, viajeros));
const suma = (x: number | null, y: number | null): number | null => (x === null || y === null ? null : dinero(x + y));

/** Lo que cuestan las dos idas para el grupo, si se saben las dos; la ida y vuelta, si la hay. */
function lasDosIdas(r: LlegarYVolver): number | null {
  return suma(paraTodos(r.llegar.elegido, r.viajeros), paraTodos(r.volver.elegido, r.viajeros));
}

/** Verdadero si se llega y se vuelve con la ida y vuelta: la hay, y cuesta lo mismo o menos que las dos idas. */
export function vaConIdaYVuelta(r: LlegarYVolver): boolean {
  const iyv = paraTodos(r.idaYVuelta?.elegido ?? null, r.viajeros);
  if (iyv === null) return false;
  const idas = lasDosIdas(r);
  return idas === null || iyv <= idas;
}

/** La media de alrededor de una punta, para el grupo: una cuenta, no un precio. */
export const mediaParaTodos = (m: MediaDeAlrededor | null, viajeros: number): MediaDelTransporte | null =>
  m === null ? null : { ...m, total: paraElGrupo({ precio: m.porViajero, pasajeros: 1 }, viajeros) };

/** Los billetes de llegar y volver que entran en el viaje, de lo que se buscó. No decide nada más. */
export function billetesDe(r: LlegarYVolver): BilletesDeLlegarYVolver {
  const verificar = { llegar: r.llegar.verificar, volver: r.volver.verificar };
  if (vaConIdaYVuelta(r)) {
    const t = transporteDe(ID_DE_IDA_Y_VUELTA, r.idaYVuelta!.elegido!, r.viajeros);
    return {
      transportes: [t],
      llegar: [t.id],
      volver: [t.id],
      como: "round_trip",
      media: { llegar: null, volver: null },
      verificar,
    };
  }
  const ida = r.llegar.elegido === null ? null : transporteDe(ID_DE_LLEGAR, r.llegar.elegido, r.viajeros);
  const vuelta = r.volver.elegido === null ? null : transporteDe(ID_DE_VOLVER, r.volver.elegido, r.viajeros);
  return {
    transportes: [ida, vuelta].filter((t): t is Transporte => t !== null),
    llegar: ida === null ? [] : [ida.id],
    volver: vuelta === null ? [] : [vuelta.id],
    como: ida === null && vuelta === null ? "none" : "one_ways",
    media: {
      llegar: ida === null ? mediaParaTodos(r.llegar.media, r.viajeros) : null,
      volver: vuelta === null ? mediaParaTodos(r.volver.media, r.viajeros) : null,
    },
    verificar,
  };
}

/** Lo de varias bases del viaje con sus billetes de llegar y volver puestos. No toca lo demás. */
export function conLlegarYVolver(pb: PorBases, b: BilletesDeLlegarYVolver): PorBases {
  return {
    ...pb,
    llegar: { ...pb.llegar, transportes: [...b.llegar] },
    volver: { ...pb.volver, transportes: [...b.volver] },
  };
}

// ---------- las palancas

/** Las dos palancas de llegar y volver: entrar por un sitio y salir por otro, y cambiar el orden de la ruta. */
export const PALANCAS_DE_LLEGAR_Y_VOLVER = ["open_jaw", "route_order"] as const;

/**
 * Una palanca de llegar y volver, probada por el código: lo que cambia, lo que costarían los billetes así para el
 * grupo y lo que ahorra frente a los de ahora (positivo si ahorra; negativo si sale más caro). Sin precio de una de las
 * dos cosas, lo que ahorra no se sabe (null), y se dice por qué. Lo que no cuenta va aparte, en `sinContar`.
 */
export type PalancaDeLlegarYVolver = {
  palanca: (typeof PALANCAS_DE_LLEGAR_Y_VOLVER)[number];
  /** Lo que cambia, en datos: por qué aeropuerto se llega o se vuelve, o el orden de las bases. */
  cambio: Record<string, string | number>;
  /** Lo que cuestan los billetes de ahora, para el grupo, o null si no se sabe. */
  ahora: number | null;
  /** Lo que costarían así, para el grupo, o null si no se sabe. */
  asi: number | null;
  ahorra: number | null;
  moneda: string;
  /** Lo que la cuenta no lleva, en frases de la casa. */
  sinContar: string[];
  nota: string;
};

/** Lo que cuestan los billetes de ahora para el grupo: la ida y vuelta, o las dos idas; null si falta alguna. */
export function billetesDeAhora(r: LlegarYVolver): number | null {
  return vaConIdaYVuelta(r) ? paraTodos(r.idaYVuelta!.elegido, r.viajeros) : lasDosIdas(r);
}

/** La más barata por viajero de su día de cada sitio del lado de la base, menos el del billete de ahora. */
function otrosSitios(p: Punta, moneda: string): { codigo: string; vuelo: Vuelo | null }[] {
  const ladoDeLaBase = (v: Vuelo): string => (p.cual === "llegar" ? v.destino : v.origen);
  const ahora = p.elegido === null ? null : ladoDeLaBase(p.elegido);
  const deSuDia = p.opciones.filter((v) => v.moneda === moneda && dia(v.sale) === p.fecha);
  const sitios = p.pares.map((x) => (p.cual === "llegar" ? x.a : x.de));
  return sitios
    .filter((c, i) => sitios.indexOf(c) === i && c !== ahora)
    .map((codigo) => ({
      codigo,
      vuelo: elTransporte(
        deSuDia.filter((v) => ladoDeLaBase(v) === codigo),
        moneda,
      ),
    }));
}

/**
 * Las palancas de llegar y volver, contadas con los precios que hay. Entrar por un sitio y salir por otro: llegar o
 * volver por cada otro aeropuerto de cerca que se pidió, y la ida y vuelta o las dos idas, la que no se eligió. Y
 * cambiar el orden de la ruta: llegar a la última base y volver desde la primera, los mismos días. Las noches de
 * cada base y los traslados no cuentan en lo que ahorran (se dice aparte): solo se cuentan los billetes.
 */
export function palancasDeLlegarYVolver(r: LlegarYVolver, pb: PorBases): PalancaDeLlegarYVolver[] {
  const ahora = billetesDeAhora(r);
  const conIdaYVuelta = vaConIdaYVuelta(r);
  const salida: PalancaDeLlegarYVolver[] = [];
  const palanca = (
    p: Omit<PalancaDeLlegarYVolver, "ahora" | "ahorra" | "moneda" | "nota">,
    sinPrecio: string,
  ): void => {
    const ahorra = ahora === null || p.asi === null ? null : dinero(ahora - p.asi);
    const nota =
      ahorra !== null
        ? ""
        : ahora === null
          ? "no se sabe lo que ahorra: los billetes de ahora no tienen precio guardado"
          : sinPrecio;
    salida.push({ ...p, ahora, ahorra, moneda: r.moneda, nota });
  };

  // Entrar por un sitio y salir por otro: otro aeropuerto de cerca a una punta, con el billete de ahora en la otra.
  // Con la ida y vuelta, cambiar una punta es pasar a dos idas: la otra punta va con su ida.
  for (const p of [r.llegar, r.volver]) {
    const otra = p.cual === "llegar" ? r.volver : r.llegar;
    const deLaOtra = paraTodos(otra.elegido, r.viajeros);
    for (const s of otrosSitios(p, r.moneda)) {
      const asi = suma(paraTodos(s.vuelo, r.viajeros), deLaOtra);
      palanca(
        {
          palanca: "open_jaw",
          cambio: p.cual === "llegar" ? { arrive_at: s.codigo } : { leave_from: s.codigo },
          asi,
          sinContar: [
            "solo cuenta los billetes: ir de ese aeropuerto a la base puede llevar más o menos tiempo y dinero",
          ],
        },
        s.vuelo === null
          ? `no se sabe lo que ahorra: ${s.codigo} no tiene precio guardado para ese día`
          : `no se sabe lo que ahorra: ${p.cual === "llegar" ? "volver" : "llegar"} no tiene precio guardado`,
      );
    }
  }
  // La ida y vuelta al aeropuerto que comparten la primera y la última base, o las dos idas, la que no va.
  if (r.idaYVuelta !== null) {
    const iyv = paraTodos(r.idaYVuelta.elegido, r.viajeros);
    const idas = lasDosIdas(r);
    palanca(
      {
        palanca: "open_jaw",
        cambio: conIdaYVuelta ? { tickets: "two_one_ways" } : { tickets: "round_trip", airport: r.idaYVuelta.par.a },
        asi: conIdaYVuelta ? idas : iyv,
        sinContar: [],
      },
      conIdaYVuelta
        ? "no se sabe lo que ahorra: una de las dos idas no tiene precio guardado"
        : "no se sabe lo que ahorra: la ida y vuelta no tiene precio guardado",
    );
  }
  // Cambiar el orden de la ruta: llegar a la última y volver desde la primera.
  if (r.alReves !== null && pb.bases.length >= 2) {
    const nombre = (id: string): string => pb.bases.find((b) => b.id === id)?.nombre ?? id;
    const asi = suma(paraTodos(r.alReves.llegar.elegido, r.viajeros), paraTodos(r.alReves.volver.elegido, r.viajeros));
    palanca(
      {
        palanca: "route_order",
        cambio: {
          order: r.alReves.orden.join(","),
          arrive_at_base: nombre(r.alReves.orden[0]),
          leave_from_base: nombre(r.alReves.orden[r.alReves.orden.length - 1]),
        },
        asi,
        sinContar: [
          "las noches de cada base cambian de fechas, y el precio de su alojamiento no se ha pedido",
          "los traslados van al revés, y no se han medido en ese sentido",
        ],
      },
      "no se sabe lo que ahorra: la ruta al revés no tiene precio guardado para esos días",
    );
  }
  return salida;
}

/**
 * Una palanca de llegar y volver como fila de la tabla del cruce, sobre una fila: su total es el de la fila con los
 * billetes cambiados, y lo que ahorra, el de los billetes. Sin saberlo, «unknown», como las demás. Lo que no cuenta va
 * en su nota, para que el que cruza lo diga.
 */
export function filaDePalanca(
  p: PalancaDeLlegarYVolver,
  id: string,
  sobre: { id: string; total: number; score: number | string },
): FilaDePalanca {
  const nota = [p.nota, ...p.sinContar].filter((x) => x !== "").join("; ");
  return {
    id,
    lever: p.palanca,
    base_row: sobre.id,
    change: p.cambio,
    status: p.ahorra === null ? "no_price" : "priced",
    total: p.ahorra === null ? SIN_SABER : dinero(sobre.total - p.ahorra),
    saves: p.ahorra ?? SIN_SABER,
    minutes_change: SIN_SABER,
    score: sobre.score,
    note: nota,
  };
}
