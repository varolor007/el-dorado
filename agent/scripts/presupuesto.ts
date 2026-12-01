// El presupuesto entero (14.5), en código y sin IA, sin nada de Node: a dormir y llegar les suma lo que se sabe de las
// entradas, de moverse allí y de llegar de donde se aterriza; las comidas, aparte, como una horquilla. Lo que no se
// sabe ni se suma ni se esconde: se cuenta. Lo que va en otra moneda no se suma: se dice aparte. Las tres maneras se
// siguen comparando por dormir y llegar: esto no cambia cuál gana.
//
// Cada parte dice de dónde sale: un precio con su fuente (dormir y llegar, del viaje), una cuenta del código con
// precios con fuente (las entradas, moverse allí y llegar a donde se duerme) o «no se sabe». La usa la casa al montar
// el viaje y la puede usar la web cuando el viajero cambia el ritmo o quita una parada (`conOtrosDias`).

import {
  COMIDAS_AL_DIA,
  PLAZAS_DE_UN_COCHE,
  SE_PAGAN_POR_COCHE,
  SI_VALEN_VARIOS,
  type CualSeCoge,
  type PARTES_DEL_PRESUPUESTO,
} from "../data/presupuesto.ts";
import type {
  DeLasEntradas,
  DeMoverse,
  DelDestino,
  FuenteDeUnDato,
  Importe,
  ManeraDeLlegar,
  ParteDelPresupuesto,
  PrecioDeCapa,
  Presupuesto,
  PresupuestoDeUnaManera,
} from "../output/capas.ts";
import {
  baseDelDia,
  cuentaDeLosTrasladosDe,
  maneraPorBasesDe,
  porBasesDe,
  type Punto,
  type Viaje,
  type ZonaDeLaRuta,
} from "../output/viaje.ts";
import { cuentaDelGrupo, viajesDeLosDias } from "./capa_moverse.ts";
import { elQueSeCoge, entradaDe, preciosParaUno } from "./capas.ts";

type ClaseDeParte = (typeof PARTES_DEL_PRESUPUESTO)[number];

/** Las capas con que se hace la cuenta: cada una puede no estar o faltar. */
export type CapasParaLaCuenta = { moverse?: DeMoverse; saber?: DelDestino; entradas?: DeLasEntradas };

/** Quiénes viajan, como los cuenta un precio: cuántos adultos (sin edad) y la edad de cada niño. */
export type Grupo = { adultos: number; ninos: number[] };

/**
 * Los trayectos de un día que no se andan: los que se pueden hacer en transporte (`trayectos`, con su billete) y los
 * que solo se hacen en coche (`soloEnCoche`), que no suman un billete: lo que cuesta el coche no se sabe.
 */
export type TrayectosDeUnDia = { fecha: string; trayectos: number; soloEnCoche?: number };

/** Lo que da la cuenta de moverse allí: lo que cuesta para el grupo, en una moneda, y de qué páginas sale. */
export type LoQueCuestaMoverse = { importe: number; moneda: string; fuentes: FuenteDeUnDato[] };

/**
 * La cuenta de moverse allí (billetes sueltos o un abono, según los trayectos que no se andan en los días), que es
 * de 14.2. Null si no se sabe. Con la moneda del viaje, para que prefiera sus precios.
 */
export type CuentaDeMoverse = (
  m: DeMoverse,
  dias: TrayectosDeUnDia[],
  grupo: Grupo,
  moneda: string,
) => LoQueCuestaMoverse | null;

/** Sin cuenta, moverse allí no se sabe: para las pruebas, y para quien no quiera la de 14.2. */
export const SIN_CUENTA_DE_MOVERSE: CuentaDeMoverse = () => null;

/**
 * La cuenta de 14.2, como la quiere el presupuesto: lo más barato que le sale a cada uno del grupo (sueltos, un abono,
 * un bono o una mezcla), sumado. Null si a alguno no se le sabe, o si no salen todos en la misma moneda: una parte no
 * se suma a medias. Es la que se usa si no se dice otra.
 */
export const LA_CUENTA_DE_MOVERSE: CuentaDeMoverse = (m, dias, grupo, moneda) => {
  const viajes = dias.map((d) => ({ fecha: d.fecha, viajes: d.trayectos }));
  const r = cuentaDelGrupo(viajes, m, grupo.adultos, grupo.ninos, moneda);
  if (r.total === null) return null;
  const fuentes: FuenteDeUnDato[] = [];
  for (const f of r.porPersona.flatMap((c) => c.fuentes))
    if (!fuentes.some((x) => x.url === f.url && x.visto === f.visto)) fuentes.push({ ...f });
  return { importe: r.total, moneda: r.moneda ?? moneda, fuentes };
};

/** Una zona de la ruta, por su id y por su nombre: el alojamiento dice su zona por el nombre, y llegar, por el id. */
export type ZonaParaLaCuenta = ZonaDeLaRuta;

