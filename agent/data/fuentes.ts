// Lo que se hace cuando una fuente falla una vez (16.1): un corte de la red, un tiempo agotado o un fallo suyo (un
// 5xx) se pasan solos casi siempre, y se le vuelve a pedir antes de dar el fallo por bueno. Lo que dice que se le
// pidió mal (un 4xx que no es un 429) no se repite: pedirlo igual daría lo mismo.

/** Cuántas veces de más se le pide, y cuánto se espera antes, en segundos. */
export const OTRA_VEZ_A_UNA_FUENTE = { veces: 1, segundos: 5 };

/**
 * Los POST de las fuentes, cada uno con su marca: si solo pregunta y se puede pedir otra vez tras un corte, un tiempo
 * agotado o un 5xx sin que se cobre ni se haga nada dos veces. Los GET se repiten siempre. Marcado de partida, el más
 * prudente: los precios de la lista de alojamientos solo preguntan y no se cobran por pedido (cuentan como una búsqueda
 * más de las que sus condiciones dejan); la búsqueda de una zona se cobra por consulta; y la matriz de distancias gasta
 * créditos por casilla, y quien la pide sigue sin ella.
 */
export const POST_QUE_SE_REPITEN = {
  preciosDeLaLista: true,
  ofertasDeUnaZona: false,
  matrizDeDistancias: false,
} as const;
