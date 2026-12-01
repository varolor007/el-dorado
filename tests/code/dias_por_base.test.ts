// Las pruebas de qué ver y tus días por base (15.5), con el caso inventado de tres bases y nueve sitios: los sitios
// alrededor de cada base sin repetidos y con su tope, lo que se le da a elegir al del día a día por base, el reparto de
// los días por base con el día del traslado a medias, la puerta 9 con las bases (un sitio de otra base colado en un
// día, en rojo) y que un viaje de una base no cambia en nada, ni con una llamada de más.

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ALREDEDOR_COMO_MUCHO, CABE, DIA_ENTERO, SITIOS_PARA_ELEGIR } from "../../agent/data/dias.ts";
import {
  materialDeLosSitiosPorBase,
  piezasDeLosSitiosPorBase,
  repartirLosDiasPorBase,
  traerSitiosPorBase,
  type DeLosSitiosPorBase,
} from "../../agent/launcher/dias_por_base.ts";
import { puertaDias, puertaSitios } from "../../agent/gates/puerta_dias.ts";
import { idDelTraslado, type BaseDelViaje, type Parada } from "../../agent/output/viaje.ts";
import { basesDeLaRuta } from "../../agent/scripts/bases.ts";
import type { Entendido, EntregaDeSitios } from "../../agent/scripts/formas.ts";
import { repartir } from "../../agent/scripts/ritmo.ts";
import { repartirPorBases, topeDelDiaDeTraslado } from "../../agent/scripts/ritmo_por_base.ts";
import {
  baseMasCercana,
  cajaAlrededor,
  cuantosPorBase,
  juntarPorBase,
  sitiosParaElegirPorBase,
} from "../../agent/scripts/sitios_por_base.ts";
import { enLineaRecta } from "../../agent/tools/distancias.ts";
import type { Sitio } from "../../agent/tools/sitios.ts";
import { ENTENDIDO_DE_BASES, rutaDeBases, SITIOS_DE_BASES, viajeDeBasesInventado } from "../cases/inventado/bases.ts";

const RUTA = rutaDeBases();
const BASES = basesDeLaRuta(RUTA, ENTENDIDO_DE_BASES.dates.check_in).bases;
const PARADAS = viajeDeBasesInventado().paradas;
const deLaBase = (id: string): string => ({ Q1: "b1", Q2: "b2", Q3: "b3" })[id.slice(0, 2)] ?? "?";
const dentro = (s: Sitio, c: { west: number; south: number; east: number; north: number }): boolean =>
  s.punto.lat >= c.south && s.punto.lat <= c.north && s.punto.lon >= c.west && s.punto.lon <= c.east;

/** Un sitio inventado lejos de las tres bases: en la caja del destino, pero a más de un día de todas. */
const LEJOS: Sitio = {
  ...SITIOS_DE_BASES[0],
  id: "Q901",
  nombre: "Isla Lejana Inventada",
  punto: { lat: 13, lon: 24 },
};

test("la caja de alrededor de una base coge su centro y sus zonas, y nunca pasa de su tope", () => {
  for (const b of BASES) {
    const c = cajaAlrededor(b, RUTA.zonas);
    assert.ok(c.oeste < b.punto.lon && b.punto.lon < c.este && c.sur < b.punto.lat && b.punto.lat < c.norte);
    for (const z of RUTA.zonas.filter((x) => b.zonas.includes(x.id)))
      assert.ok(c.oeste < z.centre.lon && z.centre.lon < c.este && c.sur < z.centre.lat && z.centre.lat < c.norte);
    // Sus tres sitios caen dentro.
    for (const s of SITIOS_DE_BASES.filter((x) => deLaBase(x.id) === b.id))
      assert.ok(dentro(s, { west: c.oeste, south: c.sur, east: c.este, north: c.norte }), s.id);
  }
  // Un radio sin medida, o unas zonas enormes, no estiran la caja más allá del tope desde el centro de la base.
  const b = BASES[1];
  const enorme = RUTA.zonas.map((z) => ({ ...z, radius_m: 5_000_000 }));
  for (const c of [cajaAlrededor(b, RUTA.zonas, Infinity), cajaAlrededor(b, enorme, 10_000_000)]) {
    const esquina = { lat: c.norte, lon: c.este };
    assert.ok(enLineaRecta(b.punto, { lat: c.norte, lon: b.punto.lon }) <= ALREDEDOR_COMO_MUCHO + 1);
    assert.ok(enLineaRecta(b.punto, { lat: b.punto.lat, lon: c.este }) <= ALREDEDOR_COMO_MUCHO + 1);
    assert.ok(enLineaRecta(b.punto, esquina) <= ALREDEDOR_COMO_MUCHO * Math.SQRT2 + 1);
    assert.ok(c.este - c.oeste < 5 && c.norte - c.sur < 5, "cabe en un solo trozo de los datos abiertos");
  }
});

