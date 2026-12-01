// El caso inventado de varias bases (15.1): una región que no existe, recorrida en tres bases, con lo que pidió un
// viajero inventado, los sitios alrededor de cada base, lo que entregaría el de la ruta y el viaje entero con su forma
// de bases, como lo recibiría la web. Lo usan las pruebas de todo el bloque 15. Nada sale de una fuente de verdad: los
// traslados, los billetes y los alojamientos por base son inventados.
//
// Con `node tests/cases/inventado/bases.ts`, lo graba en la mesa (`<mesa>/grabado/`), que es de donde la web en seco
// lee el viaje grabado: así se ve en la web un viaje de varias bases sin gastar.

import { trasladoEnGoogleMaps } from "../../../agent/tools/enlaces.ts";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { AVISOS } from "../../../agent/data/palabras.ts";
import { carpetaDeLaMesa } from "../../../agent/launcher/mesa.ts";
import {
  comprobarSucesos,
  comprobarViaje,
  partesDeLaManera,
  totalDeLasPartes,
  type Alojamiento,
  type Manera,
  type ManeraPorBases,
  type ModoMedido,
  type Parada,
  type Suceso,
  type Transporte,
  type Viaje,
} from "../../../agent/output/viaje.ts";
import type { ModoDeTraslado } from "../../../agent/data/bases.ts";
import { basesDeLaRuta, zonasDeLaRutaDe } from "../../../agent/scripts/bases.ts";
import { repartirElViaje } from "../../../agent/scripts/ritmo_por_base.ts";
import type { Entendido, EntregaDeRuta, Lugar, Ruta } from "../../../agent/scripts/formas.ts";
import { lugarDe, resolverZonas } from "../../../agent/scripts/ruta.ts";
import type { Sitio } from "../../../agent/tools/sitios.ts";

export const VISTO_DE_BASES = "2027-01-10T09:00:00.000Z";

/** Siete noches para dos por una región inventada, durmiendo en varios sitios, con el lago como imprescindible. */
export const ENTENDIDO_DE_BASES: Entendido = {
  language: "es",
  currency: "EUR",
  destination: {
    name: "Tierra Inventada",
    country: "ZZ",
    kind: "region",
    centre: { lat: 11.3, lon: 21.5 },
    box: { west: 20.8, south: 10.8, east: 22.2, north: 11.8 },
    airport: null,
  },
  origin: { name: "Origen Inventado", country: "YY", airport: "OOO" },
  dates: { check_in: "2027-04-10", check_out: "2027-04-17", flexible: false },
  travellers: { adults: 2, children: [], rooms: 1, passports: ["YY", "YY"] },
  budget: "medium",
  looking_for: ["naturaleza", "pueblos"],
  pace: "normal",
  tastes: [{ thing: "the lake", weight: "must", quote: "no me quiero ir sin ver el lago" }],
  limits: [],
  booked: [],
  moving: { several_places: true, leave_country: false, how_much: "some" },
};

function sitio(id: string, nombre: string, clase: string, lat: number, lon: number, enlaces: number): Sitio {
  return {
    id,
    nombre,
    clase,
    clases: [clase],
    punto: { lat, lon },
    enlaces,
    descripcion: `${clase} in an invented region`,
    articulo: null,
    articuloEnIngles: null,
    archivo: null,
    fuente: "inventada",
    visto: VISTO_DE_BASES,
  };
}

/** Nueve sitios, tres alrededor de cada base: el puerto, al oeste; la sierra, en medio; y el lago, al este. */
export const SITIOS_DE_BASES: Sitio[] = [
  sitio("Q101", "Muelle Inventado", "landmark", 11.0, 21.0, 40),
  sitio("Q102", "Lonja Inventada", "market", 11.004, 21.006, 22),
  sitio("Q103", "Faro del Cabo Inventado", "monument", 11.02, 20.98, 30),
  sitio("Q201", "Pico Inventado", "nature", 11.32, 21.52, 35),
  sitio("Q202", "Monasterio de la Sierra", "worship", 11.3, 21.5, 28),
  sitio("Q203", "Cascada Inventada", "nature", 11.29, 21.53, 19),
  sitio("Q301", "Lago Inventado", "nature", 11.6, 22.0, 45),
  sitio("Q302", "Pueblo del Lago", "landmark", 11.61, 22.01, 17),
  sitio("Q303", "Mirador del Lago", "viewpoint", 11.59, 22.02, 14),
];

export const LUGARES_DE_BASES: Lugar[] = SITIOS_DE_BASES.map((s) => lugarDe(s));

