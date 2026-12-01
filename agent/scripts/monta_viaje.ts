// Monta el viaje con la forma que espera la web, a partir de lo que dejó cada paso: la búsqueda de alojamiento, la
// ficha de cómo es de cada finalista, los sitios que ver y las maneras de hacerlo. No decide nada: junta, reparte los
// días con el ritmo y hace las restas. Lo que aún no hace el agente (elegir los sitios, cerrar las maneras) llega
// aquí ya decidido, por un asiento o, en el viaje grabado, a mano.

import type {
  ManeraPorBases,
  Alojamiento,
  AvisoDeFicha,
  Dicho,
  Encuadre,
  Manera,
  NoCumple,
  Palanca,
  Parada,
  Punto,
  Rasgo,
  Ritmo,
  Suceso,
  Transporte,
  Viaje,
  Vistazo,
} from "../output/viaje.ts";
import { avisosDe, FERRI_DE_AHORA, SIN_CONTESTAR_LOS_VUELOS } from "../data/palabras.ts";
import { MENCIONES, OTRO_TEMA, TEMAS_DE_OPINIONES, TONOS } from "../data/niveles.ts";
import { MANERAS, PRUEBAS } from "../output/viaje.ts";
import { elegirFotos } from "../tools/fotos.ts";
import { paraElGrupo, type Vuelo } from "../tools/fuentes/tipos.ts";
import type { Busqueda, Ficha } from "./busqueda_alojamiento.ts";
import type { TablaDeCaminos } from "../tools/caminos.ts";
import type { DeLosPapeles, DelCalendario, MediaDelTransporte, ZonaDeLaRuta } from "../output/viaje.ts";
import type { MediaDeAlrededor } from "./transporte.ts";
import { cribar, type Descarte } from "./cribas.ts";
import type { Entendido, EntregaDeCruce, EntregaDeExplicar, EntregaDeMirar, Tabla, ZonaResuelta } from "./formas.ts";
import type { PorBases } from "../output/viaje.ts";
import { cribarPorBase } from "./dormir_por_base.ts";
import { fechasDe, repartir, type Reparto } from "./ritmo.ts";
import { zonaDe } from "./tabla.ts";
import { billetesDeLasPuntas, ferrisDeAhora, modosConLaTabla, partesDeUnaFila } from "./tabla_por_bases.ts";
import { totalDeLasPartes } from "../output/bases.ts";

/** Lo que entregó el que mira un alojamiento, tal como sale de su puesto. */
export type Mirado = Record<string, unknown> | null;

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => v !== null && typeof v === "object" && !Array.isArray(v);

/** Cuántas fotos de un alojamiento van a la web: las de la habitación de ese precio, por delante. */
const FOTOS_PARA_LA_WEB = { habitacion: 12, hotel: 8 };