test("los sitios de la caja del destino y los de cada base se juntan sin repetir, cada uno con su base", () => {
  // La caja del destino trae cinco; cada base, los suyos y alguno de la de al lado: el Pico sale por dos sitios.
  const delDestino = [SITIOS_DE_BASES[0], SITIOS_DE_BASES[3], SITIOS_DE_BASES[6], SITIOS_DE_BASES[1], LEJOS];
  const traidos = BASES.map((b) => ({
    base: b.id,
    sitios: SITIOS_DE_BASES.filter((s) => deLaBase(s.id) === b.id || s.id === "Q201"),
  }));
  const j = juntarPorBase(delDestino, traidos, BASES, RUTA.zonas);
  const ids = j.sitios.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, "ningún sitio sale dos veces");
  assert.deepEqual([...ids].sort(), [...SITIOS_DE_BASES.map((s) => s.id), "Q901"].sort());
  // Los de la caja del destino van primero, en su orden.
  assert.deepEqual(ids.slice(0, 5), ["Q101", "Q201", "Q301", "Q102", "Q901"]);
  for (const s of SITIOS_DE_BASES) assert.equal(j.deQueBase[s.id], deLaBase(s.id), s.id);
  // Lo que queda a más de un día de todas las bases no se da a elegir.
  assert.deepEqual(j.lejos, ["Q901"]);
  assert.equal(j.deQueBase.Q901, undefined);
  assert.equal(baseMasCercana(LEJOS.punto, BASES, RUTA.zonas).base, "b3");
});

test("al del día a día se le dan los sitios de cada base, con su base, y nunca más que a un viaje de hoy", () => {
  const j = juntarPorBase(SITIOS_DE_BASES, [], BASES, RUTA.zonas);
  const lugares = sitiosParaElegirPorBase(j, BASES, new Map([["Q301", "The lake is two kilometres long."]]));
  assert.equal(lugares.length, 9);
  for (const l of lugares) assert.equal(l.base, deLaBase(l.id));
  // Por base, en el orden de las bases, y dentro de cada una lo más conocido antes.
  assert.deepEqual(
    lugares.map((l) => l.id),
    ["Q101", "Q103", "Q102", "Q201", "Q202", "Q203", "Q301", "Q302", "Q303"],
  );
  assert.match(lugares.find((l) => l.id === "Q301")!.about, /two kilometres long\.$/);
  // Lo que toca a cada base sale de sus noches, y entre todas no pasan del techo de un viaje.
  assert.deepEqual(cuantosPorBase(BASES), { b1: 51, b2: 34, b3: 34 });
  const cinco = Array.from({ length: 5 }, (_, i) => ({ id: `b${i + 1}`, noches: 4 + i }));
  const total = Object.values(cuantosPorBase(cinco)).reduce((s, n) => s + n, 0);
  assert.ok(total <= SITIOS_PARA_ELEGIR.maximo, String(total));
  assert.deepEqual(cuantosPorBase([{ id: "b1", noches: 2 }]), { b1: 40 });
});

