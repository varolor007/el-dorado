// Los traslados suman igual en todos los sitios (arreglo del bloque 15): la manera, la tabla del cruce (y lo que leen
// el que cruza y el que explica), el presupuesto, el cierre y la web siguen una sola regla, la de
// `cuentaDeLosTraslados` (agent/output/bases.ts): lo que se sabe suma, y se dice cuántos traslados faltan y cuáles.
// Con el viaje inventado de tres bases: una manera que va en transporte en el primer traslado (22) y en un ferri sin
// saber en el segundo. Sin internet y sin gastar.

import assert from "node:assert/strict";
import { test } from "node:test";
import { hayAlgoSinSaber } from "../../agent/gates/puerta_explica.ts";
import {
  comprobarViaje,
  cuentaDeLosTrasladosDe,
  partesDeLaManera,
  totalDeLasPartes,
  type Manera,
  type Viaje,
} from "../../agent/output/viaje.ts";
import { loQueNoSeVuelveAPedir, trasladosDelCierre } from "../../agent/scripts/cierre.ts";
import type { ParaExplicar } from "../../agent/scripts/explica.ts";
import { presupuestoDe } from "../../agent/scripts/presupuesto.ts";
import { partesDeUnaFila } from "../../agent/scripts/tabla_por_bases.ts";
import { viajeInventado } from "../cases/inventado/viaje.ts";
import { viajeDeBasesConCapas } from "../cases/inventado/capas_por_base.ts";
import { cuentasPorBase } from "../../web/src/lib/bases.ts";

/** El viaje de tres bases, con su primera manera en transporte (22) y en un ferri sin su página, que no se sabe. */
function conUnFerriSinSaber(): { v: Viaje; m: Manera } {
  const v = viajeDeBasesConCapas();
  // El caso grabado ya trae el ferri con la página del de moverse: aquí, el del segundo traslado va sin ella, que es
  // como queda cuando el de moverse no la da.
  const segundo = v.porBases!.traslados.find((t) => t.id === "b2>b3")!;
  segundo.modos = segundo.modos.map((x) =>
    x.modo === "ferry" ? { modo: "ferry", minutos: null, coste: null, origen: null } : x,
  );
  const m = v.maneras[0];
  const pb = m.porBases!;
  pb.traslados = [
    { traslado: "b1>b2", modo: "transit" },
    { traslado: "b2>b3", modo: "ferry" },
  ];
  pb.partes = partesDeLaManera(v, m, pb);
  m.total = totalDeLasPartes(pb.partes);
  v.presupuesto = presupuestoDe(v, { moverse: v.moverse }, { zonas: v.zonasDeLaRuta });
  return { v, m };
}

test("la regla: el traslado que se sabe suma, y el ferri sin saber no, y se dice cuál", () => {
  const { v, m } = conUnFerriSinSaber();
  const cuenta = cuentaDeLosTrasladosDe(v, m);
  assert.equal(cuenta.total, 22);
  assert.deepEqual(cuenta.sinSumar, ["b2>b3"]);
  assert.deepEqual(comprobarViaje(v), []);
});