export function alojamientoParaLaWeb(f: Ficha, mirado: Mirado): Alojamiento {
  const elegidas = elegirFotos(f.habitacion?.fotos ?? [], f.detalle?.fotos ?? []);
  // El asiento cita sus fotos por el nombre que tenían en su puesto: aquí se vuelve a su dirección.
  const direccion = new Map(elegidas.pedidas.map((p) => [p.ruta.replace("photos/", ""), p.url]));
  const deLaFoto = (ref: unknown): string | null =>
    typeof ref === "string" ? (direccion.get(ref.replace(/\.\w+$/, "")) ?? null) : null;

  // De lo que entregó el que mira pasan a la web el nivel de cada campo, la clase de su prueba y su foto: nunca sus
  // frases, que están en inglés y citan su material por dentro. Lo que se lee lo dice la web, en el idioma del viajero.
  const comoEs: Rasgo[] = [];
  const campos = esObjeto(mirado?.fields) ? mirado.fields : {};
  for (const [campo, crudo] of Object.entries(campos)) {
    if (!esObjeto(crudo) || typeof crudo.level !== "string") continue;
    const pruebas = Array.isArray(crudo.evidence) ? crudo.evidence.filter(esObjeto) : [];
    const conFoto = pruebas.find((p) => p.kind === "photo" && deLaFoto(p.ref) !== null);
    const clase = (conFoto ?? pruebas[0])?.kind;
    comoEs.push({
      campo,
      nivel: crudo.level,
      prueba: PRUEBAS.find((p) => p === clase) ?? null,
      foto: conFoto === undefined ? null : deLaFoto(conFoto.ref),
    });
  }
  const seDice = loQueSeDice(mirado);
  // Lo que la casa no pudo saber sale de los datos, no de un mensaje: sin detalle, sin la habitación de ese precio,
  // sin fotos de esa habitación o sin opiniones.
  const avisos: AvisoDeFicha[] = [];
  if (f.detalle === null) avisos.push("no_detail");
  else if (f.habitacion === null) avisos.push("room_unknown");
  else if (f.habitacion.fotos.length === 0) avisos.push("no_room_photos");
  if (f.opinionesLeidas === 0) avisos.push("no_reviews");
  const deHabitacion = elegidas.pedidas.filter((p) => p.ruta.includes("/room-")).map((p) => p.url);
  const delHotel = elegidas.pedidas.filter((p) => p.ruta.includes("/hotel-")).map((p) => p.url);
  return {
    id: f.alojamiento.id,
    nombre: f.alojamiento.nombre,
    punto: { lat: f.alojamiento.lat, lon: f.alojamiento.lon },
    estrellas: f.alojamiento.estrellas,
    nota: f.alojamiento.nota,
    opiniones: f.alojamiento.opiniones,
    habitacion: f.habitacion?.nombre ?? f.precio.habitacion,
    metros: f.habitacion?.metros ?? null,
    precio: {
      total: f.precioCompleto,
      moneda: f.precio.moneda,
      vendedor: f.precio.vendedor,
      visto: f.precio.visto,
      enlace: f.precio.enlace,
    },
    otrasOfertas: f.otrasOfertas.flatMap((o) =>
      o.total === null
        ? []
        : [
            {
              total: o.total,
              moneda: o.moneda ?? f.precio.moneda,
              vendedor: o.vendedor,
              visto: f.precio.visto,
              enlace: o.enlace,
            },
          ],
    ),
    fotos: [...deHabitacion.slice(0, FOTOS_PARA_LA_WEB.habitacion), ...delHotel.slice(0, FOTOS_PARA_LA_WEB.hotel)],
    fotosDeHabitacion: Math.min(deHabitacion.length, FOTOS_PARA_LA_WEB.habitacion),
    comoEs,
    seDice,
    avisos,
    ...(f.tuyo === undefined ? {} : { tuyo: { cuando: f.tuyo.cuando, noCumple: [...f.tuyo.noCumple] } }),
  };
}

/** Lo que no cumple uno tuyo por lo que lo habría descartado la tabla: un imprescindible o una queja grave. */
export function noCumpleDelDescarte(d: Descarte | null): NoCumple[] {
  if (d === null) return [];
  if (d.clase === "missing_must") return [{ que: "must", detalle: `${d.cosa}:${String(d.detalle)}` }];
  return [{ que: "serious_complaints", detalle: `${d.cosa}:${String(d.detalle)}` }];
}

/**
 * Lo que se dice de un alojamiento, por temas: de cada tema de la lista, el tono y en cuántas opiniones. Lo que el
 * asiento puso fuera de la lista, o en `other`, no se enseña: sigue en su entrega, para el que explica.
 */
export function loQueSeDice(mirado: Mirado): Dicho[] {
  const dichos: Dicho[] = [];
  for (const crudo of Array.isArray(mirado?.review_themes) ? mirado.review_themes.filter(esObjeto) : []) {
    const tema = typeof crudo.theme === "string" ? crudo.theme.trim().toLowerCase().replace(/\s+/g, "_") : "";
    const { tone, mentions } = crudo;
    if (!TEMAS_DE_OPINIONES.includes(tema) || tema === OTRO_TEMA) continue;
    if (typeof tone !== "string" || !TONOS.includes(tone)) continue;
    if (typeof mentions !== "string" || !MENCIONES.includes(mentions)) continue;
    if (dichos.some((d) => d.tema === tema && d.tono === tone)) continue;
    dichos.push({ tema, tono: tone, menciones: mentions });
  }
  return dichos;
}

