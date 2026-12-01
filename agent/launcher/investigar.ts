// Lo que lleva una investigación de punta a punta, paso a paso y desde el disco: los sitios, la ruta, la búsqueda,
// mirar los finalistas y elegir los sitios, los días, la tabla con sus palancas, las tres maneras, la explicación y el
// viaje para la web. Cada paso de código corre solo; cuando toca un asiento, le monta su puesto, deja su orden y
// para. Quien lance los asientos vuelve a llamar, y sigue por donde iba. Este archivo no llama a ninguna IA.
//
//   node agent/launcher/investigar.ts empezar <entendido.json>
//   node agent/launcher/investigar.ts sigue <carpeta del run>
//   node agent/launcher/investigar.ts confirma <carpeta del run>     lo que he entendido, tal cual, como el viajero
//
// Detrás de un proxy, con NODE_USE_ENV_PROXY=1 delante. Es la versión de mano de lo que lanza los pasos: la casa de
// verdad, que los lanza sola y lo cuenta en vivo, llega con su tanda.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { DICEN_EL_PRESUPUESTO, type IdDePaso } from "../data/momentos.ts";
import { join, resolve } from "node:path";
import {
  CANDIDATOS_QUE_BASTAN,
  ESCALERA_DE_MINIMOS,
  ESCALERA_DE_RADIO,
  MUCHOS_SIN_PRECIO,
  FINALISTAS,
  RADIO_MAXIMO,
} from "../data/cribas.ts";
import { DEMASIADO_LEJOS } from "../data/dias.ts";
import { PARADO } from "../data/pasos.ts";
import { MEDIA_DE_ALREDEDOR } from "../data/tuyo.ts";
import { DIAS_QUE_SE_MUEVEN, NOCHES_QUE_SE_MUEVEN, PALANCAS, palancasDelViaje, RONDAS } from "../data/palancas.ts";
import { puertaBusqueda, type Rojo } from "../gates/puerta_busqueda.ts";
import { puertaCalendario } from "../gates/puerta_calendario.ts";
import { puertaPapeles } from "../gates/puerta_papeles.ts";
import { puertaCruce } from "../gates/puerta_cruce.ts";
import { puertaDias, puertaSitios } from "../gates/puerta_dias.ts";
import { puertaExplica } from "../gates/puerta_explica.ts";
import { puertaRuta } from "../gates/puerta_ruta.ts";
import { comprobarSucesos, comprobarViaje, type DeLasEntradas, type Foto, type Parada } from "../output/viaje.ts";
import { imprescindiblesDeLaFuente } from "../scripts/alojamiento.ts";
import { anadirOfertas, buscarDondeHaya, type Busqueda } from "../scripts/busqueda_alojamiento.ts";
import { cuantosSitios, paradasDe } from "../scripts/dias.ts";
import { fechasParaExplicar, paraExplicar } from "../scripts/explica.ts";
import type {
  Entendido,
  EntregaDeCruce,
  EntregaDelCalendario,
  EntregaDeLosPapeles,
  EntregaDeEscucha,
  EntregaDeExplicar,
  EntregaDeMirar,
  EntregaDeRuta,
  EntregaDeSitios,
  Tabla,
  ZonaResuelta,
} from "../scripts/formas.ts";
import { pedirCaminos, sinFuenteDeRutas, type DeLosCaminos, type FuenteDeRutas } from "../scripts/caminos.ts";
import { avisosDeSiempre, montarViajeHecho, sucesosDe } from "../scripts/monta_viaje.ts";
import { cierraEnElViaje, ordenParaMirar } from "../scripts/capa_entradas.ts";
import { fechasDe, repartir } from "../scripts/ritmo.ts";
import { diasDe, lugaresParaLaRuta, resolverZonas } from "../scripts/ruta.ts";
import { montarTabla } from "../scripts/tabla.ts";
import { alojamientosDeLaTabla } from "../scripts/tabla_por_bases.ts";
import type { Punto } from "../tools/distancias.ts";
import {
  materialDeLosSitiosPorBase,
  ampliarLosSitiosPorBase,
  piezasDeLosSitiosPorBase,
  sitiosQueSeDanPorBase,
  type DiasDeLasBases,
} from "./dias_por_base.ts";
import { prepararLosMirados } from "./dormir_por_base.ts";
import {
  deVariasBasesDelRun,
  esDeVariasBases,
  hastaLaBusqueda,
  losDiasPorBase,
  montarLaTablaPorBases,
  puntosDeLasBases,
} from "./varias_bases.ts";
import {
  buscarTransporte,
  deAlLado,
  mediaDeAlrededor,
  type MediaDeAlrededor,
  deLasFechas,
  elTransporte,
  vuelosMovidos,
  type Parrilla,
} from "../scripts/transporte.ts";
import { pedidoDelTransporte } from "../scripts/otro_transporte.ts";
import type { TablaDeCaminos } from "../tools/caminos.ts";
import type { Opciones as OpcionesDeFotos } from "../tools/fotos.ts";
import { paraElGrupo } from "../tools/fuentes/tipos.ts";
import type { Estancia, FuenteAlojamiento, FuenteTransporte, OfertaDeZona, Vuelo } from "../tools/fuentes/tipos.ts";
import { cambiosDePartida, pedirPalancas, type Cambio, type PrecioMovido } from "../tools/palancas.ts";
import type { Sitio } from "../tools/sitios.ts";
import { ordenDeApertura, recogerAsiento } from "./asiento.ts";
import {
  CALENDARIO,
  paraEnsenar,
  piezasDelCalendario,
  sinCalendario,
  type DelCalendarioGuardado,
} from "./calendario.ts";
import { prepararElCarrusel } from "./carrusel.ts";
import { abrirViaje, dentroDelRepositorio, guardarJson, guardarVersion, nuevoRun, pasar, viajeDelRun } from "./mesa.ts";
import { puertaEntendido } from "../gates/puerta_entendido.ts";
import { puertaEscucha } from "../gates/puerta_escucha.ts";
import { notasDe, PASOS } from "../gates/puerta_metodo.ts";
import {
  confirmar,
  CONFIRMADO,
  dichoDe,
  ESCUCHADO,
  escuchaDe,
  hayQueEscuchar,
  loConfirmado,
  piezasDeEscucha,
  preguntasDe,
  rondaDe,
  sinPalabras,
  type Confirmado,
  type Escucha,
  type Escuchado,
} from "./escuchar.ts";
import { prepararMirar, recogerMirar, type Recogido } from "./mirar.ts";
import { buscarConLoPedido, conLosGustosPedidos, miradasDeUnaConsulta, reutilizarMiradas } from "./alojamiento.ts";
import { conLosTuyos, tuyosDe } from "./tuyo.ts";
import {
  celdasDe,
  filasDe,
  PAPELES,
  papelesDelRun,
  paraElViajero,
  paraEnsenarPapeles,
  paranElViaje,
  piezasDeLosPapeles,
  sinPapeles,
  type DeLosPapelesGuardado,
} from "./papeles.ts";
import { montarPuesto, puestosDe, type Pieza, type Puesto } from "./puesto.ts";
import { loPedidoDe, rehechoDe, tirarLoConservado } from "./rehacer.ts";
import { pedidoALaRuta, tusSitiosDelRun } from "./ruta_y_sitios.ts";
import { medirLosTrasladosDeLaRuta, trasladosParaLaRuta, trasladosQueVio } from "./traslados.ts";
import { paradaTuya } from "../scripts/ruta_y_sitios.ts";
import { entradasQueSeMiran } from "../scripts/impacto.ts";
import { esUnPedidoDeEntradas } from "../scripts/dia_a_dia.ts";
import { acaboSinEntregar, trabajosDe } from "./trabajos.ts";
import type { FaltaDeUnaCapa } from "../data/capas.ts";
import { capaDelRun, CONTRATOS, guardada, hayContrato, type CapaDeIA, type Material } from "./capas.ts";
import { capaDelDestino } from "./capa_destino.ts";
import {
  capaDeLasEntradasDe,
  cierraEnElRun,
  avisosDeLosAbiertos,
  conLasDeAntes,
  entradasDeAntes,
  entradasDeUnaConsulta,
  repartirLasEntradas,
  ENTRADAS,
  losDiasSinEntradas,
  traerLosAbiertos,
  type TraerAbiertos,
} from "./capa_entradas.ts";
import { capaDeMoverse } from "./capa_moverse.ts";
import { conLasCapas } from "./presupuesto.ts";
import {
  presupuestoParaElAsiento,
  presupuestoParaElCruce,
  presupuestoParaExplicar,
  type ParaLaCuenta,
} from "./presupuesto_delante.ts";
import type { Presupuesto } from "../output/capas.ts";
import { contar } from "./vivo.ts";
import {
  ampliarLosSitios,
  conservarElCruce,
  conservarLaExplicacion,
  materialDelMensaje,
  mensajeParaElegir,
  sitiosQueSeDan,
} from "./dia_a_dia.ts";

/** Lo de fuera que usa una investigación. Se le pasa: con lo de verdad investiga, y con lo inventado se prueba. */
export type Fuentes = {
  alojamiento: FuenteAlojamiento;
  sitios: (viaje: Entendido) => Promise<Sitio[]>;
  /** Los sitios de unas clases nuestras, para lo que pidió el viajero en un mensaje y no estaba (8.6). */
  sitiosDeClases?: (viaje: Entendido, clases: string[]) => Promise<Sitio[]>;
  /** Los sitios que se llaman así cerca del destino, para un sitio que añades por su nombre (16.6). */
  sitiosPorNombre?: (viaje: Entendido, nombre: string) => Promise<Sitio[]>;
  resumenes: (sitios: Sitio[]) => Promise<Map<string, string>>;
  fotos: (archivos: string[]) => Promise<Map<string, Foto>>;
  /** Una curiosidad de los sitios más conocidos, en el idioma del viajero, para el carrusel. Sin ella, solo fotos. */
  curiosidades?: (sitios: Sitio[], idioma: string) => Promise<Map<string, string>>;
  /** La fuente de transporte: sus aeropuertos y sus precios. Sin ella, el viaje va sin transporte, y se dice. */
  transporte?: FuenteTransporte;
  /** Lo que piden otros vendedores en una zona dicha con palabras. */
  ofertas?: (lugar: string, e: Estancia) => Promise<OfertaDeZona[]>;
  bajarFotos?: OpcionesDeFotos;
  /** El primer día en que se puede viajar: un cambio de fechas que cae antes no se pide. */
  desde?: string;
  /**
   * La fuente de rutas: lo que hay de verdad entre dos puntos, a pie y en coche. Sin ella, o si falla, todo se mide
   * con la cuenta de la casa, y se dice.
   */
  rutas?: FuenteDeRutas;
  /** Lo que dicen los datos abiertos de cada sitio elegido (14.4). Sin ello, el de las entradas lo busca en su web. */
  abiertos?: TraerAbiertos;
  /**
   * Dónde están los contratos de las capas del destino: sin decirlo, los del repositorio. Una capa cuyo asiento no
   * tiene contrato no se lanza, y queda en falta. Las pruebas dan los suyos, para decir qué capas tienen contrato.
   */
  contratos?: string;
};

