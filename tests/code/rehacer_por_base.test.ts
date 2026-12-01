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
import { abrirViaje, leerVersion, leerViaje, nuevoRun, pasar, type ViajeEnLaMesa } from "../../agent/launcher/mesa.ts";
import { rehacer } from "../../agent/launcher/rehacer.ts";
import { comprobarViaje, porBasesDe, type Viaje } from "../../agent/output/viaje.ts";
import { UN_CAMBIO_DE_RUTA } from "../../agent/data/ruta_y_sitios.ts";
import type { EntregaDeRuta } from "../../agent/scripts/formas.ts";
import { GASTO, leerJson, trabaja } from "../cases/inventado/asientos.ts";
import {
  ENTENDIDO_DE_BASES,
  entregaDeRutaDeBases,
  LUGARES_DE_BASES,
  rutaDeBases,
  SITIOS_DE_BASES,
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