/** Lo que la cuenta puede recibir además del viaje: las zonas de la ruta y la cuenta de moverse. */
export type OpcionesDeLaCuenta = { zonas?: ZonaParaLaCuenta[]; moverse?: CuentaDeMoverse };

/** Una parte que no se sabe: sin total, y cuántas cosas faltan. */
export const sinSaber = (parte: ClaseDeParte, moneda: string, faltan: number): ParteDelPresupuesto => ({
  parte,
  origen: "unknown",
  total: null,
  moneda,
  fuentes: [],
  faltan,
  aparte: [],
});

const redondo = (n: number): number => Math.round(n * 100) / 100;

// 1. El precio de cada uno, para quien es: la regla es una sola, la de `capas.ts`, que usa también moverse allí.

export { preciosParaUno };

/** El que más conviene de unos precios, en las entradas: gratis; si no, el más barato en la moneda del viaje. */
export const elQueConviene = (
  precios: readonly PrecioDeCapa[],
  moneda: string,
  regla: CualSeCoge = SI_VALEN_VARIOS.entradas,
): PrecioDeCapa | null => elQueSeCoge(precios, moneda, regla);

/** Lo que cuesta algo para el grupo: un importe por moneda (sin los gratis) y de qué páginas sale. */
export type DelGrupo = { importes: Importe[]; fuentes: FuenteDeUnDato[] };

function juntar(cuantos: { cuanto: Importe | "free"; veces: number; fuente: FuenteDeUnDato }[]): DelGrupo {
  const importes: Importe[] = [];
  const fuentes: FuenteDeUnDato[] = [];
  for (const c of cuantos) {
    if (!fuentes.some((f) => f.url === c.fuente.url && f.visto === c.fuente.visto)) fuentes.push({ ...c.fuente });
    if (c.cuanto === "free") continue;
    const { importe, moneda } = c.cuanto;
    const ya = importes.find((x) => x.moneda === moneda);
    if (ya === undefined) importes.push({ importe: redondo(importe * c.veces), moneda });
    else ya.importe = redondo(ya.importe + importe * c.veces);
  }
  return { importes, fuentes };
}

/**
 * Lo que cuesta algo que se paga por persona para cada uno del grupo, con lo que se sabe: lo sumado de los que tienen
 * su precio, a cuántos no se les sabe, cuántos sois y si es gratis para todos. Es la única cuenta del precio de un
 * grupo: la usan el presupuesto y la web, en la tarjeta y en la ficha de cada parada (14.6). Null sin precios.
 */
export type CadaUnoDelGrupo = DelGrupo & { faltan: number; cuantos: number; gratis: boolean };

export function cadaUnoDelGrupo(
  precios: PrecioDeCapa[] | null,
  grupo: Grupo,
  moneda: string,
  regla: CualSeCoge = SI_VALEN_VARIOS.entradas,
): CadaUnoDelGrupo | null {
  if (precios === null || precios.length === 0) return null;
  const personas: (number | null)[] = [
    ...Array.from({ length: Math.max(0, grupo.adultos) }, () => null),
    ...grupo.ninos,
  ];
  const cuantos = [];
  let faltan = 0;
  for (const edad of personas) {
    const p = elQueConviene(preciosParaUno(precios, edad), moneda, regla);
    if (p === null) faltan++;
    else cuantos.push({ cuanto: p.cuanto, veces: 1, fuente: p.fuente });
  }
  const gratis = faltan === 0 && cuantos.every((c) => c.cuanto === "free");
  return { ...juntar(cuantos), faltan, cuantos: personas.length, gratis };
}

/**
 * Lo que cuesta algo que se paga por persona, para el grupo: cada uno con el precio que le vale. Null si a alguno no
 * se le sabe: entonces no se sabe la cosa entera, y no se suma a medias.
 */
export function delGrupo(
  precios: PrecioDeCapa[] | null,
  grupo: Grupo,
  moneda: string,
  regla: CualSeCoge = SI_VALEN_VARIOS.entradas,
): DelGrupo | null {
  const c = cadaUnoDelGrupo(precios, grupo, moneda, regla);
  return c === null || c.faltan > 0 ? null : { importes: c.importes, fuentes: c.fuentes };
}

/** Lo que paga un adulto, el precio que le toca: para decirlo al lado de lo del grupo. Null si no se sabe. */
export const elDeUnAdulto = (
  precios: PrecioDeCapa[] | null,
  moneda: string,
  regla: CualSeCoge = SI_VALEN_VARIOS.entradas,
): PrecioDeCapa | null => (precios === null ? null : elQueConviene(preciosParaUno(precios, null), moneda, regla));

/**
 * El precio de un coche (un taxi), el que se coge de los que valen para el coche entero: de cualquiera, de adulto o de
 * grupo, sin edades, que un coche no tiene edad. Null si no se sabe.
 */
