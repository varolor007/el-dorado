// Los traslados entre bases (15.2): código, sin IA. Entre cada base y la siguiente, el día del cambio, se mide cada
// modo con lo que dicen las fuentes de la casa: en coche y en transporte público, con la fuente de rutas; en avión,
// con la de vuelos, de solo ida entre los aeropuertos de cerca de cada base; y el ferri, de lo que diga el de moverse
// con su página, que llega después de la ruta. Cada modo lleva lo que tarda de puerta a puerta, lo que cuesta para todo
// el grupo y su fuente; lo que no se sabe va con los tres en null, y se dice por qué.
//
// Lo que no se inventa: el coche y el transporte público no dicen lo que cuestan (la fuente de rutas no da precios), y
// el transporte público solo cuenta donde sale de horarios de verdad (el PM, 24-nov). Del avión, lo que firmó el PM
// para los vuelos: el precio guardado de ese día si lo hay; si no, la media de los días de alrededor, dicha como
// cuenta y sin enlace (3.7), en `media` y no en `coste`: no suma en ningún total, como la de llegar y volver. El
// Dorado no es buscador de vuelos: se piden pocos pares y una vez por traslado.
//
// Una fuente que no contesta no rompe nada: ese modo queda sin saber y se dice. Lo ya medido no se vuelve a pedir.

import { MEDIO_DIA_DE_TRASLADO, MODOS_DE_TRASLADO, VUELO_DE_UN_TRASLADO, type ModoDeTraslado } from "../data/bases.ts";
import { DIAS_ALREDEDOR, ESCALAS_MAXIMAS } from "../data/transporte.ts";
import { MEDIA_DE_ALREDEDOR } from "../data/tuyo.ts";
import type { BaseDelViaje, ModoMedido, Traslado } from "../output/bases.ts";
import { clavePunto } from "../tools/caminos.ts";
import { andando, trayecto, type Punto } from "../tools/distancias.ts";
import { enlaceQueVale, trasladoEnGoogleMaps } from "../tools/enlaces.ts";
import { paraElGrupo, type FuenteTransporte, type LugaresDeVuelo, type Vuelo } from "../tools/fuentes/tipos.ts";
import type { FuenteDeRutas } from "./caminos.ts";
import { delGrupo } from "./presupuesto.ts";
import { preciosDe } from "./capas.ts";
import type { EntregaDeMoverse } from "./capa_moverse.ts";
import type { Entendido } from "./formas.ts";
import { alrededorDe, paresDe, type LugarDeVuelo } from "./transporte.ts";

/** Las fuentes con las que se mide: las de la casa. Sin una, sus modos quedan sin saber, y se dice. */
export type FuentesDeTraslados = { rutas?: FuenteDeRutas; vuelos?: FuenteTransporte };

/** Lo ya medido, por la clave de su traslado (`claveDelTraslado`): no se vuelve a pedir. */
export type YaMedidos = Record<string, ModoMedido[]>;

export type Medicion = {
  /** Los traslados, en su orden, con sus cuatro modos. */
  traslados: Traslado[];
  /** Lo medido ahora y lo de antes, por su clave: lo que se guarda para no volver a pedirlo. */
  medidos: YaMedidos;
  /** Los pedidos a cada fuente, contestaran o no. */
  pedidos: { rutas: number; vuelos: number };
  avisos: string[];
};

/** Un modo del que no se sabe nada. */
export const sinSaber = (modo: ModoDeTraslado): ModoMedido => ({ modo, minutos: null, coste: null, origen: null });

/** La clave de un traslado: sus dos puntos y su día. Dos rutas con las mismas bases miden lo mismo. */
export const claveDelTraslado = (de: Punto, a: Punto, fecha: string): string =>
  `${clavePunto(de)}>${clavePunto(a)}@${fecha}`;

const dia = (fecha: string | null): string => (fecha ?? "").slice(0, 10);
const diasEntre = (a: string, b: string): number =>
  Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);
const dinero = (n: number): number => Math.round(n * 100) / 100;

/** El modo más rápido que se sabe de un traslado, o null si no se sabe lo que tarda ninguno. */
export function elMasRapido(t: Pick<Traslado, "modos">): ModoMedido | null {
  return t.modos.reduce<ModoMedido | null>(
    (r, m) => (m.minutos !== null && (r === null || m.minutos < r.minutos!) ? m : r),
    null,
  );
}

/** Si un traslado cabe en medio día por su modo más rápido. Null si no se sabe lo que tarda ninguno. */
export function cabeEnMedioDia(t: Pick<Traslado, "modos">, medioDia = MEDIO_DIA_DE_TRASLADO): boolean | null {
  const m = elMasRapido(t);
  return m === null ? null : m.minutos! <= medioDia;
}

