// Las fuentes de verdad de una investigación: las tres de datos ya aprobadas (LiteAPI, Aviasales y Parallel), la de
// rutas (Geoapify) y los datos abiertos de sitios y de fotos. Cada una se apaga con ELDORADO_APAGAR sin tocar lo demás:
// sin transporte, sin otras ofertas o sin rutas, la investigación sigue y lo dice; sin alojamiento o sin sitios, no
// hay viaje.

import { join } from "node:path";
import { ESCALERA_DE_ENLACES, SITIOS_QUE_BASTAN } from "../data/dias.ts";
import { abiertosDe } from "../tools/abiertos.ts";
import { aviasales } from "../tools/fuentes/aviasales.ts";
import { encendida } from "../tools/fuentes/enchufes.ts";
import { caminoEntre, CASILLAS_DE_UNA_MATRIZ, claveDeGeoapify, matrizDeCaminos } from "../tools/fuentes/geoapify.ts";
import { liteapi } from "../tools/fuentes/liteapi.ts";
import { ofertasDeZona } from "../tools/fuentes/parallel.ts";
import { SITIOS_DE_UNA_CLASE } from "../data/dia_a_dia.ts";
import { raicesDeLasClases } from "../scripts/dia_a_dia.ts";
import { conMargen, fotosDe, resumenesDe, sitiosConEscalera, sitiosDe, sitiosPorNombre } from "../tools/sitios.ts";
import { SITIOS_PARA_ELEGIR_UNO } from "../data/ruta_y_sitios.ts";
import { MARGEN_DE_LOS_SITIOS } from "../data/sitios.ts";
import type { Entendido } from "../scripts/formas.ts";
import type { Fuentes } from "./investigar.ts";
import { carpetaDeLaMesa } from "./mesa.ts";

/** El margen que se le da a la caja del destino al pedir sus sitios: un kilómetro, más o menos. */
const MARGEN = MARGEN_DE_LOS_SITIOS;

/** Cuántos sitios se traen de los datos abiertos: más de los que se dan a elegir, por si alguno se cae. */
const SITIOS_QUE_SE_TRAEN = 80;

export function fuentesDeVerdad(hoy: Date = new Date()): Fuentes {
  if (!encendida("liteapi")) throw new Error("la fuente de alojamiento está apagada");
  if (!encendida("sitios")) throw new Error("los datos abiertos de sitios están apagados");
  const manana = new Date(hoy.getTime() + 86_400_000).toISOString().slice(0, 10);
  const fuentes: Fuentes = {
    alojamiento: liteapi,
    sitios: (viaje) => {
      const c = viaje.destination.box;
      const caja = { oeste: c.west, sur: c.south, este: c.east, norte: c.north };
      const pedido = { idioma: viaje.language, cuantos: SITIOS_QUE_SE_TRAEN, ...soloDelPais(viaje) };
      return sitiosConEscalera(conMargen(caja, MARGEN), ESCALERA_DE_ENLACES, SITIOS_QUE_BASTAN, pedido);
    },
    // Lo que pidió el viajero en un mensaje y no estaba (8.6): solo esas clases, con menos fama, en la misma caja.
    sitiosDeClases: (viaje, clases) => {
      const c = viaje.destination.box;
      const caja = { oeste: c.west, sur: c.south, este: c.east, norte: c.north };
      const raices = raicesDeLasClases(clases);
      if (raices.length === 0) return Promise.resolve([]);
      return sitiosDe(conMargen(caja, MARGEN), {
        idioma: viaje.language,
        cuantos: SITIOS_DE_UNA_CLASE,
        raices,
        minimoDeEnlaces: 1,
        ...soloDelPais(viaje),
      });
    },
    // Un sitio que añade el viajero por su nombre (16.6): lo que se llama así en la misma caja, sin pedir fama.
    sitiosPorNombre: (viaje, nombre) => {
      const c = viaje.destination.box;
      const caja = { oeste: c.west, sur: c.south, este: c.east, norte: c.north };
      return sitiosPorNombre(conMargen(caja, MARGEN), nombre, {
        idioma: viaje.language,
        cuantos: SITIOS_PARA_ELEGIR_UNO,
        minimoDeEnlaces: 1,
        ...soloDelPais(viaje),
      });
    },
    // Cuántos se resumen lo decide quien llama, según las noches del viaje.
    resumenes: (sitios) => resumenesDe(sitios),
    // Para el carrusel: el principio de su artículo, en el idioma del viajero.
    curiosidades: (sitios, idioma) => resumenesDe(sitios, {}, idioma),
    fotos: (archivos) => fotosDe(archivos),
    // Lo que dicen los datos abiertos de los sitios elegidos, para el de las entradas (14.4).
    abiertos: (sitios, avisar) => abiertosDe(sitios, avisar === undefined ? {} : { avisar }),
    desde: manana,
  };
  // Los aeropuertos de la fuente se guardan un día en la mesa, fuera del repositorio: son tres archivos grandes. La
  // misma fuente da los días baratos del primer vistazo, con los mismos aeropuertos que la parrilla.
  if (encendida("aviasales")) fuentes.transporte = aviasales(join(carpetaDeLaMesa(), "fuentes"));
  if (encendida("parallel")) fuentes.ofertas = (lugar, e) => ofertasDeZona(lugar, e);
  // La de rutas, solo para andar y para el coche: en transporte público se queda corta (el PM, 24-nov). Sin su clave
  // en el entorno no se enchufa, y la investigación lo dice.
  if (encendida("geoapify") && tieneClave())
    fuentes.rutas = {
      nombre: "geoapify",
      casillasPorPedido: CASILLAS_DE_UNA_MATRIZ,
      matriz: (origenes, destinos, manera) => matrizDeCaminos(origenes, destinos, manera),
      // Para los traslados entre bases (15.2): el transporte público, solo donde lo sepa con horarios de verdad.
      camino: (de, a, manera) => caminoEntre(de, a, manera),
    };
  return fuentes;
}

/**
 * Los sitios de un país o de una región, solo de su país, salvo que el viajero diga que le vale salir de él: la caja de
 * un país coge también lo de sus vecinos. Los de una ciudad, de su caja, como siempre: lo de cerca de la frontera
 * puede ser una excursión.
 */
export function soloDelPais(viaje: Entendido): { pais?: string } {
  const pais = viaje.destination.country.toUpperCase();
  if (viaje.moving === undefined || viaje.moving.leave_country === true || !/^[A-Z]{2}$/.test(pais)) return {};
  return { pais };
}

function tieneClave(): boolean {
  try {
    claveDeGeoapify();
    return true;
  } catch {
    return false;
  }
}
