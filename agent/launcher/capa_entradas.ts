// El de las entradas (14.4) en la investigación: lo que dicen los datos abiertos de los sitios elegidos, lo que se le
// da al asiento en cada tanda de sitios, lo que se hace con lo que entrega y lo que se guarda. Corre en cuanto se
// saben los sitios elegidos, y repartir los días lo espera hasta su tope (`ESPERA_DE_LAS_ENTRADAS`): si falla o
// tarda más, los días se reparten sin sus horarios, y se dice. Lo lleva `deUnaCapa`, en `investigar.ts`.
//
// Lo que queda en el run:
//
//   abiertos.json   lo que dicen los datos abiertos de cada sitio elegido, o por qué no se sabe
//   entradas.json   lo que entregaron sus llamadas y pasó su puerta, en la forma del viaje; o por qué falta
//
// Su contrato está en `agent/contracts/tickets/`; su puerta 13, en `agent/gates/puerta_entradas.ts`, que mira cada
// precio y cada horario contra las páginas que abrió de verdad (la memoria de lo consultado de su puesto); los datos
// abiertos de verdad, en `agent/tools/abiertos.ts`; y lo que cierra cada día, que usan el ritmo y la puerta 9, sale de
// aquí (`cierraEnElRun`). Este archivo no llama a ninguna IA ni lanza nada.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SITIOS_EN_TOTAL, SITIOS_POR_LLAMADA } from "../data/capa_entradas.ts";
import type { FaltaDeUnaCapa, SinMirar } from "../data/capas.ts";
import { topesDeInternet } from "../data/internet.ts";
import type { Rojo } from "../gates/puerta_busqueda.ts";
import { puertaEntradas } from "../gates/puerta_entradas.ts";
import { pegasDeLasEntradas, type DeLasEntradas, type EntradaDeUnSitio } from "../output/capas.ts";
import { diasQueCierra } from "../scripts/capas.ts";
import {
  entradaAbierta,
  paraEnsenarEntradas,
  type DatosAbiertos,
  type EntregaDeLasEntradas,
} from "../scripts/capa_entradas.ts";
import type { Entendido } from "../scripts/formas.ts";
import type { Sitio } from "../tools/sitios.ts";
import { capaDelRun, guardarEnElRun, pieza, viajeParaLasCapas, type CapaDeIA, type Material } from "./capas.ts";
import { abiertas, direccionComparable, leerConsultadoEnSusVueltas } from "./consultado.ts";
import { puestosDe, type Pieza } from "./puesto.ts";

export const ENTRADAS = "entradas.json";
export const ABIERTOS = "abiertos.json";
const ASIENTO = "tickets";

/**
 * Lo que trae los datos abiertos de unos sitios: es una fuente, y se le pasa a la investigación con las demás. Si algo
 * le falta (por ejemplo, que OpenStreetMap no contesta y no hay horarios), lo dice por `avisar`.
 */
export type TraerAbiertos = (sitios: Sitio[], avisar?: (texto: string) => void) => Promise<DatosAbiertos[]>;

/** Los sitios que se miran: los elegidos, por orden de importancia, hasta el tope; en tandas de los de cada llamada. */
export function tandasDeSitios(elegidos: Sitio[]): Sitio[][] {
  const mirados = elegidos.slice(0, SITIOS_EN_TOTAL);
  const tandas: Sitio[][] = [];
  for (let i = 0; i < mirados.length; i += SITIOS_POR_LLAMADA) tandas.push(mirados.slice(i, i + SITIOS_POR_LLAMADA));
  return tandas;
}

/**
 * Lo que dicen los datos abiertos de los sitios elegidos, una vez por run. Sin la fuente, o si falla, no se sabe nada
 * de ninguno, y se dice: el asiento lo busca igual en su web. Un fallo entero (no contesta ninguna) se guarda con sus
 * avisos, pero no como la respuesta: se vuelven a pedir la próxima vez, mientras su asiento no haya salido con ellos.
 * Una vez que salió, su material no cambia: su puerta lo mira con lo mismo que se le dio.
 */
