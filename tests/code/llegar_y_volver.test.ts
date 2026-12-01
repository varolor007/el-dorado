// Las pruebas de llegar y volver en un viaje de varias bases (15.3): dos vuelos de ida, la ida y vuelta que sirve
// para las dos puntas, la media cuando no hay precio guardado, una fuente que no contesta, las dos palancas con y sin
// precios, y que un viaje de una base no pasa por aquí. Con el caso inventado de tres bases y una fuente de vuelos
// inventada, sin internet.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { PARES } from "../../agent/data/transporte.ts";
import {
  llegarYVolverDe,
  llegarYVolverDelRun,
  ARCHIVO_DE_LLEGAR_Y_VOLVER,
} from "../../agent/launcher/llegar_y_volver.ts";
import { partesDeLaManera, pegasDeLasBases, totalDeLasPartes, type PorBases } from "../../agent/output/bases.ts";
import type { Viaje } from "../../agent/output/viaje.ts";
import { basesDeLaRuta } from "../../agent/scripts/bases.ts";
import type { Ruta } from "../../agent/scripts/formas.ts";
import {
  billetesDe,
  buscarLlegarYVolver,
  conLlegarYVolver,
  filaDePalanca,
  palancasDeLlegarYVolver,
  type BilletesDeLlegarYVolver,
} from "../../agent/scripts/llegar_y_volver.ts";
import { mover } from "../../agent/tools/palancas.ts";
import type { Aeropuerto, FuenteTransporte, Trayecto, Vuelo } from "../../agent/tools/fuentes/tipos.ts";
import { ENTENDIDO_DE_BASES, rutaDeBases, viajeDeBasesInventado, VISTO_DE_BASES } from "../cases/inventado/bases.ts";

const VIAJE = ENTENDIDO_DE_BASES;
const LLEGAR = "2027-04-10";
const VOLVER = "2027-04-17";

const aeropuerto = (codigo: string, lat: number, lon: number, rutas: number, pais = "ZZ"): Aeropuerto => ({
  codigo,
  ciudad: codigo,
  nombre: `Aeropuerto ${codigo} Inventado`,
  pais,
  lat,
  lon,
  rutas,
});

/**
 * Los aeropuertos inventados: el de donde sale el viajero, lejos; dos cerca de la primera base (el más cercano y uno
 * más grande); y dos cerca de la última. Ninguno está a menos de 150 km de las dos.
 */
const SEPARADOS: Aeropuerto[] = [
  aeropuerto("OOO", 40.0, -3.0, 40, "YY"),
  aeropuerto("AAA", 10.85, 20.75, 10),
  aeropuerto("AAB", 10.7, 20.6, 50),
  aeropuerto("CCC", 11.75, 22.25, 8),
  aeropuerto("CCD", 11.85, 22.35, 30),
];

/** Uno solo en medio de la región, a menos de 150 km de la primera base y de la última: lo comparten. */
const COMPARTIDO: Aeropuerto[] = [aeropuerto("OOO", 40.0, -3.0, 40, "YY"), aeropuerto("MMM", 11.3, 21.5, 20)];

/** Lo que cuesta cada billete guardado, por viajero: de ida por «de>a», y de ida y vuelta por «de>a~vuelta». */
const PRECIOS: Record<string, number> = {
  "OOO>AAA": 180,
  "OOO>AAB": 150,
  "CCC>OOO": 170,
  "CCD>OOO": 200,
  // La ruta al revés: llegar a la última y volver desde la primera.
  "OOO>CCC": 120,
  "AAA>OOO": 140,
};

type ComoContesta = {
  aeropuertos?: Aeropuerto[];
  precios?: Record<string, number>;
  /** Sin precio guardado para el día pedido, y con los de alrededor. */
  sinSusDias?: boolean;
  /** No contesta a nada, tampoco a los aeropuertos. */
  falla?: boolean;
  /** Contesta a los aeropuertos, y no a los precios. */
  fallanLosPrecios?: boolean;
};