/** Cuántas veces vuelve un trabajo en rojo a su asiento antes de pararse: dos, como dice la hoja. */
export const VUELTAS = 2;

/** Dónde se paró un run: el paso, por su nombre en `agent/data/pasos.ts`, dicho para quien lo lleva, y por qué. */
type Parado = { en?: string; paso: string; rojos: Rojo[] };
export { PARADO };

export type Estado = {
  /** Los puestos que esperan a su asiento. Vacío si no se espera a nadie. */
  esperan: string[];
  hecho: boolean;
  /** Si una puerta paró la investigación y ya no quedan vueltas, cuál y por qué. */
  parado: Parado | null;
  avisos: string[];
  /** Es el turno del viajero: el que escucha ya entregó, y espera su confirmación. No es un fallo ni una parada. */
  alViajero?: boolean;
  /**
   * Los puestos que esperan a su asiento y no frenan la investigación: la casa los lanza sin esperarlos, y sigue.
   * Cuando hagan falta, vuelven en `esperan`.
   */
  porDetras?: string[];
};

type Guardado<T> = { entrega: T; rojos: Rojo[] };

const ruta = (run: string, nombre: string): string => join(run, nombre);
const hay = (run: string, nombre: string): boolean => existsSync(ruta(run, nombre));
const leer = <T>(run: string, nombre: string): T => JSON.parse(readFileSync(ruta(run, nombre), "utf8")) as T;
/** Guarda algo del run y cuenta lo que con ello haya pasado: lo que se ve en vivo sale de lo que hay en el disco. */
function guardar(run: string, nombre: string, dato: unknown): void {
  guardarJson(ruta(run, nombre), dato);
  contar(run);
}
const json = (dato: unknown): string => JSON.stringify(dato, null, 2);

/**
 * La estancia que se busca, sacada de lo que he entendido. La moneda y el pasaporte son del viajero: si faltan, no
 * se supone ninguno, porque de ellos depende el precio que da la fuente.
 */
export function estanciaDe(viaje: Entendido): Estancia {
  const pasaporte = viaje.travellers.passports[0] ?? viaje.origin?.country;
  if (pasaporte === undefined || !/^[A-Za-z]{2}$/.test(pasaporte))
    throw new Error("no se sabe con qué pasaporte viaja el viajero ni de qué país sale: sin eso no hay precio");
  if (!/^[A-Za-z]{3}$/.test(viaje.currency ?? ""))
    throw new Error("no se sabe en qué moneda ve los precios el viajero");
  return {
    lat: viaje.destination.centre.lat,
    lon: viaje.destination.centre.lon,
    radio: 1500,
    entrada: viaje.dates.check_in,
    salida: viaje.dates.check_out,
    adultos: viaje.travellers.adults,
    ninos: viaje.travellers.children,
    habitaciones: viaje.travellers.rooms,
    moneda: viaje.currency.toUpperCase(),
    nacionalidad: pasaporte.toUpperCase(),
    pais: viaje.destination.country.toUpperCase(),
  };
}

// Los asientos de uno en uno: su puesto lleva el número de su vuelta, y un rojo lo devuelve con lo que estaba mal.

function puestoDe(run: string, base: string): Puesto | null {
  const suyos = puestosDe(run).filter((p) => new RegExp(`^${base}-v\\d+$`).test(p.id));
  return suyos.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })).pop() ?? null;
}

function montar(run: string, base: string, asiento: string, piezas: Pieza[], vuelta = 1, contratos?: string): Puesto {
  const puesto = montarPuesto(run, `${base}-v${vuelta}`, asiento, piezas, contratos === undefined ? {} : { contratos });
  mkdirSync(join(run, "ordenes"), { recursive: true });
  writeFileSync(join(run, "ordenes", `${puesto.id}.txt`), ordenDeApertura());
  return puesto;
}

const entregado = (p: Puesto): boolean => existsSync(join(p.carpeta, "out", "delivery.json"));

type DelAsiento<T> = { espera: string } | { parado: Rojo[] } | { entrega: T };

/** Una entrega con una forma que la puerta no esperaba es un rojo, con su vuelta: nunca rompe la casa. */
function sinRomperse(puerta: (e: unknown) => Rojo[], entrega: unknown): Rojo[] {
  try {
    return puerta(entrega);
  } catch {
    return [{ donde: "delivery", que: "la entrega no tiene la forma de su contrato: la puerta no la pudo leer" }];
  }
}

/**
 * Recoge a un asiento: si no ha entregado, se le espera; si su entrega pasa la puerta de todos y la suya, se da por
 * buena; si no, vuelve a su asiento con lo que estaba mal, dos veces como mucho.
 */
export function recoger<T>(
  run: string,
  base: string,
  asiento: string,
  piezas: Pieza[],
  puerta: (e: unknown) => Rojo[],
  contratos?: string,
): DelAsiento<T> {
  const puesto = puestoDe(run, base);
  if (puesto === null) return { espera: montar(run, base, asiento, piezas, 1, contratos).id };
  if (!entregado(puesto)) {
    // Si la casa se cortó entre sellar el puesto y dejar su orden, la orden se deja ahora.
    const orden = join(run, "ordenes", `${puesto.id}.txt`);
    if (!existsSync(orden)) {
      mkdirSync(join(run, "ordenes"), { recursive: true });
      writeFileSync(orden, ordenDeApertura());
    }
    return { espera: puesto.id };
  }
  const metodo = recogerAsiento(puesto);
  const rojos = [...metodo.rojos, ...(metodo.entrega === null ? [] : sinRomperse(puerta, metodo.entrega))];
  guardar(run, `${puesto.id}.puertas.json`, { verde: rojos.length === 0, rojos });
  if (rojos.length === 0) return { entrega: metodo.entrega as T };
  const vuelta = Number(/-v(\d+)$/.exec(puesto.id)?.[1] ?? 1);
  if (vuelta > VUELTAS) return { parado: rojos };
  const devuelto: Pieza = {
    ruta: "returned.json",
    contenido: json({ what_was_wrong: conSuLinea(puesto, rojos), delivery: metodo.entrega }),
  };
  return { espera: montar(run, base, asiento, [...piezas, devuelto], vuelta + 1, contratos).id };
}

/** Lo más que se le enseña de una línea suya a un asiento al que se le devuelve la entrega. */
const LO_MAS_DE_UNA_LINEA = 400;
const CORTE = " [...] ";

/** Una línea larga se enseña por su principio y por su final: lo que falla en una nota suele ir al final. */
function recortada(linea: string): string {
  if (linea.length <= LO_MAS_DE_UNA_LINEA) return linea;
  const mitad = Math.floor((LO_MAS_DE_UNA_LINEA - CORTE.length) / 2);
  return `${linea.slice(0, mitad)}${CORTE}${linea.slice(-mitad)}`;
}

/**
 * Lo que se le devuelve a un asiento: cada rojo y, si señala una línea de lo que escribió (`out/<archivo>:<línea>`),
 * esa línea, que él ya no tiene delante. De una nota va entera, con lo que cuelga de ella.
 */
export function conSuLinea(puesto: Puesto, rojos: Rojo[]): (Rojo & { linea?: string })[] {
  const leidos = new Map<string, string | null>();
  return rojos.map((rojo) => {
    const sitio = /^out\/([^/:]+):(\d+)$/.exec(rojo.donde);
    if (sitio === null) return rojo;
    const [, archivo, numero] = sitio;
    if (!leidos.has(archivo)) {
      const ruta = join(puesto.carpeta, "out", archivo);
      leidos.set(archivo, existsSync(ruta) ? readFileSync(ruta, "utf8") : null);
    }
    const texto = leidos.get(archivo) ?? null;
    if (texto === null) return rojo;
    const nota = archivo === PASOS[2] ? notasDe(texto).find((x) => x.linea === Number(numero)) : undefined;
    const linea = (nota?.texto ?? texto.split("\n")[Number(numero) - 1] ?? "").trim();
    return linea === "" ? rojo : { ...rojo, linea: recortada(linea) };
  });
}

/** Las noches del viaje. */
const nochesDe = (viaje: Entendido): number => diasDe(viaje.dates.check_in, viaje.dates.check_out).nights;

// Cada paso, por su orden.

type DeLosSitios = { sitios: Sitio[]; resumenes: Record<string, string> };

/** Los sitios del destino, de los datos abiertos, con lo que dicen sus artículos: `sitios.json`. También en 17.4. */
export async function traerSitios(run: string, viaje: Entendido, f: Fuentes): Promise<void> {
  const sitios = await f.sitios(viaje);
  let resumenes = new Map<string, string>();
  const avisos: string[] = [];
  try {
    resumenes = await f.resumenes(sitios.slice(0, cuantosSitios(nochesDe(viaje))));
  } catch (error) {
    avisos.push(`sin lo que dicen los artículos: ${error instanceof Error ? error.message : String(error)}`);
  }
  guardar(run, "sitios.json", { sitios, resumenes: Object.fromEntries(resumenes), avisos });
}

function piezasDeLaRuta(run: string, viaje: Entendido): Pieza[] {
  const { sitios } = leer<DeLosSitios>(run, "sitios.json");
  // Lo que dijiste de la ruta (16.6), con tu cita y la ruta que tenías: solo al de la ruta, y como un dato.
  const pedido = pedidoALaRuta(run);
  return [
    { ruta: "trip.json", contenido: json(viaje) },
    { ruta: "days.json", contenido: json(diasDe(viaje.dates.check_in, viaje.dates.check_out)) },
    { ruta: "places.json", contenido: json(lugaresParaLaRuta(sitios)) },
    { ruta: "warnings.json", contenido: "[]" },
    { ruta: "transfers.json", contenido: json(trasladosParaLaRuta(run)) },
    ...(pedido === null ? [] : [{ ruta: "request.json", contenido: json(pedido) }]),
  ];
}

type DeLaRuta = { entrega: EntregaDeRuta; zonas: ZonaResuelta[] };