export async function traerLosAbiertos(
  run: string,
  elegidos: Sitio[],
  traer?: TraerAbiertos,
): Promise<DatosAbiertos[]> {
  const ruta = join(run, ABIERTOS);
  if (existsSync(ruta)) {
    const guardado = JSON.parse(readFileSync(ruta, "utf8")) as { abiertos: DatosAbiertos[]; fallo?: boolean };
    if (guardado.fallo !== true || puestosDe(run).some((p) => p.asiento === ASIENTO)) return guardado.abiertos;
  }
  let abiertos: DatosAbiertos[] = [];
  let fallo = false;
  const avisos: string[] = [];
  if (traer === undefined) avisos.push("sin datos abiertos de los sitios: no hay fuente");
  else
    try {
      const ids = new Set(elegidos.map((s) => s.id));
      // Lo que la fuente avise se guarda con los avisos del run, no solo en la consola.
      abiertos = (await traer(elegidos, (texto) => avisos.push(`datos abiertos: ${texto}`))).filter((a) =>
        ids.has(a.sitio),
      );
    } catch (error) {
      avisos.push(`sin datos abiertos de los sitios: ${error instanceof Error ? error.message : String(error)}`);
      fallo = true;
    }
  guardarEnElRun(run, ABIERTOS, fallo ? { abiertos, avisos, fallo } : { abiertos, avisos });
  return abiertos;
}

/**
 * Lo que ve en cada llamada: el destino y las fechas, cuántos son y sus edades (nunca quiénes), los sitios de su tanda
 * y lo que dicen de ellos los datos abiertos, y sus topes. Ni el nombre de nadie ni sus precios.
 */
export function piezasDeLasEntradas(m: Material, sitios: Sitio[]): Pieza[] {
  const ids = new Set(sitios.map((s) => s.id));
  const { busquedas, paginas } = topesDeInternet(ASIENTO);
  return [
    pieza("trip.json", {
      ...viajeParaLasCapas(m),
      travellers: { adults: m.viaje.travellers.adults, children: [...m.viaje.travellers.children] },
    }),
    pieza(
      "sights.json",
      sitios.map((s) => ({ id: s.id, name: s.nombre, kind: s.clase, point: s.punto })),
    ),
    pieza("open_data.json", m.abiertos.filter((a) => ids.has(a.sitio)).map(abiertosParaElAsiento)),
    pieza("limits.json", { sights_in_this_call: sitios.length, searches: busquedas, pages: paginas }),
  ];
}

/** Lo que dicen los datos abiertos de un sitio, en inglés como su contrato: lo mismo, con la página de cada cosa. */
function abiertosParaElAsiento(a: DatosAbiertos): Record<string, unknown> {
  const pagina = (dato: "horario" | "pago" | "web"): string | null => (a.de?.[dato] ?? a.fuentes[0])?.url ?? null;
  return {
    id: a.sitio,
    opening_hours: a.horario === null ? "unknown" : { as_written: a.horario, source: pagina("horario") },
    fee: a.dePago === null ? "unknown" : { paid: a.dePago, source: pagina("pago") },
    website: a.web === null ? "unknown" : { url: a.web, source: pagina("web") },
  };
}

/** Si una página la abrió de verdad alguna tanda del de las entradas, en cualquiera de sus vueltas. */
function abiertasDelRun(run: string, tandas: number): (url: string) => boolean {
  const todas = new Set<string>();
  for (let i = 0; i < tandas; i++) {
    const puesto = puestoDeLaTanda(run, tandas === 1 ? "entradas" : `entradas-${i + 1}`);
    if (puesto !== null) for (const d of abiertas(leerConsultadoEnSusVueltas(puesto))) todas.add(d);
  }
  return (url) => todas.has(direccionComparable(url) ?? "");
}

/** El puesto de una tanda, el último de sus vueltas: el que acaba de entregar. */
function puestoDeLaTanda(run: string, base: string) {
  const suyos = puestosDe(run).filter((p) => new RegExp(`^${base}-v\\d+$`).test(p.id));
  return suyos.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })).pop() ?? null;
}

/**
 * Su puerta, la 13, para una tanda. Con el run, cada precio y cada horario se mira contra las páginas que abrió de
 * verdad ese puesto; sin él, solo lo demás (las páginas las mira igual la puerta de todos). Y lo que pasa a la forma
 * del viaje, con lo que se comprueba de ella.
 */
export function puertaDeLasEntradas(e: unknown, m: Material, tanda: number, run: string | null = null): Rojo[] {
  const tandas = tandasDeSitios(m.elegidos);
  const suyos = (tandas[tanda] ?? []).map((s) => s.id);
  const base = tandas.length === 1 ? "entradas" : `entradas-${tanda + 1}`;
  const puesto = run === null ? null : puestoDeLaTanda(run, base);
  const v = puertaEntradas(e, {
    sitios: suyos,
    entrada: m.viaje.dates.check_in,
    salida: m.viaje.dates.check_out,
    hoy: m.hoy,
    // Lo que abrió en esta vuelta y en las de antes, como la puerta de todos: corregir no obliga a abrirlo otra vez.
    abiertas: puesto === null ? null : abiertas(leerConsultadoEnSusVueltas(puesto)),
    deLosAbiertos: m.abiertos.flatMap((a) => a.fuentes.map((f) => f.url)),
    websDeLosAbiertos: Object.fromEntries(m.abiertos.map((a) => [a.sitio, a.web])),
  });
  if (!v.verde) return v.rojos;
  return pegasDeLasEntradas(paraEnsenarEntradas([e as EntregaDeLasEntradas], [], m.abiertos), suyos);
}

