// Las fuentes y los asientos de mentira de un viaje de varias bases entero (15.6), con el caso inventado de tres bases:
// una fuente de alojamiento con cuatro hoteles junto a cada zona de la ruta (puede dejar una base sin nada), una de
// vuelos con un aeropuerto lejos, de donde sale el viajero, y uno junto a la primera base y a la última, la de rutas
// de los traslados, y lo que elegiría el del día a día con los sitios de cada base. Nada sale de una fuente de verdad.

import { nochesEntre } from "../../../agent/output/viaje.ts";
import type { Fuentes } from "../../../agent/launcher/investigar.ts";
import type { EntregaDeSitios } from "../../../agent/scripts/formas.ts";
import { enLineaRecta } from "../../../agent/tools/distancias.ts";
import type {
  Aeropuerto,
  Alojamiento,
  FuenteAlojamiento,
  FuenteTransporte,
  Precio,
  Trayecto,
  Vuelo,
} from "../../../agent/tools/fuentes/tipos.ts";
import type { Sitio } from "../../../agent/tools/sitios.ts";
import { JPEG } from "./asientos.ts";
import { rutaDeBases, SITIOS_DE_BASES, VISTO_DE_BASES } from "./bases.ts";
import { detalleDe, OPINIONES } from "./inventado.ts";
import { rutasDeTraslados } from "./traslados.ts";

/**
 * La de alojamiento: cuatro hoteles junto al centro de cada zona de la ruta, del más barato (y peor nota) al más caro
 * (y mejor nota), a 45 más 15 por cada uno la noche. Puede dejar una base sin nada (`vacia`).
 */
export function camasPorBase(o: { vacia?: string } = {}): FuenteAlojamiento {
  const todos: { a: Alojamiento; base: string; noche: number }[] = [];
  for (const z of rutaDeBases().zonas)
    for (let k = 1; k <= 4; k++)
      todos.push({
        a: {
          fuente: "inventada",
          visto: VISTO_DE_BASES,
          id: `${z.id}-h${k}`,
          nombre: `Hotel ${k} de ${z.name} Inventado`,
          lat: z.centre.lat + 0.001 * k,
          lon: z.centre.lon,
          nota: 8.4 + 0.2 * k,
          opiniones: 200 + 50 * k,
          estrellas: 4,
          tipo: "hotel",
        },
        base: z.base,
        noche: 45 + 15 * k,
      });
  return {
    nombre: "inventada",
    async lista(e) {
      return todos.filter((x) => x.base !== o.vacia && enLineaRecta(x.a, e) <= e.radio).map((x) => ({ ...x.a }));
    },
    async precios(ids, e) {
      return ids.flatMap((id): Precio[] => {
        const x = todos.find((y) => y.a.id === id);
        if (x === undefined) return [];
        return [
          {
            fuente: "inventada",
            visto: VISTO_DE_BASES,
            id,
            total: x.noche * nochesEntre(e.entrada, e.salida),
            tasasAparte: 0,
            moneda: e.moneda,
            habitacion: "Doble",
            idHabitacion: "h1",
            regimen: null,
            cancelable: true,
            entrada: e.entrada,
            salida: e.salida,
            adultos: e.adultos,
            habitaciones: e.habitaciones,
            vendedor: "inventada",
            enlace: null,
          },
        ];
      });
    },
    async detalle(id) {
      return detalleDe(id);
    },
    async opiniones() {
      return OPINIONES.map((x) => ({ ...x }));
    },
  };
}

const aeropuerto = (codigo: string, lat: number, lon: number, pais = "ZZ"): Aeropuerto => ({
  codigo,
  ciudad: codigo,
  nombre: `Aeropuerto ${codigo} Inventado`,
  pais,
  lat,
  lon,
  rutas: 20,
});

/** Los aeropuertos: el de donde sale el viajero, lejos; uno junto a la primera base y otro junto a la última. */
export const AEROPUERTOS_DE_VARIAS_BASES: Aeropuerto[] = [
  aeropuerto("OOO", 40.0, -3.0, "YY"),
  aeropuerto("AAA", 11.01, 21.01),
  aeropuerto("CCC", 11.61, 22.01),
];

/** Lo guardado por viajero, de ida: llegar, volver, y la ruta al revés. Entre las bases no hay ningún vuelo. */
export const PRECIOS_DE_VARIAS_BASES: Record<string, number> = {
  "OOO>AAA": 180,
  "CCC>OOO": 170,
  "OOO>CCC": 150,
  "AAA>OOO": 140,
};

/** La de vuelos: de solo ida, con lo guardado para el día que se pide; sin días de alrededor. */
export function vuelosDeVariasBases(precios: Record<string, number> = PRECIOS_DE_VARIAS_BASES): FuenteTransporte {
  const vuelo = (t: Trayecto, precio: number): Vuelo => ({
    fuente: "vuelos-inventada",
    visto: VISTO_DE_BASES,
    origen: t.origen,
    destino: t.destino,
    sale: `${t.ida}T09:00:00Z`,
    vuelve: null,
    aerolinea: "Aire Inventado",
    numero: "AI7",
    precio,
    pasajeros: 1,
    moneda: t.moneda,
    escalasIda: 0,
    escalasVuelta: null,
    minutos: 300,
    minutosIda: 300,
    guardado: true,
    enlace: "https://vuelos.example.org/buscar",
  });
  return {
    nombre: "vuelos-inventada",
    async lugares() {
      return { aeropuertos: AEROPUERTOS_DE_VARIAS_BASES, ciudades: [] };
    },
    async fechas(t) {
      const p = t.vuelta === null ? precios[`${t.origen}>${t.destino}`] : undefined;
      return p === undefined ? [] : [vuelo(t, p)];
    },
  };
}

const dentro = (s: Sitio, c: { west: number; south: number; east: number; north: number }): boolean =>
  s.punto.lat >= c.south && s.punto.lat <= c.north && s.punto.lon >= c.west && s.punto.lon <= c.east;

/** Todas las fuentes de un viaje de varias bases, de mentira. */
export function fuentesDeVariasBases(
  o: { vacia?: string; precios?: Record<string, number>; sinRutas?: boolean } = {},
): Fuentes {
  return {
    alojamiento: camasPorBase({ vacia: o.vacia }),
    sitios: async (e) => SITIOS_DE_BASES.filter((s) => dentro(s, e.destination.box)),
    resumenes: async (s) => new Map(s.map((x) => [x.id, `About ${x.nombre}.`])),
    fotos: async () => new Map(),
    transporte: vuelosDeVariasBases(o.precios),
    bajarFotos: { traer: async () => JPEG, segura: () => true, encoger: async (b) => b },
    ...(o.sinRutas ? {} : { rutas: rutasDeTraslados() }),
    desde: "2027-01-01",
  };
}

/** Lo que elegiría el del día a día con los sitios de cada base: todos, con el lago como imprescindible. */
export function entregaDeSitiosPorBase(dados: { id: string }[]): EntregaDeSitios {
  return {
    seat: "sights-picker",
    go: dados.map((s) => ({
      id: s.id,
      why: "Lo que hay alrededor de su base.",
      minutes: 60,
      best_time: "any",
      book_ahead: "unknown",
      must: s.id === "Q301",
    })),
    skip: [],
    missing: [],
    unknowns: [],
  };
}
