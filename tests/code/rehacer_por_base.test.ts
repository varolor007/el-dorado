// Lo que se rompía al cambiar un viaje de varias bases ya hecho (los arreglos del bloque 15, 15.7), con el caso
// inventado de tres bases en una mesa: otra ruta vuelve a pedir los sitios de las bases que cambian (y no los de las
// que siguen); uno tuyo nunca entra en silencio en una base que no es la suya; tu vuelo de ida dura en el siguiente
// cambio que vuelve a buscar; tu vuelo puesto sobre una ida y vuelta no deja el viaje sin billete de volver; una
// captura sin código de aeropuerto no entra como billete que se pueda cerrar; y tu vuelo lleva su propio id. Sin
// internet y sin gastar.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import {
  sitiosQueSeDanPorBase,
  traerSitiosPorBase,
  type DeLosSitiosPorBase,
} from "../../agent/launcher/dias_por_base.ts";
import { darElAdelante, esperarLoDeDetras, llevar } from "../../agent/launcher/casa.ts";
import type { Lanzador } from "../../agent/launcher/asiento.ts";
import type { Fuentes } from "../../agent/launcher/investigar.ts";
import {
  abrirViaje,
  guardarVersion,
  leerVersion,
  leerViaje,
  nuevoCierre,
  nuevoRun,
  pasar,
  type ViajeEnLaMesa,
} from "../../agent/launcher/mesa.ts";
import { elegir, llevarElCierre, type FuentesDelCierre } from "../../agent/launcher/cerrar.ts";
import { casaConUnaPunta, type EntregaDeLaCaptura } from "../../agent/gates/puerta_captura.ts";
import { entregaDelLector, tramoInventado } from "../cases/inventado/captura.ts";
import { viajeDeBasesConCapas } from "../cases/inventado/capas_por_base.ts";
import { loPedidoDe, rehacer } from "../../agent/launcher/rehacer.ts";
import type { DeLlegarYVolver } from "../../agent/launcher/llegar_y_volver.ts";
import { conTuVuelo } from "../../agent/launcher/varias_bases.ts";
import { basesDeLaRuta } from "../../agent/scripts/bases.ts";
import { billetesDe, conLlegarYVolver, type LlegarYVolver } from "../../agent/scripts/llegar_y_volver.ts";
import type { Alojamiento, Vuelo } from "../../agent/tools/fuentes/tipos.ts";
import { abrirConElTuyo, losTuyosPorBase, prepararElTuyo } from "../../agent/launcher/tuyo.ts";
import type { Ficha } from "../../agent/scripts/busqueda_alojamiento.ts";
import { comprobarViaje, maneraPorBasesDe, porBasesDe, type Viaje } from "../../agent/output/viaje.ts";
import { UN_CAMBIO_DE_RUTA } from "../../agent/data/ruta_y_sitios.ts";
import type { EntregaDeRuta } from "../../agent/scripts/formas.ts";
import { GASTO, leerJson, trabaja } from "../cases/inventado/asientos.ts";
import {
  ENTENDIDO_DE_BASES,
  entregaDeRutaDeBases,
  LUGARES_DE_BASES,
  rutaDeBases,
  SITIOS_DE_BASES,
  VISTO_DE_BASES,
} from "../cases/inventado/bases.ts";
import { resolverZonas } from "../../agent/scripts/ruta.ts";
import { entregaDeSitiosPorBase, fuentesDeVariasBases } from "../cases/inventado/varias_bases.ts";

const ahora = (): Date => new Date("2027-01-10T09:00:00Z");

/** Pone en `entrega` otra entrega entera: así un asiento de mentira entrega lo de varias bases. */
function cambiaPor(entrega: Record<string, unknown>, otra: object): void {
  for (const k of Object.keys(entrega)) delete entrega[k];
  Object.assign(entrega, otra);
}

