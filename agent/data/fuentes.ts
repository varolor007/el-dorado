// Lo que se hace cuando una fuente falla una vez (16.1): un corte de la red, un tiempo agotado o un fallo suyo (un
// 5xx) se pasan solos casi siempre, y se le vuelve a pedir antes de dar el fallo por bueno. Lo que dice que se le
// pidió mal (un 4xx que no es un 429) no se repite: pedirlo igual daría lo mismo.

/** Cuántas veces de más se le pide, y cuánto se espera antes, en segundos. */
export const OTRA_VEZ_A_UNA_FUENTE = { veces: 1, segundos: 5 };