async function buscar(run: string, viaje: Entendido, f: Fuentes): Promise<Rojo[]> {
  const { zonas } = leer<DeLaRuta>(run, "ruta.json");
  const e = estanciaDe(viaje);
  const dondeBuscar = zonas.map((z) => ({
    id: z.id,
    nombre: z.label,
    lat: z.centre.lat,
    lon: z.centre.lon,
    radio: z.radius_m,
  }));
  // Lo que el viajero marcó como imprescindible y la fuente puede declarar: el gimnasio, la piscina.
  const imprescindibles = imprescindiblesDeLaFuente(viaje.tastes);
  const comoBuscar = {
    minimos: ESCALERA_DE_MINIMOS,
    bastan: CANDIDATOS_QUE_BASTAN,
    radios: ESCALERA_DE_RADIO,
    radioMaximo: RADIO_MAXIMO,
    muchosSinPrecio: MUCHOS_SIN_PRECIO,
  };
  // Lo que pidió el viajero desde la ficha de un alojamiento (8.2), si este run rehace por eso: otra zona, otros
  // mínimos u otro tope de gasto, encima de lo de siempre.
  const pedido = buscarConLoPedido(run, {
    donde: dondeBuscar,
    minimos: comoBuscar.minimos,
    radios: comoBuscar.radios,
    tope: null,
  });
  const busqueda = await buscarDondeHaya(
    f.alojamiento,
    e,
    pedido.donde,
    { ...comoBuscar, minimos: pedido.minimos, radios: pedido.radios },
    { finalistas: FINALISTAS, imprescindibles, tope: pedido.tope },
  );
  // Los alojamientos tuyos (16.5) que siguen valiendo en este run: entran en la búsqueda nueva tal cual, con su
  // precio, que es de estas mismas noches y este grupo (`loPedidoDe` no los hereda si no).
  const avisosTuyos = conLosTuyos(busqueda, tuyosDe(run));
  const avisos: string[] = [...avisosTuyos];
  if (f.ofertas !== undefined) {
    for (const z of zonas) {
      // A la otra fuente se le dice la zona con nombres de los datos, no con palabras de un asiento.
      const lugar = `${z.label.split(", ")[0]}, ${viaje.destination.name}`;
      try {
        const casados = anadirOfertas(busqueda, await f.ofertas(lugar, e), lugar);
        avisos.push(`otras ofertas en ${z.label}: casan ${casados}`);
      } catch (error) {
        // El mensaje de un fallo trae un trozo de lo que contestó la fuente: no se guarda con los avisos.
        void error;
        avisos.push(`sin otras ofertas en ${z.label}: la fuente no contesta`);
      }
    }
  }
  // La parrilla de aeropuertos y de días (4.4). Lo que va en `vuelos` es lo de las fechas del viaje: con eso se elige
  // su transporte; lo de los días de alrededor queda en la parrilla, para las palancas y para después.
  let vuelos: Vuelo[] = [];
  let transporte: Parrilla | null = null;
  if (f.transporte !== undefined) {
    try {
      transporte = await buscarTransporte(viaje, f.transporte, { desde: f.desde });
      vuelos = deLasFechas(transporte, e.entrada, e.salida);
      avisos.push(...transporte.avisos);
    } catch (error) {
      void error;
      avisos.push("sin transporte: la fuente no contesta");
    }
  } else avisos.push("transporte: no se busca, porque no hay fuente de transporte");
  const puerta = puertaBusqueda(busqueda, FINALISTAS);
  guardar(run, "busqueda.json", { busqueda, vuelos, transporte, puerta, avisos });
  return puerta.rojos;
}

/** Por qué una búsqueda no deja a nadie: no hay nada, nada pasa los mínimos o nada tiene precio para ese grupo. */
export function sinAlojamiento(b: Busqueda): string {
  if (b.devueltos === 0) return "la fuente no tiene ningún alojamiento en las zonas de la ruta";
  if (b.dentro.length === 0)
    return `de ${b.devueltos} alojamientos, ninguno llega a los mínimos, ni bajándolos hasta el último escalón`;
  return (
    `de ${b.dentro.length} alojamientos que pasan los mínimos, ninguno tiene precio para esas noches y ese grupo ` +
    `en ${b.estancia.habitaciones} ${b.estancia.habitaciones === 1 ? "habitación" : "habitaciones"}: puede ser por ` +
    "las fechas, o porque el grupo no cabe así"
  );
}

type DeLaBusqueda = { vuelos: Vuelo[]; transporte?: Parrilla | null; busqueda: Busqueda };

/**
 * El transporte del viaje: el más barato por viajero que se sabe para sus fechas y en su moneda, o ninguno. Un
 * precio en otra moneda no se puede sumar al del alojamiento, ni uno de otros días a sus noches: no cuentan.
 */
function transporteDe(run: string): Vuelo | null {
  const { vuelos, busqueda } = leer<DeLaBusqueda>(run, "busqueda.json");
  const e = busqueda.estancia;
  // Si este run lo rehace el transporte (8.3), su vuelo es el que eligió el viajero, si es de las fechas del viaje y
  // de su moneda: un precio de otros días no se suma a estas noches.
  const elegido = pedidoDelTransporte(loPedidoDe(run, "transport"))?.flight ?? null;
  if (elegido !== null && elTransporte([elegido], e.moneda, e.entrada, e.salida) !== null) return elegido;
  return elTransporte(vuelos, e.moneda, e.entrada, e.salida);
}

/**
 * Si las fechas del viaje no tienen precio de transporte, el más barato de los días de al lado que vio la parrilla,
 * para ofrecerlo: no entra en ningún total.
 */
function alLadoDe(run: string): Vuelo | null {
  const { transporte, busqueda } = leer<DeLaBusqueda>(run, "busqueda.json");
  const e = busqueda.estancia;
  return transporte == null ? null : deAlLado(transporte, e.moneda, e.entrada, e.salida);
}

/**
 * Si las fechas del viaje no tienen precio de transporte, la media de los días de alrededor que sí lo tienen (3.7):
 * una cuenta, con los días de los que sale. No entra en ningún total.
 */
function mediaDe(run: string): MediaDeAlrededor | null {
  const { transporte, busqueda } = leer<DeLaBusqueda>(run, "busqueda.json");
  const e = busqueda.estancia;
  if (transporte == null || transporteDe(run) !== null) return null;
  return mediaDeAlrededor(transporte, e.moneda, e.entrada, e.salida, MEDIA_DE_ALREDEDOR.minimoDeDias);
}

/** Lo que se le da al del día a día: lo entendido, la ruta del run (`ruta.json`), los días y los sitios. */
export function piezasDeLosSitios(run: string, viaje: Entendido): Pieza[] {
  const { entrega, zonas } = leer<DeLaRuta>(run, "ruta.json");
  const route = {
    shape: entrega.shape,
    bases: entrega.bases.map((b) => ({ id: b.id, name: b.name, nights: b.nights })),
    zones: zonas,
  };
  return [
    { ruta: "trip.json", contenido: json(viaje) },
    { ruta: "route.json", contenido: json(route) },
    { ruta: "days.json", contenido: json(diasDe(viaje.dates.check_in, viaje.dates.check_out)) },
    // Los de siempre y, si un mensaje tuyo pidió algo que no estaba, también eso (8.6).
    { ruta: "sights.json", contenido: json(sitiosQueSeDan(run, viaje)) },
    { ruta: "warnings.json", contenido: "[]" },
    // Con un mensaje tuyo, lo que dijiste y tus días como estaban: el del día a día elige otra vez con ello.
    ...((m) => (m === null ? [] : [{ ruta: "message.json", contenido: json(m) }]))(mensajeParaElegir(run)),
  ];
}

/** Lo que mira la puerta 9 de lo que elige el del día a día en un viaje de una base. */
function materialDeLaPuerta9(run: string, viaje: Entendido): Parameters<typeof puertaSitios>[1] {
  const dados = sitiosQueSeDan(run, viaje);
  return {
    sitios: dados.map((s) => s.id),
    noches: diasDe(viaje.dates.check_in, viaje.dates.check_out).nights,
    dicho: Object.fromEntries(dados.map((s) => [s.id, `${s.name} ${s.about}`])),
    mensaje: materialDelMensaje(run),
  };
}

/**
 * Lo que entregó el que mira de cada finalista: su primera pasada que pasó las dos puertas, o nada. Se lee lo que se
 * recogió en su momento, con su veredicto: un run que se retoma no vuelve a juzgar lo que ya juzgó, ni con una puerta
 * que haya cambiado después ni con un puesto que alguien haya tocado.
 */
function miradosDe(run: string): Record<string, EntregaDeMirar | null> {
  const mirados: Record<string, EntregaDeMirar | null> = {};
  if (!hay(run, "como_es.json")) return mirados;
  for (const a of leer<Recogido>(run, "como_es.json").alojamientos) {
    const buena = a.pasadas.find((p) => p.entrega !== null && p.metodo.verde && p.comoEs.verde);
    mirados[a.alojamiento] = (buena?.entrega as EntregaDeMirar | undefined) ?? null;
  }
  return mirados;
}

/** Lo que guarda `dias.json`; `tuyas`, las paradas que añadiste tú y no eligió el del día a día (16.6). */
type DeLosDias = { entrega: EntregaDeSitios; paradas: Parada[]; tuyas?: string[] };

/** Las paradas que cuentan en la nota de cada alojamiento: las que eligió el del día a día, no las tuyas (16.6). */
const paradasDeLaNota = (d: DeLosDias): Parada[] => d.paradas.filter((p) => !(d.tuyas ?? []).includes(p.id));

/**
 * La tabla de caminos del viaje: cuando ya se saben los sitios elegidos y dónde se puede dormir, se le pide a la fuente
 * de rutas lo que hay entre ellos. Sin fuente, o si no contesta, la investigación sigue con la cuenta de la casa.
 */
async function pedirLaTablaDeCaminos(
  run: string,
  viaje: Entendido,
  entrega: EntregaDeSitios,
  f: Fuentes,
  deLasBases: Punto[] = [],
): Promise<string[]> {
  const { sitios } = leer<DeLosSitios>(run, "sitios.json");
  const { busqueda } = leer<{ busqueda: Busqueda }>(run, "busqueda.json");
  const elegidos = new Set(entrega.go.map((x) => x.id));
  const paradas = sitios.filter((s) => elegidos.has(s.id)).map((s) => s.punto);
  // Donde se puede dormir: cada finalista y el centro del destino, desde donde se reparten los días de partida.
  const bases = [
    ...busqueda.finalistas.map((x) => ({ lat: x.alojamiento.lat, lon: x.alojamiento.lon })),
    viaje.destination.centre,
    // Con varias bases, también el punto de cada base: desde ahí se reparten sus días (15.5).
    ...deLasBases,
  ];
  let hecho: DeLosCaminos;
  if (f.rutas === undefined) hecho = sinFuenteDeRutas("no hay fuente de rutas");
  else {
    try {
      hecho = await pedirCaminos(bases, paradas, f.rutas);
    } catch {
      hecho = sinFuenteDeRutas("no contesta");
    }
  }
  guardar(run, "caminos.json", hecho);
  return hecho.avisos;
}

/** La tabla de caminos del run, si se pidió y trae algo; un run de antes no la tiene. */
export function caminosDelRun(run: string): TablaDeCaminos | null {
  if (!hay(run, "caminos.json")) return null;
  const { tabla } = leer<DeLosCaminos>(run, "caminos.json");
  return tabla.caminos.length > 0 ? tabla : null;
}

