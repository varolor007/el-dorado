// Las pruebas de las tres maneras con varias bases (15.6): el viaje de tres bases de punta a punta, de lo entendido
// al viaje montado, con fuentes de mentira y asientos de mentira; una base sin cama; un traslado sin medir; las tres
// maneras y sus totales, a mano; la puerta 6 con varias bases; y las palancas que dejan de esperar. Sin internet y sin
// gastar.

import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { PALANCAS, palancasDelViaje } from "../../agent/data/palancas.ts";
import { casaConUnaPunta, type EntregaDeLaCaptura } from "../../agent/gates/puerta_captura.ts";
import { puertaCruce } from "../../agent/gates/puerta_cruce.ts";
import { sitiosQueSeDanPorBase } from "../../agent/launcher/dias_por_base.ts";
import { sigue, type Estado, type Fuentes } from "../../agent/launcher/investigar.ts";
import { puestosDe } from "../../agent/launcher/puesto.ts";
import { comprobarViaje, partesDeLaManera, totalDeLasPartes, type Viaje } from "../../agent/output/viaje.ts";
import { basesDeLaRuta } from "../../agent/scripts/bases.ts";
import type { Busqueda } from "../../agent/scripts/busqueda_alojamiento.ts";
import type { Tabla } from "../../agent/scripts/formas.ts";
import { montarTablaPorBases } from "../../agent/scripts/tabla_por_bases.ts";
import { fuentesInventadas, leerJson, runNuevo, trabaja, type Objeto } from "../cases/inventado/asientos.ts";
import { ENTENDIDO_DE_BASES, entregaDeRutaDeBases, rutaDeBases } from "../cases/inventado/bases.ts";
import { entregaDelLector, tramoInventado } from "../cases/inventado/captura.ts";
import { entregaDeCruce } from "../cases/inventado/investigacion.ts";
import { entregaDeSitiosPorBase, fuentesDeVariasBases } from "../cases/inventado/varias_bases.ts";

/** Pone en `entrega` otra entrega entera: así un asiento de mentira entrega lo de varias bases. */
function cambiaPor(entrega: Objeto, otra: object): void {
  for (const k of Object.keys(entrega)) delete entrega[k];
  Object.assign(entrega, otra);
}

/** Lleva un viaje de varias bases hasta el final o hasta que pare, con cada asiento de mentira trabajando. */
async function investigaConBases(
  run: string,
  fuentes: () => Fuentes = () => fuentesDeVariasBases(),
): Promise<{ estado: Estado; lanzados: string[] }> {
  const lanzados: string[] = [];
  let estado = await sigue(run, fuentes());
  for (let i = 0; i < 30 && estado.esperan.length + (estado.porDetras ?? []).length > 0; i++) {
    const todos = [...estado.esperan, ...(estado.porDetras ?? [])].filter((id) => !lanzados.includes(id));
    if (todos.length === 0) break;
    for (const id of todos)
      trabaja(run, id, (asiento, entrega) => {
        if (asiento === "route-planner") cambiaPor(entrega, entregaDeRutaDeBases());
        if (asiento === "sights-picker")
          cambiaPor(entrega, entregaDeSitiosPorBase(sitiosQueSeDanPorBase(run, ENTENDIDO_DE_BASES)));
      });
    lanzados.push(...todos);
    estado = await sigue(run, fuentes());
  }
  return { estado, lanzados };
}