/** El primer vistazo: lo que la búsqueda sabe sin IA. Un punto por alojamiento que pasa los mínimos. */
export function vistazoDe(b: Busqueda): Vistazo {
  const totales = b.conPrecio.map((c) => c.precio.total + c.precio.tasasAparte);
  const precioDe = new Map(b.conPrecio.map((c) => [c.alojamiento.id, c.precio.total + c.precio.tasasAparte]));
  return {
    devueltos: b.devueltos,
    pasan: b.dentro.length,
    conPrecio: b.conPrecio.length,
    desde: totales.length === 0 ? null : Math.min(...totales),
    moneda: b.estancia.moneda,
    minimos: { nota: b.minimos.nota, opiniones: b.minimos.opiniones, estrellas: b.minimos.estrellas },
    // Lo que hubo que bajar o ensanchar se le dice al viajero: sale de los pasos que dio la búsqueda.
    bajados: (b.pasos ?? []).length > 0 && b.pasos![0].minimos.nota !== b.minimos.nota,
    ensanchado: (b.pasos ?? []).some((x) => x.veces > 1),
    puntos: b.dentro.map((a) => ({ punto: { lat: a.lat, lon: a.lon }, precio: precioDe.get(a.id) ?? null })),
  };
}

/** El trozo de mapa que encierra unos puntos, con un margen alrededor. */
export function encuadreDe(puntos: Punto[], margen = 0.15): Encuadre {
  const lats = puntos.map((p) => p.lat);
  const lons = puntos.map((p) => p.lon);
  const alto = Math.max(...lats) - Math.min(...lats) || 0.01;
  const ancho = Math.max(...lons) - Math.min(...lons) || 0.01;
  return {
    oeste: Math.min(...lons) - ancho * margen,
    sur: Math.min(...lats) - alto * margen,
    este: Math.max(...lons) + ancho * margen,
    norte: Math.max(...lats) + alto * margen,
  };
}

/** La palanca de mover las fechas: lo que ahorra, si ahorra, el mismo alojamiento con las noches corridas. */
export function palancaDeFechas(
  id: string,
  clase: string,
  ahora: number,
  movido: number | null,
  moneda: string,
  que: string,
  aCambio: string,
): Palanca | null {
  if (movido === null || !(ahora - movido >= 1)) return null;
  return { id, clase, ahorra: Math.round((ahora - movido) * 100) / 100, moneda, que, aCambio };
}

export type Decidido = {
  id: string;
  idioma: string;
  muestra: boolean;
  destino: { nombre: string; pais: string };
  ritmo: Ritmo;
  /** Los sitios, por orden de importancia. */
  paradas: Parada[];
  /** Las maneras. Sin su total, se pone el del alojamiento; con el de la tabla, ese, que lleva el transporte. */
  maneras: (Omit<Manera, "total" | "moneda"> & { total?: number })[];
  transportes?: Transporte[];
  /** Sin precio de transporte para las fechas, el más barato de los días de al lado: se ofrece, no se suma. */
  alLado?: Transporte | null;
  /** Sin precio de transporte para las fechas, la media de los días de alrededor: una cuenta, no se suma (3.7). */
  media?: MediaDelTransporte | null;
  /** Lo que el código sabe de cada alojamiento además de su ficha: su zona, lo que se anda, su nota y su descarte. */
  deCadaAlojamiento?: Record<
    string,
    Pick<Alojamiento, "zona" | "andando" | "aPie" | "puntos" | "descartado"> & Pick<Partial<Alojamiento>, "tuyo">
  >;
  palancas: Palanca[];
  avisos: string[];
  /** Lo que el que mira entregó de cada alojamiento, por su identificador. */
  mirados: Record<string, Mirado>;
  /** La tabla de caminos del viaje, si la hay: viaja con él, para que la web mida con los mismos números. */
  caminos?: TablaDeCaminos | null;
  /** Los días que se sabe que cierra cada parada, de sus entradas (14.4): el ritmo no la pone esos días. */
  cierra?: Record<string, string[]>;
  /** Las zonas de la ruta, por su id y su nombre, para que la web las nombre (14.6). */
  zonasDeLaRuta?: ZonaDeLaRuta[];
  /** Los avisos de las fechas, o por qué faltan: viajan tal cual, ya con las cuentas del código. */
  calendario?: DelCalendario | null;
  /** La tabla de los papeles, con lo que decidió el viajero: viaja tal cual. */
  papeles?: DeLosPapeles | null;
  /** Solo en un viaje de varias bases (15.6): sus bases, y los días ya repartidos por la casa, base a base. */
  porBases?: PorBases;
  reparto?: Pick<Reparto, "dias" | "fuera" | "porQue">;
};