function vuelo(t: Trayecto, ida: string, vuelta: string | null, precio: number): Vuelo {
  return {
    fuente: "inventada",
    visto: VISTO_DE_BASES,
    origen: t.origen,
    destino: t.destino,
    sale: `${ida}T09:00:00Z`,
    vuelve: vuelta === null ? null : `${vuelta}T18:00:00Z`,
    aerolinea: null,
    numero: null,
    precio,
    pasajeros: 1,
    moneda: "EUR",
    escalasIda: 0,
    escalasVuelta: vuelta === null ? null : 0,
    minutos: 300,
    guardado: true,
    enlace: null,
  };
}

/** La fuente de vuelos inventada de varias bases: cuenta lo que se le pide y contesta como se le diga. */
function fuenteDeBases(o: ComoContesta = {}) {
  const pedidos: { como: string; t?: Trayecto }[] = [];
  const precios = o.precios ?? PRECIOS;
  const clave = (t: Trayecto): string => `${t.origen}>${t.destino}${t.vuelta === null ? "" : "~vuelta"}`;
  const fuente: FuenteTransporte & { pedidos: typeof pedidos } = {
    nombre: "inventada",
    pedidos,
    async lugares() {
      pedidos.push({ como: "lugares" });
      if (o.falla) throw new Error("no contesta: un trozo de lo que dijo");
      return { aeropuertos: o.aeropuertos ?? SEPARADOS, ciudades: [] };
    },
    async fechas(t) {
      pedidos.push({ como: "fechas", t });
      if (o.falla || o.fallanLosPrecios) throw new Error("no contesta: un trozo de lo que dijo");
      const p = precios[clave(t)];
      return p === undefined || o.sinSusDias ? [] : [vuelo(t, t.ida, t.vuelta, p)];
    },
    async alrededor(t) {
      pedidos.push({ como: "alrededor", t });
      if (o.falla || o.fallanLosPrecios) throw new Error("no contesta: un trozo de lo que dijo");
      const p = precios[clave(t)];
      if (p === undefined) return [];
      // Un día antes, uno después y dos después, cada uno a otro precio; y uno a cuatro días, que cae fuera.
      return [-1, 1, 2, 4].map((k) =>
        vuelo(t, mover(t.ida, k), t.vuelta === null ? null : mover(t.vuelta, k), p + 10 * k),
      );
    },
  };
  return fuente;
}

const porBases = (): PorBases => basesDeLaRuta(rutaDeBases(), VIAJE.dates.check_in);

/** El viaje de varias bases inventado, con sus billetes de llegar y volver cambiados por los que salen de aquí. */
function viajeConLosBilletes(b: BilletesDeLlegarYVolver): Viaje {
  const v = viajeDeBasesInventado();
  v.transportes = b.transportes;
  v.porBases = conLlegarYVolver(v.porBases!, b);
  v.maneras = v.maneras.map((m) => {
    const pb = { ...m.porBases!, vuelta: b.volver[0] ?? null };
    const conBillete = { ...m, transporte: b.llegar[0] ?? null };
    pb.partes = partesDeLaManera(v, conBillete, pb);
    return { ...conBillete, total: totalDeLasPartes(pb.partes), porBases: pb };
  });
  return v;
}

