// Arreglar en el momento y el cuaderno de arreglos (16.7): el conductor, en cada parada de un asiento y con sus topes;
// lo que arregló, al cuaderno de ese asiento, que lo recibe en el run siguiente de cualquier viajero; lo que no pasa
// su comprobación, fuera; y la lista para el PM. Con el caso inventado, en una mesa de prueba y con un conductor de
// mentira: sin gastar.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import {
  CONDUCTOR,
  LLAMADAS_AL_CONDUCTOR_POR_RUN,
  VUELTAS_DEL_CONDUCTOR_POR_PASO,
} from "../../agent/data/conductor.ts";
import {
  CUADERNOS,
  DIAS_DE_UNA_ENTRADA,
  EN_EL_DEL_CONDUCTOR,
  EN_EL_MATERIAL,
  ENTRADAS_POR_ASIENTO,
  PESO_AL_ASIENTO,
  VECES_PARA_EL_PM,
} from "../../agent/data/cuaderno.ts";
import { ENTREGA, PASOS } from "../../agent/gates/puerta_metodo.ts";
import { pegasDeLaIndicacion, rojoLimpio, vocabulario } from "../../agent/gates/puerta_cuaderno.ts";
import { actaDe, actaDeCara, paradaDeCara } from "../../agent/launcher/acta.ts";
import type { Lanzador } from "../../agent/launcher/asiento.ts";
import { darElAdelante, llevar } from "../../agent/launcher/casa.ts";
import {
  apuntarArreglo,
  cuadernoParaElAsiento,
  leerCuaderno,
  listaParaElPM,
  mesaDe,
  type Origen,
} from "../../agent/launcher/cuaderno.ts";
import { abrirViaje, nuevoRun, pasar } from "../../agent/launcher/mesa.ts";
import { puestosDe } from "../../agent/launcher/puesto.ts";
import { fuentesInventadas, GASTO, leerJson, seisPasos, trabaja, type Objeto } from "../cases/inventado/asientos.ts";
import { ENTENDIDO } from "../cases/inventado/investigacion.ts";

const RAIZ = resolve(import.meta.dirname, "..", "..");
const DE_DETRAS = new Set(["calendar", "papers"]);
const vuelta = (id: string): number => Number(/-v(\d+)$/.exec(id)?.[1] ?? 1);