export function montarViaje(b: Busqueda, d: Decidido): Viaje {
  const alojamientos = b.finalistas.map((f) => ({
    ...alojamientoParaLaWeb(f, d.mirados[f.alojamiento.id] ?? null),
    ...d.deCadaAlojamiento?.[f.alojamiento.id],
  }));
  const maneras: Manera[] = d.maneras.flatMap((m) => {
    const a = alojamientos.find((x) => x.id === m.alojamiento);
    return a === undefined ? [] : [{ ...m, total: m.total ?? a.precio.total, moneda: a.precio.moneda }];
  });
  // Los días se reparten desde donde se duerme en la manera del medio; si no la hay, desde el centro de la búsqueda.
  const base =
    alojamientos.find((a) => a.id === (maneras.find((m) => m.id === "best_value") ?? maneras[0])?.alojamiento)?.punto ??
    ({ lat: b.estancia.lat, lon: b.estancia.lon } satisfies Punto);
  const caminos = d.caminos != null && d.caminos.caminos.length > 0 ? d.caminos : null;
  const fechas = fechasDe(b.estancia.entrada, b.estancia.salida);
  // En un viaje de varias bases, los días son los que repartió la casa base a base (15.5), con el día del traslado.
  const reparto = d.reparto ?? repartir(d.paradas, fechas, d.ritmo, base, {}, caminos, d.cierra ?? {});
  const centro = { lat: b.estancia.lat, lon: b.estancia.lon };
  return {
    id: d.id,
    version: 1,
    muestra: d.muestra,
    idioma: d.idioma,
    destino: {
      ...d.destino,
      punto: centro,
      encuadre: encuadreDe([centro, ...alojamientos.map((a) => a.punto), ...d.paradas.map((p) => p.punto)]),
    },
    entrada: b.estancia.entrada,
    salida: b.estancia.salida,
    adultos: b.estancia.adultos,
    ninos: b.estancia.ninos,
    habitaciones: b.estancia.habitaciones,
    ritmo: d.ritmo,
    paradas: d.paradas,
    dias: reparto.dias,
    fuera: reparto.fuera,
    porQueFuera: reparto.porQue,
    alojamientos,
    transportes: d.transportes ?? [],
    ...(d.alLado == null ? {} : { transporteAlLado: d.alLado }),
    ...(d.media == null ? {} : { transporteMedia: d.media }),
    maneras,
    palancas: d.palancas,
    // Los dos avisos de siempre los pone aquí la casa, en cualquier viaje que monte: no dependen de quien lo decidió.
    avisos: [...avisosDeSiempre(d.idioma), ...d.avisos.filter((a) => !avisosDeSiempre(d.idioma).includes(a))],
    vistazo: vistazoDe(b),
    // Un viaje sin tabla de caminos no la lleva: se mide con la cuenta de la casa, como siempre.
    ...(caminos === null ? {} : { caminos }),
    ...(d.zonasDeLaRuta === undefined || d.zonasDeLaRuta.length === 0 ? {} : { zonasDeLaRuta: d.zonasDeLaRuta }),
    ...(d.calendario == null ? {} : { calendario: d.calendario }),
    ...(d.papeles == null ? {} : { papeles: d.papeles }),
    ...(d.porBases === undefined ? {} : { porBases: d.porBases }),
  };
}

/**
 * Los sucesos de una investigación ya hecha, para volver a verla: salen de los números de verdad de la búsqueda y
 * del viaje. Sus tiempos no son los que tardó: van comprimidos, para enseñarla.
 */
