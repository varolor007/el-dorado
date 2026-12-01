// La primera mitad del 15.7, con el caso inventado de tres bases: moverte allí con la cama de cada día, el ferri que
// llega después de la tabla, el presupuesto con los traslados (uno sin precio), cerrar con un alojamiento que cambió
// de precio en una base, la guía por base, y que un viaje de una base no cambia.

import { lineaDeLosTraslados } from "../../web/src/lib/reservar.ts";
import { trasladoEnGoogleMaps } from "../../agent/tools/enlaces.ts";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { puertaCuaderno, puertaGuia, type EntregaDeLaGuia } from "../../agent/gates/puerta_guia.ts";
import { puertaMoverse } from "../../agent/gates/puerta_moverse.ts";
import {
  cierreDeCara,
  elegir,
  FalloAlCerrar,
  llevarElCierre,
  type FuentesDelCierre,
} from "../../agent/launcher/cerrar.ts";
import { materialDeLaGuia, pedirGuia } from "../../agent/launcher/guia.ts";
import {
  abrirViaje,
  guardarVersion,
  leerVersion,
  leerViaje,
  nuevoCierre,
  nuevoRun,
  pasar,
  ultimoCierre,
  type ViajeEnLaMesa,
} from "../../agent/launcher/mesa.ts";
import { conElFerriDeAhora } from "../../agent/launcher/varias_bases.ts";
import { avisosDelFerriDeAhora } from "../../agent/scripts/monta_viaje.ts";
import { ferrisDeAhora, modosConLaTabla, partesDeUnaFila } from "../../agent/scripts/tabla_por_bases.ts";
import { MOVERSE } from "../../agent/launcher/capa_moverse.ts";
import { comprobarViaje, maneraPorBasesDe, porBasesDe, type Viaje } from "../../agent/output/viaje.ts";
import { paraEnsenarMoverse } from "../../agent/scripts/capa_moverse.ts";
import { piezasDe } from "../../agent/scripts/cierre.ts";
import { montarCuaderno, pintarCuaderno } from "../../agent/scripts/cuaderno.ts";
import { paraLaGuia } from "../../agent/scripts/guia.ts";
import {
  camaDelDia,
  cuentaDeMoverseDelViaje,
  presupuestoDe,
  trayectosQueNoSeAndan,
} from "../../agent/scripts/presupuesto.ts";
import type { FuenteAlojamiento, FuenteTransporte, Precio } from "../../agent/tools/fuentes/tipos.ts";
import { ENTENDIDO_DE_BASES, viajeDeBasesInventado } from "../cases/inventado/bases.ts";
import {
  entregaDeMoverseDeBases,
  PAGINA_DEL_FERRI,
  PAGINA_DEL_PRIMER_TRASLADO,
  viajeDeBasesConCapas,
} from "../cases/inventado/capas_por_base.ts";
import { entregaDeLaGuia } from "../cases/inventado/guia.ts";
import { viajeInventado } from "../cases/inventado/viaje.ts";

const parte = (v: Viaje, manera: string, cual: string) =>
  v.presupuesto!.maneras.find((m) => m.manera === manera)!.partes.find((p) => p.parte === cual)!;

/** El enlace al trayecto de una base a otra en Google Maps, el que arma la casa para el coche y el transporte. */
const enMapas = (v: Viaje, de: string, a: string, modo: "car" | "transit"): string =>
  trasladoEnGoogleMaps(
    v.porBases!.bases.find((b) => b.id === de)!.punto,
    v.porBases!.bases.find((b) => b.id === a)!.punto,
    modo,
  );
// 1. Moverte allí, con la cama de cada día.