/** Lo que se guarda cuando falta entera: nada, y por qué. */
export const sinEntradas = (falta: FaltaDeUnaCapa): DeLasEntradas => ({ sitios: [], falta });

/** El de las entradas de un run: su puerta mira lo que abrió de verdad cada puesto de ese run. */
export function capaDeLasEntradasDe(run: string | null): CapaDeIA<EntregaDeLasEntradas, DeLasEntradas> {
  return {
    paso: "tickets",
    asiento: ASIENTO,
    archivo: ENTRADAS,
    base: "entradas",
    tandas: (m) => tandasDeSitios(m.elegidos).map((sitios) => piezasDeLasEntradas(m, sitios)),
    puerta: (e, m, tanda) => puertaDeLasEntradas(e, m, tanda, run),
    // Lo que no se miró va con lo que dicen los datos abiertos, y con su porqué: pasó del tope o su tanda falló.
    // Con el run, lo que abrió de verdad cada tanda, en todas sus vueltas: dónde reservar y su web, solo si las abrió.
    ensenar: (entregas, m) =>
      paraEnsenarEntradas(
        entregas,
        m.elegidos.map((s) => s.id),
        m.abiertos,
        porQueSinMirar(m.elegidos, entregas),
        run === null ? undefined : abiertasDelRun(run, tandasDeSitios(m.elegidos).length),
      ),
    sinElla: sinEntradas,
  };
}

/**
 * Por qué no se miró cada sitio que no se miró: el que pasa del tope de sitios del viaje, por el tope; el de una
 * tanda que no entregó (falló, tardó o no pasó su puerta), porque falló su tanda.
 */
export function porQueSinMirar(elegidos: Sitio[], entregas: readonly unknown[]): Record<string, SinMirar> {
  const porQue: Record<string, SinMirar> = {};
  for (const s of elegidos.slice(SITIOS_EN_TOTAL)) porQue[s.id] = "over_limit";
  tandasDeSitios(elegidos).forEach((tanda, i) => {
    if (entregas[i] == null) for (const s of tanda) porQue[s.id] = "failed";
  });
  return porQue;
}

/**
 * Las entradas que sigue valiendo de la investigación de la que parte un run que rehace otro (14.7): las de antes, si
 * son del mismo destino y de las mismas fechas y no faltaron. Con otras fechas, otro destino o sin ellas, null: se
 * miran otra vez. Así un mensaje para un día o un sitio que añades no vuelven a pagar lo que ya se miró.
 */
export function entradasDeAntes(desde: string | null, ahora: Entendido): EntradaDeUnSitio[] | null {
  if (desde === null || !existsSync(join(desde, "entendido.json"))) return null;
  try {
    const antes = JSON.parse(readFileSync(join(desde, "entendido.json"), "utf8")) as Entendido;
    const igual =
      antes.destination.name === ahora.destination.name &&
      antes.destination.country === ahora.destination.country &&
      antes.dates.check_in === ahora.dates.check_in &&
      antes.dates.check_out === ahora.dates.check_out;
    const e = capaDelRun<DeLasEntradas>(desde, ENTRADAS);
    return igual && e !== undefined && e.falta === null ? e.sitios : null;
  } catch {
    return null;
  }
}

/**
 * Lo que deja en un run una consulta suelta de las actividades (17.4) que pedía lo mismo que su viaje (el mismo sitio,
 * las mismas fechas, lo mismo que busca, el mismo grupo y el mismo idioma): las entradas que miró de verdad, por sitio.
 * Lo escribe el motor de las actividades al empezar el viaje (`alViaje`, en `actividades.ts`).
 */
export const ENTRADAS_DE_UNA_CONSULTA = "entradas_de_una_consulta.json";

/**
 * Las entradas que trae al run una consulta suelta de las actividades: solo las que se miraron de verdad. Valen por
 * sitio, como en un run que rehace otro (14.7): lo que cuesta y cuándo abre un sitio en unas fechas no depende de la
 * ruta ni de los demás sitios elegidos. Sin ellas, null.
 */