test("llegar y volver: dos vuelos de ida, a los aeropuertos de cerca de la primera base y de la última", async () => {
  const fuente = fuenteDeBases();
  const r = (await buscarLlegarYVolver(VIAJE, porBases(), fuente))!;
  assert.deepEqual(
    r.llegar.a.map((l) => l.codigo),
    ["AAA", "AAB"],
  );
  assert.deepEqual(
    r.volver.de.map((l) => l.codigo),
    ["CCC", "CCD"],
  );
  assert.equal(r.llegar.base, "b1");
  assert.equal(r.volver.base, "b3");
  // Los dos de solo ida, cada uno en su día: el más barato por viajero de los de cerca.
  assert.equal(r.llegar.elegido?.destino, "AAB");
  assert.equal(r.llegar.elegido?.vuelve, null);
  assert.equal(r.llegar.elegido?.sale.slice(0, 10), LLEGAR);
  assert.equal(r.volver.elegido?.origen, "CCC");
  assert.equal(r.volver.elegido?.sale.slice(0, 10), VOLVER);
  // Sin aeropuerto en común, no se pide ida y vuelta; y nada de lo que cae a cuatro días entra.
  assert.equal(r.idaYVuelta, null);
  assert.ok(r.llegar.opciones.every((v) => Math.abs(Date.parse(v.sale) - Date.parse(LLEGAR)) <= 3.5 * 86_400_000));
  // Con pocas peticiones: no más que la parrilla de un viaje de una base, contando la ruta al revés.
  assert.ok(r.peticiones <= PARES * 2, `${r.peticiones} peticiones`);
  assert.equal(fuente.pedidos.filter((p) => p.como === "lugares").length, 1);
  // Siempre se pide verificar, con su día, solo ida y cuántos viajan.
  assert.match(decodeURIComponent(r.llegar.verificar!), /from OOO to AAB on 2027-04-10 one way for 2 passengers/);
  assert.match(decodeURIComponent(r.volver.verificar!), /from CCC to OOO on 2027-04-17 one way for 2 passengers/);

  const b = billetesDe(r);
  assert.equal(b.como, "one_ways");
  assert.deepEqual(b.llegar, ["t-llegar"]);
  assert.deepEqual(b.volver, ["t-volver"]);
  assert.deepEqual(
    b.transportes.map((t) => [t.id, t.de, t.a, t.vuelve, t.precio.total]),
    [
      ["t-llegar", "OOO", "AAB", null, 300],
      ["t-volver", "CCC", "OOO", null, 340],
    ],
  );
  assert.deepEqual(b.media, { llegar: null, volver: null });
  // Y la forma del viaje las acepta: llegar a la primera, volver desde la última, y los totales suman.
  const v = viajeConLosBilletes(b);
  assert.deepEqual(pegasDeLasBases(v), []);
  assert.deepEqual(v.porBases!.llegar.transportes, ["t-llegar"]);
  assert.equal(v.maneras[0].porBases!.partes.llegar, 300);
  assert.equal(v.maneras[0].porBases!.partes.volver, 340);
});

test("llegar y volver: una ida y vuelta que sirve a las dos puntas va entera en llegar, y volver a cero", async () => {
  const precios = { "OOO>MMM": 150, "MMM>OOO": 130, "OOO>MMM~vuelta": 250 };
  const r = (await buscarLlegarYVolver(VIAJE, porBases(), fuenteDeBases({ aeropuertos: COMPARTIDO, precios })))!;
  assert.equal(r.idaYVuelta?.par.a, "MMM");
  assert.equal(r.idaYVuelta?.elegido?.vuelve?.slice(0, 10), VOLVER);
  const b = billetesDe(r);
  assert.equal(b.como, "round_trip");
  assert.deepEqual(b.llegar, ["t-ida-y-vuelta"]);
  assert.deepEqual(b.volver, ["t-ida-y-vuelta"]);
  assert.equal(b.transportes.length, 1);
  const v = viajeConLosBilletes(b);
  assert.deepEqual(pegasDeLasBases(v), []);
  assert.equal(v.maneras[0].porBases!.partes.llegar, 500);
  assert.equal(v.maneras[0].porBases!.partes.volver, 0);
  // La palanca dice lo que costarían las dos idas: sesenta más para los dos.
  const otra = palancasDeLlegarYVolver(r, porBases()).find((p) => p.cambio.tickets !== undefined)!;
  assert.deepEqual(
    [otra.palanca, otra.cambio.tickets, otra.ahora, otra.asi, otra.ahorra],
    ["open_jaw", "two_one_ways", 500, 560, -60],
  );

  // Si la ida y vuelta cuesta más que las dos idas, van las dos idas, y la ida y vuelta queda como palanca.
  const cara = { ...precios, "OOO>MMM~vuelta": 300 };
  const r2 = (await buscarLlegarYVolver(VIAJE, porBases(), fuenteDeBases({ aeropuertos: COMPARTIDO, precios: cara })))!;
  const b2 = billetesDe(r2);
  assert.equal(b2.como, "one_ways");
  assert.deepEqual([b2.llegar, b2.volver], [["t-llegar"], ["t-volver"]]);
  const p2 = palancasDeLlegarYVolver(r2, porBases()).find((p) => p.cambio.tickets === "round_trip")!;
  assert.deepEqual([p2.ahora, p2.asi, p2.ahorra], [560, 600, -40]);
});