export function sucesosDe(b: Busqueda, v: Viaje): Suceso[] {
  const sucesos: Suceso[] = [];
  let t = 0;
  const pasa = (ms: number, s: Omit<Suceso, "t">): void => {
    t += ms;
    sucesos.push({ t, ...s });
  };
  // Cada zona donde se buscó, con su nombre; si se buscó en un solo sitio, ese.
  const zonas = b.zonas ?? [];
  if (zonas.length === 0)
    pasa(0, {
      clase: "zone",
      punto: { lat: b.estancia.lat, lon: b.estancia.lon },
      radio: b.estancia.radio,
      nombre: v.destino.nombre,
    });
  zonas.forEach((z, i) =>
    pasa(i === 0 ? 0 : 1100, {
      clase: "zone",
      punto: { lat: z.lat, lon: z.lon },
      radio: z.radio,
      nombre: z.nombre,
      n: z.devueltos,
    }),
  );
  // Los descartes de una búsqueda guardada antes de este punto no dicen dónde están: no se pintan.
  const descartados = b.fuera.filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lon)).slice(0, 300);
  pasa(1400, {
    clase: "lodgings_found",
    n: b.devueltos,
    puntos: descartados.map((x) => ({ lat: x.lat, lon: x.lon })),
  });
  pasa(1800, { clase: "lodgings_pass", n: b.dentro.length, puntos: b.dentro.map((a) => ({ lat: a.lat, lon: a.lon })) });
  pasa(1600, { clase: "lodgings_priced", n: b.conPrecio.length });
  for (const a of v.alojamientos) pasa(600, { clase: "finalist", ref: a.id, punto: a.punto, nombre: a.nombre });
  for (const a of v.alojamientos) {
    pasa(700, { clase: "looking", ref: a.id, punto: a.punto, nombre: a.nombre });
    if (a.comoEs.length > 0) pasa(900, { clase: "looked", ref: a.id, punto: a.punto, nombre: a.nombre });
  }
  if (v.paradas.length > 0) pasa(900, { clase: "sights_found", n: v.paradas.length });
  for (const p of v.paradas) pasa(260, { clase: "sight", ref: p.id, punto: p.punto, nombre: p.nombre });
  v.dias.forEach((dia, i) => {
    if (dia.paradas.length > 0) pasa(700, { clase: "day", n: i + 1, nombre: dia.titulo });
  });
  for (const s of sucesosDeLasCapas(v)) pasa(500, s);
  for (const m of v.maneras) pasa(600, { clase: "way", ref: m.id });
  for (const p of v.palancas) pasa(500, { clase: "lever", ref: p.id });
  pasa(900, { clase: "done" });
  return sucesos;
}

/**
 * Lo que cuentan las capas del destino (14.6): cuántas cosas trae cada una que esté y no falte. Lo mismo en vivo
 * (`agent/launcher/vivo.ts`, de los archivos del run) que al grabar la investigación para volver a verla.
 */
export function sucesosDeLasCapas(c: {
  moverse?: { llegar: unknown[]; transportes: unknown[]; billetes: unknown[]; falta: unknown };
  saber?: { cosas: unknown[]; falta: unknown };
  entradas?: { sitios: { precios: unknown; horarios: unknown }[]; falta: unknown };
}): Omit<Suceso, "t">[] {
  const n = (xs: unknown): number => (Array.isArray(xs) ? xs.length : 0);
  const m = c.moverse?.falta === null ? c.moverse : undefined;
  const s = c.saber?.falta === null ? c.saber : undefined;
  const e = c.entradas?.falta === null ? c.entradas : undefined;
  const dichos: Omit<Suceso, "t">[] = [
    { clase: "ways_around", n: m === undefined ? 0 : n(m.llegar) + n(m.transportes) + n(m.billetes) },
    { clase: "good_to_know", n: s === undefined ? 0 : n(s.cosas) },
    {
      clase: "tickets_known",
      n: (Array.isArray(e?.sitios) ? e.sitios : []).filter(
        (x) => Array.isArray(x?.precios) || Array.isArray(x?.horarios),
      ).length,
    },
  ];
  return dichos.filter((x) => (x.n ?? 0) > 0);
}

// El viaje hecho por el agente: las mismas piezas, pero decididas por sus asientos y por el código, no a mano.

/** Los avisos que lleva siempre lo que se entrega, en el idioma del viajero; si no los hay en el suyo, en inglés. */
export function avisosDeSiempre(idioma: string): string[] {
  const a = avisosDe(idioma);
  return [a.ia, a.precios];
}

