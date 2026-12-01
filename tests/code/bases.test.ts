// Las pruebas de la forma del viaje con bases (15.1): las cuentas de fechas y días, las bases que salen de la ruta, la
// lectura de las dos formas en un solo sitio, el viaje inventado de varias bases y lo que caza su puerta.

import assert from "node:assert/strict";
import { test } from "node:test";
import { MODOS_DE_TRASLADO } from "../../agent/data/bases.ts";
import { MEDIOS } from "../../agent/data/ruta.ts";
import { puertaRuta } from "../../agent/gates/puerta_ruta.ts";
import {
  BASE_UNICA,
  baseDelDia,
  basesSeguidas,
  comprobarViaje,
  cuentaDeLosTraslados,
  diasDeLasBases,
  esDiaDeTraslado,
  fechasDeLasBases,
  maneraPorBasesDe,
  pegasDeLasBases,
  porBasesDe,
  totalDeLasPartes,
  type Viaje,
} from "../../agent/output/viaje.ts";
import { basesDeLaRuta, zonasDeLaRutaDe } from "../../agent/scripts/bases.ts";
import { resolverZonas } from "../../agent/scripts/ruta.ts";
import { fechasDe } from "../../agent/scripts/ritmo.ts";
import { grabadoQueVale } from "../../web/src/lib/grabado.ts";
import {
  ENTENDIDO_DE_BASES,
  entregaDeRutaDeBases,
  LUGARES_DE_BASES,
  rutaDeBases,
  sucesosDeBasesInventados,
  viajeDeBasesInventado,
} from "../cases/inventado/bases.ts";
import { entregaDeRuta, LUGARES } from "../cases/inventado/investigacion.ts";
import { SUCESOS_INVENTADOS, viajeInventado } from "../cases/inventado/viaje.ts";

const copia = <T>(x: T): T => structuredClone(x);
const pegasDe = (v: Viaje): string[] => pegasDeLasBases(v).map((p) => `${p.donde}: ${p.que}`);

test("las fechas de cada base salen de sus noches y su orden, sin huecos ni solapes", () => {
  assert.deepEqual(fechasDeLasBases("2027-04-10", [3, 2, 2]), [
    { entrada: "2027-04-10", salida: "2027-04-13" },
    { entrada: "2027-04-13", salida: "2027-04-15" },
    { entrada: "2027-04-15", salida: "2027-04-17" },
  ]);
  // Cruzan el fin de mes y el de año igual.
  assert.deepEqual(fechasDeLasBases("2027-12-30", [2, 2]), [
    { entrada: "2027-12-30", salida: "2028-01-01" },
    { entrada: "2028-01-01", salida: "2028-01-03" },
  ]);
});

test("cada día es de una base: el del traslado, de la base a la que se llega; y la última lleva el de volver", () => {
  const dias = diasDeLasBases("2027-04-10", [3, 2, 2]);
  assert.deepEqual(dias, [
    ["2027-04-10", "2027-04-11", "2027-04-12"],
    ["2027-04-13", "2027-04-14"],
    ["2027-04-15", "2027-04-16", "2027-04-17"],
  ]);
  // Entre todas, los días del viaje, una vez cada uno.
  assert.deepEqual(dias.flat(), fechasDe("2027-04-10", "2027-04-17"));
  // Una base sola tiene los días de siempre.
  assert.deepEqual(diasDeLasBases("2027-02-12", [2])[0], fechasDe("2027-02-12", "2027-02-14"));
  const bases = dias.map((d, i) => ({ id: `b${i + 1}`, dias: d }));
  assert.equal(baseDelDia(bases, "2027-04-12"), "b1");
  assert.equal(baseDelDia(bases, "2027-04-13"), "b2");
  assert.equal(baseDelDia(bases, "2027-04-17"), "b3");
  assert.equal(baseDelDia(bases, "2027-04-18"), null);
  assert.deepEqual(
    fechasDe("2027-04-10", "2027-04-17").filter((f) => esDiaDeTraslado(bases, f)),
    ["2027-04-13", "2027-04-15"],
  );
  assert.equal(esDiaDeTraslado([bases[0]], "2027-04-10"), false);
});