test("llegar y volver: sin precio guardado para su día, la media de los de alrededor, dicha como cuenta", async () => {
  const r = (await buscarLlegarYVolver(VIAJE, porBases(), fuenteDeBases({ sinSusDias: true })))!;
  assert.equal(r.llegar.elegido, null);
  assert.equal(r.volver.elegido, null);
  // De los días de alrededor, el más barato de cada uno: 140, 160 y 170 (los de AAB, que es el más barato).
  assert.deepEqual(
    r.llegar.media?.dias.map((d) => [d.sale, d.vuelve, d.porViajero]),
    [
      ["2027-04-09", null, 140],
      ["2027-04-11", null, 160],
      ["2027-04-12", null, 170],
    ],
  );
  assert.equal(r.llegar.media?.porViajero, 156.67);
  const b = billetesDe(r);
  assert.equal(b.como, "none");
  assert.deepEqual(b.transportes, []);
  // Para los dos, y sin entrar en ningún billete ni en ningún total.
  assert.equal(b.media.llegar?.total, 313.34);
  assert.equal(b.media.volver?.porViajero, r.volver.media?.porViajero);
  assert.ok(r.avisos.includes("llegar a Puerto Inventado: no hay ningún precio guardado para ese día"));
  // Aun así se pide verificarlo, con el sitio que se buscó.
  assert.match(decodeURIComponent(b.verificar.llegar!), /from OOO to AAA on 2027-04-10 one way/);
  const v = viajeConLosBilletes(b);
  assert.deepEqual(pegasDeLasBases(v), []);
  assert.equal(v.maneras[0].porBases!.partes.llegar, null);
  assert.equal(v.maneras[0].porBases!.partes.volver, null);
});

test("llegar y volver: una fuente que no contesta no para nada, y lo que dijo no se guarda", async () => {
  const r = (await buscarLlegarYVolver(VIAJE, porBases(), fuenteDeBases({ fallanLosPrecios: true })))!;
  assert.equal(r.llegar.elegido, null);
  assert.ok(r.llegar.pares.every((p) => p.fechas === "failed" && p.alrededor === "failed"));
  assert.ok(r.avisos.includes("llegar a Puerto Inventado: la fuente no contesta"));
  assert.ok(r.avisos.includes("volver desde Lago Inventado: la fuente no contesta"));
  assert.ok(!JSON.stringify(r).includes("un trozo"));
  assert.equal(billetesDe(r).como, "none");

  // Si no contesta ni a sus aeropuertos, no hay a dónde llegar, y se dice.
  const nada = (await buscarLlegarYVolver(VIAJE, porBases(), fuenteDeBases({ falla: true })))!;
  assert.ok(nada.avisos.includes("llegar y volver: la fuente no dice sus aeropuertos"));
  assert.deepEqual(nada.llegar.pares, []);
  assert.ok(!JSON.stringify(nada).includes("un trozo"));
});

test("las palancas de llegar y volver, con precios: otro aeropuerto de cerca y la ruta al revés", async () => {
  const pb = porBases();
  const r = (await buscarLlegarYVolver(VIAJE, pb, fuenteDeBases()))!;
  const palancas = palancasDeLlegarYVolver(r, pb);
  const de = (k: string, v: string) => palancas.find((p) => p.cambio[k] === v)!;
  // Ahora: 150 y 170 por viajero, 640 para los dos. Llegar por AAA: 180, sesenta más para los dos.
  assert.deepEqual(
    [de("arrive_at", "AAA").ahora, de("arrive_at", "AAA").asi, de("arrive_at", "AAA").ahorra],
    [640, 700, -60],
  );
  assert.equal(de("leave_from", "CCD").ahorra, -60);
  assert.equal(de("leave_from", "CCD").palanca, "open_jaw");
  // La ruta al revés: llegar a la última (120) y volver desde la primera (140), ciento veinte menos para los dos.
  const reves = palancas.find((p) => p.palanca === "route_order")!;
  assert.deepEqual(reves.cambio, {
    order: "b3,b2,b1",
    arrive_at_base: "Lago Inventado",
    leave_from_base: "Puerto Inventado",
  });
  assert.deepEqual([reves.ahora, reves.asi, reves.ahorra, reves.moneda], [640, 520, 120, "EUR"]);
  // Lo que no cuenta se dice: solo son los billetes.
  assert.equal(reves.sinContar.length, 2);
  assert.match(reves.sinContar[0], /noches/);
  // Y como fila de la tabla, sobre una fila de 1.500: su total y lo que ahorra, con lo que no cuenta en su nota.
  const fila = filaDePalanca(reves, "l9", { id: "r1", total: 1500, score: 7 });
  assert.deepEqual(
    [fila.lever, fila.status, fila.total, fila.saves, fila.base_row],
    ["route_order", "priced", 1380, 120, "r1"],
  );
  assert.match(fila.note, /traslados/);
});