export type Hecho = {
  id: string;
  viaje: Entendido;
  busqueda: Busqueda;
  zonas: ZonaResuelta[];
  mirados: Record<string, EntregaDeMirar | null>;
  /** Las paradas elegidas, por orden de importancia. */
  paradas: Parada[];
  /**
   * Las paradas que añadiste tú y no eligió el del día a día (16.6): están en tus días, pero no cuentan en la nota de
   * cada alojamiento, que es la de la tabla con la que cerró el que cruza.
   */
  tuyas?: readonly string[];
  /** La tabla con la que cerró el que cruza. */
  tabla: Tabla;
  cruce: EntregaDeCruce;
  explica: EntregaDeExplicar;
  transporte: Vuelo | null;
  /** Si las fechas no tienen precio de transporte, el más barato de los días de al lado, para decirlo. */
  alLado?: Vuelo | null;
  /** Si las fechas no tienen precio de transporte, la media de los días de alrededor (3.7). */
  media?: MediaDeAlrededor | null;
  /** La tabla de caminos del viaje, si se pidió: lo que dijo la fuente de rutas. */
  caminos?: TablaDeCaminos | null;
  /** Los días que se sabe que cierra cada parada, de sus entradas (14.4). */
  cierra?: Record<string, string[]>;
  /** Los avisos de las fechas del del calendario, o por qué faltan. */
  calendario?: DelCalendario | null;
  /** La tabla de los papeles, o por qué falta. */
  papeles?: DeLosPapeles | null;
  /** Solo en un viaje de varias bases (15.6). Sin ello, el viaje es de una base, como siempre. */
  porBases?: DeVariasBases;
};

/**
 * Lo de un viaje de varias bases con lo que se monta (15.6): sus bases, con los traslados medidos y los billetes de
 * llegar y volver; esos billetes, como los lleva el viaje; de qué base es cada alojamiento y cada parada; y los días,
 * repartidos por la casa base a base.
 */
export type DeVariasBases = {
  porBases: PorBases;
  transportes: Transporte[];
  deLaBase: Record<string, string>;
  paradas: Record<string, string>;
  reparto: Pick<Reparto, "dias" | "fuera" | "porQue">;
  /** Las puntas sin billete porque la fuente de vuelos no contestó: el viaje lo dice en sus avisos. */
  sinContestar?: ("llegar" | "volver")[];
};

/** Los avisos de la casa de los traslados que van en el ferri que llegó después de comparar las maneras. */
export function avisosDelFerriDeAhora(
  idioma: string,
  pb: Pick<PorBases, "bases" | "traslados">,
  ids: string[],
): string[] {
  const dice = Object.hasOwn(FERRI_DE_AHORA, idioma) ? FERRI_DE_AHORA[idioma] : FERRI_DE_AHORA.en;
  const nombre = (id: string): string => pb.bases.find((b) => b.id === id)?.nombre ?? id;
  return pb.traslados.filter((t) => ids.includes(t.id)).map((t) => dice(nombre(t.de), nombre(t.a)));
}

/** Los avisos de la casa de las puntas que se quedaron sin billete porque la fuente de vuelos no contestó. */
export function avisosSinContestar(idioma: string, puntas: readonly ("llegar" | "volver")[]): string[] {
  const textos = Object.hasOwn(SIN_CONTESTAR_LOS_VUELOS, idioma)
    ? SIN_CONTESTAR_LOS_VUELOS[idioma]
    : SIN_CONTESTAR_LOS_VUELOS.en;
  return puntas.map((p) => textos[p]);
}

/** Un vuelo como lo enseña la web. El precio que se enseña es el de todos los que viajan, como el del alojamiento. */
export function transporteDe(id: string, v: Vuelo, viajeros: number): Transporte {
  return {
    id,
    clase: "flight",
    de: v.origen,
    a: v.destino,
    sale: v.sale,
    vuelve: v.vuelve,
    escalas: v.escalasIda,
    precio: {
      total: paraElGrupo(v, viajeros),
      moneda: v.moneda,
      vendedor: v.aerolinea,
      visto: v.visto,
      enlace: v.enlace,
    },
    guardado: v.guardado,
    ...(v.tuyo === undefined ? {} : { tuyo: { cuando: v.tuyo.cuando } }),
  };
}