/** Las fotos de los sitios que van a los días: los elegidos y los tuyos. Sin la fuente, sin fotos, y se dice. */
export async function fotosDeLosDias(
  run: string,
  entrega: EntregaDeSitios,
  f: Pick<Fuentes, "fotos">,
): Promise<{ fotos: Map<string, Foto>; avisos: string[] }> {
  const { sitios } = leer<DeLosSitios>(run, "sitios.json");
  const elegidos = new Set(entrega.go.map((x) => x.id));
  const tuyos = tusSitiosDelRun(run).filter((s) => !elegidos.has(s.id));
  const archivos = [...sitios.filter((s) => elegidos.has(s.id)), ...tuyos].flatMap((s) =>
    s.archivo !== null ? [s.archivo] : [],
  );
  let fotos = new Map<string, Foto>();
  const avisos: string[] = [];
  try {
    fotos = await f.fotos(archivos);
  } catch (error) {
    avisos.push(`sin fotos de los sitios: ${error instanceof Error ? error.message : String(error)}`);
  }
  return { fotos, avisos };
}

async function repartirLosDias(run: string, viaje: Entendido, entrega: EntregaDeSitios, f: Fuentes): Promise<Rojo[]> {
  const { fotos, avisos } = await fotosDeLosDias(run, entrega, f);
  return repartirLosDiasConFotos(run, viaje, entrega, fotos, avisos);
}

/**
 * Los días, con las fotos ya traídas: las paradas elegidas y las tuyas, repartidas por el ritmo desde el centro del
 * destino, sin poner un sitio el día que se sabe que cierra, y su puerta 9. Guarda `dias.json`. También en 17.4.
 */
export function repartirLosDiasConFotos(
  run: string,
  viaje: Entendido,
  entrega: EntregaDeSitios,
  fotos: Map<string, Foto>,
  avisos: string[],
): Rojo[] {
  const { sitios } = leer<DeLosSitios>(run, "sitios.json");
  const elegidos = new Set(entrega.go.map((x) => x.id));
  // Tus sitios (16.6): los que añadiste y no eligió el del día a día entran también, como paradas tuyas.
  const tuyos = tusSitiosDelRun(run).filter((s) => !elegidos.has(s.id));
  const paradas = [
    ...paradasDe(entrega, sitios, fotos),
    ...tuyos.map((s) => paradaTuya(s, viaje.language, s.archivo === null ? null : (fotos.get(s.archivo) ?? null))),
  ];
  const fechas = fechasDe(viaje.dates.check_in, viaje.dates.check_out);
  const caminos = caminosDelRun(run);
  // Lo que se sabe que cierra cada sitio, de sus entradas (14.4): el ritmo no lo pone ese día, y la puerta 9 lo mira.
  const cierra = cierraEnElRun(run, fechas);
  const reparto = repartir(paradas, fechas, viaje.pace, viaje.destination.centre, {}, caminos, cierra);
  const dados = [...sitiosQueSeDan(run, viaje).map((s) => s.id), ...tuyos.map((s) => s.id)];
  const puerta = puertaDias({
    paradas,
    dias: reparto.dias,
    fuera: reparto.fuera,
    porQue: reparto.porQue,
    sitios: dados,
    caminos,
    cierra,
  });
  guardar(run, "dias.json", { entrega, paradas, tuyas: tuyos.map((s) => s.id), reparto, puerta, avisos });
  return puerta.rojos;
}

type DelCruce = Guardado<EntregaDeCruce>;

/** Lo que el que cruza sabe de cada alojamiento de la tabla: sus niveles, lo mejor, lo peor y sus avisos. */
function alojamientosParaCruzar(b: Busqueda, mirados: Record<string, EntregaDeMirar | null>): unknown[] {
  return b.finalistas.map((f) => {
    const m = mirados[f.alojamiento.id] ?? null;
    return {
      id: f.alojamiento.id,
      label: f.alojamiento.nombre,
      looked_at: m !== null,
      levels: Object.fromEntries(Object.entries(m?.fields ?? {}).map(([campo, n]) => [campo, n.level])),
      good: m?.summary_good ?? "unknown",
      bad: m?.summary_bad ?? "unknown",
      warnings: (m?.warnings ?? []).map((a) => a.what),
      conflicts: (m?.conflicts ?? []).map((c) => c.what),
    };
  });
}

async function montarLaTabla(run: string, viaje: Entendido, f: Fuentes, ronda: number): Promise<Tabla> {
  const { busqueda } = leer<{ busqueda: Busqueda }>(run, "busqueda.json");
  const { zonas } = leer<DeLaRuta>(run, "ruta.json");
  const paradas = paradasDeLaNota(leer<DeLosDias>(run, "dias.json"));
  const transporte = transporteDe(run);
  const e = estanciaDe(viaje);
  const parrilla = leer<DeLaBusqueda>(run, "busqueda.json").transporte ?? null;
  const vuelos =
    transporte === null || f.transporte === undefined
      ? undefined
      : vuelosMovidos(viaje, f.transporte, transporte, parrilla);
  const ids = busqueda.finalistas.map((x) => x.alojamiento.id);
  if (!hay(run, "movidos.json")) {
    const cambios = cambiosDePartida(DIAS_QUE_SE_MUEVEN, NOCHES_QUE_SE_MUEVEN);
    guardar(run, "movidos.json", await pedirPalancas(f.alojamiento, e, ids, cambios, { vuelos, desde: f.desde }));
  }
  // Lo que pidió el que cruza en la ronda anterior, contestado.
  const pedidos: PrecioMovido[] = [];
  if (ronda > 1) {
    const anterior = leer<DelCruce>(run, `cruce-${ronda - 1}.json`).entrega;
    const tablaAnterior = leer<Tabla>(run, `tabla-${ronda - 1}.json`);
    for (const p of anterior.requests) {
      const fila = tablaAnterior.rows.find((r) => r.id === p.row);
      if (fila === undefined) continue;
      const cambio: Cambio =
        p.lever === "nights"
          ? { palanca: "nights", entrada: 0, salida: p.nights ?? 0 }
          : { palanca: "shift_dates", entrada: p.days ?? 0, salida: p.days ?? 0 };
      pedidos.push(...(await pedirPalancas(f.alojamiento, e, [fila.lodging], [cambio], { vuelos, desde: f.desde })));
    }
  }
  const notas = PALANCAS.filter((p) => !p.laPideElCodigo).map((p) => `${p.id}: not priced, it waits for ${p.espera}`);
  if (transporte === null) notas.push("transport: no price for these dates, so every total is lodging only");
  const alLado = transporte === null ? alLadoDe(run) : null;
  if (alLado !== null)
    notas.push(
      `transport: on days next to these there is a saved price, ` +
        `${paraElGrupo(alLado, 1)} ${alLado.moneda} per traveller, ` +
        `leaving ${alLado.sale.slice(0, 10)} and back ${(alLado.vuelve ?? "").slice(0, 10)}; it is in no total`,
    );
  // La media de los días de alrededor (3.7): una cuenta, no un precio. Se dice, y no entra en ningún total.
  const media = transporte === null ? mediaDe(run) : null;
  if (media !== null)
    notas.push(
      `transport: an estimate, not a price: the average of the cheapest saved price of ${media.dias.length} days ` +
        `around these dates is ${media.porViajero} ${media.moneda} per traveller; it cannot be booked, the ` +
        "traveller is asked to check it, and it is in no total",
    );
  const tabla = montarTabla({
    viaje,
    busqueda,
    zonas,
    mirados: miradosDe(run),
    paradas: paradas.map((p) => p.punto),
    caminos: caminosDelRun(run),
    transporte,
    movidos: leer<PrecioMovido[]>(run, "movidos.json"),
    pedidos,
    ronda,
    notas,
  });
  guardar(run, `tabla-${ronda}.json`, tabla);
  return tabla;
}

function piezasDelCruce(run: string, viaje: Entendido, ronda: number, presupuesto?: Presupuesto): Pieza[] {
  const { busqueda } = leer<{ busqueda: Busqueda }>(run, "busqueda.json");
  const { zonas } = leer<DeLaRuta>(run, "ruta.json");
  const palancas = palancasDelViaje(esDeVariasBases(run)).map((p) => ({
    id: p.id,
    what: p.what,
    priced_by_house: p.laPideElCodigo,
    waits_for: p.espera ?? "nothing",
  }));
  const piezas: Pieza[] = [
    { ruta: "trip.json", contenido: json(viaje) },
    { ruta: "table.json", contenido: json(leer<Tabla>(run, `tabla-${ronda}.json`)) },
    { ruta: "levers.json", contenido: json(palancas) },
    { ruta: "lodgings.json", contenido: json(alojamientosParaCruzar(busqueda, miradosDe(run))) },
    { ruta: "route.json", contenido: json(zonas) },
    { ruta: "days.json", contenido: json(diasDe(viaje.dates.check_in, viaje.dates.check_out)) },
  ];
  // El presupuesto entero de cada fila, de código (14.7), si sus capas ya acabaron: sus cifras son las únicas que
  // puede decir de él. Sin él, no dice ninguna.
  if (presupuesto !== undefined)
    piezas.push({ ruta: "budget.json", contenido: json(presupuestoParaElAsiento(presupuesto, "row")) });
  if (ronda > 1)
    piezas.push({ ruta: "previous.json", contenido: json(leer<DelCruce>(run, `cruce-${ronda - 1}.json`).entrega) });
  return piezas;
}

/** La última ronda del cruce que se cerró: su tabla y lo que entregó el asiento. */
function cruceCerrado(run: string): { tabla: Tabla; cruce: EntregaDeCruce } {
  for (let ronda = RONDAS; ronda >= 1; ronda--)
    if (hay(run, `cruce-${ronda}.json`))
      return {
        tabla: leer<Tabla>(run, `tabla-${ronda}.json`),
        cruce: leer<DelCruce>(run, `cruce-${ronda}.json`).entrega,
      };
  throw new Error("el cruce no se ha cerrado");
}

function loQueSeExplica(run: string, viaje: Entendido): ReturnType<typeof paraExplicar> {
  const { tabla, cruce } = cruceCerrado(run);
  const { zonas } = leer<DeLaRuta>(run, "ruta.json");
  const fechas = { entrada: viaje.dates.check_in, salida: viaje.dates.check_out };
  const dado = paraExplicar(tabla, cruce, miradosDe(run), zonas, fechas);
  // Lo del calendario que pasó sus comprobaciones, para contárselo al viajero. Si falta, se explica como siempre.
  const deLasFechas = fechasParaExplicar(calendarioDelRun(run), fechas);
  return deLasFechas === null ? dado : { ...dado, dates: deLasFechas };
}

/** Lo del run con lo que se monta el viaje, con la tabla que se le da: todo menos el cruce y lo que se explica. */
function paraLaCuenta(run: string, viaje: Entendido, tabla: Tabla): ParaLaCuenta {
  return {
    id: `viaje-${viaje.destination.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${viaje.dates.check_in}`,
    viaje,
    busqueda: leer<{ busqueda: Busqueda }>(run, "busqueda.json").busqueda,
    zonas: leer<DeLaRuta>(run, "ruta.json").zonas,
    mirados: miradosDe(run),
    paradas: leer<DeLosDias>(run, "dias.json").paradas,
    tuyas: leer<DeLosDias>(run, "dias.json").tuyas ?? [],
    tabla,
    transporte: transporteDe(run),
    alLado: alLadoDe(run),
    media: mediaDe(run),
    caminos: caminosDelRun(run),
    cierra: cierraEnElRun(run, fechasDe(viaje.dates.check_in, viaje.dates.check_out)),
    calendario: ((c) => (c === null ? null : { avisos: c.avisos, ventanas: c.ventanas, falta: c.falta }))(
      calendarioDelRun(run),
    ),
    papeles: paraElViajero(run),
    ...((pb) => (pb === undefined ? {} : { porBases: pb }))(deVariasBasesDelRun(run, viaje)),
  };
}