const precioDelCoche = (precios: PrecioDeCapa[] | null, moneda: string): PrecioDeCapa | null =>
  precios === null
    ? null
    : elQueConviene(
        precios.filter((p) => (p.para === "any" || p.para === "adult" || p.para === "group") && p.edades === null),
        moneda,
        SI_VALEN_VARIOS.llegar,
      );

/** Cuántos coches hacen falta para el grupo. */
export const cochesPara = (grupo: Grupo): number =>
  Math.max(1, Math.ceil((grupo.adultos + grupo.ninos.length) / PLAZAS_DE_UN_COCHE));

/** Lo que cuesta algo que se paga por coche (un taxi), para el grupo: tantos coches como hagan falta. */
export function porCoche(precios: PrecioDeCapa[] | null, grupo: Grupo, moneda: string): DelGrupo | null {
  const p = precioDelCoche(precios, moneda);
  return p === null ? null : juntar([{ cuanto: p.cuanto, veces: cochesPara(grupo), fuente: p.fuente }]);
}

/**
 * Lo que cuesta una manera de llegar de donde se aterriza, para el grupo, según se pague: por coche (un taxi), con el
 * precio de un coche y cuántos hacen falta; o por persona, cada uno con el suyo. Es la única cuenta: la usan el
 * presupuesto (`llegarADormir`) y la lista de llegar de «Allí», para que digan lo mismo (14.6).
 */
export type LoQueCuestaLlegar =
  | { se: "por_coche"; coches: number; precio: PrecioDeCapa | null; grupo: DelGrupo | null }
  | { se: "por_persona"; grupo: CadaUnoDelGrupo | null };

export function loQueCuestaLlegar(
  x: Pick<ManeraDeLlegar, "modo" | "precios">,
  grupo: Grupo,
  moneda: string,
): LoQueCuestaLlegar {
  if (!(SE_PAGAN_POR_COCHE as readonly string[]).includes(x.modo))
    return { se: "por_persona", grupo: cadaUnoDelGrupo(x.precios, grupo, moneda, SI_VALEN_VARIOS.llegar) };
  const precio = precioDelCoche(x.precios, moneda);
  return { se: "por_coche", coches: cochesPara(grupo), precio, grupo: porCoche(x.precios, grupo, moneda) };
}

/** Lo que cuesta una manera de llegar para el grupo entero, para sumarlo; null si a alguno no se le sabe. */
function deLlegarParaSumar(c: LoQueCuestaLlegar): DelGrupo | null {
  if (c.se === "por_coche") return c.grupo;
  return c.grupo === null || c.grupo.faltan > 0 ? null : { importes: c.grupo.importes, fuentes: c.grupo.fuentes };
}

// 2. Las partes que salen de las capas.

/** Lo que se va sumando de una parte: lo de su moneda, lo de otras, sus fuentes, lo sabido y lo que falta. */
class Cuenta {
  total = 0;
  sumadas = 0;
  faltan = 0;
  aparte: Importe[] = [];
  fuentes: FuenteDeUnDato[] = [];
  readonly parte: ClaseDeParte;
  readonly moneda: string;
  constructor(parte: ClaseDeParte, moneda: string) {
    this.parte = parte;
    this.moneda = moneda;
  }
  /** Una cosa: lo que cuesta para el grupo, tantas veces; o null, que no se sabe. */
  suma(c: DelGrupo | null, veces = 1): void {
    if (c === null) return void (this.faltan += veces);
    for (const f of c.fuentes)
      if (!this.fuentes.some((x) => x.url === f.url && x.visto === f.visto)) this.fuentes.push({ ...f });
    const otras = c.importes.filter((i) => i.moneda !== this.moneda);
    const suya = c.importes.find((i) => i.moneda === this.moneda);
    if (suya !== undefined || otras.length === 0) {
      this.sumadas += veces;
      this.total = redondo(this.total + (suya?.importe ?? 0) * veces);
    }
    for (const o of otras) {
      const ya = this.aparte.find((x) => x.moneda === o.moneda);
      if (ya === undefined) this.aparte.push({ importe: redondo(o.importe * veces), moneda: o.moneda });
      else ya.importe = redondo(ya.importe + o.importe * veces);
    }
  }
  /**
   * La parte: una cuenta del código si algo se sumó en su moneda, o si no había nada que contar (es cero); si no, no
   * se sabe, con lo que falta y lo que va en otra moneda dicho.
   */
  parteHecha(): ParteDelPresupuesto {
    const nada = this.sumadas === 0 && this.faltan === 0 && this.aparte.length === 0;
    if (this.sumadas > 0 || nada)
      return {
        parte: this.parte,
        origen: "computed",
        total: this.total,
        moneda: this.moneda,
        fuentes: this.fuentes,
        faltan: this.faltan,
        aparte: this.aparte,
      };
    return { ...sinSaber(this.parte, this.moneda, this.faltan), fuentes: this.fuentes, aparte: this.aparte };
  }
}

/** Quiénes viajan, del viaje. */
export const grupoDe = (v: Pick<Viaje, "adultos" | "ninos">): Grupo => ({ adultos: v.adultos, ninos: [...v.ninos] });