// 1. El coche y el transporte público, con la fuente de rutas.

async function porCarretera(
  de: Punto,
  a: Punto,
  rutas: FuenteDeRutas | undefined,
  visto: string,
  cuenta: Medicion["pedidos"],
  avisos: string[],
  nombre: string,
): Promise<ModoMedido[]> {
  const coche = sinSaber("car");
  const transporte = sinSaber("transit");
  if (rutas === undefined) {
    avisos.push(`traslado ${nombre}: sin fuente de rutas, no se sabe en coche ni en transporte`);
    return [coche, transporte];
  }
  // Cada modo, con su enlace al trayecto en Google Maps, que arma la casa con los dos puntos.
  const origen = (modo: "car" | "transit") => ({
    fuente: rutas.nombre,
    visto,
    enlace: trasladoEnGoogleMaps(de, a, modo),
  });
  try {
    cuenta.rutas++;
    const t = (await rutas.matriz([de], [a], "car"))[0]?.[0] ?? null;
    if (t !== null && Number.isFinite(t.minutos) && t.minutos > 0)
      Object.assign(coche, { minutos: Math.round(t.minutos), origen: origen("car") });
    else avisos.push(`traslado ${nombre}: la fuente de rutas no da camino en coche`);
  } catch {
    // El mensaje de un fallo puede traer un trozo de lo que contestó la fuente: no se guarda.
    avisos.push(`traslado ${nombre}: la fuente de rutas no contesta; no se sabe en coche`);
  }
  if (rutas.camino === undefined) {
    avisos.push(`traslado ${nombre}: la fuente de rutas no da transporte público`);
    return [coche, transporte];
  }
  try {
    cuenta.rutas++;
    const t = await rutas.camino(de, a, "transit");
    if (t === null) avisos.push(`traslado ${nombre}: la fuente de rutas no da transporte público`);
    else if (t.aproximado)
      avisos.push(`traslado ${nombre}: el transporte público solo sale aproximado, sin horarios: no se cuenta`);
    else if (Number.isFinite(t.minutos) && t.minutos > 0)
      Object.assign(transporte, { minutos: Math.round(t.minutos), origen: origen("transit") });
  } catch {
    avisos.push(`traslado ${nombre}: la fuente de rutas no contesta; no se sabe en transporte`);
  }
  return [coche, transporte];
}

// 2. El avión, con la fuente de vuelos: solo ida, entre los aeropuertos de cerca, el día del cambio.

/** Un vuelo de solo ida que vale para un traslado: de ese día (o de uno dado), sin más escalas y en su moneda. */
const vale = (v: Vuelo, moneda: string): boolean =>
  v.vuelve === null && v.moneda === moneda && (v.escalasIda ?? 0) <= ESCALAS_MAXIMAS;

/** Lo que dura un vuelo de ida, si la fuente lo dice. */
const minutosDelVuelo = (v: Vuelo): number | null => {
  const m = v.minutosIda ?? v.minutos;
  return typeof m === "number" && Number.isFinite(m) && m > 0 ? m : null;
};

/**
 * De puerta a puerta: ir de la base a su aeropuerto, el tiempo en los aeropuertos, el vuelo y del aeropuerto de
 * llegada a la otra base. Lo de ir y volver de cada aeropuerto, por la cuenta de la casa (aproximada).
 */
function dePuertaAPuerta(vuelo: number, de: Punto, a: Punto, sale: LugarDeVuelo, llega: LugarDeVuelo): number {
  const hasta = (p: Punto, q: Punto | null): number => (q === null ? 0 : trayecto(andando(p, q)).minutos);
  return Math.round(
    hasta(de, sale.punto) + VUELO_DE_UN_TRASLADO.minutosEnLosAeropuertos + vuelo + hasta(a, llega.punto),
  );
}