/**
 * Lo conservado de la investigación de antes que dijo algo del presupuesto y hay que volver a juzgar con la cuenta de
 * ahora (14.7): el que cruza, si tuvo el presupuesto delante (sin él no pudo decir ninguna cifra suya), y el que
 * explica, que siempre lo tiene.
 */
function loDichoPorJuzgar(run: string): IdDePaso[] {
  const r = rehechoDe(run);
  if (r === null) return [];
  return DICEN_EL_PRESUPUESTO.filter((id) => {
    if (!r.conserva.includes(id)) return false;
    if (id !== "cross") return hay(run, "explica.json");
    return puestosDe(run).some((p) => p.asiento === "trip-crosser" && existsSync(join(p.carpeta, "in", "budget.json")));
  });
}

/**
 * Vuelve a pasar por su puerta lo conservado que dijo algo del presupuesto, con la cuenta de ahora. Lo que no pasa se
 * tira para que se rehaga: si es el que cruza, también el que explica, que lee lo suyo, y la tabla de su segunda
 * ronda, que salió de lo que pidió.
 */
function juzgarLoDicho(run: string, viaje: Entendido, porJuzgar: IdDePaso[]): void {
  if (porJuzgar.includes("cross"))
    for (let ronda = 1; ronda <= RONDAS; ronda++) {
      if (!hay(run, `cruce-${ronda}.json`) || !hay(run, `tabla-${ronda}.json`)) continue;
      const tabla = leer<Tabla>(run, `tabla-${ronda}.json`);
      const presupuesto = presupuestoParaElCruce(run, paraLaCuenta(run, viaje, tabla));
      const entrega = leer<DelCruce>(run, `cruce-${ronda}.json`).entrega;
      if (puertaCruce(entrega, { tabla, viaje, presupuesto }).verde) continue;
      tirarLoConservado(run, "cross");
      if (hay(run, "tabla-2.json")) rmSync(join(run, "tabla-2.json"), { force: true });
      tirarLoConservado(run, "explain");
      return;
    }
  if (!porJuzgar.includes("explain") || !hay(run, "explica.json")) return;
  const dado = loQueSeExplica(run, viaje);
  const presupuesto = presupuestoDelRun(run, viaje);
  const entrega = leer<Guardado<EntregaDeExplicar>>(run, "explica.json").entrega;
  if (!puertaExplica(entrega, { viaje, dado, avisos: avisosDeSiempre(viaje.language), presupuesto }).verde)
    tirarLoConservado(run, "explain");
}

/** El presupuesto entero para el que explica y su puerta: el de las maneras que cerró el que cruza (14.7). */
function presupuestoDelRun(run: string, viaje: Entendido): Presupuesto {
  const { tabla, cruce } = cruceCerrado(run);
  return presupuestoParaExplicar(run, paraLaCuenta(run, viaje, tabla), cruce);
}

function montarElViaje(run: string, viaje: Entendido, explica: EntregaDeExplicar): Rojo[] {
  const { busqueda } = leer<{ busqueda: Busqueda }>(run, "busqueda.json");
  const { tabla, cruce } = cruceCerrado(run);
  const montado = montarViajeHecho({ ...paraLaCuenta(run, viaje, tabla), cruce, explica });
  // Las capas del destino que haya en el run, y el presupuesto entero, que es código (14.5).
  const hecho = conLasCapas(run, montado);
  const sucesos = sucesosDe(busqueda, hecho);
  // Los días que se entregan salen del alojamiento donde se duerme, no del centro del destino: pasan la puerta 9
  // otra vez, porque los que la pasaron al repartir no son estos. Tus sitios (16.6) también son de los datos.
  const dados = [...sitiosQueSeDan(run, viaje).map((s) => s.id), ...tusSitiosDelRun(run).map((s) => s.id)];
  // Con varias bases, los días son los que la casa repartió base a base, y la puerta 9 los mira con sus bases.
  const deLasBases = hay(run, "dias.json") ? leer<{ porBase?: DiasDeLasBases }>(run, "dias.json").porBase : undefined;
  const deLosDias = puertaDias({
    paradas: hecho.paradas,
    dias: hecho.dias,
    fuera: hecho.fuera,
    porQue: hecho.porQueFuera,
    sitios: hecho.porBases === undefined ? dados : [...sitiosQueSeDanPorBase(run, viaje).map((s) => s.id), ...dados],
    caminos: hecho.caminos,
    cierra: cierraEnElViaje(hecho),
    ...(hecho.porBases === undefined || deLasBases === undefined
      ? {}
      : {
          bases: {
            delDia: deLasBases.delDia,
            deQueBase: deLasBases.deQueBase,
            enteroDelTraslado: Object.fromEntries(Object.entries(deLasBases.topes).map(([d, t]) => [d, t.entero])),
          },
        }),
  }).rojos;
  // La nota y el descarte de cada alojamiento son los de la tabla con la que cerró el que cruza: si no casan, lo
  // que se enseña no es lo que se decidió.
  const deLaTabla: Rojo[] = [];
  for (const fila of alojamientosDeLaTabla(tabla)) {
    const a = hecho.alojamientos.find((x) => x.id === fila.lodging);
    if (a === undefined) continue;
    const nota = typeof fila.score === "number" ? fila.score : null;
    if ((a.puntos ?? null) !== nota || (a.descartado != null) !== (fila.discarded !== ""))
      deLaTabla.push({ donde: `alojamientos.${a.id}`, que: "su nota o su descarte no son los de la tabla del cruce" });
  }
  const pegas = [...comprobarViaje(hecho), ...comprobarSucesos(sucesos), ...deLosDias, ...deLaTabla];
  if (pegas.length > 0) return pegas;
  guardar(run, "viaje.json", hecho);
  guardar(run, "sucesos.json", sucesos);
  return [];
}

/** Deja un run parado, en un paso y con su porqué, y lo cuenta. Sigue parado hasta que se quite `parado.json`. */
export function pararRun(run: string, en: string, paso: string, rojos: Rojo[]): Parado {
  guardar(run, PARADO, { en, paso, rojos });
  return { en, paso, rojos };
}

/** El día de hoy, en la casa: el primer día en que se puede viajar, si las fuentes no dicen otro. */
const hoyEnLaCasa = (): string => new Date().toISOString().slice(0, 10);

/**
 * El del calendario, por detrás: se le monta su puesto desde el principio, con lo entendido de base, y se recoge en
 * cuanto entrega. Devuelve el puesto que espera, si espera; si ya está, o falta, nada. Si falló, o lo que entregó no
 * pasó su puerta tras sus vueltas, se guarda que falta: el viaje se hace igual, y lo dice.
 */
function delCalendario(run: string, base: Entendido, f: Fuentes): string | null {
  if (hay(run, CALENDARIO)) return null;
  const viaje = sinPalabras(base);
  const desde = f.desde ?? hoyEnLaCasa();
  const puesto = puestoDe(run, "calendario");
  if (puesto !== null && !entregado(puesto) && acaboSinEntregar(run, puesto.id)) {
    guardar(run, CALENDARIO, sinCalendario("failed", new Date()));
    return null;
  }
  const r = recoger<EntregaDelCalendario>(
    run,
    "calendario",
    "calendar",
    piezasDelCalendario(viaje, hoyEnLaCasa()),
    (e) => puertaCalendario(e, { viaje, desde }).rojos,
  );
  if ("espera" in r) return r.espera;
  if ("parado" in r) guardar(run, CALENDARIO, sinCalendario("rejected", new Date()));
  else
    guardar(run, CALENDARIO, {
      ...paraEnsenar(r.entrega, viaje),
      entrega: r.entrega,
      cuando: new Date().toISOString(),
    } satisfies DelCalendarioGuardado);
  return null;
}

/**
 * El de los papeles, por detrás desde el principio, como el del calendario: se recoge en cuanto entrega y pasa la
 * puerta 2. Devuelve el puesto que espera, si espera. Si falló, o no pasó la puerta tras sus vueltas, se guarda que
 * falta: sin saber, no se puede decir que nada bloquee, y decide el viajero.
 */
function deLosPapeles(run: string, base: Entendido): string | null {
  if (hay(run, PAPELES)) {
    recontarLosViajeros(run, base);
    return null;
  }
  const viaje = sinPalabras(base);
  const hoy = hoyEnLaCasa();
  // Sin nada que preguntar (todos viajan por el país de su pasaporte), la tabla queda vacía y no se lanza a nadie.
  // Los países de más que trae el transporte elegido (8.3), mientras dure su vuelo.
  const deMas = pedidoDelTransporte(loPedidoDe(run, "transport"))?.countries ?? [];
  if (celdasDe(viaje, deMas).length === 0) {
    guardar(run, PAPELES, {
      ...paraEnsenarPapeles({ seat: "papers", cells: [], unknowns: [] }, viaje, hoy, deMas),
      entrega: null,
      cuando: new Date().toISOString(),
    } satisfies DeLosPapelesGuardado);
    return null;
  }
  const puesto = puestoDe(run, "papeles");
  if (puesto !== null && !entregado(puesto) && acaboSinEntregar(run, puesto.id)) {
    guardar(run, PAPELES, sinPapeles(viaje, "failed", new Date()));
    return null;
  }
  const r = recoger<EntregaDeLosPapeles>(
    run,
    "papeles",
    "papers",
    piezasDeLosPapeles(viaje, hoy, deMas),
    (e) => puertaPapeles(e, { viaje, paises: deMas }).rojos,
  );
  if ("espera" in r) return r.espera;
  if ("parado" in r) guardar(run, PAPELES, sinPapeles(viaje, "rejected", new Date()));
  else
    guardar(run, PAPELES, {
      ...paraEnsenarPapeles(r.entrega, viaje, hoy, deMas),
      entrega: r.entrega,
      cuando: new Date().toISOString(),
    } satisfies DeLosPapelesGuardado);
  return null;
}

/**
 * En un run que rehace otro y se queda con la tabla de los papeles (8.5): sus filas son las mismas (si no, se habría
 * rehecho), pero cuántos viajan en cada una puede haber cambiado, con un viajero más o uno menos. Se vuelve a contar
 * con lo entendido de ahora; lo que entregó el asiento no se toca.
 */
function recontarLosViajeros(run: string, base: Entendido): void {
  if (!(rehechoDe(run)?.conserva.includes("papers") ?? false)) return;
  const p = leer<DeLosPapelesGuardado>(run, PAPELES);
  const viajeros = filasDe(sinPalabras(base)).map((f) => ({
    pasaporte: f.passport,
    edad: f.age === "adult" ? null : f.age,
    cuantos: f.count,
  }));
  if (JSON.stringify(viajeros) !== JSON.stringify(p.viajeros)) guardar(run, PAPELES, { ...p, viajeros });
}