/** Las paradas que están en los días, una vez cada una, en su orden. */
const paradasDeLosDias = (v: Viaje): string[] => [...new Set(v.dias.flatMap((d) => d.paradas))];

/** Las entradas de los sitios que están en los días, para el grupo: cada precio, para quien es. */
export function lasEntradas(v: Viaje, moneda: string, capas: CapasParaLaCuenta): ParteDelPresupuesto {
  const c = new Cuenta("tickets", moneda);
  const grupo = grupoDe(v);
  for (const id of paradasDeLosDias(v)) c.suma(delGrupo(entradaDe(capas.entradas, id)?.precios ?? null, grupo, moneda));
  return c.parteHecha();
}

/** Dónde se duerme en una manera, para contar los trayectos de allí a la primera parada y de la última a allí. */
export const dondeDuerme = (v: Pick<Viaje, "alojamientos">, m: Viaje["maneras"][number] | undefined): Punto | null =>
  m === undefined ? null : (v.alojamientos.find((a) => a.id === m.alojamiento)?.punto ?? null);

/** Si el viaje duerme en más de un sitio (15.7). Uno de una base, o de antes, no. */
export const deVariasBases = (v: Viaje): boolean => porBasesDe(v).bases.length > 1;

/**
 * Dónde se duerme cada día con una manera: con varias bases, la cama de la base de ese día (15.7), y el día del
 * traslado, la de la base a la que se llega; con una, la de siempre. Null si no se sabe.
 */
export function camaDelDia(v: Viaje, manera: Viaje["maneras"][number] | undefined): (fecha: string) => Punto | null {
  if (manera === undefined || !deVariasBases(v)) {
    const cama = dondeDuerme(v, manera);
    return () => cama;
  }
  const { bases } = porBasesDe(v);
  const suyos = maneraPorBasesDe(v, manera).alojamientos;
  return (fecha) => {
    const id = suyos.find((x) => x.base === baseDelDia(bases, fecha))?.alojamiento;
    return v.alojamientos.find((a) => a.id === id)?.punto ?? null;
  };
}

/**
 * Los trayectos que no se andan en cada día, con la cuenta de caminos del de moverse (`viajesDeLosDias`), la misma
 * con que la web y la guía dicen cada tramo: de una parada a la siguiente y, con la manera, de donde se duerme ese día
 * a la primera y de la última a donde se duerme. Una sola cuenta (14.6): lo que se paga es lo que se enseña. Con una
 * base dicha (15.7), solo sus días.
 */
export function trayectosQueNoSeAndan(v: Viaje, manera?: Viaje["maneras"][number], base?: string): TrayectosDeUnDia[] {
  const deCadaDia = new Map(viajesDeLosDias(v, camaDelDia(v, manera)).map((d) => [d.fecha, d]));
  const suyos = base === undefined ? null : (porBasesDe(v).bases.find((b) => b.id === base)?.dias ?? []);
  return v.dias
    .filter((d) => suyos === null || suyos.includes(d.fecha))
    .map((d) => ({
      fecha: d.fecha,
      trayectos: deCadaDia.get(d.fecha)?.viajes ?? 0,
      soloEnCoche: deCadaDia.get(d.fecha)?.soloEnCoche ?? 0,
    }));
}

/**
 * La cuenta de lo que te conviene para moverte, entera, como la hace el presupuesto: con tus días, tu grupo y donde
 * duermes en la manera. Su total es el de «moverte allí» en las cuentas; la web y la guía la enseñan tal cual. Con
 * varias bases se hace base a base (15.7), con los días de la base que se diga: un abono de un sitio no vale en otro.
 */
export function cuentaDeMoverseDelViaje(
  v: Viaje,
  manera: Viaje["maneras"][number] | undefined,
  moverse: DeMoverse | undefined = v.moverse,
  base?: string,
): {
  dias: TrayectosDeUnDia[];
  viajes: number;
  soloEnCoche: number;
  grupo: ReturnType<typeof cuentaDelGrupo>;
} {
  const dias = trayectosQueNoSeAndan(v, manera, base);
  const viajes = dias.map((d) => ({ fecha: d.fecha, viajes: d.trayectos }));
  const moneda = manera?.moneda ?? v.maneras[0]?.moneda ?? null;
  return {
    dias,
    viajes: dias.reduce((s, d) => s + d.trayectos, 0),
    soloEnCoche: dias.reduce((s, d) => s + (d.soloEnCoche ?? 0), 0),
    grupo: cuentaDelGrupo(viajes, moverse, v.adultos, v.ninos, moneda),
  };
}

/**
 * Junta lo de cada base en una parte (15.7): suma lo que se sabe de cada una, cuenta lo que falta, dice lo de otra
 * moneda y deja lo de cada base en `porBase`. Si no se sabe nada de ninguna, no se sabe.
 */