test("moverte allí: cada día sale de la cama de su base, y el del traslado, de la base a la que llegas", () => {
  const v = viajeDeBasesConCapas();
  const m = v.maneras.find((x) => x.id === "cheapest")!;
  const cama = camaDelDia(v, m);
  const punto = (id: string) => v.alojamientos.find((a) => a.id === id)!.punto;
  assert.deepEqual(cama("2027-04-11"), punto("a-b1-1"));
  // El 13 se cambia del puerto a la sierra: se duerme en la sierra.
  assert.deepEqual(cama("2027-04-13"), punto("a-b2-1"));
  assert.deepEqual(cama("2027-04-16"), punto("a-b3-1"));
  // Los trayectos de una base son solo sus días.
  const deLaSierra = trayectosQueNoSeAndan(v, m, "b2").map((d) => d.fecha);
  assert.deepEqual(deLaSierra, ["2027-04-13", "2027-04-14"]);
});

test("moverte allí va base a base: un abono no cubre días de dos bases, y su total es la suma de las bases", () => {
  const v = viajeDeBasesConCapas();
  const m = v.maneras.find((x) => x.id === "cheapest")!;
  const p = parte(v, "cheapest", "getting_around");
  assert.deepEqual(
    p.porBase!.map((b) => b.base),
    ["b1", "b2", "b3"],
  );
  let suma = 0;
  for (const b of porBasesDe(v).bases) {
    const c = cuentaDeMoverseDelViaje(v, m, v.moverse, b.id);
    for (const persona of c.grupo.porPersona)
      for (const compra of persona.compras) for (const dia of compra.dias) assert.ok(b.dias.includes(dia));
    assert.equal(p.porBase!.find((x) => x.base === b.id)!.total, c.grupo.total);
    suma += c.grupo.total ?? 0;
  }
  assert.equal(p.total, Math.round(suma * 100) / 100);
});

test("llegar: del aeropuerto de llegar a la zona de la primera base, y de la de la última al de volver", () => {
  const v = viajeDeBasesConCapas();
  // La más barata duerme en z1 y en z4: autobús de 5 y de 7 por persona, para dos.
  const barata = parte(v, "cheapest", "arrival");
  assert.equal(barata.total, 24);
  assert.equal(barata.faltan, 0);
  // La mejor duerme en el cabo (z2), adonde no va ninguna manera de llegar: esa punta falta, y se dice.
  const mejor = parte(v, "best_value", "arrival");
  assert.equal(mejor.total, 14);
  assert.equal(mejor.faltan, 1);
});

test("de una base a otra: el de moverse lo trae en la forma del viaje, y la puerta 11, solo a la siguiente", () => {
  const e = entregaDeMoverseDeBases();
  const ensenado = paraEnsenarMoverse(e);
  assert.deepEqual(
    ensenado.entreBases!.map((x) => [x.deBase, x.aBase, x.modo, x.minutos]),
    [["b2", "b3", "ferry", 70]],
  );
  const material = { hoy: "2027-01-10", zonas: ["z1", "z2", "z3", "z4"], bases: ["b1", "b2", "b3"], llegada: null };
  const deLaSiguiente = (x: typeof e): string[] =>
    puertaMoverse(x, material)
      .rojos.filter((r) => /siguiente/.test(r.que))
      .map((r) => r.donde);
  assert.deepEqual(deLaSiguiente(e), []);
  const saltando = structuredClone(e);
  saltando.between_bases[0].from_base = "b1";
  assert.deepEqual(deLaSiguiente(saltando), ["between_bases[0]"]);
  // Un viaje de una base no lo trae: sale como antes.
  assert.equal("entreBases" in paraEnsenarMoverse({ ...e, between_bases: [] }), false);
});