/**
 * Una capa del destino (bloque 14), como al del calendario: si su asiento no tiene contrato, queda en falta y no se
 * lanza; si no, se le monta un puesto por tanda y se recoge en cuanto entregan. Devuelve los puestos que esperan. Una
 * tanda que falla, que tarda más que su tope o que no pasa su puerta tras sus vueltas se queda sin lo suyo; si son
 * todas, la capa falta entera, con su porqué. El viaje se hace igual.
 */
export function deUnaCapa<E, F extends { falta: FaltaDeUnaCapa | null }>(
  run: string,
  c: CapaDeIA<E, F>,
  m: Material,
  f: Pick<Fuentes, "contratos">,
): string[] {
  const contratos = f.contratos ?? CONTRATOS;
  const conContrato = hayContrato(c.asiento, contratos);
  // Lo que se guardó sin contrato se vuelve a mirar si ya lo tiene.
  if (hay(run, c.archivo) && !(conContrato && capaDelRun<F>(run, c.archivo)?.falta === "no_contract")) return [];
  if (!conContrato) {
    guardar(run, c.archivo, guardada<E, F>(c.sinElla("no_contract"), []));
    return [];
  }
  const tandas = c.tandas(m);
  const esperan: string[] = [];
  const entregas: (E | null)[] = [];
  const faltas: FaltaDeUnaCapa[] = [];
  tandas.forEach((piezas, i) => {
    const base = tandas.length === 1 ? c.base : `${c.base}-${i + 1}`;
    const puesto = puestoDe(run, base);
    if (puesto !== null && !entregado(puesto) && acaboSinEntregar(run, puesto.id)) {
      const cortado = trabajosDe(run).find((t) => t.puesto === puesto.id)?.estado === "stopped";
      faltas.push(cortado ? "late" : "failed");
      entregas.push(null);
      return;
    }
    const r = recoger<E>(run, base, c.asiento, piezas, (e) => c.puerta(e, m, i), contratos);
    if ("espera" in r) esperan.push(r.espera);
    else if ("parado" in r) {
      faltas.push("rejected");
      entregas.push(null);
    } else entregas.push(r.entrega);
  });
  if (esperan.length > 0) return esperan;
  const ninguna = tandas.length > 0 && entregas.every((e) => e === null);
  guardar(run, c.archivo, guardada<E, F>(ninguna ? c.sinElla(faltas[0]) : c.ensenar(entregas, m), entregas));
  return [];
}

/** Lo que la casa da a las capas: lo entendido sin palabras, hoy, la ruta y, al de las entradas, sus sitios. */
function materialDeLasCapas(
  run: string,
  viaje: Entendido,
  elegidos: Sitio[] = [],
  abiertos: Material["abiertos"] = [],
) {
  const { entrega, zonas } = leer<DeLaRuta>(run, "ruta.json");
  const ruta = {
    shape: entrega.shape,
    bases: entrega.bases.map((b) => ({ id: b.id, name: b.name, nights: b.nights })),
  };
  return { viaje: sinPalabras(viaje), hoy: hoyEnLaCasa(), ruta, zonas, elegidos, abiertos } satisfies Material;
}

/** El de moverse y el que conoce el destino, por detrás desde que hay ruta (14.2 y 14.3). Devuelve los que esperan. */
function capasDeDetras(run: string, viaje: Entendido, f: Fuentes): string[] {
  const m = materialDeLasCapas(run, viaje);
  return [...deUnaCapa(run, capaDeMoverse, m, f), ...deUnaCapa(run, capaDelDestino, m, f)];
}

/** El de las entradas, en cuanto se saben los sitios elegidos (14.4), con lo que dicen de ellos los datos abiertos. */
async function lasEntradas(run: string, viaje: Entendido, elegida: EntregaDeSitios, f: Fuentes): Promise<string[]> {
  if (hay(run, ENTRADAS) && capaDelRun<{ falta: unknown }>(run, ENTRADAS)?.falta !== "no_contract") return [];
  const abiertos = await traerLosAbiertos(run, losElegidos(run, elegida), f.abiertos);
  return lasEntradasConLosAbiertos(run, viaje, elegida, abiertos, f);
}

/** Los sitios elegidos, de los de `sitios.json`, en el orden en que los eligió. */
export function losElegidos(run: string, elegida: EntregaDeSitios): Sitio[] {
  const { sitios } = leer<DeLosSitios>(run, "sitios.json");
  return elegida.go.flatMap((x) => sitios.find((s) => s.id === x.id) ?? []);
}

/**
 * El de las entradas con lo que dicen los datos abiertos ya traído: lo monta por tandas, lo recoge y guarda
 * `entradas.json`. Devuelve los puestos que esperan. También en 17.4.
 */
export function lasEntradasConLosAbiertos(
  run: string,
  viaje: Entendido,
  elegida: EntregaDeSitios,
  abiertos: Material["abiertos"],
  f: Pick<Fuentes, "contratos">,
): string[] {
  if (hay(run, ENTRADAS) && capaDelRun<{ falta: unknown }>(run, ENTRADAS)?.falta !== "no_contract") return [];
  const { sitios } = leer<DeLosSitios>(run, "sitios.json");
  // Si pasan del tope, se miran primero los imprescindibles y los que tienen puerta (14.4).
  const elegidos = ordenParaMirar(elegida.go, sitios, abiertos);
  // En un run que rehace otro con los mismos sitios por mirar (ni otras fechas ni otro destino), las de antes siguen
  // valiendo: solo se miran los que pides con tu botón, y lo nuevo va con los datos abiertos (14.7).
  const r = rehechoDe(run);
  const deAntes =
    r === null || (entradasQueSeMiran(r.cambio) && !r.cambio.includes("tickets"))
      ? null
      : entradasDeAntes(join(run, "..", String(r.de)), viaje);
  // Las que trae una consulta suelta de las actividades que pedía lo mismo (17.4): de cada sitio que se elige otra vez,
  // la suya, mirada para estas mismas fechas y este mismo grupo; solo se miran los que no miró.
  const deUnaConsulta = deAntes === null ? entradasDeUnaConsulta(run) : null;
  if (deUnaConsulta !== null) {
    const yaMirados = new Set(deUnaConsulta.map((e) => e.parada));
    const nuevos = elegidos.filter((s) => !yaMirados.has(s.id)).map((s) => s.id);
    const { aMirar, fijas } = repartirLasEntradas(elegidos, deUnaConsulta, nuevos, abiertos);
    const capa = conLasDeAntes(capaDeLasEntradasDe(run), fijas);
    return deUnaCapa(run, capa, materialDeLasCapas(run, viaje, aMirar, abiertos), f);
  }
  if (deAntes === null)
    return deUnaCapa(run, capaDeLasEntradasDe(run), materialDeLasCapas(run, viaje, elegidos, abiertos), f);
  const pedidos = esUnPedidoDeEntradas(r?.pedido) ? r.pedido.sights : [];
  const { aMirar, fijas } = repartirLasEntradas(elegidos, deAntes, pedidos, abiertos);
  const capa = conLasDeAntes(capaDeLasEntradasDe(run), fijas);
  return deUnaCapa(run, capa, materialDeLasCapas(run, viaje, aMirar, abiertos), f);
}

/** Los avisos de las fechas del run, como los enseña la web: sin lo que entregó el asiento. */
function calendarioDelRun(run: string): DelCalendarioGuardado | null {
  if (!hay(run, CALENDARIO)) return null;
  return leer<DelCalendarioGuardado>(run, CALENDARIO);
}

/**
 * El primer paso: si el viajero escribió algo, el que escucha lo separa y, cuando pasa la puerta 1, se espera al
 * viajero. Con su confirmación, lo entendido de verdad queda en `escuchado.json`, y también en la carpeta de su viaje:
 * una investigación que se vuelva a lanzar no le pregunta otra vez. Si no escribió nada, no se lanza nada.
 */
function escucharAlViajero(run: string, base: Entendido): { estado: Estado } | { hecho: true } {
  const sinNada = (estado: Partial<Estado>): { estado: Estado } => ({
    estado: { esperan: [], hecho: false, parado: null, avisos: [], ...estado },
  });
  if (!hayQueEscuchar(base)) {
    guardar(run, ESCUCHADO, { entendido: base, escuchado: false } satisfies Escuchado);
    return { hecho: true };
  }
  const ronda = rondaDe(run);
  const dicho = dichoDe(run, base);
  if (!hay(run, escuchaDe(ronda))) {
    const previa = ronda === 2 ? (leer<Escucha>(run, escuchaDe(1)).entrega as EntregaDeEscucha) : null;
    const r = recoger<EntregaDeEscucha>(
      run,
      `escucha-${ronda}`,
      "listener",
      piezasDeEscucha(base, dicho, ronda, previa),
      (e) => puertaEscucha(e, { base: sinPalabras(base), dicho, preguntas: preguntasDe(ronda) }).rojos,
    );
    if ("espera" in r) return sinNada({ esperan: [r.espera] });
    if ("parado" in r)
      return sinNada({ parado: pararRun(run, "understood", "lo que he entendido (puerta 1)", r.parado) });
    guardar(run, escuchaDe(ronda), { ronda, entrega: r.entrega } satisfies Escucha);
  }
  // Su turno: mientras no confirme, no se gasta nada más.
  if (!hay(run, CONFIRMADO)) return sinNada({ alViajero: true });
  const c = leer<Confirmado>(run, CONFIRMADO);
  const escucha = leer<Escucha>(run, escuchaDe(ronda));
  const rojos: Rojo[] =
    c.ronda === ronda
      ? []
      : [{ donde: "confirmation", que: "lo confirmado no es de la última vuelta del que escucha" }];
  const final = loConfirmado(base, escucha.entrega, dicho, c);
  rojos.push(...puertaEntendido(final).rojos);
  if (rojos.length > 0) return sinNada({ parado: pararRun(run, "understood", "tu confirmación (puerta 1)", rojos) });
  guardar(run, ESCUCHADO, { entendido: final, escuchado: true } satisfies Escuchado);
  // Lo entendido del run y el de su viaje pasan a ser lo confirmado: es lo que guarda su versión, y lo que lee una
  // investigación que se vuelva a lanzar. Lo de antes de escuchar sigue en el puesto del que escucha.
  guardarJson(join(run, "entendido.json"), final);
  const suyo = viajeDelRun(run);
  if (suyo !== null) guardarJson(join(suyo.viaje.carpeta, "entendido.json"), final);
  return { hecho: true };
}

/**
 * Da los pasos de código que se puedan dar, hasta que toque esperar a un asiento, pare una puerta o esté hecho. Al
 * volver, lo que haya pasado queda contado, pase lo que pase: también si un paso se rompe a medias.
 */
export async function sigue(run: string, f: Fuentes): Promise<Estado> {
  if (dentroDelRepositorio(run)) throw new Error("un run no puede estar dentro del repositorio");
  try {
    return await darLosPasos(run, f);
  } finally {
    if (existsSync(run)) contar(run);
  }
}