function juntarLasBases(
  parte: ClaseDeParte,
  moneda: string,
  deCada: { base: string; p: ParteDelPresupuesto }[],
): ParteDelPresupuesto {
  const fuentes: FuenteDeUnDato[] = [];
  const aparte: Importe[] = [];
  for (const { p } of deCada) {
    for (const f of p.fuentes) if (!fuentes.some((x) => x.url === f.url && x.visto === f.visto)) fuentes.push({ ...f });
    for (const a of p.aparte) {
      const ya = aparte.find((x) => x.moneda === a.moneda);
      if (ya === undefined) aparte.push({ ...a });
      else ya.importe = redondo(ya.importe + a.importe);
    }
  }
  const faltan = deCada.reduce((s, x) => s + x.p.faltan, 0);
  const porBase = deCada.map(({ base, p }) => ({ base, total: p.total, faltan: p.faltan }));
  const sabidas = deCada.filter((x) => x.p.total !== null);
  if (sabidas.length === 0) return { ...sinSaber(parte, moneda, faltan), fuentes, aparte, porBase };
  const total = redondo(sabidas.reduce((s, x) => s + (x.p.total as number), 0));
  return { parte, origen: "computed", total, moneda, fuentes, faltan, aparte, porBase };
}

/**
 * Moverse allí: lo que da la cuenta de sueltos o abono (de 14.2) con los trayectos que no se andan y se pueden hacer
 * en transporte. Sin ninguno, es cero; sin la capa o sin cuenta, no se sabe, y faltan esos trayectos. Los que solo se
 * hacen en coche no suman un billete: faltan, que lo que cuesta el coche no se sabe. Con varias bases (15.7), base a
 * base, cada una con sus días y desde su cama, y se suman: un abono de un sitio no cubre los días de otro.
 */
export function moverseAlli(
  v: Viaje,
  moneda: string,
  capas: CapasParaLaCuenta,
  cuenta: CuentaDeMoverse = LA_CUENTA_DE_MOVERSE,
  manera?: Viaje["maneras"][number],
): ParteDelPresupuesto {
  if (deVariasBases(v))
    return juntarLasBases(
      "getting_around",
      moneda,
      porBasesDe(v).bases.map((b) => ({ base: b.id, p: moverseEnUnosDias(v, moneda, capas, cuenta, manera, b.id) })),
    );
  return moverseEnUnosDias(v, moneda, capas, cuenta, manera);
}

/** Moverse allí en los días de una base, o en todos. */
function moverseEnUnosDias(
  v: Viaje,
  moneda: string,
  capas: CapasParaLaCuenta,
  cuenta: CuentaDeMoverse,
  manera: Viaje["maneras"][number] | undefined,
  base?: string,
): ParteDelPresupuesto {
  const dias = trayectosQueNoSeAndan(v, manera, base);
  const n = dias.reduce((s, d) => s + d.trayectos, 0);
  // Los que solo se hacen en coche no suman un billete: lo que cuesta el coche no se sabe, y falta.
  const enCoche = dias.reduce((s, d) => s + (d.soloEnCoche ?? 0), 0);
  const c = new Cuenta("getting_around", moneda);
  if (n > 0) {
    const m = capas.moverse;
    const r = m === undefined || m.falta !== null ? null : cuenta(m, dias, grupoDe(v), moneda);
    const valida = r !== null && Number.isFinite(r.importe) && r.importe >= 0 && /^[A-Z]{3}$/.test(r.moneda);
    c.suma(
      valida ? { importes: r.importe > 0 ? [{ importe: r.importe, moneda: r.moneda }] : [], fuentes: r.fuentes } : null,
      1,
    );
    // Lo que falta son los trayectos, no la cuenta.
    if (!valida) c.faltan = n;
  }
  c.faltan += enCoche;
  return c.parteHecha();
}

/** De dónde se llega, por la clase del transporte del viaje. En coche se llega a la puerta. */
const DE_DONDE = { flight: "airport", train: "station", bus: "station" } as const;

/**
 * Las maneras de llegar que valen para una manera del viaje: de donde llega su transporte (por su código, si alguna
 * lo dice) a la zona donde duerme. Si el alojamiento dice su zona y ninguna va a ella, no se sabe: un trayecto a
 * otra zona no es el tuyo. Si no la dice y todas van a la misma, valen todas; si van a varias, no se sabe cuál.
 */
function lasQueLlevan(
  llegar: ManeraDeLlegar[],
  clase: "airport" | "station",
  codigo: string,
  zona: string | null,
  zonas: ZonaParaLaCuenta[],
): ManeraDeLlegar[] {
  const deAlli = llegar.filter((x) => x.desde.clase === clase);
  const porCodigo = deAlli.filter((x) => x.desde.codigo?.toUpperCase() === codigo.toUpperCase());
  const candidatas = porCodigo.length > 0 ? porCodigo : deAlli.filter((x) => x.desde.codigo === null);
  const id = zona === null ? null : (zonas.find((z) => z.nombre === zona || z.id === zona)?.id ?? zona);
  if (id !== null) return candidatas.filter((x) => x.aZona === id);
  return new Set(candidatas.map((x) => x.aZona)).size === 1 ? candidatas : [];
}