/**
 * La ruta que entregaría un asiento aplicado: tres bases (tres noches, dos y dos), entra por el puerto y sale por el
 * lago. Sin traslados en su material, no sabe lo que duran y lo dice, como pide su contrato.
 */
export function entregaDeRutaDeBases(): EntregaDeRuta {
  const zona = (id: string, name: string, anchors: string[], near: string[], why: string) => ({
    id,
    name,
    anchors,
    radius_m: 1200,
    near,
    why,
  });
  return {
    seat: "route-planner",
    shape: "route",
    bases: [
      {
        id: "b1",
        name: "Puerto Inventado",
        nights: 3,
        why: "the coast and its villages, to arrive and rest",
        zones: [
          zona("z1", "Harbour", ["Q101"], ["Q101", "Q102"], "on the quay, with the fish market next door"),
          zona("z2", "Cape", ["Q103"], ["Q103"], "by the lighthouse, quieter"),
        ],
      },
      {
        id: "b2",
        name: "Sierra Inventada",
        nights: 2,
        why: "the mountains, with the peak and the waterfall",
        zones: [zona("z3", "Monastery", ["Q202"], ["Q201", "Q202", "Q203"], "below the peak, next to the monastery")],
      },
      {
        id: "b3",
        name: "Lago Inventado",
        nights: 2,
        why: "the lake the traveller wants to see, to end the trip",
        zones: [zona("z4", "Lakeside", ["Q301", "Q302"], ["Q301", "Q302", "Q303"], "on the shore, by the village")],
      },
    ],
    transfers: [
      { from: "b1", to: "b2", minutes: "unknown", by: "car", source: "unknown" },
      { from: "b2", to: "b3", minutes: "unknown", by: "car", source: "unknown" },
    ],
    entry: { base: "b1", why: "the coast is closest to the airport" },
    exit: { base: "b3", why: "the lake is the last stop" },
    musts: [{ what: "the lake", covered: true, where_or_why: "b3: the lake anchors zone z4" }],
    left_out: [],
    unknowns: ["how long the transfers take: there are no measured transfers yet"],
  };
}

/** La ruta ya resuelta, como la guarda la investigación (`ruta.json`). */
export function rutaDeBases(): Ruta {
  const entrega = entregaDeRutaDeBases();
  return { entrega, zonas: resolverZonas(entrega, LUGARES_DE_BASES) };
}

const precio = (total: number) => ({
  total,
  moneda: "EUR",
  vendedor: "inventada",
  visto: VISTO_DE_BASES,
  enlace: null,
});
const origen = { fuente: "inventada", visto: VISTO_DE_BASES, enlace: null };

function parada(s: Sitio, minutos: number, porQue: string, imprescindible = false): Parada {
  return {
    id: s.id,
    nombre: s.nombre,
    clase: s.clase,
    punto: s.punto,
    porQue,
    minutos,
    imprescindible,
    foto: null,
    origen,
  };
}

function alojamiento(id: string, nombre: string, lat: number, lon: number, total: number, nota: number): Alojamiento {
  return {
    id,
    nombre,
    punto: { lat, lon },
    estrellas: 4,
    nota,
    opiniones: 300,
    habitacion: "Doble",
    metros: null,
    precio: precio(total),
    otrasOfertas: [],
    fotos: [],
    fotosDeHabitacion: 0,
    comoEs: [],
    seDice: [],
    avisos: ["no_room_photos"],
  };
}

function billete(id: string, de: string, a: string, sale: string, total: number): Transporte {
  return { id, clase: "flight", de, a, sale, vuelve: null, escalas: 0, precio: precio(total), guardado: true };
}

const medido = (modo: ModoDeTraslado, minutos: number, importe: number): ModoMedido => ({
  modo,
  minutos,
  coste: { importe, moneda: "EUR" },
  origen,
});
const sinSaber = (modo: ModoDeTraslado): ModoMedido => ({ modo, minutos: null, coste: null, origen: null });

/**
 * El viaje entero de varias bases, con la forma que la casa le da a la web: tres bases con sus fechas, sus zonas y sus
 * días; dos traslados (el segundo, con un ferri del que no se sabe nada); dos vuelos de ida; dos alojamientos por base;
 * y tres maneras, cada una con un alojamiento por base y su total por partes. Las bases salen del código, de la ruta.
 */
