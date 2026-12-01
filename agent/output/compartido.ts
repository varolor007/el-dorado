// Un viaje compartido (11.5): la foto de solo lectura que ve quien abre el enlace. Es el contrato entre la casa y la
// página del viaje compartido. La arma la casa campo a campo, con la lista cerrada de lo que sale
// (`LO_QUE_SALE`, en `agent/data/compartir.ts`): nunca se copia el viaje entero, ni un objeto suyo tal cual. Lo que
// no está escrito aquí no sale, aunque el viaje lo traiga mañana.
//
// Tiene la forma de un viaje (`Viaje`) para que la web lo pinte con sus mismas cuentas (los días con el ritmo, las
// bases), pero con lo que no sale vacío o neutro: sin frases (el porqué de cada parada, lo que gana y pierde cada
// manera y las palancas van vacíos; de los avisos, solo los dos de siempre), sin las edades de los niños (`ninos` va
// vacío; cuántos son, en `ninos` de la foto), sin enlaces, sin lo marcado como tuyo, sin los papeles, el calendario,
// las capas ni el cierre, y sin el número del viaje ni el de su versión.
//
// Sin nada de Node: la web lo lee igual.

import type { Elecciones } from "../scripts/elecciones.ts";
import { FOTOS_DE_UN_ALOJAMIENTO } from "../data/compartir.ts";
import { avisosDe } from "../data/palabras.ts";
import type {
  Alojamiento,
  BaseDelViaje,
  CaminoGuardado,
  DeLasEntradas,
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

const punto = (p: Punto): Punto => ({ lat: p.lat, lon: p.lon });
const tramo = (t: Tramo | undefined): Tramo | undefined =>
  t === undefined ? undefined : { metros: t.metros, minutos: t.minutos };
const sinUndefined = <T extends Record<string, unknown>>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** Un precio, sin su enlace: lo que cuesta, en qué moneda, quién lo vende y de cuándo es. */
const precio = (p: Precio): Precio => ({
  total: p.total,
  moneda: p.moneda,
  vendedor: p.vendedor,
  visto: p.visto,
  enlace: null,
});

const foto = (f: Foto | null): Foto | null =>
  f === null ? null : { url: f.url, autor: f.autor, licencia: f.licencia, pagina: f.pagina };

function parada(p: Parada): Parada {
  return sinUndefined({
    id: p.id,
    nombre: p.nombre,
    clase: p.clase,
    punto: punto(p.punto),
    // El porqué lo escribe un asiento para el dueño, con sus gustos delante: no sale.
    porQue: "",
    minutos: p.minutos,
    imprescindible: p.imprescindible,
    foto: foto(p.foto),
    origen: { fuente: p.origen.fuente, visto: p.origen.visto, enlace: null },
    mejorHora: p.mejorHora,
    reservar: p.reservar,
  });
}

const dia = (d: Dia): Dia => ({ fecha: d.fecha, titulo: d.titulo, paradas: [...d.paradas], metros: [...d.metros] });

function alojamiento(a: Alojamiento): Alojamiento {
  const fotos = a.fotos.slice(0, FOTOS_DE_UN_ALOJAMIENTO);
  return sinUndefined({
    id: a.id,
    nombre: a.nombre,
    punto: punto(a.punto),
    estrellas: a.estrellas,
    nota: a.nota,
    opiniones: a.opiniones,
    habitacion: a.habitacion,
    metros: a.metros,
    precio: precio(a.precio),
    otrasOfertas: [],
    fotos,
    fotosDeHabitacion: Math.min(a.fotosDeHabitacion, fotos.length),
    // Cómo es, lo que se dice y sus avisos son de la ficha que mira el dueño: no salen.
    comoEs: [],
    seDice: [],
    avisos: [],
    zona: a.zona,
    andando: a.andando,
    aPie: a.aPie,
    puntos: a.puntos,
    descartado: null,
  });
}

const transporte = (t: Transporte): Transporte => ({
  id: t.id,
  clase: t.clase,
  de: t.de,
  a: t.a,
  sale: t.sale,
  vuelve: t.vuelve,
  escalas: t.escalas,
  precio: precio(t.precio),
  guardado: t.guardado,
});

function porBasesDeLaManera(p: ManeraPorBases): ManeraPorBases {
  return {
    alojamientos: p.alojamientos.map((x) => ({ base: x.base, alojamiento: x.alojamiento })),
    vuelta: p.vuelta,
    traslados: p.traslados.map((x) => ({ traslado: x.traslado, modo: x.modo })),
    partes: {
      dormir: p.partes.dormir.map((x) => ({ base: x.base, total: x.total })),
      llegar: p.partes.llegar,
      volver: p.partes.volver,
      traslados: p.partes.traslados,
      ...(p.partes.trasladosSinSumar === undefined ? {} : { trasladosSinSumar: [...p.partes.trasladosSinSumar] }),
    },
  };
}

function manera(m: Manera): Manera {
  return sinUndefined({
    id: m.id,
    alojamiento: m.alojamiento,
    transporte: m.transporte,
    total: m.total,
    moneda: m.moneda,
    // Lo que gana y pierde cada manera, y su porqué, lo escribe el que explica para el dueño: no sale.
    gana: "",
    pierde: "",
    porBases: m.porBases === undefined ? undefined : porBasesDeLaManera(m.porBases),
  });
}

const base = (b: BaseDelViaje): BaseDelViaje => ({
  id: b.id,
  nombre: b.nombre,
  punto: punto(b.punto),
  noches: b.noches,
  entrada: b.entrada,
  salida: b.salida,
  zonas: [...b.zonas],
  dias: [...b.dias],
});

const modo = (m: ModoMedido): ModoMedido => ({
  modo: m.modo,
  minutos: m.minutos,
  coste: m.coste === null ? null : { importe: m.coste.importe, moneda: m.coste.moneda },
  origen: m.origen === null ? null : { fuente: m.origen.fuente, visto: m.origen.visto, enlace: null },
});

const traslado = (t: Traslado): Traslado => ({ id: t.id, de: t.de, a: t.a, fecha: t.fecha, modos: t.modos.map(modo) });

const porBases = (p: PorBases): PorBases => ({
  bases: p.bases.map(base),
  traslados: p.traslados.map(traslado),
  llegar: { base: p.llegar.base, fecha: p.llegar.fecha, transportes: [...p.llegar.transportes] },
  volver: { base: p.volver.base, fecha: p.volver.fecha, transportes: [...p.volver.transportes] },
});

const camino = (c: CaminoGuardado): CaminoGuardado =>
  sinUndefined({ de: punto(c.de), a: punto(c.a), aPie: tramo(c.aPie), enCoche: tramo(c.enCoche) });

const horario = (h: Horario): Horario => ({
  desde: h.desde,
  hasta: h.hasta,
  franjas: h.franjas.map((f) => ({ dias: [...f.dias], abre: f.abre, cierra: f.cierra })),
  cierra: [...h.cierra],
  fuente: { url: h.fuente.url, visto: h.fuente.visto },
});

/**
 * De las entradas, solo los horarios de las paradas que salen: con ellos la web sabe qué día cierra cada sitio y
 * reparte los días como la casa. Ni sus precios (para quién y a qué edad), ni dónde se reserva, ni su web.
 */
function entradas(e: DeLasEntradas, paradas: ReadonlySet<string>): DeLasEntradas {
  return {
    sitios: e.sitios
      .filter((s) => paradas.has(s.parada))
      .map((s) => ({
        parada: s.parada,
        precios: null,
        horarios: s.horarios === null ? null : s.horarios.map(horario),
        reservar: null,
        web: null,
        mirado: s.mirado,
      })),
    falta: e.falta,
  };
}

/** Los alojamientos y transportes que hacen falta para enseñar las tres maneras y lo que eligió el dueño. */
function usados(v: Viaje, e: ElegidoDelDueno): { alojamientos: Set<string>; transportes: Set<string> } {
  const alojamientos = new Set<string>();
  const transportes = new Set<string>();
  for (const m of v.maneras) {
    alojamientos.add(m.alojamiento);
    if (m.transporte !== null) transportes.add(m.transporte);
    for (const x of m.porBases?.alojamientos ?? []) alojamientos.add(x.alojamiento);
    if (m.porBases?.vuelta) transportes.add(m.porBases.vuelta);
  }
  for (const id of [...(v.porBases?.llegar.transportes ?? []), ...(v.porBases?.volver.transportes ?? [])])
    transportes.add(id);
  if (e.alojamiento !== null) alojamientos.add(e.alojamiento);
  if (e.transporte !== null) transportes.add(e.transporte);
  return { alojamientos, transportes };
}

/** Lo elegido por el dueño, solo con lo que es de este viaje; sin sus gustos. */
function elegidoDe(v: Viaje, e: Elecciones | null): ElegidoDelDueno {
  const paradas = new Set(v.paradas.map((p) => p.id));
  const dias = Math.max(0, v.dias.length);
  const deParadas = (ids: readonly string[] | undefined): string[] => [
    ...new Set((ids ?? []).filter((id) => paradas.has(id))),
  ];
  return {
    manera: e?.way != null && v.maneras.some((m) => m.id === e.way) ? e.way : null,
    alojamiento: e?.lodging != null && v.alojamientos.some((a) => a.id === e.lodging) ? e.lodging : null,
    transporte: e?.transport != null && v.transportes.some((t) => t.id === e.transport) ? e.transport : null,
    ritmo: e?.pace ?? null,
    quitadas: deParadas(e?.removed),
    anadidas: deParadas(e?.added),
    fijadas: Object.fromEntries(
      Object.entries(e?.moved ?? {}).filter(
        ([id, n]) => paradas.has(id) && Number.isInteger(n) && n >= 0 && n < Math.max(dias, 64),
      ),
    ),
  };
}

/**
 * La foto de un viaje para quien lo abre con su enlace: la versión que el dueño tiene ahora, con lo que eligió, armada
 * campo a campo. `caduca` es hasta cuándo vale el enlace.
 */
export function fotoCompartida(v: Viaje, elecciones: Elecciones | null, caduca: string): Compartido {
  const elegido = elegidoDe(v, elecciones);
  const usa = usados(v, elegido);
  const paradas = v.paradas.map(parada);
  const deLasParadas = new Set(paradas.map((p) => p.id));
  const viaje: Viaje = sinUndefined({
    id: ID_DEL_COMPARTIDO,
    version: 1,
    muestra: v.muestra === true,
    idioma: v.idioma,
    destino: {
      nombre: v.destino.nombre,
      pais: v.destino.pais,
      punto: punto(v.destino.punto),
      encuadre: {
        oeste: v.destino.encuadre.oeste,
        sur: v.destino.encuadre.sur,
        este: v.destino.encuadre.este,
        norte: v.destino.encuadre.norte,
      },
    },
    entrada: v.entrada,
    salida: v.salida,
    adultos: v.adultos,
    // Las edades de los niños no salen: cuántos son va en la foto (`ninos`).
    ninos: [],
    habitaciones: v.habitaciones,
    ritmo: v.ritmo,
    paradas,
    dias: v.dias.map(dia),
    fuera: v.fuera.filter((id) => deLasParadas.has(id)),
    porQueFuera: Object.fromEntries(Object.entries(v.porQueFuera ?? {}).filter(([id]) => deLasParadas.has(id))),
    alojamientos: v.alojamientos.filter((a) => usa.alojamientos.has(a.id)).map(alojamiento),
    transportes: v.transportes.filter((t) => usa.transportes.has(t.id)).map(transporte),
    maneras: v.maneras.map(manera),
    palancas: [],
    // De los avisos, solo los dos de siempre, en el idioma del viaje: nunca sin ellos, y nunca uno de la casa.
    avisos: [avisosDe(v.idioma).ia, avisosDe(v.idioma).precios],
    vistazo: null,
    caminos:
      v.caminos === undefined
        ? undefined
        : { fuente: v.caminos.fuente, visto: v.caminos.visto, caminos: v.caminos.caminos.map(camino) },
    zonasDeLaRuta: v.zonasDeLaRuta?.map((z) => ({ id: z.id, nombre: z.nombre })),
    entradas: v.entradas === undefined ? undefined : entradas(v.entradas, deLasParadas),
    porBases: v.porBases === undefined ? undefined : porBases(v.porBases),
  });
  const c = v.cierre;
  const total = c === undefined ? null : (c.total.hoy ?? c.total.antes);
  return {
    formato: "compartido/1",
    listo: true,
    viaje,
    ninos: v.ninos.length,
    elegido,
    cerrado:
      c === undefined || total === null
        ? null
        : { manera: c.manera, total, moneda: c.moneda, cuando: c.cuando.slice(0, 10) },
    caduca,
  };
}

/** Lo que se ve de un viaje que aún no está en el mapa, o que está a medias: solo eso, y hasta cuándo vale. */
export const sinMapa = (caduca: string): Compartido => ({ formato: "compartido/1", listo: false, caduca });