test("el día del traslado lleva medio día menos, o lo que deja libre el traslado si ya se midió", () => {
  // Sin medir: la mitad de lo que cabe en un día de ese ritmo.
  assert.deepEqual(topeDelDiaDeTraslado("normal"), { paradas: 2, minutos: 180, entero: DIA_ENTERO / 2 });
  assert.deepEqual(topeDelDiaDeTraslado("calm"), { paradas: 1, minutos: 120, entero: DIA_ENTERO / 2 });
  assert.deepEqual(topeDelDiaDeTraslado("full"), { paradas: 3, minutos: 240, entero: DIA_ENTERO / 2 });
  // Medido en hora y cuarto: queda más; medido en un día entero o más, nada; y lo que no es un número, medio día.
  assert.deepEqual(topeDelDiaDeTraslado("normal", 75), { paradas: 4, minutos: 315, entero: DIA_ENTERO - 75 });
  assert.deepEqual(topeDelDiaDeTraslado("normal", 2 * DIA_ENTERO), { paradas: 0, minutos: 0, entero: 0 });
  assert.deepEqual(topeDelDiaDeTraslado("normal", Number.NaN), topeDelDiaDeTraslado("normal"));
  assert.deepEqual(topeDelDiaDeTraslado("normal", -5), topeDelDiaDeTraslado("normal"));
  // Y nunca más que un día normal.
  assert.deepEqual(topeDelDiaDeTraslado("normal", 0), { ...CABE.normal, entero: DIA_ENTERO });
});

/** Las visitas de un día, en minutos. */
const visitas = (ids: string[]): number => ids.reduce((s, id) => s + PARADAS.find((p) => p.id === id)!.minutos, 0);

test("los días de cada base se reparten entre sus sitios, con el día del traslado a medias", () => {
  const r = repartirPorBases(PARADAS, BASES, "normal");
  assert.deepEqual(
    r.dias.map((d) => d.fecha),
    BASES.flatMap((b) => b.dias),
  );
  for (const d of r.dias) {
    const base = BASES.find((b) => b.dias.includes(d.fecha))!;
    for (const id of d.paradas) assert.equal(deLaBase(id), base.id, `${id} el ${d.fecha}`);
  }
  // Los días del traslado son el primero de la sierra y el primero del lago, cada uno con su medio día.
  assert.deepEqual(Object.keys(r.topes), ["2027-04-13", "2027-04-15"]);
  for (const fecha of Object.keys(r.topes)) {
    const d = r.dias.find((x) => x.fecha === fecha)!;
    assert.ok(d.paradas.length <= 2 && visitas(d.paradas) <= 180, fecha);
  }
  // Cada parada está en un día o fuera, con su porqué; y lo imprescindible, el lago, dentro.
  const puestas = r.dias.flatMap((d) => d.paradas);
  assert.deepEqual([...puestas, ...r.fuera].sort(), PARADAS.map((p) => p.id).sort());
  assert.ok(puestas.includes("Q301"));
  for (const id of r.fuera) assert.ok(r.porQue[id] !== undefined, id);

  // Con el traslado medido corto, el día del traslado se llena como uno casi entero; con uno de un día, nada.
  const corto = { [idDelTraslado("b1", "b2")]: 30, [idDelTraslado("b2", "b3")]: DIA_ENTERO };
  const m = repartirPorBases(PARADAS, BASES, "normal", { minutosDeLosTraslados: corto });
  assert.equal(m.topes["2027-04-13"].minutos, Math.floor((CABE.normal.minutos * (DIA_ENTERO - 30)) / DIA_ENTERO));
  assert.deepEqual(m.dias.find((x) => x.fecha === "2027-04-15")!.paradas, []);
  assert.ok(m.dias.find((x) => x.fecha === "2027-04-13")!.paradas.length >= 1);
});