export function viajeDeBasesInventado(): Viaje {
  const ruta = rutaDeBases();
  const porBases = basesDeLaRuta(ruta, ENTENDIDO_DE_BASES.dates.check_in);
  porBases.traslados[0].modos = [medido("car", 75, 60), medido("transit", 140, 22)];
  porBases.traslados[1].modos = [medido("car", 95, 70), sinSaber("ferry")];
  // El coche y el transporte público, con el enlace al trayecto en Google Maps que arma la casa al medirlos.
  for (const t of porBases.traslados) {
    const de = porBases.bases.find((b) => b.id === t.de)!.punto;
    const a = porBases.bases.find((b) => b.id === t.a)!.punto;
    t.modos = t.modos.map((m) =>
      m.origen !== null && (m.modo === "car" || m.modo === "transit")
        ? { ...m, origen: { ...m.origen, enlace: trasladoEnGoogleMaps(de, a, m.modo) } }
        : m,
    );
  }
  porBases.llegar.transportes = ["t-ida"];
  porBases.volver.transportes = ["t-vuelta"];
  const s = new Map(SITIOS_DE_BASES.map((x) => [x.id, x]));
  const p = (id: string, minutos: number, porQue: string, imprescindible = false): Parada =>
    parada(s.get(id)!, minutos, porQue, imprescindible);
  const v: Viaje = {
    id: "viaje-de-bases-inventado",
    version: 1,
    muestra: true,
    idioma: "es",
    destino: {
      nombre: "Tierra Inventada",
      pais: "ZZ",
      punto: { lat: 11.3, lon: 21.5 },
      encuadre: { oeste: 20.8, sur: 10.8, este: 22.2, norte: 11.8 },
    },
    entrada: "2027-04-10",
    salida: "2027-04-17",
    adultos: 2,
    ninos: [],
    habitaciones: 1,
    ritmo: "normal",
    paradas: [
      p("Q101", 60, "Los barcos al llegar la tarde."),
      p("Q102", 45, "Para comer pescado de pie."),
      p("Q103", 90, "El cabo entero desde arriba."),
      p("Q202", 60, "El claustro y su silencio."),
      p("Q201", 180, "La subida que da sentido a la sierra."),
      p("Q203", 60, "Un baño frío a media mañana."),
      p("Q301", 120, "Es a lo que se viene.", true),
      p("Q302", 45, "Casas de madera junto al agua."),
      p("Q303", 30, "El lago entero al atardecer."),
    ],
    dias: [
      { fecha: "2027-04-11", titulo: "El puerto", paradas: ["Q101", "Q102"], metros: [700] },
      { fecha: "2027-04-12", titulo: "El cabo", paradas: ["Q103"], metros: [] },
      { fecha: "2027-04-13", titulo: "Llegar a la sierra", paradas: ["Q202"], metros: [] },
      { fecha: "2027-04-14", titulo: "El pico", paradas: ["Q201", "Q203"], metros: [3500] },
      { fecha: "2027-04-15", titulo: "Llegar al lago", paradas: ["Q303"], metros: [] },
      { fecha: "2027-04-16", titulo: "El lago", paradas: ["Q301", "Q302"], metros: [1500] },
    ],
    fuera: [],
    porQueFuera: {},
    alojamientos: [
      alojamiento("a-b1-1", "Pensión del Muelle Inventada", 11.001, 21.002, 210, 8.6),
      alojamiento("a-b1-2", "Hotel del Cabo Inventado", 11.019, 20.982, 300, 9.1),
      alojamiento("a-b2-1", "Albergue de la Sierra Inventado", 11.301, 21.501, 130, 8.5),
      alojamiento("a-b2-2", "Hospedería del Monasterio Inventada", 11.299, 21.499, 190, 9.2),
      alojamiento("a-b3-1", "Casa del Pueblo Inventada", 11.609, 22.009, 150, 8.7),
      alojamiento("a-b3-2", "Hotel de la Orilla Inventado", 11.602, 22.004, 240, 9.3),
    ],
    transportes: [
      billete("t-ida", "OOO", "AAA", "2027-04-10", 180),
      billete("t-vuelta", "CCC", "OOO", "2027-04-17", 170),
    ],
    maneras: [],
    palancas: [],
    avisos: [AVISOS.es.ia, AVISOS.es.precios],
    vistazo: null,
    zonasDeLaRuta: zonasDeLaRutaDe(ruta),
    porBases,
  };
  const manera = (
    id: Manera["id"],
    alojamientos: [string, string, string],
    modos: [ModoDeTraslado, ModoDeTraslado | null],
    gana: string,
    pierde: string,
  ): Manera => {
    const pb: ManeraPorBases = {
      alojamientos: porBases.bases.map((b, i) => ({ base: b.id, alojamiento: alojamientos[i] })),
      vuelta: "t-vuelta",
      traslados: porBases.traslados.map((t, i) => ({ traslado: t.id, modo: modos[i] })),
      partes: { dormir: [], llegar: null, volver: null, traslados: null },
    };
    const m: Manera = { id, alojamiento: alojamientos[0], transporte: "t-ida", total: 0, moneda: "EUR", gana, pierde };
    pb.partes = partesDeLaManera(v, m, pb);
    return { ...m, total: totalDeLasPartes(pb.partes), porBases: pb };
  };
  v.maneras = [
    manera(
      "cheapest",
      ["a-b1-1", "a-b2-1", "a-b3-1"],
      ["transit", "car"],
      "La que menos cuesta.",
      "Más lejos del agua.",
    ),
    manera("best_value", ["a-b1-2", "a-b2-2", "a-b3-2"], ["car", "car"], "Lo mejor de cada base.", "Cuesta más."),
    manera(
      "different",
      ["a-b1-2", "a-b2-1", "a-b3-2"],
      ["car", null],
      "Ahorra en la sierra.",
      "Del segundo traslado no se sabe el precio.",
    ),
  ];
  // Lo que sabe la casa de cada base al montar el viaje (15.7): de qué base es cada sitio y cada alojamiento, y lo que
  // tarda cada traslado por lo más rápido que se sabe. Con eso, los días son los que reparte la casa, base a base.
  // Los sitios se llaman Q1.., Q2.. y Q3.. por su base, y los alojamientos a-b1-.., a-b2-.. y a-b3-...
  const deLaBase = (id: string): string =>
    `b${/^Q(\d)|^a-b(\d)-/
      .exec(id)!
      .slice(1)
      .find((x) => x !== undefined)}`;
  porBases.deLaCasa = {
    paradas: Object.fromEntries(v.paradas.map((x) => [x.id, deLaBase(x.id)])),
    alojamientos: Object.fromEntries(v.alojamientos.map((a) => [a.id, deLaBase(a.id)])),
    minutos: { "b1>b2": 75, "b2>b3": 95 },
  };
  const reparto = repartirElViaje(v, v.ritmo);
  return { ...v, dias: reparto.dias, fuera: reparto.fuera, porQueFuera: reparto.porQue };
}