/** Una mesa de prueba, fuera del repositorio, que se borra al acabar. */
async function conMesa(prueba: (mesa: string) => Promise<void>): Promise<void> {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-cuaderno-"));
  try {
    await prueba(mesa);
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
}

/** Un run nuevo de un viaje nuevo de un viajero, en esa mesa, listo para investigar con su adelante. */
function runEnLaMesa(mesa: string, dueno: string): string {
  const v = abrirViaje({ dueno, entendido: ENTENDIDO, mesa });
  pasar(v, "confirmed");
  const run = nuevoRun(v);
  darElAdelante(run, 5);
  return run;
}

/** Lo que entrega el conductor de mentira: una vuelta más con esta indicación, o parar y contarlo. */
const otraVuelta = (hint: string) => (): Objeto => ({
  seat: "conductor",
  decision: "retry_with_hint",
  hint,
  kind: "seat_kept_failing",
  options: ["retry"],
  message: "",
  why: "A red of form with a clear fix.",
});
const UNA_BUENA = "The field seat is always the name of this seat (DELIVERY.md, its first field).";

type Guion = {
  /** Lo que le pasa a cada asiento con IA en cada vuelta: trabajar bien, o un rojo de forma. */
  asiento?: (asiento: string, vuelta: number) => "bien" | "rojo";
  conductor?: () => Objeto;
};

/** Un lanzador de mentira con guion. Apunta lo que lanza, y lo que había en el material de cada puesto. */
function lanzadorConGuion(g: Guion): Lanzador & { lanzados: string[]; materiales: Map<string, string[]> } {
  const lanzador = (async (_orden, puesto) => {
    const run = resolve(puesto.carpeta, "..", "..");
    lanzador.materiales.set(puesto.id, readdirSync(join(puesto.carpeta, "in")).sort());
    if (DE_DETRAS.has(puesto.asiento)) {
      trabaja(run, puesto.id);
      return { ...GASTO, usd: 0 };
    }
    lanzador.lanzados.push(puesto.id);
    if (puesto.asiento === "conductor") {
      const entrega = (g.conductor ?? otraVuelta(UNA_BUENA))();
      const textos = seisPasos(readdirSync(join(puesto.carpeta, "in")).sort(), entrega);
      for (const nombre of [...PASOS, ENTREGA]) writeFileSync(join(puesto.carpeta, "out", nombre), textos[nombre]);
      return GASTO;
    }
    const que = g.asiento?.(puesto.asiento, vuelta(puesto.id)) ?? "bien";
    // Un rojo de forma: la entrega dice ser de otro asiento.
    trabaja(run, puesto.id, que === "rojo" ? (_a, e) => void (e.seat = "someone-else") : undefined);
    return GASTO;
  }) as Lanzador & { lanzados: string[]; materiales: Map<string, string[]> };
  lanzador.lanzados = [];
  lanzador.materiales = new Map();
  return lanzador;
}

/** En rojo sus tres vueltas (la primera y las dos de la casa), y bien desde la que pide el conductor. */
const rojoHastaElConductor =
  (...asientos: string[]) =>
  (asiento: string, v: number): "bien" | "rojo" =>
    asientos.includes(asiento) && v <= 3 ? "rojo" : "bien";

const conductores = (l: { lanzados: string[] }): string[] => l.lanzados.filter((p) => p.startsWith("conductor"));

test("dos paradas en pasos distintos de un run: se le llama al conductor en las dos, y el viaje sale", async () => {
  await conMesa(async (mesa) => {
    const run = runEnLaMesa(mesa, "ana");
    const lanzador = lanzadorConGuion({ asiento: rojoHastaElConductor("route-planner", "sights-picker") });
    const r = await llevar(run, fuentesInventadas(), lanzador);
    assert.equal(r.hecho, true);
    assert.deepEqual(conductores(lanzador), ["conductor-1", "conductor-2"]);
    const acta = actaDe(run);
    assert.deepEqual(
      acta.conductores.map((c) => [c.n, c.para.en, c.estado, c.al_cuaderno]),
      [
        [1, "route", "retry", "saved"],
        [2, "pick", "retry", "saved"],
      ],
    );
    // La última, como antes, y en el acta de cara, cada una por claves.
    assert.equal(acta.conductor?.n, 2);
    assert.deepEqual(
      actaDeCara(acta).conductores.map((c) => [c.n, c.paso, c.estado, c.decision]),
      [
        [1, "route", "retry", "retry_with_hint"],
        [2, "pick", "retry", "retry_with_hint"],
      ],
    );
    assert.ok(!JSON.stringify(actaDeCara(acta)).includes(UNA_BUENA));
    // Lo contado en vivo: cada llamada, una vez.
    const vivo = readFileSync(join(run, "vivo.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l))
      .filter((s) => s.clase === "conductor")
      .map((s) => `${s.ref}:${s.n ?? 1}`);
    assert.deepEqual(vivo, ["looking:1", "retry:1", "looking:2", "retry:2"]);
  });
});

test("el tope por paso: dos vueltas de más, y en la tercera parada del paso ya no se le llama", async () => {
  await conMesa(async (mesa) => {
    const run = runEnLaMesa(mesa, "ana");
    const lanzador = lanzadorConGuion({ asiento: (a) => (a === "route-planner" ? "rojo" : "bien") });
    const r = await llevar(run, fuentesInventadas(), lanzador);
    assert.equal(r.parado?.en, "route");
    assert.equal(conductores(lanzador).length, VUELTAS_DEL_CONDUCTOR_POR_PASO);
    // Lo que se le dice en cada llamada: cuántas le quedan en ese paso.
    const quedan = (n: number): unknown =>
      leerJson(join(run, "puestos", `conductor-${n}`, "in", "stop.json")).passes_left_in_step;
    assert.deepEqual([quedan(1), quedan(2)], [2, 1]);
    // Ninguna se guardó: ninguna vuelta pasó sus puertas.
    assert.deepEqual(
      actaDe(run).conductores.map((c) => c.al_cuaderno),
      ["not_fixed", "not_fixed"],
    );
    assert.deepEqual(leerCuaderno(mesa, "route-planner").entradas, []);
    assert.equal(paradaDeCara(run)?.conductor_tries, 2);
    // Otra vuelta de la casa no lo llama más.
    await llevar(run, fuentesInventadas(), lanzador);
    assert.equal(conductores(lanzador).length, VUELTAS_DEL_CONDUCTOR_POR_PASO);
  });
});

test("el tope por run: pasadas sus llamadas, una parada de otro paso ya no lo llama", async () => {
  await conMesa(async (mesa) => {
    const run = runEnLaMesa(mesa, "ana");
    // La ruta se arregla a la segunda vuelta de más; los sitios, también: cuatro llamadas. El cruce se queda sin él.
    const lanzador = lanzadorConGuion({
      asiento: (a, v) =>
        a === "trip-crosser" || ((a === "route-planner" || a === "sights-picker") && v <= 4) ? "rojo" : "bien",
    });
    const r = await llevar(run, fuentesInventadas(), lanzador);
    assert.equal(LLAMADAS_AL_CONDUCTOR_POR_RUN, 4);
    assert.equal(r.parado?.en, "cross");
    assert.equal(conductores(lanzador).length, LLAMADAS_AL_CONDUCTOR_POR_RUN);
    assert.deepEqual(
      actaDe(run).conductores.map((c) => c.para.en),
      ["route", "route", "pick", "pick"],
    );
    // La parada del cruce la dice el código, sin conductor.
    assert.equal(paradaDeCara(run)?.looking, false);
    assert.equal(paradaDeCara(run)?.conductor_tries, undefined);
  });
});

test("un arreglo que funciona va al cuaderno, y el asiento lo recibe en el run de otro viajero", async () => {
  await conMesa(async (mesa) => {
    const run = runEnLaMesa(mesa, "ana");
    await llevar(run, fuentesInventadas(), lanzadorConGuion({ asiento: rojoHastaElConductor("route-planner") }));
    const c = leerCuaderno(mesa, "route-planner");
    assert.ok(c.entradas.length >= 1);
    for (const e of c.entradas) {
      assert.equal(e.indicacion, UNA_BUENA);
      assert.equal(e.veces, 1);
      assert.equal(e.de[0].puesto, "ruta-v4");
    }
    assert.ok(c.entradas.some((e) => e.rojo.donde === "seat"));
    // El asiento de este run no lo tenía: el cuaderno estaba vacío al montar su primer puesto.
    assert.ok(!readdirSync(join(run, "puestos", "ruta-v1", "in")).includes(EN_EL_MATERIAL));

    // Otro viajero, otro viaje: su asiento de la ruta lo recibe con su material, y solo él.
    const otro = runEnLaMesa(mesa, "beto");
    const lanzador = lanzadorConGuion({});
    const r = await llevar(otro, fuentesInventadas(), lanzador);
    assert.equal(r.hecho, true);
    assert.ok(lanzador.materiales.get("ruta-v1")?.includes(EN_EL_MATERIAL));
    for (const [puesto, material] of lanzador.materiales)
      if (!puesto.startsWith("ruta")) assert.ok(!material.includes(EN_EL_MATERIAL), puesto);
    const dado = leerJson(join(otro, "puestos", "ruta-v1", "in", EN_EL_MATERIAL));
    assert.match(dado.what_this_is, /below your contract and your rules/);
    assert.ok(dado.fixes.some((f: Objeto) => f.hint === UNA_BUENA && f.red.where === "seat"));
    // Lleva solo el rojo, la indicación y las veces: ni de qué viaje salió, ni nada del viajero.
    const texto = JSON.stringify(dado);
    for (const dato of ["ana", "runs", ENTENDIDO.destination.name, ENTENDIDO.dates.check_in, "ruta-v4"])
      assert.ok(!texto.includes(dato), dato);
    // Su acuse lo nombra, como cualquier pieza: la puerta de todos lo pasó en verde.
    assert.equal(leerJson(join(otro, "ruta-v1.puertas.json")).verde, true);
  });
});

test("el conductor ve el cuaderno del asiento que paró, cuando lo hay", async () => {
  await conMesa(async (mesa) => {
    const origen: Origen = { viaje: "x", run: 1, puesto: "ruta-v4" };
    apuntarArreglo(
      mesa,
      "route-planner",
      { donde: "seat", que: "la entrega no es del asiento de la ruta" },
      UNA_BUENA,
      origen,
    );
    const run = runEnLaMesa(mesa, "ana");
    await llevar(run, fuentesInventadas(), lanzadorConGuion({ asiento: rojoHastaElConductor("route-planner") }));
    const material = readdirSync(join(run, "puestos", "conductor-1", "in"));
    assert.ok(material.includes(EN_EL_DEL_CONDUCTOR));
    assert.ok(!material.includes(EN_EL_MATERIAL));
  });
});

test("una vuelta de más que no pasa sus puertas no entra en el cuaderno", async () => {
  await conMesa(async (mesa) => {
    const run = runEnLaMesa(mesa, "ana");
    // La primera vuelta de más, en rojo; la segunda, bien: solo la segunda es un arreglo.
    const lanzador = lanzadorConGuion({ asiento: (a, v) => (a === "route-planner" && v <= 4 ? "rojo" : "bien") });
    const r = await llevar(run, fuentesInventadas(), lanzador);
    assert.equal(r.hecho, true);
    assert.deepEqual(
      actaDe(run).conductores.map((c) => c.al_cuaderno),
      ["not_fixed", "saved"],
    );
    assert.ok(leerCuaderno(mesa, "route-planner").entradas.every((e) => e.de[0].puesto === "ruta-v5"));
  });
});

test("una indicación con un nombre, una cifra, una cita o una palabra del viaje no entra, y se cuenta", async () => {
  const malas = [
    `Name the base ${ENTENDIDO.destination.name} as the field seat says.`,
    "The field seat goes 3 times.",
    "Copy «the market by the river» into the field seat.",
    `Write ${ENTENDIDO.destination.name.split(" ")[1].toLowerCase()} in the field seat.`,
    "Never write sk-ant-abcdefghijkl in the field seat.",
  ];
  await conMesa(async (mesa) => {
    for (const hint of malas) {
      const run = runEnLaMesa(mesa, "ana");
      const r = await llevar(
        run,
        fuentesInventadas(),
        lanzadorConGuion({ asiento: rojoHastaElConductor("route-planner"), conductor: otraVuelta(hint) }),
      );
      // La vuelta se dio igual, y el viaje salió: lo que no se guarda es el arreglo.
      assert.equal(r.hecho, true, hint);
      assert.equal(actaDe(run).conductores[0].al_cuaderno, "hint_refused", hint);
    }
    const c = leerCuaderno(mesa, "route-planner");
    assert.deepEqual(c.entradas, []);
    assert.equal(c.no_guardadas.hint_refused, malas.length);
    // Lo que se cuenta no lleva lo que decía.
    const texto = readFileSync(join(mesa, CUADERNOS, "route-planner.json"), "utf8");
    assert.ok(!texto.includes("Villa") && !texto.includes("sk-ant"));
  });
});

test("la puerta del cuaderno: la indicación entera o nada, y el rojo, limpio", () => {
  const casa = vocabulario([
    "the field seat is always name of this delivery md its first notes file step every note names common method rule",
    "T2 use in sheet json bases nights as says has items go there see for write to about",
  ]);
  const viaje = vocabulario(["Villa Inventada mercado inventado 2027-01-09 field"]);
  const v = { casa, viaje };
  assert.deepEqual(pegasDeLaIndicacion(UNA_BUENA, v), []);
  assert.deepEqual(pegasDeLaIndicacion("Every note names its file (common method, step 3, rule T2).", v), []);
  assert.deepEqual(pegasDeLaIndicacion("Use `in/sheet.json` and `bases[].nights` as the field says.", v), []);
  const pega = (h: string): string[] => pegasDeLaIndicacion(h, v);
  assert.ok(pega("Use the Mercado field.").some((p) => /nombra/.test(p)));
  assert.ok(pega("The mercado field.").some((p) => /palabra de ese viaje/.test(p)));
  assert.ok(pega("The field has 12 items.").some((p) => /cifras/.test(p)));
  assert.ok(pega('The field says "go there".').some((p) => /comillas/.test(p)));
  assert.ok(pega("See `Villa Inventada` in the field.").some((p) => /campo/.test(p)));
  assert.ok(pega("See https://example.org for the field.").some((p) => /enlace/.test(p)));
  assert.ok(pega("Write to ana@example.org about the field.").some((p) => /enlace|correo/.test(p)));
  assert.deepEqual(pega(""), ["está vacía"]);
  assert.ok(pega("x".repeat(401)).length > 0);

  // El rojo: cada cifra, a «#»; lo del viaje que no es de la casa y cada nombre, a «_»; lo citado, fuera.
  assert.deepEqual(rojoLimpio({ donde: "bases[2].nights", que: "lleva 1 noche y el mínimo es 2" }, v), {
    donde: "bases[#].nights",
    que: "lleva # noche y el mínimo es #",
  });
  assert.deepEqual(rojoLimpio({ donde: "go[0]", que: "elige Mercado Inventado, que no está en los datos" }, v), {
    donde: "go[#]",
    que: "elige _ _, que no está en los datos",
  });
  assert.deepEqual(rojoLimpio({ donde: "why", que: "dice «villa inventada» sin fuente" }, v), {
    donde: "why",
    que: "dice _ sin fuente",
  });
  assert.equal(rojoLimpio({ donde: "x", que: "Villa 2027" }, v), null);
});

test("el cuaderno no pasa de su tope: las repetidas se juntan, las viejas se van, y pesa poco", async () => {
  await conMesa(async (mesa) => {
    const ahora = new Date("2031-01-10T10:00:00Z");
    const origen = (n: number): Origen => ({ viaje: `v${n}`, run: 1, puesto: "ruta-v4" });
    const rojo = (n: string) => ({ donde: "seat", que: `la entrega no es del asiento ${n}` });
    const letras = "abcdefghijklmnopqrstuvwxyz";
    for (let i = 0; i < ENTRADAS_POR_ASIENTO + 3; i++)
      apuntarArreglo(mesa, "route-planner", rojo(letras[i]), UNA_BUENA, origen(i), new Date(ahora.getTime() + i));
    const c = leerCuaderno(mesa, "route-planner");
    assert.equal(c.entradas.length, ENTRADAS_POR_ASIENTO);
    // Se fueron las que hace más que no se vieron: las tres primeras.
    assert.ok(!c.entradas.some((e) => ["a", "b", "c"].includes(e.rojo.que.at(-1) as string)));
    // La misma: una vez más, con la última indicación; el mismo origen, no cuenta dos veces.
    const luego = new Date(ahora.getTime() + 1000);
    apuntarArreglo(mesa, "route-planner", rojo("z"), "The field seat names this seat.", origen(99), luego);
    apuntarArreglo(mesa, "route-planner", rojo("z"), "The field seat names this seat.", origen(99), luego);
    const z = leerCuaderno(mesa, "route-planner").entradas.find((e) => e.rojo.que.endsWith(" z"));
    assert.equal(z?.veces, 1);
    apuntarArreglo(mesa, "route-planner", rojo("z"), UNA_BUENA, origen(100), luego);
    const z2 = leerCuaderno(mesa, "route-planner").entradas.find((e) => e.rojo.que.endsWith(" z"));
    assert.deepEqual([z2?.veces, z2?.indicacion], [2, UNA_BUENA]);
    // Las viejas no se dan: pasados sus días, el asiento no recibe nada.
    const despues = new Date(ahora.getTime() + (DIAS_DE_UNA_ENTRADA + 1) * 24 * 3600 * 1000);
    assert.equal(cuadernoParaElAsiento(mesa, "route-planner", { conInternet: false, ahora: despues }), null);
    // Lo que se le da no pasa de su peso, y va lo más repetido primero.
    const dado = cuadernoParaElAsiento(mesa, "route-planner", { conInternet: false, ahora }) as string;
    assert.ok(dado.length <= PESO_AL_ASIENTO);
    assert.equal(JSON.parse(dado).fixes[0].times, 2);
  });
});

test("a un asiento que sale a internet no se le da nada que no pueda salir", async () => {
  await conMesa(async (mesa) => {
    const o: Origen = { viaje: "x", run: 1, puesto: "a-v4" };
    apuntarArreglo(mesa, "calendar", { donde: "seat", que: "falta" }, "Never put sk-ant-abcdefghijkl in a note.", o);
    apuntarArreglo(mesa, "calendar", { donde: "notes", que: "sin fuente" }, UNA_BUENA, o);
    const sin = JSON.parse(cuadernoParaElAsiento(mesa, "calendar", { conInternet: false }) as string);
    const con = JSON.parse(cuadernoParaElAsiento(mesa, "calendar", { conInternet: true }) as string);
    assert.equal(sin.fixes.length, 2);
    assert.deepEqual(
      con.fixes.map((f: Objeto) => f.hint),
      [UNA_BUENA],
    );
    // Una entrada tocada a mano con una cifra o un enlace no se le da a nadie.
    apuntarArreglo(mesa, "listener", { donde: "seat", que: "falta" }, "See https://example.org now.", o);
    apuntarArreglo(mesa, "listener", { donde: "seat", que: "lleva 3" }, UNA_BUENA, o);
    assert.equal(cuadernoParaElAsiento(mesa, "listener", { conInternet: false }), null);
  });
});

test("la lista para el PM: el mismo rojo arreglado una y otra vez en un asiento, con su prueba", async () => {
  await conMesa(async (mesa) => {
    const rojo = { donde: "seat", que: "la entrega no es del asiento de la ruta" };
    for (let i = 1; i < VECES_PARA_EL_PM; i++)
      apuntarArreglo(mesa, "route-planner", rojo, UNA_BUENA, { viaje: `v${i}`, run: 1, puesto: "ruta-v4" });
    assert.deepEqual(listaParaElPM(mesa), []);
    apuntarArreglo(mesa, "route-planner", rojo, UNA_BUENA, { viaje: "vz", run: 2, puesto: "ruta-v5" });
    const lista = listaParaElPM(mesa);
    assert.equal(lista.length, 1);
    assert.deepEqual([lista[0].asiento, lista[0].veces, lista[0].rojo], ["route-planner", VECES_PARA_EL_PM, rojo]);
    assert.equal(lista[0].de.length, VECES_PARA_EL_PM);
    // Se lee desde la terminal, y solo lee.
    const salida = execFileSync(process.execPath, [join(RAIZ, "agent", "launcher", "cuaderno.ts"), "lista"], {
      env: { ...process.env, ELDORADO_MESA: mesa },
      encoding: "utf8",
    });
    assert.match(salida, /route-planner: 3 veces/);
    assert.match(salida, /vz\/runs\/2 \(ruta-v5\)/);
    const vacia = execFileSync(process.execPath, [join(RAIZ, "agent", "launcher", "cuaderno.ts"), "lista"], {
      env: { ...process.env, ELDORADO_MESA: mkdtempSync(join(tmpdir(), "el-dorado-vacia-")) },
      encoding: "utf8",
    });
    assert.match(vacia, /Nada para el PM/);
  });
});

test("retomar un run cortado con el conductor a medias no le llama de más", async () => {
  await conMesa(async (mesa) => {
    const run = runEnLaMesa(mesa, "ana");
    const lanzador = lanzadorConGuion({ asiento: rojoHastaElConductor("route-planner") });
    await llevar(run, fuentesInventadas(), lanzador, { conductor: false });
    // Cortada justo después de apuntar su llamada y antes de montar su puesto.
    const parada = actaDe(run).parada;
    writeFileSync(
      join(run, CONDUCTOR),
      JSON.stringify([
        {
          n: 1,
          puesto: "conductor-1",
          para: {
            puesto: parada?.puesto,
            asiento: parada?.asiento,
            vuelta: parada?.vuelta,
            clase: parada?.clase,
            en: parada?.en,
          },
          estado: "working",
          rojos: [],
          decision: null,
          kind: null,
          options: [],
          message: null,
          hint: "",
          vuelta_extra: null,
        },
      ]),
    );
    const r = await llevar(run, fuentesInventadas(), lanzador);
    assert.equal(r.hecho, true);
    assert.deepEqual(conductores(lanzador), ["conductor-1"]);
    assert.ok(!puestosDe(run).some((p) => p.id === "conductor-2"));
    // Y otra vuelta de la casa no apunta el arreglo dos veces.
    await llevar(run, fuentesInventadas(), lanzador);
    assert.ok(leerCuaderno(mesa, "route-planner").entradas.every((e) => e.veces === 1));
  });
});

test("un run suelto, sin mesa, ni recibe cuaderno ni lo escribe", () => {
  const suelto = mkdtempSync(join(tmpdir(), "el-dorado-suelto-"));
  try {
    assert.equal(mesaDe(suelto), null);
    assert.ok(!existsSync(join(suelto, CUADERNOS)));
  } finally {
    rmSync(suelto, { recursive: true, force: true });
  }
});