test("el ferri que el de moverse entrega después de la tabla entra en el traslado, sin cambiar ninguna manera", () => {
  const run = mkdtempSync(join(tmpdir(), "el-dorado-ferri-"));
  try {
    const v = viajeDeBasesInventado();
    const antes = structuredClone(v.porBases!);
    // Sin la capa, nada cambia.
    assert.deepEqual(conElFerriDeAhora(run, ENTENDIDO_DE_BASES, antes), antes);
    writeFileSync(join(run, MOVERSE), JSON.stringify({ entregas: [entregaDeMoverseDeBases()] }));
    const despues = conElFerriDeAhora(run, ENTENDIDO_DE_BASES, antes);
    const ferri = despues.traslados[1].modos.find((m) => m.modo === "ferry")!;
    assert.equal(ferri.minutos, 70);
    assert.deepEqual(ferri.coste, { importe: 30, moneda: "EUR" });
    assert.equal(ferri.origen?.enlace, PAGINA_DEL_FERRI);
    // El primer traslado no tiene ferri del de moverse: sigue igual.
    assert.deepEqual(despues.traslados[0], antes.traslados[0]);
    // Las maneras siguen con su modo y su total, que son los que vio el que cruza.
    const conElFerri: Viaje = { ...v, porBases: despues };
    for (const m of v.maneras) assert.deepEqual(maneraPorBasesDe(conElFerri, m), m.porBases);
    assert.deepEqual(comprobarViaje(conElFerri), []);
    // Un ferri ya sabido no se cambia por otro que llegue después.
    const otra = entregaDeMoverseDeBases();
    otra.between_bases[0].minutes = 20;
    writeFileSync(join(run, MOVERSE), JSON.stringify({ entregas: [otra] }));
    assert.equal(
      conElFerriDeAhora(run, ENTENDIDO_DE_BASES, despues).traslados[1].modos.find((m) => m.modo === "ferry")!.minutos,
      70,
    );
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

test("el ferri que llega tarde pasa a ser el modo de las maneras que no tenían ninguno, suma y se dice", () => {
  const run = mkdtempSync(join(tmpdir(), "el-dorado-ferri-"));
  try {
    const v = viajeDeBasesInventado();
    const antes = structuredClone(v.porBases!);
    // Lo que vio la tabla: el primer traslado en coche; del segundo, ningún modo sabido.
    const tabla = {
      by_bases: {
        transfers: [
          { id: "b1>b2", mode: "car" },
          { id: "b2>b3", mode: "unknown" },
        ],
      },
    };
    assert.deepEqual(
      modosConLaTabla(antes, tabla as never).map((x) => x.modo),
      ["car", null],
    );
    writeFileSync(join(run, MOVERSE), JSON.stringify({ entregas: [entregaDeMoverseDeBases()] }));
    const despues = conElFerriDeAhora(run, ENTENDIDO_DE_BASES, antes);
    // Con el ferri de ahora, con su página: va en ferri donde no había modo; donde lo había, no cambia.
    const modos = modosConLaTabla(despues, tabla as never);
    assert.deepEqual(
      modos.map((x) => x.modo),
      ["car", "ferry"],
    );
    assert.deepEqual(ferrisDeAhora(despues, tabla as never), ["b2>b3"]);
    // Su precio suma: el coche del primero (60) y el ferri (30), y no falta ninguno.
    const partes = partesDeUnaFila([{ base: "b1", total: 100 }], despues, v.transportes, "EUR", modos);
    assert.deepEqual([partes.traslados, partes.trasladosSinSumar], [90, []]);
    // Y se dice, en el idioma del viajero.
    assert.match(avisosDelFerriDeAhora("es", despues, ["b2>b3"])[0], /Sierra Inventada a Lago Inventado.*ferri/);
    // Donde la tabla ya tenía un modo para ese traslado, el ferri no lo cambia.
    const conCoche = {
      by_bases: {
        transfers: [
          { id: "b1>b2", mode: "car" },
          { id: "b2>b3", mode: "car" },
        ],
      },
    };
    assert.deepEqual(
      modosConLaTabla(despues, conCoche as never).map((x) => x.modo),
      ["car", "car"],
    );
    assert.deepEqual(ferrisDeAhora(despues, conCoche as never), []);
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

// 2. El presupuesto con los traslados.

test("el presupuesto suma los traslados que se saben y cuenta el que no tiene precio, base a base", () => {
  const v = viajeDeBasesConCapas();
  assert.deepEqual(comprobarViaje(v), []);
  // La más barata: transporte (22) y coche (70), los dos con precio.
  const barata = parte(v, "cheapest", "transfers");
  assert.deepEqual([barata.origen, barata.total, barata.faltan], ["computed", 92, 0]);
  // La distinta no sabe cómo va del segundo traslado: suma el primero (60) y cuenta uno que falta.
  const distinta = parte(v, "different", "transfers");
  assert.deepEqual([distinta.total, distinta.faltan], [60, 1]);
  // Del primero, el enlace al trayecto en coche que arma la casa.
  assert.deepEqual(
    distinta.fuentes.map((f) => f.url),
    [enMapas(v, "b1", "b2", "car")],
  );
  assert.ok(barata.fuentes.some((f) => f.url === PAGINA_DEL_PRIMER_TRASLADO));
  // Dormir, con lo de cada base; el total de la manera, la suma de sus partes.
  const dormir = parte(v, "different", "lodging");
  assert.deepEqual(
    dormir.porBase!.map((b) => [b.base, b.total]),
    [
      ["b1", 300],
      ["b2", 130],
      ["b3", 240],
    ],
  );
  for (const m of v.presupuesto!.maneras)
    assert.equal(m.total, Math.round(m.partes.reduce((s, p) => s + (p.total ?? 0), 0) * 100) / 100);
});

test("un viaje de una base no cambia: sin traslados, sin lo de cada base y con la cama de siempre", () => {
  const v = viajeInventado();
  const p = presupuestoDe(v, {});
  for (const m of p.maneras) {
    assert.deepEqual(
      m.partes.map((x) => x.parte),
      ["lodging", "transport", "arrival", "getting_around", "tickets"],
    );
    for (const x of m.partes) assert.equal(x.porBase, undefined);
  }
  const m = v.maneras[0];
  const cama = v.alojamientos.find((a) => a.id === m.alojamiento)!.punto;
  for (const d of v.dias) assert.deepEqual(camaDelDia(v, m)(d.fecha), cama);
  assert.equal(
    piezasDe(v, m).every((x) => x.base === undefined),
    true,
  );
  const dado = paraLaGuia(v, null, m);
  assert.equal(dado.stay.bases, undefined);
  assert.equal(dado.stay.transport_back, undefined);
  assert.ok(dado.days.every((d) => d.base === undefined));
});

// 3. Cerrar un viaje de varias bases.

const AHORA = "2027-01-12T10:00:00.000Z";
const PRECIOS_DE_HOY: Record<string, number> = { "a-b1-1": 210, "a-b2-1": 150, "a-b3-1": 150 };

function alojamientoPorBase(pedidas: { id: string; entrada: string; salida: string }[]): FuenteAlojamiento {
  return {
    nombre: "inventada",
    lista: async () => [],
    detalle: async () => {
      throw new Error("no hace falta");
    },
    opiniones: async () => [],
    precios: async (ids, e) => {
      pedidas.push({ id: ids[0], entrada: e.entrada, salida: e.salida });
      const p: Precio = {
        fuente: "inventada",
        visto: AHORA,
        id: ids[0],
        total: PRECIOS_DE_HOY[ids[0]],
        tasasAparte: 0,
        moneda: "EUR",
        habitacion: "Doble",
        idHabitacion: null,
        regimen: null,
        cancelable: true,
        entrada: e.entrada,
        salida: e.salida,
        adultos: e.adultos,
        habitaciones: e.habitaciones,
        vendedor: "inventada",
        enlace: null,
      };
      return [p];
    },
  };
}

/** Los dos vuelos de ida, al mismo precio que se vieron. */
function vuelosDeIda(v: Viaje): FuenteTransporte {
  return {
    nombre: "inventada",
    lugares: async () => ({ aeropuertos: [], ciudades: [] }),
    fechas: async (t) => {
      const b = v.transportes.find((x) => x.de === t.origen && x.a === t.destino)!;
      return [
        {
          fuente: "inventada",
          visto: AHORA,
          origen: b.de,
          destino: b.a,
          sale: b.sale,
          vuelve: null,
          aerolinea: "inventada",
          numero: "1",
          precio: b.precio.total / 2,
          pasajeros: 1,
          moneda: "EUR",
          escalasIda: 0,
          escalasVuelta: 0,
          minutos: 120,
          minutosIda: 120,
          guardado: false,
          enlace: null,
        },
      ];
    },
  };
}

function enLaMesa(v: Viaje): { mesa: string; t: ViajeEnLaMesa } {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-cerrar-bases-"));
  const t = abrirViaje({ dueno: "u-1", entendido: ENTENDIDO_DE_BASES, mesa, cuando: new Date("2027-01-10T09:00:00Z") });
  pasar(t, "confirmed", new Date("2027-01-10T09:00:00Z"));
  const run = nuevoRun(t, new Date("2027-01-10T09:00:00Z"));
  writeFileSync(join(run, "viaje.json"), JSON.stringify(v));
  writeFileSync(join(run, "sucesos.json"), JSON.stringify([]));
  guardarVersion(t, 1, "first", new Date("2027-01-10T10:00:00Z"));
  return { mesa, t };
}

test("cerrar con varias bases: cada alojamiento a su precio de hoy en sus fechas, y lo que cambió", async () => {
  const v = viajeDeBasesConCapas();
  const { mesa, t } = enLaMesa(v);
  try {
    const pedidas: { id: string; entrada: string; salida: string }[] = [];
    const comprobados: string[] = [];
    const fuentes: FuentesDelCierre = {
      alojamiento: alojamientoPorBase(pedidas),
      transporte: vuelosDeIda(v),
      comprobar: async (url) => {
        comprobados.push(url);
        return "ok";
      },
    };
    const c = nuevoCierre(t, new Date(AHORA));
    elegir(t, c.carpeta, "cheapest", new Date(AHORA));
    const al = { fuentes, lanzador: null, ahora: () => new Date(AHORA) };
    // La sierra sube de 130 a 150: un 4 %, que no pide el sí del viajero.
    const r = await llevarElCierre(t, c, al);
    assert.equal(r.etapa, "done", readFileSync(join(c.carpeta, "puerta8.json"), "utf8"));
    // Cada alojamiento, con las noches de su base.
    assert.deepEqual(pedidas, [
      { id: "a-b1-1", entrada: "2027-04-10", salida: "2027-04-13" },
      { id: "a-b2-1", entrada: "2027-04-13", salida: "2027-04-15" },
      { id: "a-b3-1", entrada: "2027-04-15", salida: "2027-04-17" },
    ]);
    const cerrado = leerVersion(leerViaje(t.ficha.id, "u-1", mesa))!.viaje as Viaje;
    const cierre = cerrado.cierre!;
    assert.deepEqual(
      cierre.precios.map((p) => [p.ref, p.cambio, p.diferencia]),
      [
        ["a-b1-1", "same", 0],
        ["a-b2-1", "up", 20],
        ["a-b3-1", "same", 0],
        ["t-ida", "same", 0],
        ["t-vuelta", "same", 0],
      ],
    );
    // El total de hoy: las piezas de hoy y los traslados que se saben, que no se vuelven a pedir.
    const m = v.maneras.find((x) => x.id === "cheapest")!;
    assert.equal(cierre.total.antes, m.total);
    assert.equal(cierre.total.hoy, m.total + 20);
    // En Reservar, las líneas suman el total: cada pieza a su precio de hoy y una línea con los traslados, que no se
    // reservan.
    const linea = lineaDeLosTraslados(cerrado, cierre);
    assert.ok(linea !== null && linea.total > 0);
    assert.equal(
      Math.round((cierre.precios.reduce((s, p) => s + p.hoy!.total, 0) + linea.total) * 100) / 100,
      cierre.total.hoy,
    );
    assert.equal(lineaDeLosTraslados(viajeInventado(), cierre), null);
    // Los traslados, con su enlace, comprobado, y sin reservar ninguno.
    assert.deepEqual(
      cierre.traslados!.map((x) => [x.traslado, x.modo, x.enlace, x.comprobado]),
      [
        ["b1>b2", "transit", PAGINA_DEL_PRIMER_TRASLADO, "ok"],
        ["b2>b3", "car", enMapas(v, "b2", "b3", "car"), "ok"],
      ],
    );
    assert.ok(comprobados.includes(PAGINA_DEL_PRIMER_TRASLADO));
    assert.ok(cierre.reservas.every((x) => x.que !== ("transfer" as string)));
    // Los mapas: cada día desde la cama de su base, y el alojamiento de cada base.
    const sierra = v.alojamientos.find((a) => a.id === "a-b2-1")!.punto;
    const dia14 = cierre.mapas.dias.find((d) => d.fecha === "2027-04-14")!;
    assert.ok(dia14.url!.includes(`origin=${sierra.lat},${sierra.lon}`));
    assert.equal(cierre.mapas.porBase!.length, 3);
    assert.deepEqual(comprobarViaje(cerrado), []);
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

test("cerrar con varias bases: si una base sube mucho, se pregunta, y la web lo ve base a base", async () => {
  const v = viajeDeBasesConCapas();
  const { mesa, t } = enLaMesa(v);
  const antes = PRECIOS_DE_HOY["a-b2-1"];
  PRECIOS_DE_HOY["a-b2-1"] = 400;
  try {
    const fuentes: FuentesDelCierre = { alojamiento: alojamientoPorBase([]), transporte: vuelosDeIda(v) };
    const c = nuevoCierre(t, new Date(AHORA));
    elegir(t, c.carpeta, "cheapest", new Date(AHORA));
    const r = await llevarElCierre(t, c, { fuentes, lanzador: null, ahora: () => new Date(AHORA) });
    assert.equal(r.etapa, "yours");
    const cara = cierreDeCara(leerViaje(t.ficha.id, "u-1", mesa), ultimoCierre(t)!);
    const precios = cara.prices as { ref: string; base?: string; change: string }[];
    assert.deepEqual(
      precios.map((p) => [p.ref, p.base ?? null, p.change]),
      [
        ["a-b1-1", "b1", "same"],
        ["a-b2-1", "b2", "up"],
        ["a-b3-1", "b3", "same"],
        ["t-ida", null, "same"],
        ["t-vuelta", null, "same"],
      ],
    );
  } finally {
    PRECIOS_DE_HOY["a-b2-1"] = antes;
    rmSync(mesa, { recursive: true, force: true });
  }
});

test("cerrar con varias bases: otro alojamiento u otro billete en una base todavía no se aplica", () => {
  const v = viajeDeBasesConCapas();
  const { mesa, t } = enLaMesa(v);
  try {
    const c = nuevoCierre(t, new Date(AHORA));
    assert.throws(
      () => elegir(t, c.carpeta, "cheapest", new Date(AHORA), { alojamiento: "a-b1-2" }),
      (e: unknown) => e instanceof FalloAlCerrar && e.message === "bad_lodging",
    );
    // El suyo, sí: es el de la manera.
    elegir(t, c.carpeta, "cheapest", new Date(AHORA), { alojamiento: "a-b1-1" });
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

// 4. La guía, por base.

test("la guía, por base: lo que se le da al que escribe y el cuaderno, con su puerta en verde", async () => {
  const v = viajeDeBasesConCapas();
  const { mesa, t } = enLaMesa(v);
  try {
    const fuentes: FuentesDelCierre = { alojamiento: alojamientoPorBase([]), transporte: vuelosDeIda(v) };
    const c = nuevoCierre(t, new Date(AHORA));
    elegir(t, c.carpeta, "cheapest", new Date(AHORA));
    assert.equal((await llevarElCierre(t, c, { fuentes, lanzador: null, ahora: () => new Date(AHORA) })).etapa, "done");
    const enLaMesa2 = leerViaje(t.ficha.id, "u-1", mesa);
    const m = materialDeLaGuia(enLaMesa2, pedirGuia(enLaMesa2, { hoy: new Date(AHORA) }));
    const dado = m.dado;
    // Cada base con sus noches, su alojamiento y cómo se llega desde la anterior.
    assert.deepEqual(
      dado.stay.bases!.map((b) => [b.id, b.nights, b.lodging, b.from_previous?.mode ?? null]),
      [
        ["b1", 3, "Pensión del Muelle Inventada", null],
        ["b2", 2, "Albergue de la Sierra Inventado", "transit"],
        ["b3", 2, "Casa del Pueblo Inventada", "car"],
      ],
    );
    assert.equal(dado.stay.transport_back !== "unknown" && dado.stay.transport_back?.from, "CCC");
    assert.deepEqual(
      dado.days.map((d) => d.base),
      ["b1", "b1", "b1", "b2", "b2", "b3", "b3", "b3"],
    );
    const escrita = entregaDeLaGuia(dado) as unknown as EntregaDeLaGuia;
    assert.deepEqual(puertaGuia(escrita, m).rojos, []);
    const cuaderno = montarCuaderno(m.viaje, dado, escrita, { manera: "cheapest", hecha: new Date(AHORA) });
    assert.deepEqual(puertaCuaderno(cuaderno, m.viaje).rojos, []);
    assert.deepEqual(
      cuaderno.bases!.map((b) => [b.nombre, b.dias, b.duermes?.nombre, b.desdeLaAnterior?.enlace ?? null]),
      [
        ["Puerto Inventado", [1, 2, 3], "Pensión del Muelle Inventada", null],
        ["Sierra Inventada", [4, 5], "Albergue de la Sierra Inventado", PAGINA_DEL_PRIMER_TRASLADO],
        ["Lago Inventado", [6, 7, 8], "Casa del Pueblo Inventada", enMapas(v, "b2", "b3", "car")],
      ],
    );
    // Lo que te conviene, base a base; dónde se reserva, cada pieza.
    assert.equal(cuaderno.conviene, null);
    assert.ok(cuaderno.bases!.every((b) => b.conviene !== null));
    assert.deepEqual(
      cuaderno.reservas.map((r) => [r.que, r.ref]),
      [
        ["stay", "a-b1-1"],
        ["stay", "a-b2-1"],
        ["stay", "a-b3-1"],
      ],
    );
    assert.equal(cuaderno.vuelves?.de, "CCC");
    // La puerta caza una base cambiada.
    const otra = structuredClone(cuaderno);
    otra.bases![1].duermes!.nombre = "Otro sitio";
    assert.ok(puertaCuaderno(otra, m.viaje).rojos.some((r) => r.donde === "bases"));
    const html = pintarCuaderno(cuaderno);
    for (const nombre of ["Base a base", "Sierra Inventada", "Albergue de la Sierra Inventado", "Cómo vuelves"])
      assert.ok(html.includes(nombre), nombre);
    assert.ok(html.includes(PAGINA_DEL_PRIMER_TRASLADO));
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

test("el caso grabado de las capas es coherente consigo mismo y lleva las dos palancas de llegar y volver", () => {
  const v = viajeDeBasesConCapas();
  assert.deepEqual(comprobarViaje(v), []);
  // Cada alojamiento dice su zona por su nombre, el de la ruta: nunca su id.
  const nombres = new Set(v.zonasDeLaRuta!.map((z) => z.nombre));
  for (const a of v.alojamientos) assert.ok(a.zona != null && nombres.has(a.zona), `${a.id}: ${a.zona}`);
  // El ferri que trae el de moverse entra en su traslado, como lo hace la casa: el día y «Allí» dicen lo mismo.
  const ferri = v.porBases!.traslados[1].modos.find((m) => m.modo === "ferry")!;
  const dicho = v.moverse!.entreBases!.find((x) => x.modo === "ferry")!;
  assert.equal(ferri.minutos, dicho.minutos);
  assert.equal(ferri.origen?.enlace, PAGINA_DEL_FERRI);
  assert.ok(ferri.coste !== null);
  // Las palancas de entrar por un sitio y salir por otro, y de cambiar el orden de la ruta.
  assert.deepEqual(v.palancas.map((p) => p.clase).sort(), ["open_jaw", "route_order"]);
});