async function enAvion(
  de: Punto,
  a: Punto,
  fecha: string,
  viaje: Entendido,
  vuelos: FuenteTransporte | undefined,
  lugares: () => Promise<LugaresDeVuelo | null>,
  cuenta: Medicion["pedidos"],
  avisos: string[],
  nombre: string,
): Promise<ModoMedido> {
  const avion = sinSaber("flight");
  if (vuelos === undefined) {
    avisos.push(`traslado ${nombre}: sin fuente de vuelos, no se sabe en avión`);
    return avion;
  }
  const datos = await lugares();
  if (datos === null) {
    avisos.push(`traslado ${nombre}: la fuente de vuelos no dice sus aeropuertos; no se sabe en avión`);
    return avion;
  }
  const salida = alrededorDe(de, datos.aeropuertos, VUELO_DE_UN_TRASLADO.aeropuertos);
  const llegada = alrededorDe(a, datos.aeropuertos, VUELO_DE_UN_TRASLADO.aeropuertos);
  const pares = paresDe(salida, llegada, VUELO_DE_UN_TRASLADO.pares);
  if (pares.length === 0) {
    avisos.push(`traslado ${nombre}: las dos bases tienen el mismo aeropuerto, o ninguno: no hay vuelo`);
    return avion;
  }
  const moneda = viaje.currency.toUpperCase();
  const mercado = (viaje.origin?.country ?? "").toLowerCase();
  const viajeros = viaje.travellers.adults + viaje.travellers.children.length;
  const lugar = (codigo: string, de: LugarDeVuelo[]): LugarDeVuelo => de.find((l) => l.codigo === codigo)!;
  const deUnPar = new Map<Vuelo, [LugarDeVuelo, LugarDeVuelo]>();
  const pide = async (
    como: (t: Parameters<FuenteTransporte["fechas"]>[0]) => Promise<Vuelo[]>,
  ): Promise<{ vistos: Vuelo[]; fallos: number }> => {
    const vistos: Vuelo[] = [];
    let fallos = 0;
    for (const [o, d] of pares) {
      cuenta.vuelos++;
      try {
        for (const v of await como({ origen: o, destino: d, ida: fecha, vuelta: null, moneda, mercado })) {
          deUnPar.set(v, [lugar(o, salida), lugar(d, llegada)]);
          vistos.push(v);
        }
      } catch {
        fallos++;
      }
    }
    return { vistos, fallos };
  };
  const puertaAPuerta = (v: Vuelo): number | null => {
    const m = minutosDelVuelo(v);
    const [s, l] = deUnPar.get(v)!;
    return m === null ? null : dePuertaAPuerta(m, de, a, s, l);
  };

  // El precio guardado del día del cambio, si lo hay: el más barato para el grupo.
  const exactos = await pide((t) => vuelos.fechas(t));
  const delDia = exactos.vistos
    .filter((v) => vale(v, moneda) && dia(v.sale) === fecha)
    .sort((x, y) => paraElGrupo(x, viajeros) - paraElGrupo(y, viajeros))[0];
  if (delDia !== undefined)
    return {
      modo: "flight",
      minutos: puertaAPuerta(delDia),
      coste: { importe: paraElGrupo(delDia, viajeros), moneda },
      origen: {
        fuente: vuelos.nombre,
        visto: delDia.visto,
        enlace: delDia.enlace !== null && enlaceQueVale(delDia.enlace) ? delDia.enlace : null,
      },
    };

  // Si no, la media de los días de alrededor que tienen precio guardado: una cuenta, sin enlace.
  if (vuelos.alrededor !== undefined) {
    const alrededor = await pide((t) => vuelos.alrededor!(t));
    const porDia = new Map<string, Vuelo>();
    for (const v of alrededor.vistos) {
      const d = dia(v.sale);
      if (!vale(v, moneda) || d === fecha || Math.abs(diasEntre(fecha, d)) > DIAS_ALREDEDOR) continue;
      const ya = porDia.get(d);
      if (ya === undefined || paraElGrupo(v, viajeros) < paraElGrupo(ya, viajeros)) porDia.set(d, v);
    }
    const dias = [...porDia.values()];
    if (dias.length >= Math.max(1, MEDIA_DE_ALREDEDOR.minimoDeDias)) {
      const media = (xs: number[]): number => xs.reduce((s, x) => s + x, 0) / xs.length;
      const tiempos = dias.map(puertaAPuerta).filter((m): m is number => m !== null);
      avisos.push(
        `traslado ${nombre}: sin precio guardado el día del cambio; en avión, la media de ${dias.length} días de ` +
          "alrededor, que es una cuenta y no un precio",
      );
      return {
        modo: "flight",
        minutos: tiempos.length === 0 ? null : Math.round(media(tiempos)),
        // Una cuenta, no un precio: va en `media`, y su coste no se sabe, así que no suma en ningún total.
        coste: null,
        media: { importe: dinero(media(dias.map((v) => paraElGrupo(v, viajeros)))), moneda },
        origen: {
          fuente: `${vuelos.nombre}, media de ${dias.length} días de alrededor`,
          visto: dias
            .map((v) => v.visto)
            .sort()
            .at(-1)!,
          enlace: null,
        },
      };
    }
    if (exactos.fallos + alrededor.fallos === pares.length * 2)
      avisos.push(`traslado ${nombre}: la fuente de vuelos no contesta; no se sabe en avión`);
    else avisos.push(`traslado ${nombre}: no hay precio guardado en avión ese día ni días bastantes alrededor`);
    return avion;
  }
  if (exactos.fallos === pares.length)
    avisos.push(`traslado ${nombre}: la fuente de vuelos no contesta; no se sabe en avión`);
  else avisos.push(`traslado ${nombre}: no hay precio guardado en avión ese día`);
  return avion;
}

