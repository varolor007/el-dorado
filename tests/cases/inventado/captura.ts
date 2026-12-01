// La captura de un vuelo del caso inventado (16.5): lo que entregaría el que la lee, de mentira. Casa con el viaje
// inventado (de Origen Inventado a Villa Inventada, en sus fechas y en euros) salvo que se le pida otra cosa.

import { ESTANCIA } from "./inventado.ts";

export type Objeto = Record<string, any>;

const dia = (fecha: string): { year: number; month: number; day: number } => {
  const [year, month, day] = fecha.split("-").map(Number);
  return { year, month, day };
};

/** Un tramo leído de la captura inventada. */
export function tramoInventado(de: string, a: string, fecha: string, sale: string): Objeto {
  return {
    from: { code: de, name: "unknown" },
    to: { code: a, name: "unknown" },
    date: dia(fecha),
    departs: sale,
    arrives: "unknown",
    arrives_next_day: false,
    stops: 0,
    airline: "Aerolinea Inventada",
    flight_number: "IV 123",
  };
}

/** Lo que entregaría el que lee una captura que casa con el viaje inventado: ida y vuelta, 180 euros para dos. */
export function entregaDelLector(cambia: (e: Objeto) => void = () => {}): Objeto {
  const e: Objeto = {
    seat: "flight-reader",
    is_flight: true,
    outbound: tramoInventado("OOO", "VVV", ESTANCIA.entrada, "09:15"),
    return: tramoInventado("VVV", "OOO", ESTANCIA.salida, "18:40"),
    price: { amount: 180, currency: "EUR", for_travellers: 2 },
    bag: "unknown",
    text_asks_something: false,
  };
  cambia(e);
  return e;
}
