// La puerta 6: ¿cada número sale de la tabla? Lo que el código comprueba, desde fuera, de lo que entrega el asiento
// que cruza. Mide cuentas y que las piezas casen: que cada número es el de la tabla del código, que cada manera es
// una fila entera (las mismas fechas y el mismo grupo), que la más barata y la mejor por lo que cuesta son las que
// marcó el código, que la distinta lleva su palanca, que cada palanca de la lista fija tiene su estado y que no hay
// más de dos rondas. No mide si había un viaje mejor sin probar: eso lo cubre que la lista de palancas sea fija.

import {
  AHORRO_QUE_SE_CUENTA,
  PALANCAS,
  PALANCAS_DE_UNA_MANERA,
  PALANCAS_QUE_SE_CUENTAN,
  PETICIONES_POR_RONDA,
  RONDAS,
  SE_PUEDE_PEDIR,
} from "../data/palancas.ts";
import type { Presupuesto } from "../output/capas.ts";
import { ESTADOS_EN_EL_CRUCE, type Entendido, type FilaDelCruce, type Tabla } from "../scripts/formas.ts";
import {
  cifrasQueNoSonDeLaCuenta,
  conLaCuenta,
  contadosDelViaje,
  queDiceDelPresupuesto,
} from "./cifras_del_presupuesto.ts";
import type { Rojo, Veredicto } from "./puerta_busqueda.ts";
import { numerosDe, numerosDeMas } from "./textos.ts";

/** Lo que tuvo delante: la tabla y el viaje; y el presupuesto entero, si se le dio (14.5). */
export type MaterialDeCruce = { tabla: Tabla; viaje: Entendido; presupuesto?: Presupuesto };

const LO_QUE_LLEVA = ["seat", "levers", "ways", "tell", "checks", "requests", "unknowns"];
const ESTADOS_DE_UNA_MIRADA = ["ok", "problem", "unknown"];

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => v !== null && typeof v === "object" && !Array.isArray(v);
const esTexto = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Lo que se puede citar por su nombre de dentro en una tabla de varias bases. */
function idsDeLasBases(t: Tabla): string[] {
  const pb = t.by_bases!;
  return [
    ...pb.bases.map((b) => b.id),
    ...pb.lodgings.map((a) => a.lodging),
    ...t.rows.flatMap((r) => (r.bases ?? []).flatMap((b) => [b.lodging, b.zone ?? ""])),
    ...pb.transfers.map((x) => x.id),
    ...[pb.getting_there?.ticket ?? "", pb.getting_back?.ticket ?? ""],
  ].filter((x) => x !== "");
}

/**
 * Lo que tiene que cumplir una fila de una tabla de varias bases para ser una manera (15.6): un alojamiento por base,
 * en su orden, cada uno de su base y sin descartar, y un total que es la suma de sus partes, sin lo que no se sabe.
 */
export function pegasDeUnaFilaPorBases(r: FilaDelCruce, t: Tabla): string[] {
  const pb = t.by_bases;
  if (pb === undefined) return [];
  const pegas: string[] = [];
  const suyas = r.bases ?? [];
  if (suyas.length !== pb.bases.length || suyas.some((b, i) => b.base !== pb.bases[i].id))
    pegas.push("no lleva un alojamiento por base, en el orden de las bases");
  for (const b of suyas) {
    const a = pb.lodgings.find((x) => x.lodging === b.lodging);
    if (a === undefined) pegas.push(`su alojamiento ${b.lodging} no es de la tabla`);
    else if (a.base !== b.base) pegas.push(`su alojamiento ${b.lodging} es de la base ${a.base}, y va en la ${b.base}`);
    else if (a.discarded !== "") pegas.push(`su alojamiento ${b.lodging} está descartado: ${a.discarded}`);
  }
  const p = r.parts;
  if (p === undefined) return [...pegas, "no dice de qué se compone su total"];
  const sabido = (v: number | string): number => (typeof v === "number" ? v : 0);
  const suma =
    p.lodging.reduce((s, x) => s + x.total, 0) + sabido(p.getting_there) + sabido(p.getting_back) + sabido(p.transfers);
  if (Math.round(suma * 100) / 100 !== r.total) pegas.push("su total no es la suma de sus partes");
  return pegas;
}

