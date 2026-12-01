// El caso inventado de varias bases con sus capas (15.7): el viaje de tres bases de `bases.ts`, con lo que diría el de
// moverse (cómo llegar del aeropuerto a la primera base y de la última al de volver, el transporte, sus billetes y un
// ferri de una base a la siguiente con su página) y el presupuesto entero que sale de la cuenta. Nada sale de una
// fuente de verdad: todas las páginas son de `.example`.
//
// Con `node tests/cases/inventado/capas_por_base.ts`, lo graba en la mesa (`<mesa>/grabado/`), como `bases.ts`: así se
// ven en la web «Allí» y las cuentas de un viaje de varias bases sin gastar.

import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { carpetaDeLaMesa } from "../../../agent/launcher/mesa.ts";
import type { DeMoverse, PrecioDeCapa } from "../../../agent/output/capas.ts";
import { comprobarViaje, type Viaje } from "../../../agent/output/viaje.ts";
import type { EntregaDeMoverse } from "../../../agent/scripts/capa_moverse.ts";
import { presupuestoDe } from "../../../agent/scripts/presupuesto.ts";
import { conLosFerris } from "../../../agent/scripts/traslados.ts";
import { sucesosDeBasesInventados, VISTO_DE_BASES, viajeDeBasesInventado } from "./bases.ts";

const DIA = VISTO_DE_BASES.slice(0, 10);
const pagina = (ruta: string) => ({ url: `https://moverse.inventado.example/${ruta}`, visto: DIA });
const porPersona = (importe: number, ruta: string): PrecioDeCapa[] => [
  { para: "any", edades: null, cuanto: { importe, moneda: "EUR" }, fuente: pagina(ruta) },
];

/** La página del ferri de la sierra al lago: la que trae el de moverse, y con la que entra en el traslado. */
export const PAGINA_DEL_FERRI = "https://ferri.inventado.example/horarios";
/** La página del transporte del primer traslado: su enlace, que no se reserva. */
export const PAGINA_DEL_PRIMER_TRASLADO = "https://rutas.inventado.example/puerto-sierra";

/**
 * Cómo moverse en la región inventada: del aeropuerto de llegar a la zona del puerto (z1) y de la zona del lago (z4)
 * al aeropuerto de volver, en autobús; el autobús en todas las zonas; un billete suelto y un abono de un día; y el
 * ferri de la sierra al lago.
 */
export function moverseDeBases(): DeMoverse {
  return {
    llegar: [
      {
        desde: { clase: "airport", codigo: "AAA", nombre: "Aeropuerto del Puerto" },
        aZona: "z1",
        modo: "bus",
        minutos: 35,
        precios: porPersona(5, "aeropuerto-puerto"),
        hastaLas: "23:00",
        fuente: pagina("aeropuerto-puerto"),
      },
      {
        desde: { clase: "airport", codigo: "CCC", nombre: "Aeropuerto del Lago" },
        aZona: "z4",
        modo: "bus",
        minutos: 25,
        precios: porPersona(7, "aeropuerto-lago"),
        hastaLas: null,
        fuente: pagina("aeropuerto-lago"),
      },
    ],
    sinLlegar: null,
    transportes: [{ modo: "bus", zonas: ["z1", "z2", "z3", "z4"], hastaLas: "23:30", fuente: pagina("autobus") }],
    billetes: [
      {
        clase: "single",
        dias: null,
        viajes: 1,
        modos: ["bus"],
        precios: porPersona(2, "billetes"),
        fuente: pagina("billetes"),
      },
      {
        clase: "day_pass",
        dias: 1,
        viajes: null,
        modos: ["bus"],
        precios: porPersona(5, "billetes"),
        fuente: pagina("billetes"),
      },
    ],
    pagos: [{ clase: "contactless", fuente: pagina("billetes") }],
    coche: null,
    entreBases: [
      {
        deBase: "b2",
        aBase: "b3",
        modo: "ferry",
        minutos: 70,
        precios: [
          {
            para: "any",
            edades: null,
            cuanto: { importe: 15, moneda: "EUR" },
            fuente: { url: PAGINA_DEL_FERRI, visto: DIA },
          },
        ],
        fuente: { url: PAGINA_DEL_FERRI, visto: DIA },
      },
    ],
    falta: null,
  };
}