export function entradasDeUnaConsulta(run: string): EntradaDeUnSitio[] | null {
  const ruta = join(run, ENTRADAS_DE_UNA_CONSULTA);
  if (!existsSync(ruta)) return null;
  try {
    const { sitios } = JSON.parse(readFileSync(ruta, "utf8")) as { sitios?: unknown };
    if (!Array.isArray(sitios)) return null;
    const miradas = (sitios as EntradaDeUnSitio[]).filter(
      (e) => typeof e === "object" && e !== null && typeof e.parada === "string" && e.mirado === true,
    );
    return miradas.length > 0 ? miradas : null;
  } catch {
    return null;
  }
}

/**
 * El de las entradas en un run que se queda con las de antes (14.7): solo se miran los sitios pedidos (`m.elegidos`,
 * los de tu botón); los demás van como estaban, y los que no estaban, con lo que dicen los datos abiertos y dicho que
 * los añadiste tú. Si los pedidos no se pudieron mirar, van igual, con su porqué: la capa no falta por ello.
 */
export function conLasDeAntes(
  c: CapaDeIA<EntregaDeLasEntradas, DeLasEntradas>,
  fijas: EntradaDeUnSitio[],
): CapaDeIA<EntregaDeLasEntradas, DeLasEntradas> {
  const juntas = (nuevas: EntradaDeUnSitio[]): DeLasEntradas => ({
    sitios: [...nuevas, ...fijas.filter((f) => !nuevas.some((n) => n.parada === f.parada))],
    falta: null,
  });
  return {
    ...c,
    ensenar: (entregas, m) => juntas(c.ensenar(entregas, m).sitios),
    sinElla: () => juntas([]),
  };
}

/**
 * Lo que va fijo en un run que se queda con las entradas de antes: de cada sitio elegido que no se pide mirar, su
 * entrada de antes, o, si no estaba, lo que dicen los datos abiertos, añadido por ti. Y en `aMirar`, los pedidos.
 */
export function repartirLasEntradas(
  elegidos: Sitio[],
  deAntes: EntradaDeUnSitio[],
  pedidos: readonly string[],
  abiertos: DatosAbiertos[],
): { aMirar: Sitio[]; fijas: EntradaDeUnSitio[] } {
  const aMirar = elegidos.filter((s) => pedidos.includes(s.id));
  const fijas = elegidos
    .filter((s) => !pedidos.includes(s.id))
    .map(
      (s) =>
        deAntes.find((e) => e.parada === s.id) ??
        entradaAbierta(
          s.id,
          abiertos.find((a) => a.sitio === s.id),
          "added",
        ),
    );
  return { aMirar, fijas };
}

/** El de las entradas sin run: su puerta no tiene páginas abiertas que mirar, y las deja a la puerta de todos. */
export const capaDeLasEntradas = capaDeLasEntradasDe(null);

/**
 * Los días del viaje que se sabe que cierra cada parada, por las entradas del run: lo que miran el ritmo y la puerta 9.
 * Sin entradas, o si faltan, no se sabe que cierre nada, y nada se mueve.
 */
export function cierraEnElRun(run: string, fechas: readonly string[]): Record<string, string[]> {
  return diasQueCierra(capaDelRun<DeLasEntradas>(run, ENTRADAS), fechas);
}

/**
 * Lo que se dice al repartir los días si las entradas fallaron, no pasaron su puerta o tardaron más que su tope: que
 * se reparten sin sus horarios. Si su asiento aún no tiene contrato, no es un fallo: no se dice nada. Y si había más
 * sitios elegidos que su tope, cuántos se quedaron sin mirar por eso (los que van al final de `ordenParaMirar`).
 */
export function losDiasSinEntradas(e: DeLasEntradas | undefined): string[] {
  if (e === undefined || e.falta === "no_contract") return [];
  if (e.falta !== null) return [`los días se reparten sin los horarios de las entradas (${e.falta})`];
  // Lo que pasa del tope no es un fallo del asiento: no se le dio. Se dice como tal.
  const porElTope = e.sitios.length - SITIOS_EN_TOTAL;
  return porElTope > 0
    ? [`${porElTope} sitios se quedan sin mirar sus entradas: pasan del tope de ${SITIOS_EN_TOTAL} por viaje`]
    : [];
}

/** Lo que avisaron los datos abiertos de las entradas en un run, para los avisos de la investigación. */
export function avisosDeLosAbiertos(run: string): string[] {
  const ruta = join(run, ABIERTOS);
  if (!existsSync(ruta)) return [];
  try {
    const { avisos } = JSON.parse(readFileSync(ruta, "utf8")) as { avisos?: unknown };
    return Array.isArray(avisos) ? avisos.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