test("las parejas de bases seguidas: una por cada cambio, y ninguna con una base sola", () => {
  assert.deepEqual(basesSeguidas(["b1", "b2", "b3"]), [
    ["b1", "b2"],
    ["b2", "b3"],
  ]);
  assert.deepEqual(basesSeguidas(["b1"]), []);
  assert.deepEqual(basesSeguidas([]), []);
});

test("los modos de un traslado son medios que puede decir la ruta, o el transporte de la fuente de rutas", () => {
  for (const m of MODOS_DE_TRASLADO) assert.ok(MEDIOS.includes(m) || m === "transit", m);
});

test("la ruta inventada de varias bases pasa la puerta 3, y de ella salen sus bases con fechas, zonas y días", () => {
  const entrega = entregaDeRutaDeBases();
  const puerta = puertaRuta(entrega, {
    viaje: ENTENDIDO_DE_BASES,
    noches: 7,
    lugares: LUGARES_DE_BASES,
    traslados: [],
  });
  assert.deepEqual(puerta.rojos, []);
  const pb = basesDeLaRuta(rutaDeBases(), "2027-04-10");
  assert.deepEqual(
    pb.bases.map((b) => [b.id, b.noches, b.entrada, b.salida, b.zonas, b.dias.length]),
    [
      ["b1", 3, "2027-04-10", "2027-04-13", ["z1", "z2"], 3],
      ["b2", 2, "2027-04-13", "2027-04-15", ["z3"], 2],
      ["b3", 2, "2027-04-15", "2027-04-17", ["z4"], 3],
    ],
  );
  // El punto de cada base, en medio de sus zonas.
  assert.deepEqual(pb.bases[1].punto, { lat: 11.3, lon: 21.5 });
  // Un traslado sin medir entre cada dos bases, el día del cambio.
  assert.deepEqual(pb.traslados, [
    { id: "b1>b2", de: "b1", a: "b2", fecha: "2027-04-13", modos: [] },
    { id: "b2>b3", de: "b2", a: "b3", fecha: "2027-04-15", modos: [] },
  ]);
  assert.deepEqual(pb.llegar, { base: "b1", fecha: "2027-04-10", transportes: [] });
  assert.deepEqual(pb.volver, { base: "b3", fecha: "2027-04-17", transportes: [] });
});

test("una ruta de una base da la misma forma, con una sola base y ningún traslado", () => {
  const entrega = entregaDeRuta();
  const pb = basesDeLaRuta({ entrega, zonas: resolverZonas(entrega, LUGARES) }, "2027-03-05");
  assert.equal(pb.bases.length, 1);
  assert.deepEqual(pb.bases[0].dias, fechasDe("2027-03-05", "2027-03-08"));
  assert.deepEqual(pb.traslados, []);
  assert.equal(pb.llegar.base, pb.volver.base);
});

test("el viaje inventado de varias bases pasa la puerta del viaje y la web lo deja pasar como viaje grabado", () => {
  const v = viajeDeBasesInventado();
  assert.deepEqual(comprobarViaje(v), []);
  assert.notEqual(grabadoQueVale({ viaje: v, sucesos: sucesosDeBasesInventados() }), null);
  // Sus tres maneras, con un alojamiento por base, y sus totales por partes.
  const [barata, mejor, otra] = v.maneras;
  assert.deepEqual(barata.porBases!.partes, {
    dormir: [
      { base: "b1", total: 210 },
      { base: "b2", total: 130 },
      { base: "b3", total: 150 },
    ],
    llegar: 180,
    volver: 170,
    traslados: 92,
    trasladosSinSumar: [],
  });
  assert.equal(barata.total, 210 + 130 + 150 + 180 + 170 + 22 + 70);
  assert.equal(mejor.porBases!.partes.traslados, 130);
  // Un traslado sin modo que se sepa no suma, y se dice cuál; el que se sabe (el coche, 60) sí: el total es lo que se
  // sabe.
  assert.equal(otra.porBases!.partes.traslados, 60);
  assert.deepEqual(otra.porBases!.partes.trasladosSinSumar, ["b2>b3"]);
  assert.equal(otra.total, 300 + 130 + 240 + 180 + 170 + 60);
  // El ferri del segundo traslado no se sabe: los tres en null.
  assert.deepEqual(v.porBases!.traslados[1].modos[1], { modo: "ferry", minutos: null, coste: null, origen: null });
});