/** Lo que entregaría el de moverse de ese ferri (`between_bases`), para el ferri que llega después de la tabla. */
export function entregaDeMoverseDeBases(): EntregaDeMoverse {
  return {
    seat: "getting-around",
    arrivals: [],
    no_arrival: "not_found",
    transport: [],
    tickets: [],
    payment: [],
    car_needed: "unknown",
    between_bases: [
      {
        from_base: "b2",
        to_base: "b3",
        mode: "ferry",
        minutes: 70,
        prices: [{ for: "any", ages: null, amount: 15, currency: "EUR" }],
        source: PAGINA_DEL_FERRI,
        seen: DIA,
      },
    ],
    unknowns: [],
  } as unknown as EntregaDeMoverse;
}

/**
 * El viaje de tres bases con sus capas: cada alojamiento dice su zona y dónde se vio su precio, el primer traslado
 * en transporte trae su página, el ferri del segundo entra con lo que dice el de moverse, van las dos palancas de
 * llegar y volver, y va el de moverse con su presupuesto entero, de la cuenta.
 */
export function viajeDeBasesConCapas(): Viaje {
  const v = viajeDeBasesInventado();
  // Cada alojamiento dice su zona por su nombre, el de la ruta, como lo pone la casa al montar el viaje.
  const zonas: Record<string, string> = { "a-b1-1": "z1", "a-b1-2": "z2", "a-b2-1": "z3", "a-b2-2": "z3" };
  const nombre = (id: string): string => v.zonasDeLaRuta!.find((z) => z.id === id)!.nombre;
  for (const a of v.alojamientos) {
    a.zona = nombre(zonas[a.id] ?? "z4");
    a.precio.enlace = `https://reservas.inventado.example/${a.id}`;
  }
  const transporte = v.porBases!.traslados[0].modos.find((m) => m.modo === "transit")!;
  transporte.origen = { fuente: "rutas.inventado.example", visto: VISTO_DE_BASES, enlace: PAGINA_DEL_PRIMER_TRASLADO };
  // El ferri que trae el de moverse entra en su traslado como lo hace la casa (`conLosFerris`), donde no se sabía.
  const pb = v.porBases!;
  const conFerri = conLosFerris(
    pb.traslados,
    entregaDeMoverseDeBases(),
    { adultos: v.adultos, ninos: v.ninos },
    v.maneras[0].moneda,
  );
  pb.traslados = pb.traslados.map((t, i) =>
    t.modos.some((m) => m.modo === "ferry" && m.minutos === null && m.coste === null) ? conFerri[i] : t,
  );
  // Las dos palancas de llegar y volver, con lo que ahorran los billetes y lo que escribiría el que explica.
  v.palancas = [
    {
      id: "l1",
      clase: "open_jaw",
      ahorra: 40,
      moneda: "EUR",
      que: "Volver desde el aeropuerto de la sierra en lugar del del lago.",
      aCambio: "El último día hay que ir del lago a la sierra.",
    },
    {
      id: "l2",
      clase: "route_order",
      ahorra: 25,
      moneda: "EUR",
      que: "Hacer la ruta al revés: llegar al lago y volver desde el puerto.",
      aCambio: "Cada base cambia de fechas.",
    },
  ];
  v.moverse = moverseDeBases();
  v.presupuesto = presupuestoDe(v, { moverse: v.moverse }, { zonas: v.zonasDeLaRuta });
  return v;
}

if (import.meta.main) {
  const viaje = viajeDeBasesConCapas();
  const pegas = comprobarViaje(viaje);
  for (const x of pegas) console.log(`pega en ${x.donde}: ${x.que}`);
  if (pegas.length > 0) process.exit(1);
  const carpeta = join(carpetaDeLaMesa(), "grabado");
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(join(carpeta, "viaje.json"), JSON.stringify(viaje));
  writeFileSync(join(carpeta, "sucesos.json"), JSON.stringify(sucesosDeBasesInventados()));
  console.log(`${viaje.destino.nombre}, con sus capas por base: grabado en ${resolve(carpeta)}`);
}