/** Todos los números que hay en algo: los que son números y los que van dentro de un texto (una fecha, un nombre). */
export function numerosEn(algo: unknown, hallados: Set<number> = new Set()): Set<number> {
  if (typeof algo === "number" && Number.isFinite(algo)) {
    hallados.add(algo);
    hallados.add(Math.abs(algo));
  } else if (typeof algo === "string") for (const n of numerosDe(algo)) hallados.add(n);
  else if (Array.isArray(algo)) for (const x of algo) numerosEn(x, hallados);
  else if (esObjeto(algo)) for (const x of Object.values(algo)) numerosEn(x, hallados);
  return hallados;
}

export function puertaCruce(entrega: unknown, m: MaterialDeCruce): Veredicto {
  const rojos: Rojo[] = [];
  const rojo = (donde: string, que: string): void => void rojos.push({ donde, que });
  if (!esObjeto(entrega)) return { verde: false, rojos: [{ donde: "delivery", que: "la entrega no es un objeto" }] };
  const t = m.tabla;

  // 1. La forma.
  for (const campo of LO_QUE_LLEVA) if (!(campo in entrega)) rojo(campo, "falta en la entrega");
  for (const campo of Object.keys(entrega)) if (!LO_QUE_LLEVA.includes(campo)) rojo(campo, "no es de la entrega");
  if (entrega.seat !== "trip-crosser") rojo("seat", "la entrega no es del asiento que cruza");
  for (const nombre of ["levers", "tell", "checks", "requests", "unknowns"])
    if (nombre in entrega && !Array.isArray(entrega[nombre])) rojo(nombre, "no es una lista");

  const fila = new Map(t.rows.map((r) => [r.id, r]));
  const filaDePalanca = new Map(t.levers.map((l) => [l.id, l]));
  const numeros = numerosEn(t);
  // Lo que el asiento puede citar por su nombre de dentro: las filas, las palancas, los alojamientos, las zonas y el
  // transporte. La cifra de «r3» no es un número que haya que buscar en la tabla.
  const ids = [
    ...t.rows.flatMap((r) => [r.id, r.lodging, r.zone ?? "", r.transport ?? ""]),
    ...t.levers.map((l) => l.id),
    // Con varias bases, también cada base, cada alojamiento de cada base, su zona, sus billetes y sus traslados.
    ...(t.by_bases === undefined ? [] : idsDeLasBases(t)),
  ];
  const porBases = t.by_bases;
  const { dates, travellers } = m.viaje;
  const contados = contadosDelViaje(dates.check_in, dates.check_out, travellers.adults, travellers.children);
  /**
   * Un texto del asiento no puede traer un número que no esté en la tabla, vaya suelto o pegado a una letra; y si
   * habla del presupuesto entero, su cifra tiene que ser la de la cuenta.
   */
  const sinNumerosSuyos = (donde: string, texto: unknown): void => {
    if (typeof texto !== "string") return;
    for (const n of numerosDeMas(texto, conLaCuenta(texto, numeros, m.presupuesto), ids))
      rojo(donde, `dice ${n}, que no está en la tabla`);
    for (const n of cifrasQueNoSonDeLaCuenta(texto, contados, m.presupuesto, ids))
      rojo(donde, queDiceDelPresupuesto(n, m.presupuesto !== undefined));
  };

  // 2. Las palancas: la lista fija, entera, cada una una vez y con su estado.
  const dichas = new Set<string>();
  lista(entrega.levers).forEach((cruda, i) => {
    const donde = `levers[${i}]`;
    if (!esObjeto(cruda) || !esTexto(cruda.lever)) return rojo(donde, "no dice de qué palanca habla");
    const palanca = PALANCAS.find((p) => p.id === cruda.lever);
    if (palanca === undefined) return rojo(donde, `${cruda.lever} no es una palanca de la lista`);
    if (dichas.has(palanca.id)) return rojo(donde, `la palanca ${palanca.id} sale dos veces`);
    dichas.add(palanca.id);
    const estado = cruda.status;
    if (!(esTexto(estado) && (ESTADOS_EN_EL_CRUCE as readonly string[]).includes(estado)))
      return rojo(donde, "su estado no es de su lista");
    if (!esTexto(cruda.reason)) rojo(donde, "no dice su motivo");
    sinNumerosSuyos(donde, cruda.reason);
    const enLaTabla = t.levers.filter((l) => l.lever === palanca.id);
    const filas = lista(cruda.rows);
    if (!Array.isArray(cruda.rows)) rojo(donde, "sus filas no son una lista");
    if (estado === "tested") {
      if (filas.length === 0) rojo(donde, "dice que la probó y no nombra ninguna fila de la tabla");
      for (const f of filas) {
        const l = typeof f === "string" ? filaDePalanca.get(f) : undefined;
        if (l === undefined) rojo(donde, `nombra la fila ${String(f)}, que no es una palanca de la tabla`);
        else if (l.lever !== palanca.id) rojo(donde, `la fila ${l.id} es de otra palanca: ${l.lever}`);
      }
    } else if (filas.length > 0) rojo(donde, "nombra filas y no dice que la probó");
    if (estado === "not_available" && enLaTabla.length > 0)
      rojo(donde, "dice que no se puede probar y la tabla la trae probada");
    if (estado === "tested" && enLaTabla.length === 0) rojo(donde, "dice que la probó y la tabla no la trae");
  });
  for (const p of PALANCAS) if (!dichas.has(p.id)) rojo("levers", `falta la palanca ${p.id}: la lista es fija`);

  // 3. Las tres maneras: cada una, una fila entera de la tabla, con su total copiado.
  const maneras = esObjeto(entrega.ways) ? entrega.ways : {};
  if (!esObjeto(entrega.ways)) rojo("ways", "no trae las maneras");
  const filaDe = (donde: string, v: unknown): FilaDelCruce | null => {
    if (!esObjeto(v) || !esTexto(v.row)) return (rojo(donde, "no dice qué fila es"), null);
    const r = fila.get(v.row);
    if (r === undefined) return (rojo(donde, `la fila ${v.row} no está en la tabla`), null);
    if (r.discarded !== "") rojo(donde, `la fila ${r.id} está descartada: ${r.discarded}`);
    if (v.total !== r.total) rojo(donde, `su total es ${String(v.total)} y el de la tabla es ${r.total}`);
    if (r.check_in !== m.viaje.dates.check_in || r.check_out !== m.viaje.dates.check_out)
      rojo(donde, "la fila no es de las fechas del viaje");
    const grupo = m.viaje.travellers;
    if (r.adults !== grupo.adults || r.children !== grupo.children.length || r.rooms !== grupo.rooms)
      rojo(donde, "la fila no es del grupo del viaje");
    if (porBases !== undefined) for (const que of pegasDeUnaFilaPorBases(r, t)) rojo(donde, que);
    return r;
  };
  const usadas: string[] = [];
  for (const marca of ["cheapest", "best_value"] as const) {
    const marcada = t.rows.find((r) => r.marks.includes(marca));
    const v = maneras[marca];
    if (marcada === undefined) {
      if (v !== "none") rojo(`ways.${marca}`, "la tabla no marca ninguna fila así: la manera tiene que ser «none»");
      continue;
    }
    const r = filaDe(`ways.${marca}`, v);
    if (r === null) continue;
    usadas.push(r.id);
    if (r.id !== marcada.id) rojo(`ways.${marca}`, `es la fila ${r.id} y el código marcó la ${marcada.id}`);
    if (marca === "cheapest" && !(typeof r.score === "number" && r.score >= t.minimum_score))
      rojo("ways.cheapest", "la más barata no pasa de la nota mínima");
  }
  const distinta = maneras.different;
  // Con varias bases, la distinta la decide el código (15.6): la fila que marcó con una base cambiada, o ninguna.
  const cambiada = porBases === undefined ? undefined : t.rows.find((r) => r.marks.includes("one_base_changed"));
  if (porBases !== undefined && cambiada === undefined && distinta !== "none")
    rojo("ways.different", "la tabla no marca ninguna fila con una base cambiada: la manera tiene que ser «none»");
  if (porBases !== undefined && cambiada !== undefined && (!esObjeto(distinta) || distinta.row !== cambiada.id))
    rojo("ways.different", `tiene que ser la fila ${cambiada.id}, la que marcó el código con una base cambiada`);
  if (distinta !== "none") {
    const r = filaDe("ways.different", distinta);
    if (r !== null && esObjeto(distinta)) {
      if (usadas.includes(r.id)) rojo("ways.different", "es la misma fila que otra manera: no es distinta");
      // Ninguna manera se ofrece por debajo de la nota mínima: tampoco la distinta.
      if (!(typeof r.score === "number" && r.score >= t.minimum_score))
        rojo("ways.different", "la manera distinta no pasa de la nota mínima");
      if (!esTexto(distinta.lever) || !PALANCAS_DE_UNA_MANERA.includes(distinta.lever))
        rojo("ways.different", "no lleva una palanca que cambie una fila por otra");
      else if (distinta.lever === "other_zone" && porBases === undefined) {
        const partida = t.rows.find((x) => x.marks.includes("best_value")) ?? t.rows.find((x) => usadas.includes(x.id));
        if (partida !== undefined && partida.zone === r.zone)
          rojo("ways.different", "dice que es otra zona y está en la misma que la de partida");
      }
      if (!esTexto(distinta.why)) rojo("ways.different", "no dice qué cambia");
      sinNumerosSuyos("ways.different", distinta.why);
    }
  }

  // 4. Lo que se le cuenta al viajero: palancas con precio, que ahorran, con su número copiado.
  const contadas = lista(entrega.tell);
  if (contadas.length > PALANCAS_QUE_SE_CUENTAN)
    rojo("tell", `cuenta ${contadas.length} palancas y el tope es ${PALANCAS_QUE_SE_CUENTAN}`);
  const yaContadas = new Set<string>();
  contadas.forEach((cruda, i) => {
    const donde = `tell[${i}]`;
    if (!esObjeto(cruda) || !esTexto(cruda.lever_row)) return rojo(donde, "no dice qué palanca cuenta");
    const l = filaDePalanca.get(cruda.lever_row);
    if (l === undefined) return rojo(donde, `la palanca ${cruda.lever_row} no está en la tabla`);
    if (yaContadas.has(l.id)) rojo(donde, `cuenta dos veces la palanca ${l.id}`);
    yaContadas.add(l.id);
    if (l.status !== "priced" || typeof l.saves !== "number")
      return rojo(donde, "cuenta una palanca que no tiene precio");
    if (!(l.saves > 0)) rojo(donde, "cuenta una palanca que no ahorra");
    // Lo que ahorra, sobre el total del que sale: por debajo de su parte mínima no merece contarse.
    else if (typeof l.total === "number" && l.saves / (l.saves + l.total) < AHORRO_QUE_SE_CUENTA)
      rojo(donde, "cuenta una palanca que ahorra menos de lo que merece contarse");
    if (cruda.saves !== l.saves) rojo(donde, `dice que ahorra ${String(cruda.saves)} y la tabla dice ${l.saves}`);
    const cambiada = typeof l.change.row === "string" ? fila.get(l.change.row) : undefined;
    if (cambiada !== undefined && cambiada.discarded !== "") rojo(donde, "cuenta un cambio a una fila descartada");
    if (!esTexto(cruda.why)) rojo(donde, "no dice por qué merece la pena contarla");
    sinNumerosSuyos(donde, cruda.why);
  });

  // 5. Lo que la tabla no ve, mirado.
  lista(entrega.checks).forEach((cruda, i) => {
    const donde = `checks[${i}]`;
    if (!esObjeto(cruda) || !esTexto(cruda.what)) return rojo(donde, "no dice qué miró");
    if (!esTexto(cruda.status) || !ESTADOS_DE_UNA_MIRADA.includes(cruda.status))
      rojo(donde, "su estado no es de su lista");
    if (!Array.isArray(cruda.refs)) rojo(donde, "no dice a qué filas se refiere, aunque sea a ninguna");
    for (const ref of lista(cruda.refs))
      if (typeof ref !== "string" || !(fila.has(ref) || filaDePalanca.has(ref)))
        rojo(donde, `cita ${String(ref)}, que no está en la tabla`);
    sinNumerosSuyos(donde, cruda.what);
  });

  // 6. Las rondas: dos como mucho, y peticiones solo en la primera, de las que el código sabe contestar y sin repetir.
  const peticiones = lista(entrega.requests);
  if (porBases !== undefined && peticiones.length > 0)
    rojo("requests", "en un viaje de varias bases el código no sabe pedir nada más: no se pide nada");
  if (t.round >= RONDAS && peticiones.length > 0)
    rojo("requests", `pide más en la ronda ${t.round}: son ${RONDAS} como mucho`);
  if (peticiones.length > PETICIONES_POR_RONDA)
    rojo("requests", `hace ${peticiones.length} peticiones y el tope es ${PETICIONES_POR_RONDA}`);
  const yaPedidas = new Set<string>();
  peticiones.forEach((cruda, i) => {
    const donde = `requests[${i}]`;
    if (!esObjeto(cruda) || !esTexto(cruda.lever)) return rojo(donde, "no dice qué palanca pide");
    // Dos peticiones iguales son dos vueltas a las fuentes por el mismo precio. Son iguales por lo que el código
    // pediría con ellas: la palanca, la fila y cuánto se mueve; lo demás que lleven no las hace distintas.
    const cuanto = cruda.lever === "nights" ? cruda.nights : cruda.days;
    const pedida = JSON.stringify([cruda.lever, cruda.row, cuanto]);
    if (yaPedidas.has(pedida)) rojo(donde, "repite una petición");
    yaPedidas.add(pedida);
    const r = typeof cruda.row === "string" ? fila.get(cruda.row) : undefined;
    if (r === undefined) rojo(donde, "no dice para qué fila de la tabla");
    else if (r.discarded !== "") rojo(donde, "pide un precio para una fila descartada");
    if (cruda.lever === "shift_dates") {
      if (!SE_PUEDE_PEDIR.shift_dates.includes(cruda.days as number))
        rojo(donde, "los días que mueve no son de su lista");
    } else if (cruda.lever === "nights") {
      if (!SE_PUEDE_PEDIR.nights.includes(cruda.nights as number))
        rojo(donde, "las noches que cambia no son de su lista");
    } else rojo(donde, `${cruda.lever} no es algo que el código sepa pedir`);
  });

  if (!lista(entrega.unknowns).every(esTexto)) rojo("unknowns", "cada cosa que no se sabe va en una frase");
  lista(entrega.unknowns).forEach((v, i) => sinNumerosSuyos(`unknowns[${i}]`, v));
  if (distinta === "none" && lista(entrega.unknowns).length === 0)
    rojo("unknowns", "no hay manera distinta y no dice por qué");
  return { verde: rojos.length === 0, rojos };
}