test("un viaje de una base, o de antes, se lee como de una sola base, con la misma forma", () => {
  const v = viajeInventado();
  assert.equal(v.porBases, undefined);
  const pb = porBasesDe(v);
  assert.equal(pb.bases.length, 1);
  assert.equal(pb.bases[0].id, BASE_UNICA);
  assert.deepEqual(pb.bases[0].dias, fechasDe(v.entrada, v.salida));
  assert.equal(pb.bases[0].noches, 2);
  assert.deepEqual(pb.traslados, []);
  assert.deepEqual(pb.llegar.transportes, ["t1"]);
  for (const m of v.maneras) {
    const x = maneraPorBasesDe(v, m);
    assert.deepEqual(x.alojamientos, [{ base: BASE_UNICA, alojamiento: m.alojamiento }]);
    assert.equal(totalDeLasPartes(x.partes), m.total);
    // El billete de ida y vuelta va entero en llegar.
    assert.equal(x.partes.volver, 0);
  }
  // Leer no cambia el viaje, y la puerta no tiene nada que decir de él.
  assert.deepEqual(v, viajeInventado());
  assert.deepEqual(pegasDe(v), []);
  assert.notEqual(grabadoQueVale({ viaje: v, sucesos: SUCESOS_INVENTADOS }), null);
});

test("un viaje de una base escrito con la forma de bases pasa la misma puerta", () => {
  const v = viajeInventado();
  v.zonasDeLaRuta = [{ id: "z1", nombre: "Torre Inventada" }];
  v.porBases = porBasesDe(v);
  v.porBases.bases[0].zonas = ["z1"];
  v.maneras = v.maneras.map((m) => ({ ...m, porBases: maneraPorBasesDe(viajeInventado(), m) }));
  assert.deepEqual(comprobarViaje(v), []);
});

test("lo que cuestan los traslados: lo que se sabe suma, y uno sin precio o en otra moneda no suma y se dice", () => {
  const { porBases } = viajeDeBasesInventado();
  const t = porBases!.traslados;
  const elige = (a: string | null, b: string | null) => [
    { traslado: t[0].id, modo: a as never },
    { traslado: t[1].id, modo: b as never },
  ];
  const cuenta = (a: string | null, b: string | null, moneda = "EUR") => {
    const c = cuentaDeLosTraslados(t, elige(a, b), moneda);
    return { total: c.total, sinSumar: c.sinSumar };
  };
  assert.deepEqual(cuenta("car", "car"), { total: 130, sinSumar: [] });
  assert.deepEqual(cuenta("car", "ferry"), { total: 60, sinSumar: [t[1].id] });
  assert.deepEqual(cuenta("car", null), { total: 60, sinSumar: [t[1].id] });
  assert.deepEqual(cuenta("car", "car", "USD"), { total: null, sinSumar: [t[0].id, t[1].id] });
  assert.deepEqual(cuentaDeLosTraslados([], [], "EUR").total, 0);
});