/**
 * Lo que contaría la casa en vivo de ese viaje, como `sucesosDe`: cada base, lo encontrado, los sitios, los días y
 * las maneras.
 */
export function sucesosDeBasesInventados(): Suceso[] {
  const v = viajeDeBasesInventado();
  const sucesos: Suceso[] = [];
  let t = 0;
  const pasa = (s: Omit<Suceso, "t">): void => void sucesos.push({ t: (t += 400), ...s });
  for (const b of v.porBases!.bases) pasa({ clase: "zone", punto: b.punto, radio: 1200, nombre: b.nombre });
  pasa({ clase: "lodgings_found", n: 18 });
  pasa({ clase: "lodgings_pass", n: 9 });
  pasa({ clase: "lodgings_priced", n: 6 });
  for (const a of v.alojamientos) pasa({ clase: "finalist", ref: a.id, punto: a.punto, nombre: a.nombre });
  pasa({ clase: "sights_found", n: v.paradas.length });
  for (const x of v.paradas) pasa({ clase: "sight", ref: x.id, punto: x.punto, nombre: x.nombre });
  v.dias.forEach((d, i) => pasa({ clase: "day", n: i + 1, nombre: d.titulo }));
  for (const m of v.maneras) pasa({ clase: "way", ref: m.id });
  pasa({ clase: "done" });
  return sucesos;
}

if (import.meta.main) {
  const viaje = viajeDeBasesInventado();
  const sucesos = sucesosDeBasesInventados();
  const pegas = [...comprobarViaje(viaje), ...comprobarSucesos(sucesos)];
  for (const x of pegas) console.log(`pega en ${x.donde}: ${x.que}`);
  if (pegas.length > 0) process.exit(1);
  const carpeta = join(carpetaDeLaMesa(), "grabado");
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(join(carpeta, "viaje.json"), JSON.stringify(viaje));
  writeFileSync(join(carpeta, "sucesos.json"), JSON.stringify(sucesos));
  console.log(`${viaje.destino.nombre}: ${viaje.porBases!.bases.length} bases; grabado en ${resolve(carpeta)}`);
}