/** Junta lo que dejó cada paso de la investigación en la forma que espera la web. No decide nada. */
export function montarViajeHecho(h: Hecho): Viaje {
  const fila = new Map(h.tabla.rows.map((r) => [r.id, r]));
  const texto = new Map(h.explica.ways.map((w) => [w.id, w]));
  const maneras: Decidido["maneras"] = [];
  for (const id of MANERAS) {
    const cerrada = h.cruce.ways[id];
    const r = typeof cerrada === "string" ? undefined : fila.get(cerrada.row);
    const t = texto.get(id);
    if (r === undefined || t === undefined) continue;
    maneras.push({
      id,
      alojamiento: r.lodging,
      transporte: r.transport,
      total: r.total,
      gana: t.gains,
      pierde: t.loses,
      porQue: t.why,
      ...(h.porBases === undefined ? {} : { porBases: maneraDeLaFila(r, h) }),
    });
    // Con varias bases, el total es el de sus partes: el de la fila, más el ferri que llegó después si lo hubo.
    const ultima = maneras[maneras.length - 1];
    if (ultima.porBases !== undefined) ultima.total = totalDeLasPartes(ultima.porBases.partes);
  }
  const palancas: Palanca[] = h.explica.levers.flatMap((dicha) => {
    const l = h.tabla.levers.find((x) => x.id === dicha.lever_row);
    if (l === undefined || typeof l.saves !== "number" || !(l.saves > 0)) return [];
    return [
      {
        id: l.id,
        clase: l.lever,
        ahorra: l.saves,
        moneda: h.tabla.currency,
        que: dicha.what,
        aCambio: dicha.in_exchange,
      },
    ];
  });
  const candidatos = h.busqueda.finalistas.map((ficha) => ({ ficha, mirado: h.mirados[ficha.alojamiento.id] ?? null }));
  const deLaNota = h.paradas.filter((p) => !(h.tuyas ?? []).includes(p.id));
  const cribados =
    h.porBases === undefined
      ? cribar(candidatos, { gustos: h.viaje.tastes, paradas: deLaNota.map((p) => p.punto), caminos: h.caminos })
      : cribadosPorBase(h, candidatos, deLaNota);
  const deCadaAlojamiento: NonNullable<Decidido["deCadaAlojamiento"]> = {};
  for (const [i, c] of cribados.entries()) {
    const r = h.tabla.rows.find((x) => x.lodging === c.id);
    // A uno tuyo no lo descarta ninguna criba (16.5): lo que no cumple se dice con lo demás que no cumple.
    const tuyo = candidatos[i].ficha.tuyo;
    deCadaAlojamiento[c.id] = {
      zona:
        h.zonas.find((z) => z.id === (h.porBases === undefined ? r?.zone : zonaDeVariasBases(h, c.id)))?.label ?? null,
      andando: c.minutos,
      aPie: c.aPie,
      puntos: c.nota.nota,
      descartado: tuyo === undefined ? c.descarte : null,
      ...(tuyo === undefined
        ? {}
        : { tuyo: { cuando: tuyo.cuando, noCumple: [...tuyo.noCumple, ...noCumpleDelDescarte(c.descarte)] } }),
    };
  }
  const viajeros = h.viaje.travellers.adults + h.viaje.travellers.children.length;
  const v = h.porBases === undefined ? h.transporte : null;
  const transportes: Transporte[] =
    h.porBases !== undefined ? h.porBases.transportes : v === null ? [] : [transporteDe("t1", v, viajeros)];
  const alLado = v === null && h.alLado != null ? transporteDe("t-al-lado", h.alLado, viajeros) : null;
  const media: MediaDelTransporte | null =
    v === null && h.media != null
      ? { ...h.media, total: paraElGrupo({ precio: h.media.porViajero, pasajeros: 1 }, viajeros) }
      : null;
  return montarViaje(h.busqueda, {
    id: h.id,
    idioma: h.viaje.language,
    muestra: false,
    destino: { nombre: h.viaje.destination.name, pais: h.viaje.destination.country },
    ritmo: h.viaje.pace,
    paradas: h.paradas,
    maneras,
    transportes,
    alLado,
    media,
    deCadaAlojamiento,
    palancas,
    avisos: [
      ...h.explica.unknowns,
      ...avisosSinContestar(h.viaje.language, h.porBases?.sinContestar ?? []),
      ...(h.porBases === undefined
        ? []
        : avisosDelFerriDeAhora(h.viaje.language, h.porBases.porBases, ferrisDeAhora(h.porBases.porBases, h.tabla))),
    ],
    mirados: h.mirados,
    caminos: h.caminos,
    cierra: h.cierra,
    zonasDeLaRuta: h.zonas.map((z) => ({ id: z.id, nombre: z.label })),
    calendario: conSusFrases(h.calendario ?? null, h.explica.dates),
    papeles: h.papeles,
    ...(h.porBases === undefined ? {} : { porBases: h.porBases.porBases, reparto: h.porBases.reparto }),
  });
}