/** Cada trampa, con lo que tiene que decir la puerta. */
const TRAMPAS: [string, (v: Viaje) => void, RegExp][] = [
  ["un hueco entre dos bases", (v) => void (v.porBases!.bases[1].entrada = "2027-04-14"), /hueco o se pisan/],
  ["noches que no suman las del viaje", (v) => void (v.porBases!.bases[2].noches = 3), /suman 8/],
  ["un día que no es de su base", (v) => void (v.porBases!.bases[1].dias = ["2027-04-14"]), /sus días no son/],
  [
    "el día del traslado en la base de la que se sale",
    (v) => {
      v.porBases!.bases[0].dias.push("2027-04-13");
      v.porBases!.bases[1].dias.shift();
    },
    /sus días no son/,
  ],
  ["un día del viaje fuera de toda base", (v) => void (v.dias[0].fecha = "2027-04-18"), /de ninguna base/],
  ["falta un traslado", (v) => void v.porBases!.traslados.pop(), /2 cambios de base/],
  ["un traslado que se salta una base", (v) => void (v.porBases!.traslados[0].a = "b3"), /a la siguiente/],
  ["un traslado otro día", (v) => void (v.porBases!.traslados[0].fecha = "2027-04-12"), /día del cambio/],
  [
    "un modo que dice lo que tarda sin decir de dónde",
    (v) => void (v.porBases!.traslados[0].modos[0].origen = null),
    /no de dónde sale/,
  ],
  [
    "un modo que no sabe nada y cita una fuente",
    (v) => void (v.porBases!.traslados[1].modos[1].origen = { fuente: "inventada", visto: "2027-01-10", enlace: null }),
    /no sabe nada/,
  ],
  ["un modo que no es de su lista", (v) => void (v.porBases!.traslados[0].modos[0].modo = "boat" as never), /su lista/],
  ["una zona de dos bases", (v) => void v.porBases!.bases[1].zonas.push("z1"), /de dos bases/],
  ["una zona que no es de la ruta", (v) => void (v.porBases!.bases[2].zonas = ["z9"]), /zonas de la ruta/],
  ["llegar a otra base", (v) => void (v.porBases!.llegar.base = "b2"), /empieza o acaba/],
  ["volver otro día", (v) => void (v.porBases!.volver.fecha = "2027-04-16"), /se llega o se vuelve/],
  [
    "un billete de ida y vuelta solo para llegar",
    (v) => void (v.transportes[0].vuelve = "2027-04-17"),
    /no sirve para llegar y para volver/,
  ],
  [
    "una manera con un alojamiento de menos",
    (v) => void v.maneras[0].porBases!.alojamientos.pop(),
    /un alojamiento por base/,
  ],
  [
    "una manera cuyo alojamiento no es el de la primera base",
    (v) => void (v.maneras[0].alojamiento = "a-b2-1"),
    /el de la primera base/,
  ],
  ["un total que no suma", (v) => void (v.maneras[1].total += 1), /suma de sus partes/],
  [
    "unas partes que no son las de sus piezas",
    (v) => {
      v.maneras[1].porBases!.partes.dormir[0].total = 250;
      v.maneras[1].total -= 50;
    },
    /las de sus piezas/,
  ],
  [
    "un traslado de un modo que no se midió",
    (v) => void (v.maneras[0].porBases!.traslados[0].modo = "flight"),
    /no se midió/,
  ],
  ["una manera sin sus bases", (v) => void delete v.maneras[2].porBases, /la manera no/],
];

for (const [que, rompe, dice] of TRAMPAS)
  test(`la puerta del viaje con bases caza ${que}`, () => {
    const v = viajeDeBasesInventado();
    rompe(v);
    const pegas = comprobarViaje(v).map((p) => `${p.donde}: ${p.que}`);
    assert.ok(
      pegas.some((p) => dice.test(p)),
      pegas.join("\n"),
    );
  });

test("una manera con bases en un viaje sin ellas no pasa", () => {
  const v = viajeInventado();
  v.maneras[0].porBases = maneraPorBasesDe(v, v.maneras[0]);
  assert.ok(pegasDe(v).some((p) => /el viaje no/.test(p)));
});

test("las zonas del viaje con bases son las de la ruta, con el nombre de sus anclas", () => {
  assert.deepEqual(zonasDeLaRutaDe(rutaDeBases()), [
    { id: "z1", nombre: "Muelle Inventado" },
    { id: "z2", nombre: "Faro del Cabo Inventado" },
    { id: "z3", nombre: "Monasterio de la Sierra" },
    { id: "z4", nombre: "Lago Inventado, Pueblo del Lago" },
  ]);
  assert.deepEqual(copia(viajeDeBasesInventado().zonasDeLaRuta), zonasDeLaRutaDe(rutaDeBases()));
});
