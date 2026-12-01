// Lo que deja el motor del alojamiento, suelto (17.3), como lo ve la web: cada alojamiento con la forma de su ficha
// en un viaje (`Alojamiento`, en `viaje.ts`), y lo que se quedó fuera, por claves. Es parte del contrato entre la casa
// y la web, como `viaje.ts`. Solo la forma: lo monta `agent/launcher/alojamiento_suelto.ts`.

import type { Alojamiento, Punto, Vistazo } from "./viaje.ts";

/** Por qué se quedó un alojamiento fuera de los mínimos, por su clave: la frase la monta la web. */
export const FUERA_POR = ["no_score", "score", "no_reviews", "reviews", "stars", "must", "other"] as const;
export type FueraPor = (typeof FUERA_POR)[number];

/** Uno que se quedó fuera: quién, dónde, por qué y su dato (la nota, las opiniones, las estrellas o lo que falta). */
export type Fuera = { id: string; name: string; point: Punto; why: FueraPor; value: string };

/** Lo que deja una búsqueda: con la forma de su parte de un viaje, sin lo que es solo de un viaje. */
export type DelAlojamiento = {
  /** Las noches y el grupo de los precios. */
  stay: { check_in: string; check_out: string; nights: number; adults: number; children: number[]; rooms: number };
  currency: string;
  /** Cada finalista con su ficha, como en un viaje: los que valen primero, del más barato al más caro. */
  lodgings: (Alojamiento & { unknown_musts: string[] })[];
  /** Cuántos se miraron de cerca y pasaron su puerta 5. */
  looked: number;
  /** Lo que se vio al buscar: los devueltos, los que pasan los mínimos y los que tienen precio, con sus puntos. */
  found: Vistazo;
  /** Por qué no hay ninguno con precio, por su clave; null si los hay. */
  none: "nothing" | "none_pass" | "none_priced" | null;
  /** Lo que se quedó fuera de los mínimos: cuántos por cada porqué, y los primeros, uno a uno. */
  left_out: { total: number; by: Partial<Record<FueraPor, number>>; some: Fuera[] };
  /** Los que pasan los mínimos y no tienen precio para esas noches y ese grupo. */
  without_price: number;
  /** Los que pasan los mínimos y se quedaron sin pedir su precio, por el tope de la búsqueda. */
  not_asked: number;
  /** Sin sitios que ver, la nota de cada uno va sin la parte de la zona: siempre verdadero aquí, y se dice. */
  no_zone_score: true;
};