/**
 * La ruta de dos bases: el puerto, cuatro noches, y el lago, tres, que pasa a ser la segunda base (`b2`) donde antes
 * estaba la tercera. La sierra ya no está.
 */
export function rutaDeDosBases(): EntregaDeRuta {
  const tres = entregaDeRutaDeBases();
  const [puerto, , lago] = tres.bases;
  return {
    ...tres,
    bases: [
      { ...puerto, nights: 4 },
      { ...lago, id: "b2", nights: 3 },
    ],
    transfers: [{ from: "b1", to: "b2", minutes: "unknown", by: "car", source: "unknown" }],
    entry: { base: "b1", why: "the coast is closest to the airport" },
    exit: { base: "b2", why: "the lake is the last stop" },
    musts: [{ what: "the lake", covered: true, where_or_why: "b2: the lake anchors zone z4" }],
  };
}

/** Un lanzador de mentira de varias bases; el de la ruta entrega la que diga `ruta` (de partida, la de tres bases). */
function lanzadorDeBases(ruta: () => EntregaDeRuta = entregaDeRutaDeBases): Lanzador & { lanzados: string[] } {
  const lanzador = (async (_orden, puesto) => {
    lanzador.lanzados.push(puesto.asiento);
    await new Promise((r) => setImmediate(r));
    const run = resolve(puesto.carpeta, "..", "..");
    trabaja(run, puesto.id, (asiento, entrega) => {
      if (asiento === "route-planner") cambiaPor(entrega, ruta());
      if (asiento === "sights-picker")
        cambiaPor(entrega, entregaDeSitiosPorBase(sitiosQueSeDanPorBase(run, ENTENDIDO_DE_BASES)));
    });
    return GASTO;
  }) as Lanzador & { lanzados: string[] };
  lanzador.lanzados = [];
  return lanzador;
}

/** Las fuentes de mentira de varias bases, apuntando las cajas en que se piden los sitios. */
function fuentesQueApuntan(): Fuentes & { cajas: { west: number; east: number }[] } {
  const f = fuentesDeVariasBases();
  const cajas: { west: number; east: number }[] = [];
  return {
    ...f,
    sitios: async (e) => {
      cajas.push({ west: e.destination.box.west, east: e.destination.box.east });
      return f.sitios(e);
    },
    cajas,
  };
}

/** Un viaje de tres bases ya en el mapa, hecho con asientos de mentira. */
async function viajeDeTresBases(): Promise<{ mesa: string; v: ViajeEnLaMesa; viaje: Viaje }> {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-rehacer-bases-"));
  const v = abrirViaje({ dueno: "ana", entendido: ENTENDIDO_DE_BASES, mesa, cuando: ahora() });
  pasar(v, "confirmed", ahora());
  const run = nuevoRun(v, ahora());
  darElAdelante(run, null, ahora());
  const r = await llevar(run, fuentesDeVariasBases(), lanzadorDeBases());
  await esperarLoDeDetras(run);
  assert.equal(r.parado, null, JSON.stringify(r.parado));
  assert.equal(r.hecho, true);
  const enLaMesa = leerViaje(v.ficha.id, "ana", mesa);
  return { mesa, v: enLaMesa, viaje: leerVersion(enLaMesa)!.viaje as Viaje };
}

/** Lleva un run que rehace hasta el final, con las fuentes y el lanzador dados. */
async function llevarHastaElFinal(run: string, f: Fuentes, lanzador: Lanzador): Promise<void> {
  darElAdelante(run, null, ahora());
  const r = await llevar(run, f, lanzador);
  await esperarLoDeDetras(run);
  assert.equal(r.parado, null, JSON.stringify(r.parado));
  assert.equal(r.hecho, true);
}

const deLaBaseDe = (id: string): string => `b${id.slice(1, 2)}`;

// ---------- 1. otra ruta: los sitios de cada base, con las bases de ahora