test("un día del traslado lleno de más, o con un sitio de otra base colado, sale en rojo en la puerta 9", () => {
  const r = repartirPorBases(PARADAS, BASES, "normal");
  const delDia = Object.fromEntries(BASES.flatMap((b) => b.dias.map((d) => [d, b.id])));
  const material = (dias = r.dias) => ({
    paradas: PARADAS,
    dias,
    fuera: r.fuera,
    porQue: r.porQue,
    sitios: PARADAS.map((p) => p.id),
    bases: {
      delDia,
      deQueBase: r.deQueBase,
      enteroDelTraslado: Object.fromEntries(Object.entries(r.topes).map(([d, t]) => [d, t.entero])),
    },
  });
  assert.deepEqual(puertaDias(material()).rojos, []);

  // El Lago, de la tercera base, colado en un día del puerto.
  const colado = r.dias.map((d) => ({ ...d, paradas: [...d.paradas], metros: [...d.metros] }));
  const deLaQueSale = colado.find((d) => d.paradas.includes("Q302"))!;
  deLaQueSale.paradas = deLaQueSale.paradas.filter((id) => id !== "Q302");
  deLaQueSale.metros = deLaQueSale.metros.slice(0, Math.max(0, deLaQueSale.paradas.length - 1));
  colado[1].paradas.push("Q302");
  colado[1].metros.push(500);
  const rojos = puertaDias(material(colado)).rojos.map((x) => `${x.donde}: ${x.que}`);
  assert.ok(rojos.some((x) => /dias\[1\]: lleva la parada Q302, que es de la base b3, y el día es de la b1/.test(x)));

  // El día del traslado con un día entero de visitas: cabe en un día normal, y no en medio.
  const lleno = r.dias.map((d) =>
    d.fecha === "2027-04-15"
      ? { ...d, paradas: ["Q301", "Q302", "Q303"], metros: [1500, 2500] }
      : d.fecha === "2027-04-16"
        ? { ...d, paradas: [], metros: [] }
        : d,
  );
  const largo: Parada[] = PARADAS.map((p) => (p.id === "Q301" ? { ...p, minutos: 240 } : p));
  const sinBases = { ...material(lleno), paradas: largo, bases: undefined };
  assert.deepEqual(puertaDias(sinBases).rojos, [], "en un día entero cabe");
  const enRojo = puertaDias({ ...material(lleno), paradas: largo }).rojos;
  assert.ok(
    enRojo.some((x) => x.donde === "dias[5]" && /es el día del traslado/.test(x.que)),
    JSON.stringify(enRojo),
  );
  // Sin las bases, la misma puerta de siempre no mira nada de eso.
  assert.ok(!puertaDias({ ...material(colado), bases: undefined }).rojos.some((x) => /base/.test(x.que)));
});

test("la puerta 9 de lo elegido mira lo imprescindible de cada base contra sus noches", () => {
  const go = PARADAS.map((p) => ({
    id: p.id,
    why: "Un sitio inventado.",
    minutes: p.minutos,
    best_time: "any",
    book_ahead: "unknown",
    must: false,
  }));
  const entrega = { seat: "sights-picker", go, skip: [], missing: [], unknowns: [] };
  const bases = {
    deQueBase: Object.fromEntries(PARADAS.map((p) => [p.id, deLaBase(p.id)])),
    noches: { b1: 3, b2: 2, b3: 2 },
  };
  const m = { sitios: PARADAS.map((p) => p.id), noches: 7, bases };
  assert.deepEqual(puertaSitios(entrega, m).rojos, []);
  // Cinco imprescindibles en la sierra, de dos noches: el viaje entero admite catorce, y la sierra, cuatro.
  for (const g of go) g.must = deLaBase(g.id) === "b2" || g.id === "Q101" || g.id === "Q102";
  assert.deepEqual(puertaSitios(entrega, m).rojos, []);
  const otraSierra = { ...bases, noches: { b1: 3, b2: 1, b3: 3 } };
  const rojos = puertaSitios(entrega, { ...m, bases: otraSierra }).rojos.map((x) => x.que);
  assert.deepEqual(rojos, ["marca 3 imprescindibles en la base b2 y su tope es 2"]);
});

test("un viaje de una base no cambia: el reparto es el de siempre", () => {
  const una: BaseDelViaje = {
    ...BASES[0],
    id: "b1",
    punto: ENTENDIDO_DE_BASES.destination.centre,
    dias: [...BASES[0].dias, ...BASES[1].dias, ...BASES[2].dias],
  };
  const siempre = repartir(PARADAS, una.dias, "normal", una.punto);
  const r = repartirPorBases(PARADAS, [una], "normal");
  assert.deepEqual({ dias: r.dias, fuera: r.fuera, porQue: r.porQue }, siempre);
  assert.deepEqual(r.topes, {});
  // Y con todos los ritmos.
  for (const ritmo of ["calm", "full"] as const) {
    const { dias, fuera, porQue } = repartirPorBases(PARADAS, [una], ritmo);
    assert.deepEqual({ dias, fuera, porQue }, repartir(PARADAS, una.dias, ritmo, una.punto));
  }
});