test("un viaje de tres bases llega de lo entendido al viaje montado, con las tres maneras y sus partes", async () => {
  const run = runNuevo(ENTENDIDO_DE_BASES);
  try {
    const { estado, lanzados } = await investigaConBases(run);
    assert.equal(estado.parado, null, JSON.stringify(estado.parado));
    assert.equal(estado.hecho, true);
    // Lo que deja cada pieza, en su orden.
    for (const archivo of [
      "traslados.json",
      "llegar_y_volver.json",
      "dormir_por_base.json",
      "busqueda.json",
      "mirados_por_base.json",
      "dias.json",
      "por_bases.json",
      "tabla-1.json",
      "cruce-1.json",
      "explica.json",
      "viaje.json",
    ])
      assert.doesNotThrow(() => readFileSync(join(run, archivo)), archivo);
    // Una sola llamada al del día a día, y un mirado por cada uno de los que caben en el tope.
    assert.equal(lanzados.filter((id) => id.startsWith("sitios-")).length, 1);
    const mirados = leerJson(join(run, "mirados_por_base.json")).mirados as { base: string }[];
    assert.ok(mirados.length > 0 && mirados.length <= 10);
    const deMirar = puestosDe(run)
      .filter((p) => p.asiento === "lodging-viewer")
      .map((p) => p.id);
    assert.equal(deMirar.length, mirados.length);
    assert.ok(deMirar.every((id) => lanzados.includes(id)));

    const v = leerJson(join(run, "viaje.json")) as Viaje;
    assert.deepEqual(comprobarViaje(v), []);
    const pb = v.porBases!;
    assert.deepEqual(
      pb.bases.map((b) => b.id),
      ["b1", "b2", "b3"],
    );
    assert.equal(pb.traslados.length, 2);
    // Los dos traslados, medidos por la fuente de rutas: el coche, sin precio.
    for (const t of pb.traslados) assert.ok(t.modos.some((m) => m.modo === "car" && m.minutos !== null));
    assert.deepEqual(pb.llegar.transportes, ["t-llegar"]);
    assert.deepEqual(pb.volver.transportes, ["t-volver"]);
    assert.deepEqual(
      v.maneras.map((m) => m.id),
      ["cheapest", "best_value", "different"],
    );
    for (const m of v.maneras) {
      const x = m.porBases!;
      assert.deepEqual(
        x.alojamientos.map((a) => a.base),
        ["b1", "b2", "b3"],
      );
      // Cada alojamiento, de su base: sus zonas son las de la base.
      for (const a of x.alojamientos) {
        const base = pb.bases.find((b) => b.id === a.base)!;
        assert.ok(base.zonas.includes(a.alojamiento.split("-")[0]), `${a.alojamiento} en ${a.base}`);
      }
      assert.equal(m.transporte, "t-llegar");
      assert.equal(x.vuelta, "t-volver");
      assert.deepEqual(
        x.traslados.map((t) => t.modo),
        ["car", "car"],
      );
      assert.deepEqual(x.partes, partesDeLaManera(v, m, x));
      // El coche no lleva precio: los traslados no suman, y el total es dormir, llegar y volver.
      assert.equal(x.partes.traslados, null);
      assert.equal(x.partes.llegar, 360);
      assert.equal(x.partes.volver, 340);
      assert.equal(m.total, totalDeLasPartes(x.partes));
    }
    // El total que dice el que cruza es el de la tabla, y el del viaje.
    const tabla = leerJson(join(run, "tabla-1.json")) as Tabla;
    const cruce = leerJson(join(run, "cruce-1.json")).entrega;
    for (const m of v.maneras) assert.equal(cruce.ways[m.id].total, m.total);
    assert.ok(tabla.notes.some((n) => /transfers: .* by car, and what it costs is not known/.test(n)));
    // Cada día del viaje, con su base, y las paradas en los días de su base.
    const dias = leerJson(join(run, "dias.json"));
    for (const d of v.dias)
      for (const p of d.paradas) assert.equal(dias.porBase.deQueBase[p], dias.porBase.delDia[d.fecha], p);
    // El que explica supo de las bases.
    const explica = puestosDe(run).find((p) => p.id === "explica-v1")!;
    const bases = JSON.parse(readFileSync(join(explica.carpeta, "in", "bases.json"), "utf8"));
    assert.deepEqual(
      bases.bases.map((b: { name: string }) => b.name),
      ["Puerto Inventado", "Sierra Inventada", "Lago Inventado"],
    );
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

test("una base sin ninguna cama para el viaje y lo dice con su nombre", async () => {
  const run = runNuevo(ENTENDIDO_DE_BASES);
  try {
    const { estado } = await investigaConBases(run, () => fuentesDeVariasBases({ vacia: "b2" }));
    assert.equal(estado.parado?.paso, "la búsqueda de alojamiento");
    assert.equal(estado.parado!.rojos.length, 1);
    assert.equal(estado.parado!.rojos[0].donde, "alojamiento");
    assert.match(estado.parado!.rojos[0].que, /^Sierra Inventada: /);
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

test("si la fuente de vuelos no contesta al buscar cómo llegar, el viaje y la web lo dicen", async () => {
  const run = runNuevo(ENTENDIDO_DE_BASES);
  const fuentes = (): Fuentes => {
    const f = fuentesDeVariasBases();
    const vuelos = f.transporte!;
    return {
      ...f,
      transporte: {
        ...vuelos,
        async fechas(t) {
          if (t.origen === "OOO" && t.destino === "AAA") throw new Error("la fuente no contesta");
          return vuelos.fechas(t);
        },
      },
    };
  };
  try {
    const { estado } = await investigaConBases(run, fuentes);
    assert.equal(estado.hecho, true, JSON.stringify(estado.parado));
    const v = leerJson(join(run, "viaje.json")) as Viaje;
    assert.deepEqual(comprobarViaje(v), []);
    // Llegar no se sabe; volver sí.
    for (const m of v.maneras) {
      assert.equal(m.porBases!.partes.llegar, null);
      assert.notEqual(m.porBases!.partes.volver, null);
    }
    // El que cruza lo lee en sus notas, con su porqué, y el viajero en los avisos del viaje, que enseña la web.
    const tabla = leerJson(join(run, "tabla-1.json")) as Tabla;
    assert.ok(tabla.notes.some((n) => /^getting there: the flight source did not answer/.test(n)));
    assert.ok(!tabla.notes.some((n) => /^getting back: /.test(n)));
    assert.ok(
      v.avisos.some((a) => /no contestó/.test(a) && /llegar/.test(a)),
      v.avisos.join(" | "),
    );
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

test("un traslado sin medir no se inventa: su modo es ninguno, no suma, y los días cuentan medio día", async () => {
  const run = runNuevo(ENTENDIDO_DE_BASES);
  try {
    const { estado } = await investigaConBases(run, () => fuentesDeVariasBases({ sinRutas: true }));
    assert.equal(estado.hecho, true, JSON.stringify(estado.parado));
    const v = leerJson(join(run, "viaje.json")) as Viaje;
    for (const m of v.maneras) {
      assert.deepEqual(
        m.porBases!.traslados.map((t) => t.modo),
        [null, null],
      );
      assert.equal(m.porBases!.partes.traslados, null);
      assert.deepEqual(m.porBases!.partes.trasladosSinSumar, ["b1>b2", "b2>b3"]);
    }
    const dias = leerJson(join(run, "dias.json"));
    assert.equal(Object.keys(dias.porBase.topes).length, 2);
    const tabla = leerJson(join(run, "tabla-1.json")) as Tabla;
    assert.ok(tabla.notes.some((n) => /nothing is known; this transfer is not added to any total/.test(n)));
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

/** Un finalista inventado de una base, con su precio y su nota, para la tabla a mano. */
function ficha(id: string, lat: number, lon: number, total: number, nota: number): Busqueda["finalistas"][number] {
  return {
    alojamiento: {
      fuente: "inventada",
      visto: "2027-01-10",
      id,
      nombre: `Casa ${id}`,
      lat,
      lon,
      nota,
      opiniones: 500,
      estrellas: 4,
      tipo: "hotel",
    },
    precio: {
      fuente: "inventada",
      visto: "2027-01-10",
      id,
      total,
      tasasAparte: 0,
      moneda: "EUR",
      habitacion: "Doble",
      idHabitacion: "h1",
      regimen: null,
      cancelable: true,
      entrada: "2027-04-10",
      salida: "2027-04-17",
      adultos: 2,
      habitaciones: 1,
      vendedor: "inventada",
      enlace: null,
    },
    precioCompleto: total,
    detalle: null,
    habitacion: null,
    opiniones: [],
    opinionesLeidas: 0,
    otrasOfertas: [],
  } as unknown as Busqueda["finalistas"][number];
}

test("las tres maneras y sus totales, a mano: la más barata, la mejor por lo que cuesta y una base cambiada", () => {
  const ruta = rutaDeBases();
  const pb = basesDeLaRuta(ruta, ENTENDIDO_DE_BASES.dates.check_in);
  // El primer traslado, en coche sin precio y en transporte a 22; el segundo, en coche a 70 (inventado).
  const origen = { fuente: "inventada", visto: "2027-01-10", enlace: null };
  pb.traslados[0].modos = [
    { modo: "car", minutos: 75, coste: null, origen },
    { modo: "transit", minutos: 140, coste: { importe: 22, moneda: "EUR" }, origen },
  ];
  pb.traslados[1].modos = [{ modo: "car", minutos: 95, coste: { importe: 70, moneda: "EUR" }, origen }];
  pb.llegar.transportes = ["t-llegar"];
  pb.volver.transportes = ["t-volver"];
  const billete = (id: string, total: number) => ({
    id,
    clase: "flight" as const,
    de: "OOO",
    a: "AAA",
    sale: "2027-04-10T09:00:00Z",
    vuelve: null,
    escalas: 0,
    precio: { total, moneda: "EUR", vendedor: null, visto: "2027-01-10", enlace: null },
    guardado: true,
  });
  const centro = (b: string) => ruta.zonas.find((z) => z.base === b)!.centre;
  const de = (b: string, xs: [string, number, number][]): Busqueda =>
    ({
      estancia: {},
      finalistas: xs.map(([id, total, nota]) => ficha(id, centro(b).lat, centro(b).lon, total, nota)),
    }) as unknown as Busqueda;
  const busquedas = {
    b1: de("b1", [
      ["p1", 300, 8.6],
      ["p2", 450, 9.4],
    ]),
    b2: de("b2", [
      ["s1", 200, 8.5],
      ["s2", 220, 9.5],
    ]),
    b3: de("b3", [
      ["l1", 250, 8.7],
      ["l2", 255, 9.6],
    ]),
  } as Record<string, Busqueda>;
  const piezas = {
    viaje: ENTENDIDO_DE_BASES,
    bases: pb.bases.map((base) => ({ base, busqueda: busquedas[base.id] })),
    zonas: ruta.zonas,
    mirados: {},
    paradas: {},
    porBases: pb,
    transportes: [billete("t-llegar", 360), billete("t-volver", 340)],
    palancas: [],
    ronda: 1,
    notas: [],
  };
  const tabla = montarTablaPorBases(piezas);
  // Una parada que no es de ninguna base no cuenta en las cribas de ninguna: no se pierde en silencio, se dice.
  assert.ok(!tabla.notes.some((n) => n.startsWith("stops: ")));
  const conUnaSinBase = montarTablaPorBases({ ...piezas, paradas: { "": [{ lat: 11.3, lon: 21.5 }] } });
  assert.ok(conUnaSinBase.notes.some((n) => /^stops: 1 stop is of no base/.test(n)));
  const marcada = (m: string) => tabla.rows.find((r) => r.marks.includes(m))!;
  const barata = marcada("cheapest");
  const mejor = marcada("best_value");
  // El más barato de cada base: 300 + 200 + 250 = 750 de dormir, 360 + 340 de billetes, y los traslados, el más
  // rápido de cada uno (el coche): el del primero no tiene precio y no suma, y el del segundo (70) sí.
  assert.deepEqual(
    barata.bases!.map((b) => b.lodging),
    ["p1", "s1", "l1"],
  );
  assert.equal(barata.parts!.transfers, 70);
  assert.deepEqual(barata.parts!.transfers_not_added, ["b1>b2"]);
  assert.equal(barata.total, 750 + 360 + 340 + 70);
  assert.equal(barata.lodging_total, 750);
  assert.equal(barata.transport_total, 700);
  // La mejor por lo que cuesta de cada base.
  assert.deepEqual(
    mejor.bases!.map((b) => b.lodging),
    ["p1", "s2", "l2"],
  );
  assert.equal(mejor.total, 300 + 220 + 255 + 700 + 70);
  // La de una base cambiada: en la primera base, p2 gana 0,8 de nota por 150 de más; es la única que sube la nota.
  const distinta = marcada("one_base_changed");
  assert.deepEqual(
    distinta.bases!.map((b) => b.lodging),
    ["p2", "s2", "l2"],
  );
  assert.equal(distinta.total, 450 + 220 + 255 + 700 + 70);
  // La nota de cada fila, la media de la de la casa en sus bases por sus noches (tres, dos y dos).
  const [n1, n2, n3] = barata.bases!.map((b) => b.score as number);
  assert.equal(barata.score, Math.round(((n1 * 3 + n2 * 2 + n3 * 2) / 7) * 10) / 10);
  // El que cruza elige entre lo que le da la tabla: la distinta es la marcada, y no puede pedir nada más.
  const cruce = entregaDeCruce(tabla);
  assert.deepEqual(puertaCruce(cruce, { tabla, viaje: ENTENDIDO_DE_BASES }).rojos, []);
  const otra = tabla.rows.find((r) => r.marks.length === 0)!;
  const mal = {
    ...cruce,
    ways: { ...cruce.ways, different: { row: otra.id, total: otra.total, lever: "other_lodging", why: "another" } },
    requests: [{ lever: "nights", row: mejor.id, nights: -1 }],
  };
  const rojos = puertaCruce(mal, { tabla, viaje: ENTENDIDO_DE_BASES }).rojos.map((r) => r.que);
  assert.ok(rojos.some((r) => /la que marcó el código con una base cambiada/.test(r)));
  assert.ok(rojos.some((r) => /no se pide nada/.test(r)));
  // Una fila tocada con un alojamiento de otra base, o con un total que no suma, sale en rojo.
  const tocada = structuredClone(tabla);
  const fila = tocada.rows.find((r) => r.id === barata.id)!;
  fila.bases![1].lodging = "l1";
  fila.total += 1;
  const deLaTocada = puertaCruce(entregaDeCruce(tocada), { tabla: tocada, viaje: ENTENDIDO_DE_BASES }).rojos;
  assert.ok(deLaTocada.some((r) => /es de la base b3, y va en la b2/.test(r.que)));
  assert.ok(deLaTocada.some((r) => /no es la suma de sus partes/.test(r.que)));
});

test("con varias bases, entrar por un sitio y salir por otro y la ruta al revés dejan de esperar", () => {
  const una = palancasDelViaje(false);
  assert.equal(una, PALANCAS);
  const varias = palancasDelViaje(true);
  assert.deepEqual(
    varias.map((p) => p.id),
    PALANCAS.map((p) => p.id),
  );
  for (const id of ["open_jaw", "route_order"]) {
    const p = varias.find((x) => x.id === id)!;
    assert.equal(p.laPideElCodigo, true);
    assert.equal(p.espera, null);
  }
  for (const id of ["shift_dates", "nights"]) assert.equal(varias.find((x) => x.id === id)!.laPideElCodigo, false);
});

test("con varias bases, tu vuelo casa con una de las dos puntas, y no con la ida y vuelta del viaje", () => {
  const puntas = {
    llegar: {
      fecha: "2027-04-10",
      salida: [{ codigo: "OOO", nombre: "Origen Inventado" }],
      llegada: [{ codigo: "AAA", nombre: "Aeropuerto AAA Inventado" }],
    },
    volver: {
      fecha: "2027-04-17",
      salida: [{ codigo: "CCC", nombre: "Aeropuerto CCC Inventado" }],
      llegada: [{ codigo: "OOO", nombre: "Origen Inventado" }],
    },
    moneda: "EUR",
    paraCuantos: null,
  };
  const deIda = (de: string, a: string, dia: string) =>
    entregaDelLector((e) => {
      e.outbound = tramoInventado(de, a, dia, "09:15");
      e.return = "none";
    }) as EntregaDeLaCaptura;
  const llegar = casaConUnaPunta(deIda("OOO", "AAA", "2027-04-10"), puntas);
  assert.equal(llegar.casa && llegar.punta, "llegar");
  assert.equal(llegar.casa && llegar.vuelve, null);
  const volver = casaConUnaPunta(deIda("CCC", "OOO", "2027-04-17"), puntas);
  assert.equal(volver.casa && volver.punta, "volver");
  assert.equal(volver.casa && volver.sale, "2027-04-17T09:15");
  // De donde sales a la última base el primer día no es ninguna punta; ni otro día.
  assert.deepEqual(casaConUnaPunta(deIda("OOO", "CCC", "2027-04-10"), puntas), {
    casa: false,
    porQue: ["other_places"],
  });
  assert.deepEqual(casaConUnaPunta(deIda("OOO", "AAA", "2027-04-12"), puntas), {
    casa: false,
    porQue: ["other_dates"],
  });
  // Una ida y vuelta al mismo aeropuerto, la del viaje de una base, no casa: la vuelta no sale de la última base.
  const idaYVuelta = entregaDelLector((e) => {
    e.outbound = tramoInventado("OOO", "AAA", "2027-04-10", "09:15");
    e.return = tramoInventado("AAA", "OOO", "2027-04-17", "18:40");
  }) as EntregaDeLaCaptura;
  assert.deepEqual(casaConUnaPunta(idaYVuelta, puntas), { casa: false, porQue: ["other_places"] });
  const deLasDos = entregaDelLector((e) => {
    e.outbound = tramoInventado("OOO", "AAA", "2027-04-10", "09:15");
    e.return = tramoInventado("CCC", "OOO", "2027-04-17", "18:40");
  }) as EntregaDeLaCaptura;
  const r = casaConUnaPunta(deLasDos, puntas);
  assert.equal(r.casa && r.punta, "both");
  assert.equal(r.casa && r.vuelve, "2027-04-17T18:40");
});

test("un viaje de una base no pasa por nada de varias bases: ni un archivo ni una llamada de más", async () => {
  const run = runNuevo();
  try {
    const pedidos: string[] = [];
    const fuentes = (): Fuentes => {
      const f = fuentesInventadas();
      const t = f.transporte!;
      return {
        ...f,
        transporte: {
          ...t,
          lugares: async () => (pedidos.push("lugares"), t.lugares()),
          fechas: async (x) => (pedidos.push(`fechas ${x.origen}>${x.destino}`), t.fechas(x)),
        },
      };
    };
    let estado = await sigue(run, fuentes());
    const hechos: string[] = [];
    for (let i = 0; i < 30; i++) {
      const todos = [...estado.esperan, ...(estado.porDetras ?? [])].filter((id) => !hechos.includes(id));
      if (todos.length === 0) break;
      for (const id of todos) trabaja(run, id);
      hechos.push(...todos);
      estado = await sigue(run, fuentes());
    }
    assert.equal(estado.hecho, true);
    for (const archivo of ["llegar_y_volver.json", "dormir_por_base.json", "por_bases.json", "traslados.json"])
      assert.equal(existsSync(join(run, archivo)), false, archivo);
    assert.equal((leerJson(join(run, "tabla-1.json")) as Tabla).by_bases, undefined);
    const v = leerJson(join(run, "viaje.json")) as Viaje;
    assert.equal(v.porBases, undefined);
    for (const m of v.maneras) assert.equal(m.porBases, undefined);
    // La parrilla de siempre pidió su transporte, como antes.
    assert.ok(pedidos.length > 0);
    const explica = puestosDe(run).find((p) => p.id === "explica-v1")!;
    assert.equal(existsSync(join(explica.carpeta, "in", "bases.json")), false);
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});