/**
 * Llegar de donde se aterriza a donde se duerme, en una manera: lo que más conviene al grupo de las maneras que
 * llevan a su zona, a la ida y, si el transporte vuelve, a la vuelta. Un taxi se paga por coche; lo demás, por
 * persona. Sin transporte, o sin la capa, no se sabe.
 */
export function llegarADormir(
  v: Viaje,
  m: Viaje["maneras"][number],
  capas: CapasParaLaCuenta,
  zonas: ZonaParaLaCuenta[] = [],
): ParteDelPresupuesto {
  if (deVariasBases(v)) return llegarYVolverPorBases(v, m, capas, zonas);
  const c = new Cuenta("arrival", m.moneda);
  const t = m.transporte === null ? undefined : v.transportes.find((x) => x.id === m.transporte);
  if (t === undefined) return sinSaber("arrival", m.moneda, 1);
  if (t.clase === "car") return c.parteHecha();
  const veces = t.vuelve === null ? 1 : 2;
  const mv = capas.moverse;
  if (mv === undefined || mv.falta !== null) return sinSaber("arrival", m.moneda, veces);
  const zona = v.alojamientos.find((a) => a.id === m.alojamiento)?.zona ?? null;
  c.suma(loMejorDeLlegar(mv, DE_DONDE[t.clase], t.a, zona, zonas, grupoDe(v), m.moneda), veces);
  return c.parteHecha();
}

/** Lo que más conviene al grupo de las maneras de llegar que van de ese sitio a esa zona; null si no se sabe. */
function loMejorDeLlegar(
  mv: DeMoverse,
  clase: "airport" | "station",
  codigo: string,
  zona: string | null,
  zonas: ZonaParaLaCuenta[],
  grupo: Grupo,
  moneda: string,
): DelGrupo | null {
  const opciones = lasQueLlevan(mv.llegar, clase, codigo, zona, zonas)
    .map((x) => deLlegarParaSumar(loQueCuestaLlegar(x, grupo, moneda)))
    .filter((x): x is DelGrupo => x !== null);
  const importeEn = (x: DelGrupo): number | null =>
    x.importes.length === 0
      ? 0
      : x.importes.length === 1 && x.importes[0].moneda === moneda
        ? x.importes[0].importe
        : null;
  const enSuMoneda = opciones.filter((x) => importeEn(x) !== null);
  return (
    enSuMoneda.sort((a, b) => importeEn(a)! - importeEn(b)!)[0] ??
    opciones.filter((x) => x.importes.length === 1).sort((a, b) => a.importes[0].importe - b.importes[0].importe)[0] ??
    null
  );
}

/**
 * Llegar a donde se duerme en un viaje de varias bases (15.7): del aeropuerto al que llega el billete de llegar a la
 * zona del alojamiento de la primera base, y de la zona del de la última al aeropuerto del que sale el de volver. Cada
 * punta, una vez; la que no se sabe, falta.
 */
function llegarYVolverPorBases(
  v: Viaje,
  m: Viaje["maneras"][number],
  capas: CapasParaLaCuenta,
  zonas: ZonaParaLaCuenta[],
): ParteDelPresupuesto {
  const c = new Cuenta("arrival", m.moneda);
  const { bases } = porBasesDe(v);
  const x = maneraPorBasesDe(v, m);
  const zonaDe = (base: string): string | null => {
    const id = x.alojamientos.find((y) => y.base === base)?.alojamiento;
    return v.alojamientos.find((a) => a.id === id)?.zona ?? null;
  };
  const puntas = [
    { billete: m.transporte, base: bases[0].id, ida: true },
    { billete: x.vuelta, base: bases[bases.length - 1].id, ida: false },
  ];
  const mv = capas.moverse;
  for (const p of puntas) {
    const t = p.billete === null ? undefined : v.transportes.find((y) => y.id === p.billete);
    if (t === undefined || mv === undefined || mv.falta !== null) {
      c.faltan += 1;
      continue;
    }
    if (t.clase === "car") continue;
    // A la ida, el aeropuerto al que llega; a la vuelta, del que sale (el mismo, si es de ida y vuelta).
    const codigo = p.ida || t.vuelve !== null ? t.a : t.de;
    c.suma(loMejorDeLlegar(mv, DE_DONDE[t.clase], codigo, zonaDe(p.base), zonas, grupoDe(v), m.moneda), 1);
  }
  return c.parteHecha();
}

/**
 * Las partes que salen de las capas: llegar de donde se aterriza, moverse allí y las entradas. Lo que no se sabe va
 * contado: una cosa por viaje a donde se duerme, un trayecto por cada uno que no se anda, una entrada por parada.
 */