/** Un run de mentira, con la ruta de tres bases y los sitios que trajo la caja del destino. */
function unRun(ruta = RUTA, delDestino: Sitio[] = SITIOS_DE_BASES.slice(0, 4)): string {
  const run = mkdtempSync(join(tmpdir(), "el-dorado-run-"));
  writeFileSync(join(run, "ruta.json"), JSON.stringify(ruta));
  writeFileSync(join(run, "sitios.json"), JSON.stringify({ sitios: delDestino, resumenes: { Q101: "The quay." } }));
  return run;
}

/** Una fuente de sitios de mentira: lo que cae en la caja pedida, y cuántas veces y con qué caja se le pidió. */
function fuenteDeMentira(falla: string | null = null) {
  const pedidas: Entendido["destination"]["box"][] = [];
  const resumidos: string[][] = [];
  return {
    pedidas,
    resumidos,
    f: {
      sitios: async (e: Entendido): Promise<Sitio[]> => {
        pedidas.push(e.destination.box);
        if (falla !== null && dentro({ ...SITIOS_DE_BASES[0], punto: { lat: 11.3, lon: 21.5 } }, e.destination.box))
          throw new Error(falla);
        return SITIOS_DE_BASES.filter((s) => dentro(s, e.destination.box));
      },
      resumenes: async (s: Sitio[]): Promise<Map<string, string>> => {
        resumidos.push(s.map((x) => x.id));
        return new Map(s.map((x) => [x.id, `About ${x.nombre}.`]));
      },
    },
  };
}