test("los cinco sitios dicen lo mismo de los traslados: manera, tabla, presupuesto, cierre y web", () => {
  const { v, m } = conUnFerriSinSaber();
  const pb = m.porBases!;
  // 1. La manera.
  assert.equal(pb.partes.traslados, 22);
  assert.deepEqual(pb.partes.trasladosSinSumar, ["b2>b3"]);
  const dormir = pb.partes.dormir.reduce((s, d) => s + d.total, 0);
  assert.equal(m.total, dormir + 180 + 170 + 22);
  // 2. La tabla del cruce: las mismas partes, con los traslados que no suman dichos.
  const fila = partesDeUnaFila(pb.partes.dormir, v.porBases!, v.transportes, m.moneda, pb.traslados);
  assert.equal(fila.traslados, 22);
  assert.deepEqual(fila.trasladosSinSumar, ["b2>b3"]);
  assert.equal(totalDeLasPartes(fila), m.total);
  // 3. El presupuesto: 22 sumados y uno que falta.
  const delPresupuesto = v.presupuesto!.maneras.find((x) => x.manera === m.id)!;
  const transfers = delPresupuesto.partes.find((p) => p.parte === "transfers")!;
  assert.deepEqual([transfers.total, transfers.faltan], [22, 1]);
  // 4. El cierre: lo que no se vuelve a pedir, y cada traslado dice si suma.
  assert.equal(loQueNoSeVuelveAPedir(v, m), 22);
  assert.deepEqual(
    trasladosDelCierre(v, m).map((t) => [t.traslado, t.suma]),
    [
      ["b1>b2", 22],
      ["b2>b3", null],
    ],
  );
  // 5. La web: el total con los 22, y el traslado que no suma, con sus dos bases.
  const cuentas = cuentasPorBase(v, m);
  assert.equal(cuentas.total, m.total);
  assert.equal(cuentas.partes.find((p) => p.que === "traslados")!.total, 22);
  assert.deepEqual(
    cuentas.sinSumar.map((x) => [x.de.id, x.a.id]),
    [["b2", "b3"]],
  );
  assert.deepEqual(cuentas.noSeSabe, []);
});

test("sin saber ningún traslado, todos lo dicen igual: no se sabe, no suma y faltan los dos", () => {
  const v = viajeDeBasesConCapas();
  const m = v.maneras[0];
  const pb = m.porBases!;
  pb.traslados = pb.traslados.map((t) => ({ ...t, modo: null }));
  pb.partes = partesDeLaManera(v, m, pb);
  m.total = totalDeLasPartes(pb.partes);
  v.presupuesto = presupuestoDe(v, { moverse: v.moverse }, { zonas: v.zonasDeLaRuta });
  assert.equal(pb.partes.traslados, null);
  assert.deepEqual(pb.partes.trasladosSinSumar, ["b1>b2", "b2>b3"]);
  const delPresupuesto = v.presupuesto!.maneras.find((x) => x.manera === m.id)!;
  const transfers = delPresupuesto.partes.find((p) => p.parte === "transfers")!;
  assert.deepEqual([transfers.total, transfers.faltan], [null, 2]);
  assert.equal(loQueNoSeVuelveAPedir(v, m), 0);
  const cuentas = cuentasPorBase(v, m);
  assert.equal(cuentas.sinSumar.length, 2);
  assert.deepEqual(cuentas.noSeSabe, ["traslados"]);
});

test("el que explica dice al viajero un traslado que no suma, aunque los demás sumen", () => {
  const dado = {
    ways: {
      ways: [
        {
          cancellable: true,
          unconfirmed: [],
          parts: {
            lodging: [],
            getting_there: 180,
            getting_back: 170,
            transfers: 22,
            transfers_not_added: ["b2>b3"],
          },
        },
      ],
    },
    checks: [],
  } as unknown as ParaExplicar;
  assert.equal(hayAlgoSinSaber(dado), true);
  const todo = structuredClone(dado) as unknown as { ways: { ways: { parts: { transfers_not_added: string[] } }[] } };
  todo.ways.ways[0].parts.transfers_not_added = [];
  assert.equal(hayAlgoSinSaber(todo as unknown as ParaExplicar), false);
});

test("un viaje de una base no cambia: sin traslados, la cuenta es cero y no falta ninguno", () => {
  const v = viajeInventado();
  for (const m of v.maneras) {
    const c = cuentaDeLosTrasladosDe(v, m);
    assert.deepEqual([c.total, c.sinSumar], [0, []]);
    assert.equal(loQueNoSeVuelveAPedir(v, m), 0);
    assert.deepEqual(cuentasPorBase(v, m).sinSumar, []);
  }
});