export function partesDeLasCapas(
  v: Viaje,
  moneda: string,
  capas: CapasParaLaCuenta,
  opciones: OpcionesDeLaCuenta & { manera?: Viaje["maneras"][number] } = {},
): ParteDelPresupuesto[] {
  const manera = opciones.manera ?? v.maneras.find((m) => m.moneda === moneda) ?? v.maneras[0];
  // Con varias bases (15.7), llegar es a la primera base y volver desde la última, y moverse allí va base a base,
  // desde la cama de cada día: lo hacen `llegarADormir` y `moverseAlli`. Las entradas son las mismas.
  const llegar =
    manera === undefined
      ? sinSaber("arrival", moneda, deVariasBases(v) ? 2 : 1)
      : llegarADormir(v, { ...manera, moneda }, capas, opciones.zonas);
  return [llegar, moverseAlli(v, moneda, capas, opciones.moverse, manera), lasEntradas(v, moneda, capas)];
}

// 3. Las comidas, aparte.

/**
 * Las comidas, aparte y sin sumar: una horquilla por día y por persona, de lo que suele costar una comida allí (el
 * que conoce el destino), por las comidas de pago de un día. En la moneda del viaje si la dice; si no, en la suya.
 */
export function comidasDe(capas: CapasParaLaCuenta, moneda: string | null = null): Presupuesto["comidas"] {
  const s = capas.saber;
  if (s === undefined || s.falta !== null) return null;
  const conPrecio = s.cosas.filter((c) => c.clase === "meal_cost" && c.cuesta !== null);
  if (conPrecio.length === 0) return null;
  const suya = conPrecio.filter((c) => c.cuesta!.moneda === moneda);
  const elegidas = suya.length > 0 ? suya : conPrecio.filter((c) => c.cuesta!.moneda === conPrecio[0].cuesta!.moneda);
  const fuentes: FuenteDeUnDato[] = [];
  for (const c of elegidas)
    if (!fuentes.some((f) => f.url === c.fuente.url && f.visto === c.fuente.visto)) fuentes.push({ ...c.fuente });
  return {
    desde: redondo(Math.min(...elegidas.map((c) => c.cuesta!.desde)) * COMIDAS_AL_DIA),
    hasta: redondo(Math.max(...elegidas.map((c) => c.cuesta!.hasta)) * COMIDAS_AL_DIA),
    moneda: elegidas[0].cuesta!.moneda,
    fuentes,
  };
}

// 4. Dormir y llegar, la suma y el presupuesto entero.

/** Una fuente de un precio del viaje, si su enlace es una página: el de su vendedor, con el día en que se vio. */
function fuenteDelPrecio(p: { enlace: string | null; visto: string }): FuenteDeUnDato[] {
  return p.enlace === null ? [] : [{ url: p.enlace, visto: p.visto.slice(0, 10) }];
}

/** Dormir y llegar de una manera, de los precios que ya trae el viaje: son los que la comparan con las otras. */
function dormirYLlegar(v: Viaje, m: Viaje["maneras"][number]): ParteDelPresupuesto[] {
  if (m.porBases !== undefined && m.porBases.alojamientos.length > 1) return dormirYLlegarPorBases(v, m);
  const a = v.alojamientos.find((x) => x.id === m.alojamiento);
  const t = m.transporte === null ? undefined : v.transportes.find((x) => x.id === m.transporte);
  const dePrecio = (parte: "lodging" | "transport", p: Viaje["alojamientos"][number]["precio"]): ParteDelPresupuesto =>
    p.moneda === m.moneda
      ? {
          parte,
          origen: "priced",
          total: p.total,
          moneda: m.moneda,
          fuentes: fuenteDelPrecio(p),
          faltan: 0,
          aparte: [],
        }
      : { ...sinSaber(parte, m.moneda, 0), aparte: [{ importe: p.total, moneda: p.moneda }] };
  return [
    a === undefined ? sinSaber("lodging", m.moneda, 1) : dePrecio("lodging", a.precio),
    t === undefined ? sinSaber("transport", m.moneda, 1) : dePrecio("transport", t.precio),
  ];
}

/**
 * Dormir, llegar y los traslados de una manera de varias bases (15.6 y 15.7), de sus partes: dormir es lo de todas sus
 * bases, con lo de cada una; el transporte, llegar y volver; y los traslados, cada uno por el modo que cuenta en la
 * manera. Lo que no se sabe no suma y se cuenta.
 */
