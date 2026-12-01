// Las fuentes de mentira de los traslados entre bases (15.2), para el caso inventado de tres bases: una de rutas que
// dice lo que se tarda en coche y en transporte público entre dos puntos (por la distancia, a un ritmo inventado), y
// una de vuelos con un aeropuerto inventado junto a cada base. Cuentan lo que se les pide, y se les puede hacer
// fallar, callar o dar solo lo aproximado. Nada sale de una fuente de verdad.

import type { FuenteDeRutas } from "../../../agent/scripts/caminos.ts";
import { enLineaRecta, type Punto } from "../../../agent/tools/distancias.ts";
import type { Aeropuerto, FuenteTransporte, Trayecto, Vuelo } from "../../../agent/tools/fuentes/tipos.ts";
import { VISTO_DE_BASES } from "./bases.ts";

/** La de rutas: tantos minutos por kilómetro en línea recta, en coche y en transporte; y lo que se le pidió. */
export function rutasDeTraslados(
  o: {
    /** Minutos por kilómetro en coche: uno de partida, o lo que diga para cada par. */
    coche?: number | ((de: Punto, a: Punto) => number);
    transporte?: number;
    falla?: boolean;
    aproximado?: boolean;
    sinCamino?: boolean;
  } = {},
): FuenteDeRutas & { pedidos: { como: "matriz" | "camino"; manera: string }[] } {
  const pedidos: { como: "matriz" | "camino"; manera: string }[] = [];
  const km = (de: Punto, a: Punto): number => enLineaRecta(de, a) / 1000;
  const enCoche = (de: Punto, a: Punto): number => (typeof o.coche === "function" ? o.coche(de, a) : (o.coche ?? 1));
  const fuente: FuenteDeRutas & { pedidos: typeof pedidos } = {
    nombre: "rutas-inventada",
    casillasPorPedido: 100,
    pedidos,
    async matriz(origenes, destinos, manera) {
      pedidos.push({ como: "matriz", manera });
      if (o.falla) throw new Error("no contesta: un trozo de lo que dijo");
      return origenes.map((de) =>
        destinos.map((a) => ({
          metros: Math.round(km(de, a) * 1300),
          minutos: Math.round(km(de, a) * enCoche(de, a)),
        })),
      );
    },
  };
  if (!o.sinCamino)
    fuente.camino = async (de, a, manera) => {
      pedidos.push({ como: "camino", manera });
      if (o.falla) throw new Error("no contesta");
      const ritmo = manera === "car" ? enCoche(de, a) : (o.transporte ?? 2);
      return {
        metros: Math.round(km(de, a) * 1300),
        minutos: Math.round(km(de, a) * ritmo),
        aproximado: manera === "transit" && o.aproximado === true,
      };
    };
  return fuente;
}

/** Un aeropuerto inventado junto a cada base del caso (el puerto, la sierra y el lago), y uno lejos de todo. */
export const AEROPUERTOS_DE_BASES: Aeropuerto[] = [
  { codigo: "PIA", ciudad: "PIA", nombre: "Puerto Inventado", pais: "ZZ", lat: 11.01, lon: 21.01, rutas: 20 },
  { codigo: "SIA", ciudad: "SIA", nombre: "Sierra Inventada", pais: "ZZ", lat: 11.31, lon: 21.49, rutas: 6 },
  { codigo: "LIA", ciudad: "LIA", nombre: "Lago Inventado", pais: "ZZ", lat: 11.6, lon: 22.01, rutas: 8 },
  { codigo: "FAR", ciudad: "FAR", nombre: "Lejos de Todo", pais: "ZZ", lat: -20, lon: 80, rutas: 50 },
];

/**
 * La de vuelos: de solo ida, a 50 por billete y una hora de vuelo, el día que se pide; sin el día pedido, dos días de
 * alrededor (a 40 y a 60). Lo que se le pidió queda en `pedidos`.
 */
export function vuelosDeTraslados(
  o: { falla?: boolean; sinElDia?: boolean; unDiaAlrededor?: boolean; sinAlrededor?: boolean } = {},
): FuenteTransporte & { pedidos: { como: string; t?: Trayecto }[] } {
  const pedidos: { como: string; t?: Trayecto }[] = [];
  const vuelo = (t: Trayecto, dia: string, precio: number): Vuelo => ({
    fuente: "vuelos-inventada",
    visto: VISTO_DE_BASES,
    origen: t.origen,
    destino: t.destino,
    sale: `${dia}T09:00:00Z`,
    vuelve: null,
    aerolinea: "Aire Inventado",
    numero: "AI7",
    precio,
    pasajeros: 1,
    moneda: t.moneda,
    escalasIda: 0,
    escalasVuelta: null,
    minutos: 60,
    minutosIda: 60,
    guardado: true,
    enlace: "https://vuelos.example.org/buscar",
  });
  const mover = (dia: string, n: number): string =>
    new Date(Date.parse(dia + "T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
  const fuente: FuenteTransporte & { pedidos: typeof pedidos } = {
    nombre: "vuelos-inventada",
    pedidos,
    async lugares() {
      pedidos.push({ como: "lugares" });
      if (o.falla) throw new Error("no contesta");
      return { aeropuertos: AEROPUERTOS_DE_BASES, ciudades: [] };
    },
    async fechas(t) {
      pedidos.push({ como: "fechas", t });
      if (o.falla) throw new Error("no contesta");
      return o.sinElDia ? [] : [vuelo(t, t.ida, 50)];
    },
  };
  if (!o.sinAlrededor)
    fuente.alrededor = async (t) => {
      pedidos.push({ como: "alrededor", t });
      if (o.falla) throw new Error("no contesta");
      const dias = [vuelo(t, mover(t.ida, -1), 40), vuelo(t, mover(t.ida, 2), 60), vuelo(t, mover(t.ida, 9), 10)];
      return o.unDiaAlrededor ? dias.slice(0, 1) : dias;
    };
  return fuente;
}