test("en el run, los sitios de alrededor de cada base se piden una vez por base y se guardan sin repetir", async () => {
  const run = unRun();
  try {
    const { f, pedidas, resumidos } = fuenteDeMentira();
    assert.deepEqual(await traerSitiosPorBase(run, ENTENDIDO_DE_BASES, f), []);
    assert.equal(pedidas.length, 3, "una vez por base");
    for (const [i, b] of BASES.entries()) {
      const c = cajaAlrededor(b, RUTA.zonas);
      assert.deepEqual(pedidas[i], { west: c.oeste, south: c.sur, east: c.este, north: c.norte });
    }
    const d = JSON.parse(readFileSync(join(run, "sitios.json"), "utf8")) as DeLosSitiosPorBase;
    const ids = d.sitios.map((s) => s.id);
    assert.equal(ids.length, 9);
    assert.equal(new Set(ids).size, 9);
    assert.deepEqual(ids.slice(0, 4), ["Q101", "Q102", "Q103", "Q201"]);
    for (const s of SITIOS_DE_BASES) assert.equal(d.porBase!.deQueBase[s.id], deLaBase(s.id));
    assert.equal(d.porBase!.cajas.length, 3);
    // Lo que dicen los artículos, solo de los que no lo tenían, de una vez.
    assert.equal(resumidos.length, 1);
    assert.ok(!resumidos[0].includes("Q101"));
    assert.equal(d.resumenes.Q101, "The quay.");
    assert.equal(d.resumenes.Q303, "About Mirador del Lago.");
    // Un run que se retoma no vuelve a pedir nada.
    assert.deepEqual(await traerSitiosPorBase(run, ENTENDIDO_DE_BASES, f), []);
    assert.equal(pedidas.length, 3);

    // Lo que se le da al del día a día: una sola llamada, con las bases, sus días y su día del traslado.
    const piezas = Object.fromEntries(
      piezasDeLosSitiosPorBase(run, ENTENDIDO_DE_BASES).map((p) => [
        p.ruta,
        "contenido" in p ? String(p.contenido) : "",
      ]),
    );
    assert.deepEqual(Object.keys(piezas).sort(), [
      "days.json",
      "route.json",
      "sights.json",
      "trip.json",
      "warnings.json",
    ]);
    const route = JSON.parse(piezas["route.json"]);
    assert.deepEqual(
      route.bases.map((b: { id: string; transfer_day: string | null }) => [b.id, b.transfer_day]),
      [
        ["b1", null],
        ["b2", "2027-04-13"],
        ["b3", "2027-04-15"],
      ],
    );
    assert.deepEqual(route.bases[2].days, ["2027-04-15", "2027-04-16", "2027-04-17"]);
    const sights = JSON.parse(piezas["sights.json"]) as { id: string; base: string }[];
    assert.equal(sights.length, 9);
    for (const s of sights) assert.equal(s.base, deLaBase(s.id));
    const m = materialDeLosSitiosPorBase(run, ENTENDIDO_DE_BASES);
    assert.deepEqual(m.bases!.noches, { b1: 3, b2: 2, b3: 2 });
    assert.equal(m.noches, 7);
    assert.equal(m.dicho!.Q303, "Mirador del Lago viewpoint in an invented region About Mirador del Lago.");
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

test("una base cuyos sitios no llegan no para nada: se dice, y siguen los de las demás", async () => {
  const run = unRun(RUTA, []);
  try {
    const { f } = fuenteDeMentira("no contesta");
    const avisos = await traerSitiosPorBase(run, ENTENDIDO_DE_BASES, f);
    assert.deepEqual(avisos, ["sin los sitios de alrededor de Sierra Inventada: no contesta"]);
    const d = JSON.parse(readFileSync(join(run, "sitios.json"), "utf8")) as DeLosSitiosPorBase;
    // Lo que trajeron las otras dos bases, se queda.
    assert.ok(d.sitios.some((s) => s.id === "Q101") && d.sitios.some((s) => s.id === "Q301"));
    assert.deepEqual(d.avisos, avisos);
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

test("en el run, los días por base se reparten, pasan la puerta 9 y se guardan con su base", async () => {
  const run = unRun();
  try {
    await traerSitiosPorBase(run, ENTENDIDO_DE_BASES, fuenteDeMentira().f);
    const entrega: EntregaDeSitios = {
      seat: "sights-picker",
      go: PARADAS.map((p) => ({
        id: p.id,
        why: p.porQue,
        minutes: p.minutos,
        best_time: "any",
        book_ahead: "unknown",
        must: p.imprescindible,
      })),
      skip: [],
      missing: [],
      unknowns: [],
    } as EntregaDeSitios;
    assert.deepEqual(puertaSitios(entrega, materialDeLosSitiosPorBase(run, ENTENDIDO_DE_BASES)).rojos, []);
    const rojos = repartirLosDiasPorBase(run, ENTENDIDO_DE_BASES, entrega, new Map(), ["un aviso"], {
      [idDelTraslado("b1", "b2")]: 75,
    });
    assert.deepEqual(rojos, []);
    const d = JSON.parse(readFileSync(join(run, "dias.json"), "utf8"));
    assert.equal(d.puerta.verde, true);
    assert.deepEqual(d.avisos, ["un aviso"]);
    assert.equal(d.reparto.dias.length, 8);
    for (const dia of d.reparto.dias)
      for (const id of dia.paradas) assert.equal(d.porBase.delDia[dia.fecha], deLaBase(id), `${id} el ${dia.fecha}`);
    // El primer traslado, medido en hora y cuarto; el segundo, sin medir: medio día.
    assert.equal(d.porBase.topes["2027-04-13"].entero, DIA_ENTERO - 75);
    assert.equal(d.porBase.topes["2027-04-15"].entero, DIA_ENTERO / 2);
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

test("un viaje de una base no pide nada más ni toca sus sitios", async () => {
  const una = {
    ...RUTA,
    entrega: { ...RUTA.entrega, shape: "single_base", bases: [{ ...RUTA.entrega.bases[0], nights: 7 }], transfers: [] },
    zonas: RUTA.zonas.filter((z) => z.base === "b1"),
  } satisfies typeof RUTA;
  const run = unRun(una);
  try {
    const antes = readFileSync(join(run, "sitios.json"), "utf8");
    const { f, pedidas, resumidos } = fuenteDeMentira();
    assert.deepEqual(await traerSitiosPorBase(run, ENTENDIDO_DE_BASES, f), []);
    assert.equal(pedidas.length, 0, "ni una llamada de más");
    assert.equal(resumidos.length, 0);
    assert.equal(readFileSync(join(run, "sitios.json"), "utf8"), antes);
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});