test("las palancas de llegar y volver, sin precios: no se inventa lo que ahorran, se dice que no se sabe", async () => {
  const pb = porBases();
  // Sin la ruta al revés en lo guardado.
  const { "OOO>CCC": _a, "AAA>OOO": _b, ...sinReves } = PRECIOS;
  void _a;
  void _b;
  const r = (await buscarLlegarYVolver(VIAJE, pb, fuenteDeBases({ precios: sinReves })))!;
  const reves = palancasDeLlegarYVolver(r, pb).find((p) => p.palanca === "route_order")!;
  assert.equal(reves.asi, null);
  assert.equal(reves.ahorra, null);
  assert.match(reves.nota, /no se sabe lo que ahorra/);
  const fila = filaDePalanca(reves, "l1", { id: "r1", total: 1500, score: 7 });
  assert.deepEqual([fila.status, fila.total, fila.saves], ["no_price", "unknown", "unknown"]);

  // Sin precio de los billetes de ahora, ninguna palanca sabe lo que ahorra.
  const sin = (await buscarLlegarYVolver(VIAJE, pb, fuenteDeBases({ sinSusDias: true })))!;
  const todas = palancasDeLlegarYVolver(sin, pb);
  assert.ok(todas.length > 0);
  assert.ok(todas.every((p) => p.ahorra === null && p.ahora === null && p.nota.startsWith("no se sabe")));
});

test("llegar y volver, en el run: se guarda lo encontrado, y un viaje de una base no cambia en nada", async () => {
  const run = mkdtempSync(join(tmpdir(), "llegar-y-volver-"));
  try {
    const ruta = rutaDeBases();
    writeFileSync(join(run, "ruta.json"), JSON.stringify(ruta));
    const dato = (await llegarYVolverDelRun(run, VIAJE, fuenteDeBases()))!;
    assert.deepEqual(dato.porBases.llegar.transportes, ["t-llegar"]);
    assert.deepEqual(dato.porBases.volver.transportes, ["t-volver"]);
    assert.equal(dato.palancas.filter((p) => p.palanca === "route_order").length, 1);
    assert.deepEqual(llegarYVolverDe(run), JSON.parse(JSON.stringify(dato)));

    // Sin fuente de transporte: las bases, sin billetes, y se dice.
    const sinFuente = (await llegarYVolverDelRun(run, VIAJE, undefined))!;
    assert.deepEqual(sinFuente.porBases.llegar.transportes, []);
    assert.deepEqual(sinFuente.avisos, ["llegar y volver: no se busca, porque no hay fuente de transporte"]);
  } finally {
    rmSync(run, { recursive: true, force: true });
  }

  // Una base: ni se pregunta a la fuente ni se guarda nada; va por la parrilla de siempre.
  const una = mkdtempSync(join(tmpdir(), "llegar-y-volver-"));
  try {
    const ruta = rutaDeBases();
    const deUna: Ruta = {
      entrega: { ...ruta.entrega, bases: [{ ...ruta.entrega.bases[0], nights: 7 }] },
      zonas: ruta.zonas.filter((z) => z.base === "b1"),
    };
    writeFileSync(join(una, "ruta.json"), JSON.stringify(deUna));
    const fuente = fuenteDeBases();
    assert.equal(await llegarYVolverDelRun(una, VIAJE, fuente), null);
    assert.equal(existsSync(join(una, ARCHIVO_DE_LLEGAR_Y_VOLVER)), false);
    assert.equal(llegarYVolverDe(una), null);
    const pb = basesDeLaRuta(deUna, VIAJE.dates.check_in);
    assert.equal(await buscarLlegarYVolver(VIAJE, pb, fuente), null);
    assert.deepEqual(fuente.pedidos, []);
  } finally {
    rmSync(una, { recursive: true, force: true });
  }
});