// 3. Todo junto: cada traslado de la ruta, con sus cuatro modos.

export type Opciones = { ahora?: () => string; yaMedidos?: YaMedidos };

/**
 * Mide los traslados entre cada dos bases seguidas, el día del cambio. Lo ya medido (por la clave de su traslado) no
 * se vuelve a pedir. El ferri queda sin saber: lo dice después el de moverse (`conLosFerris`). Con una base, nada.
 */
export async function medirTraslados(
  bases: Pick<BaseDelViaje, "id" | "nombre" | "punto" | "salida">[],
  viaje: Entendido,
  f: FuentesDeTraslados,
  o: Opciones = {},
): Promise<Medicion> {
  const visto = (o.ahora ?? ((): string => new Date().toISOString()))();
  const medidos: YaMedidos = { ...(o.yaMedidos ?? {}) };
  const pedidos = { rutas: 0, vuelos: 0 };
  const avisos: string[] = [];
  // Los aeropuertos de la fuente, una sola vez y solo si hacen falta.
  let datos: Promise<LugaresDeVuelo | null> | null = null;
  const lugares = (): Promise<LugaresDeVuelo | null> => {
    if (datos === null && f.vuelos !== undefined) {
      pedidos.vuelos++;
      datos = f.vuelos.lugares().catch(() => null);
    }
    return datos ?? Promise.resolve(null);
  };
  const traslados: Traslado[] = [];
  for (let i = 0; i + 1 < bases.length; i++) {
    const de = bases[i];
    const a = bases[i + 1];
    const fecha = de.salida;
    const clave = claveDelTraslado(de.punto, a.punto, fecha);
    const nombre = `de ${de.id} a ${a.id}`;
    if (medidos[clave] === undefined) {
      const carretera = await porCarretera(de.punto, a.punto, f.rutas, visto, pedidos, avisos, nombre);
      const avion = await enAvion(de.punto, a.punto, fecha, viaje, f.vuelos, lugares, pedidos, avisos, nombre);
      const todos = [...carretera, avion, sinSaber("ferry")];
      medidos[clave] = MODOS_DE_TRASLADO.map((m) => todos.find((x) => x.modo === m)!);
      if (medidos[clave].every((m) => m.minutos === null))
        avisos.push(`traslado ${nombre}: no se sabe lo que tarda de ninguna manera`);
    }
    traslados.push({
      id: `${de.id}>${a.id}`,
      de: de.id,
      a: a.id,
      fecha,
      modos: medidos[clave].map((m) => ({ ...m, coste: m.coste === null ? null : { ...m.coste } })),
    });
  }
  return { traslados, medidos, pedidos, avisos };
}

/**
 * El ferri, de lo que entregó el de moverse con su página (`between_bases`): el más rápido que dice entre esas dos
 * bases, con lo que cuesta para el grupo si su página lo da para todos y en la moneda del viaje. Sin página, sigue sin
 * saber. Lo demás de cada traslado no se toca. Se usa cuando el de moverse ya entregó, al armar el viaje.
 */
export function conLosFerris(
  traslados: Traslado[],
  moverse: Pick<EntregaDeMoverse, "between_bases"> | null,
  grupo: { adultos: number; ninos: number[] },
  moneda: string,
): Traslado[] {
  return traslados.map((t) => {
    const suyos = (moverse?.between_bases ?? []).filter(
      (x) => x.mode === "ferry" && x.from_base === t.de && x.to_base === t.a && enlaceQueVale(x.source),
    );
    const minutos = (x: (typeof suyos)[number]): number | null =>
      typeof x.minutes === "number" && Number.isFinite(x.minutes) && x.minutes > 0 ? x.minutes : null;
    const elegido = [...suyos].sort((x, y) => (minutos(x) ?? Infinity) - (minutos(y) ?? Infinity))[0];
    if (elegido === undefined) return t;
    const delGrupoEntero = delGrupo(preciosDe(elegido.prices), grupo, moneda);
    const importe = delGrupoEntero?.importes.length === 1 ? delGrupoEntero.importes[0] : null;
    const coste = importe !== null && importe.moneda === moneda ? { importe: dinero(importe.importe), moneda } : null;
    const ferri: ModoMedido = {
      modo: "ferry",
      minutos: minutos(elegido),
      coste,
      origen: { fuente: new URL(elegido.source).hostname, visto: elegido.seen, enlace: elegido.source },
    };
    const sabe = ferri.minutos !== null || ferri.coste !== null;
    return { ...t, modos: t.modos.map((m) => (m.modo === "ferry" ? (sabe ? ferri : sinSaber("ferry")) : m)) };
  });
}
