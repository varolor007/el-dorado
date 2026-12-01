// Lo de varias bases de un viaje, para la web (15.1). La web lo pide aquí, y no a `porBases` del viaje: un viaje de
// una base, o de antes, no lo lleva, y se lee como de una sola base. Hoy la web pinta igual un viaje de una base y uno
// de varias; pintar cada base, sus días y sus traslados es el 15.8, con esto.

export {
  baseDelDia,
  basesSeguidas,
  esDiaDeTraslado,
  maneraPorBasesDe,
  porBasesDe,
  totalDeLasPartes,
  type BaseDelViaje,
  type Extremo,
  type ManeraPorBases,
  type ModoMedido,
  type PartesDelTotal,
  type PorBases,
  type Traslado,
} from "../../../agent/output/viaje.ts";