async function darLosPasos(run: string, f: Fuentes): Promise<Estado> {
  const avisos: string[] = [];
  // Un run parado sigue parado: quien lo retome lee por qué, y no pasa por encima de una puerta en rojo. Reabrirlo
  // es una decisión de quien lo lleva, que quita `parado.json` cuando ha arreglado la causa.
  if (hay(run, PARADO)) return { esperan: [], hecho: false, parado: leer<Parado>(run, PARADO), avisos };
  const base = leer<Entendido>(run, "entendido.json");
  // Lo que corre por detrás y no frena: va con cada espera, para que la casa lo lance sin esperarlo.
  const porDetras: string[] = [];
  const conLoDeDetras = (esperan: string[]): string[] => porDetras.filter((id) => !esperan.includes(id));
  const espera = (...puestos: string[]): Estado => ({
    esperan: puestos,
    hecho: false,
    parado: null,
    avisos,
    porDetras: conLoDeDetras(puestos),
  });
  const para = (en: string, paso: string, rojos: Rojo[]): Estado => {
    return { esperan: [], hecho: false, parado: pararRun(run, en, paso, rojos), avisos };
  };
  // Lo entendido se mira antes de gastar nada: un dato mal escrito no llega ni a una fuente ni a un asiento.
  const claro = puertaEntendido(base);
  if (!claro.verde) return para("understood", "lo entendido (puerta 1)", claro.rojos);

  // El del calendario, desde el principio y por detrás: no frena nada hasta que se monta el viaje.
  const calendario = delCalendario(run, base, f);
  if (calendario !== null) porDetras.push(calendario);
  // El de los papeles, también desde el principio: su puerta 2 se mira antes de lo caro, tras la búsqueda.
  const papeles = deLosPapeles(run, base);
  if (papeles !== null) porDetras.push(papeles);

  // 0. El que escucha y tu confirmación. Lo que sigue lo hace lo entendido ya confirmado, y sin tus palabras: a los
  // demás asientos les llegan tus gustos y tus límites, cada uno con su cita, y no lo que escribiste entero.
  if (!hay(run, ESCUCHADO)) {
    const escuchado = escucharAlViajero(run, base);
    if ("estado" in escuchado) {
      const e = escuchado.estado;
      return { ...e, avisos, porDetras: e.parado === null ? conLoDeDetras(e.esperan) : [] };
    }
  }
  // Con los gustos que marcó el viajero en la ficha de un alojamiento, si este run rehace por ellos (8.2).
  const viaje = conLosGustosPedidos(run, sinPalabras(leer<Escuchado>(run, ESCUCHADO).entendido));

  // 1. Los sitios, de datos abiertos. 2. La ruta y su puerta.
  if (!hay(run, "sitios.json")) await traerSitios(run, viaje, f);
  // Lo que se enseña mientras trabaja la IA: no frena el viaje, y si no sale, se sigue sin ello.
  await prepararElCarrusel(run, viaje, f);
  if (!hay(run, "ruta.json")) {
    const { sitios } = leer<DeLosSitios>(run, "sitios.json");
    const lugares = lugaresParaLaRuta(sitios);
    // Sin sitios en los datos no hay con qué anclar una zona: la ruta no podría pasar su puerta, la escriba quien
    // la escriba. Se para aquí, antes de gastar un asiento.
    if (lugares.length === 0)
      return para("sights", "los sitios que ver", [
        {
          donde: "sitios",
          que: "los datos abiertos no traen ningún sitio de este destino: no hay con qué hacer la ruta",
        },
      ]);
    const noches = diasDe(viaje.dates.check_in, viaje.dates.check_out).nights;
    // Con más de una base, sus traslados se miden antes de su puerta, que los mira con medio día (15.2).
    const medida = await medirLosTrasladosDeLaRuta(run, viaje, lugares, { rutas: f.rutas, vuelos: f.transporte });
    avisos.push(...(medida?.avisos ?? []));
    const traslados = trasladosQueVio(run);
    const r = recoger<EntregaDeRuta>(
      run,
      "ruta",
      "route-planner",
      piezasDeLaRuta(run, viaje),
      (e) => puertaRuta(e, { viaje, noches, lugares, traslados, ...(medida && { medidos: medida.medidos }) }).rojos,
    );
    if ("espera" in r) return espera(r.espera);
    if ("parado" in r) return para("route", "la ruta (puerta 3)", r.parado);
    guardar(run, "ruta.json", { entrega: r.entrega, zonas: resolverZonas(r.entrega, lugares) });
  }

  // Un viaje de varias bases (15.6) sigue por sus pasos (`varias_bases.ts`): llegar y volver, los sitios de cada
  // base, una búsqueda por base, sus mirados con tope y los días por base. Con una base, todo como siempre.
  const variasBases = esDeVariasBases(run);

  // Las capas del destino que corren por detrás desde que hay ruta: no frenan nada hasta que se monta el viaje.
  const deAlli = capasDeDetras(run, viaje, f);
  porDetras.push(...deAlli);

  // 3. La búsqueda de alojamiento en las zonas de la ruta, y su puerta. Con varias bases, una por base.
  if (variasBases) {
    const hecho = await hastaLaBusqueda(run, viaje, f);
    avisos.push(...hecho.avisos);
    if (hecho.para !== null) return para(hecho.para.en, hecho.para.paso, hecho.para.rojos);
  } else if (!hay(run, "busqueda.json")) {
    const rojos = await buscar(run, viaje, f);
    if (rojos.length > 0) return para("search", "la búsqueda (puerta 4)", rojos);
  }
  // Sin ningún alojamiento con precio no hay viaje que cruzar: se para aquí y se dice por qué, antes de gastar más.
  const encontrado = leer<{ busqueda: Busqueda }>(run, "busqueda.json").busqueda;
  if (encontrado.finalistas.length === 0)
    return para("search", "la búsqueda de alojamiento", [{ donde: "alojamiento", que: sinAlojamiento(encontrado) }]);

  // La puerta 2. Los papeles se miran a la vez que se busca, que casi no gasta (los sitios y la búsqueda son código,
  // y la ruta, un asiento), y lo caro espera a que estén: mirar cada finalista y elegir los sitios (el PM, 24-nov).
  // Si aún se miran, ahora sí se les espera. Si algo bloquea, o no se pudieron mirar, el viaje se para aquí y espera
  // la decisión del viajero, sin gastar más.
  if (papeles !== null) return espera(papeles);
  const deLosPapelesDelRun = papelesDelRun(run);
  if (deLosPapelesDelRun !== null && paranElViaje(deLosPapelesDelRun) && !deLosPapelesDelRun.sigue)
    return { esperan: [], hecho: false, parado: null, avisos, alViajero: true, porDetras: conLoDeDetras([]) };

  // 4. A la vez: mirar cada finalista y elegir los sitios. Después, los días y su puerta.
  if (!hay(run, "dias.json")) {
    const { busqueda } = leer<{ busqueda: Busqueda }>(run, "busqueda.json");
    const pendientes: string[] = [];
    if (!hay(run, "mirar.json") && variasBases) {
      // Con varias bases, solo los que caben en los dos topes de miradas, cada uno con las fechas de su base (15.4).
      const p = await prepararLosMirados(run, viaje, { fotos: f.bajarFotos });
      avisos.push(...p.avisos);
      pendientes.push(...p.puestos.filter((x) => !entregado(x)).map((x) => x.id));
    } else if (!hay(run, "mirar.json")) {
      // Si este run rehace el alojamiento (8.2), a quien ya se miró no se le vuelve a mirar, y de los nuevos solo a
      // los que caben; los demás se quedan sin mirar.
      // Si a este run pasó una consulta suelta del alojamiento (17.3), lo que ya miró tampoco se vuelve a mirar.
      const reusadas = reutilizarMiradas(run, busqueda) ?? miradasDeUnaConsulta(run, busqueda);
      const solo = reusadas === null ? {} : { solo: [...reusadas.reusadas, ...reusadas.nuevas] };
      const p = await prepararMirar(busqueda, run, { pasadas: 1, fotos: f.bajarFotos, ...solo });
      if (reusadas !== null && reusadas.sinMirar.length > 0)
        avisos.push(`${reusadas.sinMirar.length} candidatos nuevos se quedan sin mirar: no caben en este cambio`);
      avisos.push(...p.avisos);
      // Lo que ya entregó (la mirada de antes, copiada) no se vuelve a lanzar.
      pendientes.push(...p.puestos.filter((x) => !entregado(x)).map((x) => x.id));
    } else {
      const { quienes } = leer<{ quienes: { puesto: string }[] }>(run, "mirar.json");
      const deMirar = puestosDe(run).filter((p) => quienes.some((q) => q.puesto === p.id));
      // A quien ya trabajó y no entregó no se le espera más: su alojamiento se queda sin mirar, y se dice.
      pendientes.push(...deMirar.filter((p) => !entregado(p) && !acaboSinEntregar(run, p.id)).map((p) => p.id));
    }
    // Un mensaje tuyo que pide algo que no estaba: antes de elegir, el código vuelve a los datos abiertos (8.6).
    // Con varias bases, una sola llamada con los sitios de cada base y sus días (15.5).
    // Con varias bases, alrededor de cada base (15.7).
    avisos.push(...(await (variasBases ? ampliarLosSitiosPorBase : ampliarLosSitios)(run, viaje, f)));
    const r = recoger<EntregaDeSitios>(
      run,
      "sitios",
      "sights-picker",
      variasBases ? piezasDeLosSitiosPorBase(run, viaje) : piezasDeLosSitios(run, viaje),
      (e) =>
        puertaSitios(e, variasBases ? materialDeLosSitiosPorBase(run, viaje) : materialDeLaPuerta9(run, viaje)).rojos,
    );
    if ("parado" in r) return para("pick", "los sitios (puerta 9)", r.parado);
    if ("espera" in r) pendientes.push(r.espera);
    // Con los sitios elegidos, el de las entradas: repartir los días lo espera, hasta su tope (14.4).
    else pendientes.push(...(await lasEntradas(run, viaje, r.entrega, f)));
    if (pendientes.length > 0 || !("entrega" in r)) return espera(...pendientes);
    // Lo que no pasó sus puertas al mirar no para el viaje: ese alojamiento queda sin mirar, y se dice.
    const mirado = recogerMirar(run);
    for (const a of mirado.alojamientos)
      if (!a.pasadas.some((p) => p.metodo.verde && p.comoEs.verde)) avisos.push(`${a.nombre}: se queda sin mirar`);
    if (!hay(run, "caminos.json"))
      avisos.push(
        ...(await pedirLaTablaDeCaminos(run, viaje, r.entrega, f, variasBases ? puntosDeLasBases(run, viaje) : [])),
      );
    avisos.push(...losDiasSinEntradas(capaDelRun<DeLasEntradas>(run, ENTRADAS)));
    avisos.push(...avisosDeLosAbiertos(run));
    const rojos = variasBases
      ? await losDiasPorBase(run, viaje, r.entrega, f, [])
      : await repartirLosDias(run, viaje, r.entrega, f);
    if (rojos.length > 0) return para("days", "los días (puerta 9)", rojos);
  }
  // Si la mayor parte de lo elegido se queda fuera por lejos, es que ni cogiendo algo se llega desde una sola base
  // dentro de un día: ese viaje pide dormir en más de un sitio, y eso todavía no se sabe planear. Se para y se dice.
  const repartido = leer<DeLosDias & { reparto: { porQue?: Record<string, string> } }>(run, "dias.json");
  // Un run de antes de que el reparto dijera sus porqués no los lleva: entonces no hay ninguno que contar.
  // Con varias bases no vale: cada sitio ya es de la base que tiene más cerca, y lo que queda lejos de todas no se da.
  const lejos = Object.values(repartido.reparto.porQue ?? {}).filter((m) => m === "far").length;
  if (!variasBases && repartido.paradas.length > 0 && lejos / repartido.paradas.length > DEMASIADO_LEJOS)
    return para("days", "los días", [
      {
        donde: "dias",
        que:
          `${lejos} de los ${repartido.paradas.length} sitios elegidos quedan a más de lo que se puede ir y volver ` +
          "en un día desde una sola base: este viaje pide dormir en más de un sitio, y El Dorado todavía no sabe " +
          "planear uno de varias bases",
      },
    ]);

  // Lo que el que cruza y el que explica dijeron del presupuesto en la investigación de antes, si se conservó, se
  // vuelve a pasar por su puerta con la cuenta de ahora (14.7), y el que no pasa se rehace. La cuenta necesita sus
  // capas: si aún trabajan, se las espera, solo entonces y solo si hay algo conservado que juzgar.
  const porJuzgar = loDichoPorJuzgar(run);
  if (porJuzgar.length > 0) {
    const capas = capasDeDetras(run, viaje, f);
    if (capas.length > 0) return espera(...capas);
    juzgarLoDicho(run, viaje, porJuzgar);
  }

  // 5. La tabla y sus palancas, y el que cruza: dos rondas como mucho.
  for (let ronda = 1; ronda <= RONDAS; ronda++) {
    if (!hay(run, `cruce-${ronda}.json`)) {
      const tabla = hay(run, `tabla-${ronda}.json`)
        ? leer<Tabla>(run, `tabla-${ronda}.json`)
        : variasBases
          ? montarLaTablaPorBases(run, viaje, miradosDe(run), ronda)
          : await montarLaTabla(run, viaje, f, ronda);
      // Si ninguna fila puede ser una manera, no hay nada que cruzar ni que explicar: se para aquí y se dice.
      const validas = tabla.rows.filter(
        (x) => x.discarded === "" && typeof x.score === "number" && x.score >= tabla.minimum_score,
      );
      if (validas.length === 0) {
        const descartadas = tabla.rows.filter((x) => x.discarded !== "").length;
        const sinNinguno = tabla.notes.filter((n) => n.startsWith("bases: in ")).join("; ");
        if (tabla.by_bases !== undefined)
          return para("table", "la tabla", [
            {
              donde: "rows",
              que:
                "en alguna base ningún alojamiento llega a la nota mínima sin que lo descarte una criba: " +
                `no hay manera con un alojamiento por base (${sinNinguno})`,
            },
          ]);
        return para("table", "la tabla", [
          {
            donde: "rows",
            que:
              `de los ${tabla.rows.length} alojamientos mirados, ninguno vale para este viajero: ` +
              `${descartadas} descartados por una criba y ${tabla.rows.length - descartadas} por debajo de la nota ` +
              "mínima o sin nota",
          },
        ]);
      }
      // El que cruza no espera a nadie: las capas van por detrás y sin frenar el viaje, y las tres maneras se comparan
      // por dormir y llegar. Si el de moverse y el que conoce el destino ya acabaron (se recoge aquí lo que hayan
      // entregado), lleva el presupuesto entero delante (14.7); si no, va sin él, y su puerta no le deja decir ninguna
      // cifra del presupuesto entero (CR10).
      const presupuesto =
        capasDeDetras(run, viaje, f).length > 0
          ? undefined
          : presupuestoParaElCruce(run, paraLaCuenta(run, viaje, tabla));
      // Con un mensaje para un día, si con esta tabla decide lo mismo que antes y con el mismo material, el que cruza
      // no se vuelve a lanzar.
      const delCruce = piezasDelCruce(run, viaje, ronda, presupuesto);
      conservarElCruce(run, ronda, tabla, viaje, delCruce, presupuesto);
      const r = recoger<EntregaDeCruce>(
        run,
        `cruce-${ronda}`,
        "trip-crosser",
        delCruce,
        (e) => puertaCruce(e, { tabla, viaje, presupuesto }).rojos,
      );
      if ("espera" in r) return espera(r.espera);
      if ("parado" in r) return para("cross", "el cruce (puerta 6)", r.parado);
      guardar(run, `cruce-${ronda}.json`, { entrega: r.entrega, rojos: [] });
    }
    if (leer<DelCruce>(run, `cruce-${ronda}.json`).entrega.requests.length === 0) break;
  }

  // 6. El que explica y, con lo suyo, el viaje para la web. Los avisos de las fechas tienen que estar antes: los cuenta
  // el que explica, y van en el viaje. Si el del calendario aún trabaja, ahora sí se le espera.
  if (!hay(run, "viaje.json") && hay(run, "explica.json")) {
    if (calendario !== null) return espera(calendario);
    if (deAlli.length > 0) return espera(...deAlli);
    // Lo que explicó y ya pasó su puerta no se vuelve a juzgar: se lee, y con ello se monta el viaje.
    const pegas = montarElViaje(run, viaje, leer<Guardado<EntregaDeExplicar>>(run, "explica.json").entrega);
    if (pegas.length > 0) return para("trip", "el viaje para la web", pegas);
  }
  if (!hay(run, "viaje.json")) {
    // Los avisos de las fechas se le cuentan al viajero con lo que escribe el que explica: si el del calendario aún
    // trabaja, se le espera antes de lanzarlo.
    if (calendario !== null) return espera(calendario);
    if (deAlli.length > 0) return espera(...deAlli);
    const dado = loQueSeExplica(run, viaje);
    // El presupuesto entero, hecho antes de que explique (14.7): el mismo que llevará el viaje.
    const presupuesto = presupuestoDelRun(run, viaje);
    const piezas: Pieza[] = [
      { ruta: "trip.json", contenido: json(viaje) },
      { ruta: "ways.json", contenido: json(dado.ways) },
      { ruta: "levers.json", contenido: json(dado.levers) },
      { ruta: "checks.json", contenido: json(dado.checks) },
      { ruta: "budget.json", contenido: json(presupuestoParaElAsiento(presupuesto, "way")) },
    ];
    if (dado.dates !== undefined) piezas.push({ ruta: "dates.json", contenido: json(dado.dates) });
    // Con varias bases, las bases, sus traslados y los dos billetes (15.6).
    if (dado.by_bases !== undefined) piezas.push({ ruta: "bases.json", contenido: json(dado.by_bases) });
    // Y si el que cruza se quedó con lo de antes, el que explica también, si se le da lo mismo y pasa su puerta.
    conservarLaExplicacion(run, dado, viaje, piezas, presupuesto);
    const r = recoger<EntregaDeExplicar>(
      run,
      "explica",
      "trip-explainer",
      piezas,
      (e) => puertaExplica(e, { viaje, dado, avisos: avisosDeSiempre(viaje.language), presupuesto }).rojos,
    );
    if ("espera" in r) return espera(r.espera);
    if ("parado" in r) return para("explain", "la explicación (puerta 7)", r.parado);
    guardar(run, "explica.json", { entrega: r.entrega, rojos: [] });
    const pegas = montarElViaje(run, viaje, r.entrega);
    if (pegas.length > 0) return para("trip", "el viaje para la web", pegas);
  }
  // Si el run es de un viaje de la mesa, lo que dejó se guarda como una versión más, una sola vez.
  const suyo = viajeDelRun(run);
  if (suyo !== null) guardarVersion(suyo.viaje, suyo.n, suyo.n === 1 ? "first" : "change");
  return { esperan: [], hecho: true, parado: null, avisos };
}