test("otra ruta vuelve a pedir los sitios de las bases que cambian, y no los de las que siguen", async () => {
  const { mesa, v } = await viajeDeTresBases();
  try {
    const uno = join(v.carpeta, "runs", "1");
    const antes = leerJson(join(uno, "sitios.json")) as DeLosSitiosPorBase;
    const pedido = { kind: UN_CAMBIO_DE_RUTA, said: "sin la sierra: del puerto al lago", before: [] };
    const { run } = rehacer(v, { clases: ["route"], pedido, cuando: ahora() });
    const f = fuentesQueApuntan();
    await llevarHastaElFinal(run, f, lanzadorDeBases(rutaDeDosBases));
    const d = leerJson(join(run, "sitios.json")) as DeLosSitiosPorBase;
    // Las cajas, las de las dos bases de ahora: el puerto, como antes; el lago, donde estaba la tercera.
    assert.deepEqual(
      d.porBase!.cajas.map((c) => c.base),
      ["b1", "b2"],
    );
    assert.deepEqual(d.porBase!.cajas[0].caja, antes.porBase!.cajas[0].caja);
    assert.deepEqual(d.porBase!.cajas[1].caja, antes.porBase!.cajas[2].caja);
    // Ninguno es de una base que ya no está; lo del lago, de la segunda; lo de la sierra, de la que le quede cerca o
    // lejos de todas, pero nunca del lago.
    for (const [id, base] of Object.entries(d.porBase!.deQueBase)) assert.ok(["b1", "b2"].includes(base), id);
    for (const s of SITIOS_DE_BASES.filter((x) => deLaBaseDe(x.id) === "b3"))
      assert.equal(d.porBase!.deQueBase[s.id], "b2");
    for (const s of SITIOS_DE_BASES.filter((x) => deLaBaseDe(x.id) === "b2"))
      assert.notEqual(d.porBase!.deQueBase[s.id], "b2", s.id);
    // Las dos bases casan con una de antes (el puerto, el lago): no se le vuelve a pedir nada a los datos abiertos.
    assert.deepEqual(f.cajas, []);
    // Los días del lago visitan lo del lago.
    const nuevo = leerVersion(leerViaje(v.ficha.id, "ana", mesa))!.viaje as Viaje;
    assert.deepEqual(comprobarViaje(nuevo), []);
    const lago = porBasesDe(nuevo).bases[1];
    const delLago = nuevo.dias.filter((x) => lago.dias.includes(x.fecha)).flatMap((x) => x.paradas);
    assert.ok(delLago.length > 0);
    assert.ok(
      delLago.every((id) => id.startsWith("Q3")),
      delLago.join(", "),
    );
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

test("los sitios por base de otra ruta: la base que cambia de sitio se pide otra vez; la que sigue, no", async () => {
  const run = mkdtempSync(join(tmpdir(), "el-dorado-sitios-otra-ruta-"));
  try {
    writeFileSync(join(run, "ruta.json"), JSON.stringify(rutaDeBases()));
    writeFileSync(join(run, "sitios.json"), JSON.stringify({ sitios: [], resumenes: {} }));
    await traerSitiosPorBase(run, ENTENDIDO_DE_BASES, fuentesDeVariasBases());
    const antes = leerJson(join(run, "sitios.json")) as DeLosSitiosPorBase;
    assert.deepEqual(
      antes.porBase!.bases!.map((b) => b.id),
      ["b1", "b2", "b3"],
    );
    // Con la misma ruta, nada otra vez.
    const f = fuentesQueApuntan();
    assert.deepEqual(await traerSitiosPorBase(run, ENTENDIDO_DE_BASES, f), []);
    assert.equal(f.cajas.length, 0);
    // Otra ruta: el puerto sigue; la segunda base es ahora el lago, con su zona más grande. Solo el lago se pide.
    const dos = rutaDeDosBases();
    dos.bases[1].zones = dos.bases[1].zones.map((z) => ({ ...z, radius_m: 2500 }));
    writeFileSync(
      join(run, "ruta.json"),
      JSON.stringify({ entrega: dos, zonas: resolverZonas(dos, LUGARES_DE_BASES) }),
    );
    await traerSitiosPorBase(run, ENTENDIDO_DE_BASES, f);
    assert.equal(f.cajas.length, 1);
    const d = leerJson(join(run, "sitios.json")) as DeLosSitiosPorBase;
    assert.deepEqual(d.porBase!.cajas[0], antes.porBase!.cajas[0]);
    assert.ok(f.cajas[0].west > 21.5);
    assert.deepEqual(
      d.porBase!.bases!.map((b) => b.id),
      ["b1", "b2"],
    );
    for (const id of ["Q301", "Q302", "Q303"]) assert.equal(d.porBase!.deQueBase[id], "b2");
    for (const base of Object.values(d.porBase!.deQueBase)) assert.ok(["b1", "b2"].includes(base));
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

// ---------- 3 y 4. tu vuelo de ida, en su punta

/** Tu vuelo de ida para llegar el primer día, de donde sales al aeropuerto de la primera base: 120 por persona. */
function tuVueloDeLlegar(fecha: string): Vuelo {
  return {
    fuente: "yours",
    visto: VISTO_DE_BASES,
    origen: "OOO",
    destino: "AAA",
    sale: `${fecha}T07:00:00Z`,
    vuelve: null,
    aerolinea: "Otro Aire Inventado",
    numero: "OA1",
    precio: 120,
    pasajeros: 1,
    moneda: "EUR",
    escalasIda: 0,
    escalasVuelta: null,
    minutos: null,
    guardado: false,
    enlace: null,
  };
}

test("tu vuelo de ida dura en el siguiente cambio que vuelve a buscar los billetes, si casa con su punta", async () => {
  const { mesa, v, viaje } = await viajeDeTresBases();
  try {
    const llegar = porBasesDe(viaje).llegar;
    const vuelo = tuVueloDeLlegar(llegar.fecha);
    const dos = rehacer(v, {
      clases: ["flight"],
      pedido: { moment: "transport", flight: vuelo, countries: [] },
      cuando: ahora(),
    });
    await llevarHastaElFinal(dos.run, fuentesDeVariasBases(), lanzadorDeBases());
    const v2 = leerViaje(v.ficha.id, "ana", mesa);
    const conTuyo = leerVersion(v2)!.viaje as Viaje;
    const cuanto = (x: Viaje): number | null =>
      maneraPorBasesDe(
        x,
        x.maneras.find((m) => m.id === "cheapest")!,
      ).partes.llegar;
    assert.equal(cuanto(conTuyo), 240);
    // Otra ruta, con las mismas bases y las mismas fechas: los billetes se vuelven a buscar, y tu vuelo sigue.
    const pedido = { kind: UN_CAMBIO_DE_RUTA, said: "lo mismo, pero más tranquilo", before: [] };
    const tres = rehacer(v2, { clases: ["route"], pedido, cuando: ahora() });
    assert.equal((loPedidoDe(tres.run, "transport") as { flight?: Vuelo } | null)?.flight?.numero, "OA1");
    await llevarHastaElFinal(tres.run, fuentesDeVariasBases(), lanzadorDeBases());
    const nuevo = leerVersion(leerViaje(v.ficha.id, "ana", mesa))!.viaje as Viaje;
    assert.deepEqual(comprobarViaje(nuevo), []);
    assert.equal(cuanto(nuevo), 240);
    // Otra ruta que ya no entra por ese aeropuerto: tu vuelo no casa con su punta, no entra, y se dice.
    const alReves = (): EntregaDeRuta => {
      const r = entregaDeRutaDeBases();
      const [puerto, sierra, lago] = r.bases;
      return {
        ...r,
        bases: [
          { ...lago, id: "b1", nights: 3 },
          { ...sierra, id: "b2" },
          { ...puerto, id: "b3", nights: 2 },
        ],
        entry: { base: "b1", why: "the lake first" },
        exit: { base: "b3", why: "the coast last" },
        musts: [{ what: "the lake", covered: true, where_or_why: "b1: the lake anchors zone z4" }],
      };
    };
    const v3 = leerViaje(v.ficha.id, "ana", mesa);
    const cuatro = rehacer(v3, { clases: ["route"], pedido, cuando: ahora() });
    await llevarHastaElFinal(cuatro.run, fuentesDeVariasBases(), lanzadorDeBases(alReves));
    const lyv = leerJson(join(cuatro.run, "llegar_y_volver.json")) as DeLlegarYVolver;
    assert.ok(!lyv.billetes!.transportes.some((t) => t.precio.total === 240));
    const enEseRun = leerJson(join(cuatro.run, "busqueda.json")).avisos as string[];
    assert.ok(
      enEseRun.some((a) => a.includes("tu vuelo") && a.includes("no casa")),
      enEseRun.join(" | "),
    );
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

/** Un run que rehace por tu vuelo de llegar, sobre unos billetes de ida y vuelta guardados al mismo aeropuerto. */
function runConIdaYVuelta(volver: { elegido: boolean; media: boolean }): string {
  const run = mkdtempSync(join(tmpdir(), "el-dorado-tu-vuelo-"));
  const pb = basesDeLaRuta(rutaDeBases(), ENTENDIDO_DE_BASES.dates.check_in);
  const lugar = (codigo: string) => ({
    codigo,
    nombre: codigo,
    pais: null,
    punto: null,
    aeropuertos: [codigo],
    rutas: 10,
    km: null,
    porQue: "nearest" as const,
  });
  const ida = (
    origen: string,
    destino: string,
    fecha: string,
    precio: number,
    vuelve: string | null = null,
  ): Vuelo => ({
    ...tuVueloDeLlegar(fecha),
    fuente: "vuelos-inventada",
    origen,
    destino,
    vuelve,
    precio,
    guardado: true,
    numero: "AI7",
    aerolinea: "Aire Inventado",
  });
  const punta = (
    cual: "llegar" | "volver",
    base: string,
    fecha: string,
    de: string,
    a: string,
    elegido: Vuelo | null,
  ) => ({
    cual,
    base,
    fecha,
    de: [lugar(de)],
    a: [lugar(a)],
    pares: [],
    opciones: elegido === null ? [] : [elegido],
    elegido,
    media:
      volver.media && cual === "volver" ? { porViajero: 150, moneda: "EUR", dias: [], visto: VISTO_DE_BASES } : null,
    verificar: null,
  });
  const busqueda: LlegarYVolver = {
    fuente: "vuelos-inventada",
    viajeros: 2,
    moneda: "EUR",
    llegar: punta("llegar", "b1", pb.llegar.fecha, "OOO", "AAA", ida("OOO", "AAA", pb.llegar.fecha, 180)),
    volver: punta(
      "volver",
      "b3",
      pb.volver.fecha,
      "AAA",
      "OOO",
      volver.elegido ? ida("AAA", "OOO", pb.volver.fecha, 140) : null,
    ),
    idaYVuelta: {
      par: { origen: "OOO", destino: "AAA" } as never,
      opciones: [],
      elegido: ida("OOO", "AAA", pb.llegar.fecha, 250, `${pb.volver.fecha}T18:00:00Z`),
    },
    alReves: null,
    dias: 0,
    peticiones: 0,
    fuera: { escalas: 0, moneda: 0, antes: 0 },
    avisos: [],
  };
  const billetes = billetesDe(busqueda);
  assert.equal(billetes.como, "round_trip");
  writeFileSync(
    join(run, "llegar_y_volver.json"),
    JSON.stringify({ porBases: conLlegarYVolver(pb, billetes), busqueda, billetes, palancas: [], avisos: [] }),
  );
  const vuelo = tuVueloDeLlegar(pb.llegar.fecha);
  writeFileSync(
    join(run, "rehecho.json"),
    JSON.stringify({
      de: 1,
      version: 1,
      cambio: ["flight"],
      conserva: [],
      rehace: ["table"],
      pedido: { moment: "transport", flight: vuelo, countries: [] },
      cuando: ahora().toISOString(),
    }),
  );
  return run;
}

test("tu vuelo de llegar sobre una ida y vuelta: volver va con la ida que se vio para ella, y el total no baja", () => {
  const run = runConIdaYVuelta({ elegido: true, media: false });
  try {
    conTuVuelo(run, ENTENDIDO_DE_BASES);
    const lyv = leerJson(join(run, "llegar_y_volver.json")) as DeLlegarYVolver;
    const b = lyv.billetes!;
    assert.equal(b.como, "one_ways");
    assert.equal(b.llegar.length, 1);
    assert.equal(b.volver.length, 1);
    const precio = (id: string): number => b.transportes.find((t) => t.id === id)!.precio.total;
    assert.equal(precio(b.llegar[0]), 240);
    assert.equal(precio(b.volver[0]), 280);
    assert.deepEqual(lyv.porBases.volver.transportes, b.volver);
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

test("tu vuelo de llegar sobre una ida y vuelta, sin ninguna ida para volver: su media, como cuenta, y se dice", () => {
  const run = runConIdaYVuelta({ elegido: false, media: true });
  try {
    const avisos = conTuVuelo(run, ENTENDIDO_DE_BASES);
    const lyv = leerJson(join(run, "llegar_y_volver.json")) as DeLlegarYVolver;
    const b = lyv.billetes!;
    assert.deepEqual(b.volver, []);
    assert.equal(b.media.volver?.total, 300);
    assert.ok(
      avisos.some((a) => a.includes("volver") && a.includes("sin billete")),
      avisos.join(" | "),
    );
    assert.ok(lyv.avisos.some((a) => a.includes("sin billete")));
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

// ---------- 2. uno tuyo, siempre en su base

/** Un alojamiento que el viajero vio por su cuenta, junto al lago. */
const TUYO_DEL_LAGO: Alojamiento = {
  fuente: "inventada",
  visto: VISTO_DE_BASES,
  id: "tuyo-lago",
  nombre: "Casa Tuya del Lago Inventada",
  lat: 11.6,
  lon: 22.006,
  nota: 9.5,
  opiniones: 320,
  estrellas: 4,
  tipo: "hotel",
};

/** Las fuentes de varias bases con el tuyo del lago, que se encuentra por su nombre y tiene precio. */
function fuentesConElTuyo(): Fuentes {
  const f = fuentesDeVariasBases();
  const camas = f.alojamiento;
  return {
    ...f,
    alojamiento: {
      ...camas,
      async precios(ids, e) {
        const suyos = await camas.precios(
          ids.filter((id) => id !== TUYO_DEL_LAGO.id),
          e,
        );
        if (!ids.includes(TUYO_DEL_LAGO.id)) return suyos;
        const [uno] = await camas.precios(["z4-h1"], e);
        return [...suyos, { ...uno, id: TUYO_DEL_LAGO.id, total: 90 }];
      },
      async porNombre(nombre) {
        return nombre.toLowerCase().includes("casa tuya") ? [{ ...TUYO_DEL_LAGO }] : [];
      },
    },
  };
}

test("uno tuyo nunca entra en otra ciudad al cambiar la ruta: va a la base que le toca o se queda fuera, y se dice", async () => {
  const { mesa, v } = await viajeDeTresBases();
  try {
    const f = fuentesConElTuyo();
    const t = await prepararElTuyo(v, { lodging: "Casa Tuya del Lago", hoy: ahora() }, f.alojamiento);
    assert.equal(t.ficha.tuyo?.base, "b3");
    const hecho = abrirConElTuyo(v, t, ahora());
    await llevarHastaElFinal(hecho.run, f, lanzadorDeBases());
    const v2 = leerViaje(v.ficha.id, "ana", mesa);
    // Otra ruta: la sierra pasa a ser la tercera base, con las mismas noches que tenía el lago; el lago, la segunda.
    const otraRuta = (): EntregaDeRuta => {
      const r = entregaDeRutaDeBases();
      const [puerto, sierra, lago] = r.bases;
      return {
        ...r,
        bases: [puerto, { ...lago, id: "b2" }, { ...sierra, id: "b3" }],
        exit: { base: "b3", why: "the mountains last" },
        musts: [{ what: "the lake", covered: true, where_or_why: "b2: the lake anchors zone z4" }],
      };
    };
    const pedido = { kind: UN_CAMBIO_DE_RUTA, said: "el lago antes que la sierra", before: [] };
    const tres = rehacer(v2, { clases: ["route"], pedido, cuando: ahora() });
    await llevarHastaElFinal(tres.run, f, lanzadorDeBases(otraRuta));
    const bases = leerJson(join(tres.run, "dormir_por_base.json")).bases as {
      base: string;
      nombre: string;
      busqueda: { finalistas: { alojamiento: { id: string } }[] };
    }[];
    const conElTuyo = bases.filter((b) => b.busqueda.finalistas.some((x) => x.alojamiento.id === TUYO_DEL_LAGO.id));
    // No entra en la sierra, que tiene ahora sus mismas fechas; y en el lago, de otras fechas, su precio no vale.
    assert.deepEqual(
      conElTuyo.map((b) => b.base),
      [],
    );
    const avisos = leerJson(join(tres.run, "busqueda.json")).avisos as string[];
    assert.ok(
      avisos.some((a) => a.includes(TUYO_DEL_LAGO.nombre)),
      avisos.join(" | "),
    );
    // Con la misma ruta, sí sigue en el lago.
    const v3 = leerViaje(v.ficha.id, "ana", mesa);
    const cuatro = rehacer(v3, { clases: ["route"], pedido, cuando: ahora() });
    await llevarHastaElFinal(cuatro.run, f, lanzadorDeBases());
    const otraVez = leerJson(join(cuatro.run, "dormir_por_base.json")).bases as typeof bases;
    assert.ok(otraVez[2].busqueda.finalistas.some((x) => x.alojamiento.id === TUYO_DEL_LAGO.id));
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

test("los tuyos por base: el de su base si sigue cerca; si no, el de la base que le toca; y si ninguna, fuera", () => {
  const pb = basesDeLaRuta(rutaDeBases(), ENTENDIDO_DE_BASES.dates.check_in);
  const zonas = rutaDeBases().zonas;
  const ficha = (base: string | undefined, lat: number, lon: number) =>
    ({
      alojamiento: { ...TUYO_DEL_LAGO, lat, lon },
      tuyo: { pedido: "x", cuando: VISTO_DE_BASES, noCumple: [], ...(base === undefined ? {} : { base }) },
    }) as unknown as Ficha;
  // Junto al lago y puesto en el lago: en el lago.
  assert.deepEqual(Object.keys(losTuyosPorBase([ficha("b3", 11.6, 22.006)], pb.bases, zonas).deLaBase), ["b3"]);
  // Puesto en la segunda, que ya no queda cerca: va a la que le toca por dónde está, y se dice.
  const movido = losTuyosPorBase([ficha("b2", 11.6, 22.006)], pb.bases, zonas);
  assert.equal(movido.deLaBase.b3?.[0].tuyo?.base, "b3");
  assert.equal(movido.avisos.length, 1);
  // Lejos de todas: fuera, y se dice.
  const lejos = losTuyosPorBase([ficha("b3", 14, 25)], pb.bases, zonas);
  assert.deepEqual(lejos.deLaBase, {});
  assert.equal(lejos.avisos.length, 1);
  // Sin base (de un viaje de una base): la que le toca por dónde está.
  assert.deepEqual(Object.keys(losTuyosPorBase([ficha(undefined, 11.6, 22.006)], pb.bases, zonas).deLaBase), ["b3"]);
});

// ---------- 5. una captura sin código de aeropuerto

test("una captura que casa por el nombre de la base lleva el aeropuerto que la casa conoce, o no entra", () => {
  const puntas = (codigoDeLaBase: string) => ({
    llegar: {
      fecha: "2027-04-10",
      salida: [{ codigo: "OOO", nombre: "Origen Inventado" }],
      llegada: [{ codigo: codigoDeLaBase, nombre: "Puerto Inventado" }],
    },
    volver: {
      fecha: "2027-04-17",
      salida: [{ codigo: "CCC", nombre: "Lago Inventado" }],
      llegada: [{ codigo: "OOO", nombre: "Origen Inventado" }],
    },
    moneda: "EUR",
    paraCuantos: null,
  });
  const alPuerto = entregaDelLector((e) => {
    e.outbound = {
      ...tramoInventado("OOO", "AAA", "2027-04-10", "09:15"),
      to: { code: "unknown", name: "Puerto Inventado" },
    };
    e.return = "none";
  }) as EntregaDeLaCaptura;
  // Sin ningún aeropuerto sabido en esa punta, no entra: un billete sin aeropuerto no se puede cerrar.
  assert.deepEqual(casaConUnaPunta(alPuerto, puntas("")), { casa: false, porQue: ["other_places"] });
  // Con el que la casa conoce para esa punta, entra con él.
  const r = casaConUnaPunta(alPuerto, puntas("AAA"));
  assert.equal(r.casa && r.destino, "AAA");
  assert.equal(r.casa && r.origen, "OOO");
});

test("cerrar nunca pide a la fuente de vuelos con un aeropuerto vacío: ese billete queda sin saber", async () => {
  const v = viajeDeBasesConCapas();
  const vuelta = v.transportes.find((t) => t.id === "t-vuelta")!;
  const sinAeropuerto: Viaje = {
    ...v,
    transportes: v.transportes.map((t) => (t.id === vuelta.id ? { ...t, a: "" } : t)),
  };
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-cerrar-sin-aeropuerto-"));
  try {
    const t = abrirViaje({ dueno: "u-1", entendido: ENTENDIDO_DE_BASES, mesa, cuando: ahora() });
    pasar(t, "confirmed", ahora());
    const run = nuevoRun(t, ahora());
    writeFileSync(join(run, "viaje.json"), JSON.stringify(sinAeropuerto));
    writeFileSync(join(run, "sucesos.json"), JSON.stringify([]));
    guardarVersion(t, 1, "first", ahora());
    const pedidos: { origen: string; destino: string }[] = [];
    const fuentes: FuentesDelCierre = {
      transporte: {
        nombre: "inventada",
        lugares: async () => ({ aeropuertos: [], ciudades: [] }),
        fechas: async (x) => {
          pedidos.push({ origen: x.origen, destino: x.destino });
          return [];
        },
      },
      comprobar: async () => "ok",
    };
    const c = nuevoCierre(t, ahora());
    elegir(t, c.carpeta, "cheapest", ahora());
    await llevarElCierre(t, c, { fuentes, lanzador: null, ahora });
    assert.ok(pedidos.length > 0);
    assert.ok(
      pedidos.every((p) => p.origen !== "" && p.destino !== ""),
      JSON.stringify(pedidos),
    );
    const precios = leerJson(join(c.carpeta, "precios.json"));
    assert.equal(precios.dados[vuelta.id], "unknown");
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});