function dormirYLlegarPorBases(v: Viaje, m: Viaje["maneras"][number]): ParteDelPresupuesto[] {
  const p = m.porBases!.partes;
  const fuentesDe = (ids: (string | null)[], de: "alojamientos" | "transportes"): FuenteDeUnDato[] =>
    ids.flatMap((id) => {
      const x = (v[de] as { id: string; precio: Viaje["alojamientos"][number]["precio"] }[]).find((y) => y.id === id);
      return x === undefined ? [] : fuenteDelPrecio(x.precio);
    });
  const dormir: ParteDelPresupuesto = {
    parte: "lodging",
    origen: "priced",
    total: redondo(p.dormir.reduce((s, d) => s + d.total, 0)),
    moneda: m.moneda,
    fuentes: fuentesDe(
      m.porBases!.alojamientos.map((x) => x.alojamiento),
      "alojamientos",
    ),
    faltan: 0,
    aparte: [],
    porBase: p.dormir.map((d) => ({ base: d.base, total: d.total, faltan: 0 })),
  };
  const faltan = (p.llegar === null ? 1 : 0) + (p.volver === null ? 1 : 0);
  const transporte: ParteDelPresupuesto =
    faltan === 2
      ? sinSaber("transport", m.moneda, 2)
      : {
          parte: "transport",
          origen: "priced",
          total: redondo((p.llegar ?? 0) + (p.volver ?? 0)),
          moneda: m.moneda,
          fuentes: fuentesDe([...new Set([m.transporte, m.porBases!.vuelta])], "transportes"),
          faltan,
          aparte: [],
        };
  return [dormir, transporte, losTraslados(v, m)];
}

/**
 * Los traslados de una base a otra (15.7): cada uno por el modo que cuenta en la manera, con lo que cuesta para el
 * grupo y su página. Suman con la regla de todos (`cuentaDeLosTraslados`): lo que se sabe suma; un traslado sin modo,
 * sin precio (el coche y el transporte no lo llevan) o en otra moneda falta, y se cuenta. No se reserva ninguno: se
 * enseña con su enlace.
 */
export function losTraslados(v: Viaje, m: Viaje["maneras"][number]): ParteDelPresupuesto {
  const cuenta = cuentaDeLosTrasladosDe(v, m);
  const fuentes: FuenteDeUnDato[] = [];
  for (const { modo, suma } of cuenta.cada) {
    const enlace = modo?.origen?.enlace ?? null;
    if (suma === null || enlace === null) continue;
    const visto = (modo?.origen?.visto ?? "").slice(0, 10);
    if (!fuentes.some((f) => f.url === enlace && f.visto === visto)) fuentes.push({ url: enlace, visto });
  }
  const faltan = cuenta.sinSumar.length;
  if (cuenta.total === null) return { ...sinSaber("transfers", m.moneda, faltan), fuentes };
  return { parte: "transfers", origen: "computed", total: cuenta.total, moneda: m.moneda, fuentes, faltan, aparte: [] };
}

/** Suma las partes de una manera: lo que se sabe en su moneda, lo que falta y lo que va en otra moneda, aparte. */
export function sumarPartes(manera: string, moneda: string, partes: ParteDelPresupuesto[]): PresupuestoDeUnaManera {
  const aparte: Importe[] = [];
  for (const p of partes)
    for (const a of p.aparte) {
      const ya = aparte.find((x) => x.moneda === a.moneda);
      if (ya === undefined) aparte.push({ ...a });
      else ya.importe = redondo(ya.importe + a.importe);
    }
  return {
    manera,
    partes,
    total: redondo(partes.reduce((s, p) => s + (p.total ?? 0), 0)),
    moneda,
    faltan: partes.reduce((s, p) => s + p.faltan, 0),
    aparte,
  };
}

/**
 * El presupuesto entero de un viaje ya montado, por manera, con las capas que haya: cada manera con su dormir, su
 * llegar, su llegar a donde duerme y su moverse allí, que cuenta los trayectos desde donde duerme; las entradas,
 * iguales en las tres.
 */
export function presupuestoDe(v: Viaje, capas: CapasParaLaCuenta, opciones: OpcionesDeLaCuenta = {}): Presupuesto {
  const maneras = v.maneras.map((m) =>
    sumarPartes(m.id, m.moneda, [
      ...dormirYLlegar(v, m),
      ...partesDeLasCapas(v, m.moneda, capas, { ...opciones, manera: m }),
    ]),
  );
  return { maneras, comidas: comidasDe(capas, v.maneras[0]?.moneda ?? null), falta: null };
}

/**
 * El presupuesto con otros días (otro ritmo, una parada quitada o añadida), para la web: las entradas y moverse allí,
 * otra vez con los días que hay; llegar a donde se duerme no cambia con los días y se queda el de antes, que la web
 * no sabe rehacer sin las zonas de la ruta.
 */
export function conOtrosDias(
  v: Viaje,
  capas: CapasParaLaCuenta,
  antes: Presupuesto,
  opciones: OpcionesDeLaCuenta = {},
): Presupuesto {
  const nuevo = presupuestoDe(v, capas, opciones);
  return {
    ...nuevo,
    maneras: nuevo.maneras.map((m) => {
      const llegar = antes.maneras.find((x) => x.manera === m.manera)?.partes.find((p) => p.parte === "arrival");
      if (llegar === undefined || llegar.moneda !== m.moneda) return m;
      return sumarPartes(
        m.manera,
        m.moneda,
        m.partes.map((p) => (p.parte === "arrival" ? llegar : p)),
      );
    }),
  };
}