/**
 * Lo de varias bases de una manera, de su fila de la tabla: su alojamiento en cada base, el billete de volver, el modo
 * de cada traslado y sus partes, con las mismas cuentas que la tabla (`partesDeUnaFila`).
 */
function maneraDeLaFila(r: Tabla["rows"][number], h: Hecho): ManeraPorBases {
  const pb = h.porBases!.porBases;
  const precioDe = (id: string): number => {
    const f = h.busqueda.finalistas.find((x) => x.alojamiento.id === id);
    return f === undefined ? 0 : f.precioCompleto;
  };
  const alojamientos = pb.bases.map((b, i) => ({ base: b.id, alojamiento: r.bases?.[i]?.lodging ?? "" }));
  // El modo de cada traslado, el que vio la tabla; donde no había ninguno, el ferri que llegó después (15.7).
  const modos = modosConLaTabla(pb, h.tabla);
  return {
    alojamientos,
    vuelta: billetesDeLasPuntas(pb).volver,
    traslados: modos,
    partes: partesDeUnaFila(
      alojamientos.map((x) => ({ base: x.base, total: precioDe(x.alojamiento) })),
      pb,
      h.porBases!.transportes,
      h.tabla.currency,
      modos,
    ),
  };
}

/** Las cribas de un viaje de varias bases: cada alojamiento con las paradas de su base, como en la tabla. */
function cribadosPorBase(
  h: Hecho,
  candidatos: { ficha: Ficha; mirado: EntregaDeMirar | null }[],
  paradas: Parada[],
): ReturnType<typeof cribar> {
  const dv = h.porBases!;
  const deCada = dv.porBases.bases.map((b) => ({
    base: b.id,
    candidatos: candidatos.filter((c) => dv.deLaBase[c.ficha.alojamiento.id] === b.id),
  }));
  const porBase: Record<string, Punto[]> = {};
  for (const p of paradas) (porBase[dv.paradas[p.id] ?? ""] ??= []).push(p.punto);
  const hechas = cribarPorBase(deCada, porBase, { gustos: h.viaje.tastes, caminos: h.caminos }).flatMap(
    (b) => b.cribados,
  );
  return candidatos.map((c) => hechas.find((x) => x.id === c.ficha.alojamiento.id)!);
}

/** La zona de la ruta de un alojamiento de un viaje de varias bases: la de su base que le queda. */
function zonaDeVariasBases(h: Hecho, id: string): string | null {
  const f = h.busqueda.finalistas.find((x) => x.alojamiento.id === id);
  const base = h.porBases?.deLaBase[id];
  if (f === undefined || base === undefined) return null;
  return (
    zonaDe(
      { lat: f.alojamiento.lat, lon: f.alojamiento.lon },
      h.zonas.filter((z) => z.base === base),
    )?.id ?? null
  );
}

/**
 * Los avisos de las fechas con la frase que escribió el que explica para cada uno y para cada ventana, por su
 * posición. Si no las escribió (un viaje de antes, o sin calendario), van como datos, como siempre.
 */
export function conSusFrases(c: DelCalendario | null, dichas: EntregaDeExplicar["dates"]): DelCalendario | null {
  if (c === null || dichas === undefined || c.falta !== null) return c;
  const deAviso = new Map(dichas.findings.map((d) => [d.finding, d.says]));
  const deVentana = new Map(dichas.windows.map((d) => [d.window, d.says]));
  const todas =
    c.avisos.every((_, i) => deAviso.has(i)) &&
    c.ventanas.every((_, i) => deVentana.has(i)) &&
    c.avisos.length + c.ventanas.length > 0;
  if (!todas) return c;
  return {
    ...c,
    avisos: c.avisos.map((a, i) => ({ ...a, frase: deAviso.get(i)! })),
    ventanas: c.ventanas.map((v, i) => ({ ...v, frase: deVentana.get(i)! })),
  };
}