/** A nombre de quién quedan los viajes que se abren desde la terminal, mientras no los abra una cuenta. */
export const DE_MANO = "by-hand";

/**
 * Abre en la mesa un viaje con lo que he entendido de él, ya confirmado por quien lo lanza, y su primera
 * investigación. Devuelve la carpeta de ese run.
 */
export function empezar(entendido: string, cuando: Date = new Date(), dueno: string = DE_MANO): string {
  // Lo entendido se mira antes de abrir nada, y con la fecha de hoy: un viaje que ya pasó no se abre.
  const claro = puertaEntendido(JSON.parse(readFileSync(resolve(entendido), "utf8")), {
    hoy: cuando.toISOString().slice(0, 10),
  });
  if (!claro.verde)
    throw new Error(`lo entendido no está claro: ${claro.rojos.map((r) => `${r.donde}: ${r.que}`).join("; ")}`);
  const viaje = abrirViaje({ dueno, entendido: JSON.parse(readFileSync(resolve(entendido), "utf8")), cuando });
  pasar(viaje, "confirmed", cuando);
  return nuevoRun(viaje, cuando);
}

async function principal(): Promise<number> {
  const [orden, donde] = process.argv.slice(2);
  if (orden === "empezar" && donde !== undefined) {
    console.log(empezar(donde));
    return 0;
  }
  if (orden === "sigue" && donde !== undefined) {
    const { fuentesDeVerdad } = await import("./fuentes_de_verdad.ts");
    const run = resolve(donde);
    const estado = await sigue(run, fuentesDeVerdad());
    for (const aviso of estado.avisos) console.log(`Aviso: ${aviso}`);
    if (estado.parado !== null) {
      console.log(`Parado en ${estado.parado.paso}:`);
      for (const r of estado.parado.rojos) console.log(`  ${r.donde}: ${r.que}`);
      return 1;
    }
    if (estado.hecho) {
      console.log(`Hecho. El viaje, en ${join(run, "viaje.json")}`);
      return 0;
    }
    if (estado.alViajero) {
      console.log(`Espera al viajero: lo que he entendido, en ${join(run, escuchaDe(rondaDe(run)))}`);
      return 0;
    }
    console.log(`Esperan a su asiento: ${estado.esperan.join(", ")}`);
    console.log(`La orden que abre cada uno, en ${join(run, "ordenes")}`);
    return 0;
  }
  if (orden === "confirma" && donde !== undefined) {
    console.log(`Confirmado: ${confirmar(resolve(donde), {})}`);
    return 0;
  }
  console.error("Uso: investigar.ts empezar <entendido.json>, sigue <carpeta del run> o confirma <carpeta del run>");
  return 2;
}

if (import.meta.main) {
  principal().then(
    (codigo) => process.exit(codigo),
    (e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(2);
    },
  );
}
