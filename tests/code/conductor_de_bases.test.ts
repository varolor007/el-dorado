// El conductor sabe de bases (arreglo del bloque 15): en un viaje de varias bases, ve cada base con su id, su nombre,
// sus fechas y su alojamiento; buscar otro alojamiento y añadir uno tuyo llevan `base`, un id de la lista del viaje que
// la casa comprueba; el botón nombra la base por su nombre, dice que las demás no se tocan y lo que costaría cuenta
// solo esa base; sin base no se lanza y el conductor recibe que falta, con las bases para preguntar cuál; una base que
// no es del viaje, `bad_base`; todas a la vez, solo con las palabras del viajero, y su botón lo dice. Un viaje de una
// base, como antes. Con la casa escuchando en esta máquina, el caso inventado de tres bases, asientos de mentira y un
// conductor de mentira: sin gastar.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { darElAdelante, esperarLoDeDetras, llevar } from "../../agent/launcher/casa.ts";
import type { Lanzador } from "../../agent/launcher/asiento.ts";
import { sitiosQueSeDanPorBase } from "../../agent/launcher/dias_por_base.ts";
import type { Fuentes } from "../../agent/launcher/investigar.ts";
import { leerViaje, nuevoRun, pasar } from "../../agent/launcher/mesa.ts";
import { viajeDeLaVersion } from "../../agent/launcher/momentos.ts";
import { CABECERA_DE_LA_SESION, puertaALaWeb, type Puerta } from "../../agent/launcher/puerta_a_la_web.ts";
import { porBasesDe } from "../../agent/output/viaje.ts";
import type { Alojamiento, Estancia, FuenteAlojamiento } from "../../agent/tools/fuentes/tipos.ts";
import { loHabladoQueVale } from "../../web/src/lib/chat.ts";
import { TEXTOS } from "../../web/src/lib/textos.ts";
import { fuentesInventadas, GASTO, lanzadorDeMentira, leerJson, trabaja } from "../cases/inventado/asientos.ts";
import { ENTENDIDO_DE_BASES, entregaDeRutaDeBases, VISTO_DE_BASES } from "../cases/inventado/bases.ts";
import { conductorDeMentira, entregaDelChat, lanzadorConChat, type LoQueVe } from "../cases/inventado/chat.ts";
import { ENTENDIDO } from "../cases/inventado/investigacion.ts";
import { entregaDeSitiosPorBase, fuentesDeVariasBases } from "../cases/inventado/varias_bases.ts";

const LLAVE = "una-llave-larga-e-inventada-para-la-web";
const CORREO = "ana@inventado.example";
const DESDE = new Date("2027-01-01T00:00:00Z").getTime();

/** Pone en `entrega` otra entrega entera: así un asiento de mentira entrega lo de varias bases. */
function cambiaPor(entrega: Record<string, unknown>, otra: object): void {
  for (const k of Object.keys(entrega)) delete entrega[k];
  Object.assign(entrega, otra);
}

type Lanzados = { asiento: string; puesto: string; run: string }[];

/** Los asientos de mentira de un viaje de varias bases, que apuntan a quién lanzan y para qué puesto. */
function asientosDeBases(lanzados: Lanzados): Lanzador {
  return (async (_orden, puesto) => {
    const run = resolve(puesto.carpeta, "..", "..");
    lanzados.push({ asiento: puesto.asiento, puesto: puesto.id, run });
    await new Promise((r) => setImmediate(r));
    trabaja(run, puesto.id, (asiento, entrega) => {
      if (asiento === "route-planner") cambiaPor(entrega, entregaDeRutaDeBases());
      if (asiento === "sights-picker")
        cambiaPor(entrega, entregaDeSitiosPorBase(sitiosQueSeDanPorBase(run, ENTENDIDO_DE_BASES)));
    });
    return GASTO;
  }) as Lanzador;
}

/** Un alojamiento que el viajero vio por su cuenta, junto al lago de la tercera base. */
const TUYO: Alojamiento = {
  fuente: "inventada",
  visto: VISTO_DE_BASES,
  id: "tuyo-lago",
  nombre: "Casa Tuya del Lago Inventada",
  lat: 11.6,
  lon: 22.006,
  nota: 6.5,
  opiniones: 120,
  estrellas: 3,
  tipo: "hotel",
};

/** Las fuentes de tres bases, contando cada llamada a la de alojamiento por las fechas que pide. */
function fuentesQueCuentan(cuenta: string[]): Fuentes {
  const f = fuentesDeVariasBases();
  const camas = f.alojamiento;
  const alojamiento: FuenteAlojamiento = {
    ...camas,
    async lista(e, m) {
      cuenta.push(`${e.entrada}>${e.salida}`);
      return camas.lista(e, m);
    },
    async precios(ids, e: Estancia) {
      cuenta.push(`${e.entrada}>${e.salida}`);
      const suyos = await camas.precios(
        ids.filter((id) => id !== TUYO.id),
        e,
      );
      if (!ids.includes(TUYO.id)) return suyos;
      const [uno] = await camas.precios(["z4-h1"], e);
      return [...suyos, { ...uno, id: TUYO.id, total: 90 }];
    },
    async porNombre(nombre) {
      return nombre.toLowerCase().includes("casa tuya") ? [{ ...TUYO }] : [];
    },
  };
  return { ...f, alojamiento };
}

type Casa = {
  puerta: Puerta;
  mesa: string;
  conductor: { responde: (m: LoQueVe) => Record<string, any> | null; visto: LoQueVe[] };
  /** Las llamadas a la fuente de alojamiento, por sus fechas, y a quién se lanzó, desde que se puso a cero. */
  cuenta: string[];
  lanzados: Lanzados;
  pide: (
    metodo: string,
    ruta: string,
    sesion: string | null,
    cuerpo?: unknown,
  ) => Promise<{ estado: number; cuerpo: any }>;
  /** Un viaje en el mapa: de tres bases, o el de una base de siempre. */
  enElMapa: (sesion: string, deBases: boolean) => Promise<string>;
  habla: (sesion: string, cuerpo: Record<string, unknown>) => Promise<any>;
  ana: string;
};

async function conCasa(prueba: (c: Casa) => Promise<void>): Promise<void> {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-conductor-bases-"));
  const reloj = { ms: DESDE };
  const hoy = (): Date => new Date(reloj.ms);
  const cuenta: string[] = [];
  const lanzados: Lanzados = [];
  const conductor: Casa["conductor"] = { responde: () => entregaDelChat(), visto: [] };
  const delChat = conductorDeMentira((m) => {
    conductor.visto.push(m);
    return conductor.responde(m);
  });
  const deBases = asientosDeBases(lanzados);
  const deUnaBase = lanzadorConChat(delChat);
  // Los asientos de un run de varias bases, si es de varias; los de siempre, si no.
  const lanzador = ((orden, puesto, corte, alContar) => {
    if (puesto.asiento === "conductor-chat") return delChat(orden, puesto, corte, alContar);
    const run = resolve(puesto.carpeta, "..", "..");
    const entendido = leerJson(join(run, "..", "..", "entendido.json"));
    return entendido.destination?.name === ENTENDIDO_DE_BASES.destination.name
      ? deBases(orden, puesto, corte, alContar)
      : deUnaBase(orden, puesto, corte, alContar);
  }) as Lanzador;
  const puerta = puertaALaWeb({
    mesa,
    llave: LLAVE,
    secreto: Buffer.alloc(32, 7),
    fuentes: () => fuentesQueCuentan(cuenta),
    hoy,
    cadaMs: 15,
    comprobarEnlace: async () => "ok",
    lanzadorDeLaCasa: lanzador,
    correosDeLaCasa: [CORREO],
  });
  await new Promise<void>((r) => puerta.servidor.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(puerta.servidor.address() as AddressInfo).port}`;
  const pide: Casa["pide"] = async (metodo, ruta, sesion, cuerpo) => {
    const r = await fetch(url + ruta, {
      method: metodo,
      headers: { authorization: `Bearer ${LLAVE}`, ...(sesion === null ? {} : { [CABECERA_DE_LA_SESION]: sesion }) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    return { estado: r.status, cuerpo: await r.json().catch(() => ({})) };
  };
  const ana = (await pide("POST", "/cuentas", null, { email: CORREO, password: "una contraseña larga" })).cuerpo
    .session as string;
  const enElMapa: Casa["enElMapa"] = async (s, variasBases) => {
    const understood = variasBases ? ENTENDIDO_DE_BASES : ENTENDIDO;
    const id = (await pide("POST", "/viajes", s, { understood })).cuerpo.trip.id as string;
    const v = leerViaje(id, leerJson(join(mesa, "viajes", id, "ficha.json")).dueno as string, mesa);
    pasar(v, "confirmed", hoy());
    const run = nuevoRun(v, hoy());
    darElAdelante(run, null, hoy());
    const r = variasBases
      ? await llevar(run, fuentesDeVariasBases(), asientosDeBases([]))
      : await llevar(run, fuentesInventadas(), lanzadorDeMentira());
    await esperarLoDeDetras(run);
    assert.equal(r.hecho, true, JSON.stringify(r.parado));
    return id;
  };
  const habla: Casa["habla"] = async (s, cuerpo) => {
    const r = await pide("POST", "/chat", s, cuerpo);
    assert.equal(r.estado, 202, JSON.stringify(r.cuerpo));
    await puerta.esperar();
    const trip = cuerpo.trip;
    return (await pide("GET", `/chat${typeof trip === "string" ? `?trip=${trip}` : ""}`, s)).cuerpo;
  };
  try {
    await prueba({ puerta, mesa, conductor, cuenta, lanzados, pide, enElMapa, habla, ana });
  } finally {
    await puerta.esperar();
    await puerta.cerrar();
    rmSync(mesa, { recursive: true, force: true });
  }
}

const viajeDe = (mesa: string, id: string) =>
  viajeDeLaVersion(leerViaje(id, leerJson(join(mesa, "viajes", id, "ficha.json")).dueno as string, mesa))!;

/** Lo que el conductor pide en este turno: una acción. */
const pideUna = (c: Casa, key: string, fields: Record<string, unknown>): void => {
  c.conductor.responde = () => entregaDelChat({ text: "", actions: [{ key, fields }] });
};

const MINIMOS = { minimums: { score: 9, reviews: 100, stars: 3 } };

// ---------- 1. lo que ve el conductor

test("el conductor ve las bases del viaje, en datos: id, nombre, fechas, noches y su alojamiento elegido", async () => {
  await conCasa(async (c) => {
    const id = await c.enElMapa(c.ana, true);
    const viaje = viajeDe(c.mesa, id);
    await c.habla(c.ana, { trip: id, screen: null, said: "Hola" });
    const m = c.conductor.visto.at(-1)!;
    assert.ok(m.piezas.includes("bases.json"), m.piezas.join(", "));
    const bases = m.bases?.bases as Record<string, any>[];
    const deLaForma = porBasesDe(viaje).bases;
    assert.deepEqual(
      bases.map((b) => [b.id, b.name, b.check_in, b.check_out, b.nights]),
      deLaForma.map((b) => [b.id, b.nombre, b.entrada, b.salida, b.noches]),
    );
    for (const b of bases) {
      // Su alojamiento en la manera elegida, por su id y su nombre del viaje; y los de su base, por su id.
      const a = viaje.alojamientos.find((x) => x.id === b.lodging?.id);
      assert.ok(a !== undefined, JSON.stringify(b));
      assert.equal(b.lodging.name, a.nombre);
      assert.ok(Array.isArray(b.lodgings) && b.lodgings.includes(a.id));
    }
    // Sin frases: solo datos.
    assert.deepEqual(Object.keys(bases[0]).sort(), [
      "check_in",
      "check_out",
      "id",
      "lodging",
      "lodgings",
      "name",
      "nights",
    ]);
  });
});

test("un viaje de una base no le da bases al conductor", async () => {
  await conCasa(async (c) => {
    const id = await c.enElMapa(c.ana, false);
    await c.habla(c.ana, { trip: id, screen: null, said: "Hola" });
    assert.ok(!c.conductor.visto.at(-1)!.piezas.includes("bases.json"));
  });
});

// ---------- 2. otro alojamiento para una base

test("otro alojamiento para la segunda base: el botón la nombra; al pulsarlo, solo se busca y mira esa", async () => {
  await conCasa(async (c) => {
    const id = await c.enElMapa(c.ana, true);
    const viaje = viajeDe(c.mesa, id);
    const sierra = porBasesDe(viaje).bases[1];
    pideUna(c, "other_lodging", { base: "b2", search: MINIMOS });
    const hablado = await c.habla(c.ana, { trip: id, screen: null, said: "Búscame otro mejor en la sierra" });
    const accion = hablado.messages.at(-1).actions[0];
    assert.equal(accion.state, "your_button", JSON.stringify(accion));
    // La base, por su nombre, sacado del viaje.
    assert.deepEqual(
      accion.button.asked.find((l: { field: string }) => l.field === "base"),
      { field: "base", value: "b2", name: "Sierra Inventada" },
    );
    // Dice que las demás no se tocan, y lo que costaría mira como mucho a los de esa base.
    assert.deepEqual(accion.button.impact.bases, { of: 3, only: { id: "b2", name: "Sierra Inventada" } });
    assert.equal(accion.button.impact.looks.at_most, 2);
    // La web lo lee con su forma.
    assert.ok(loHabladoQueVale(hablado) !== null);
    c.cuenta.length = 0;
    c.lanzados.length = 0;
    const r = await c.pide("POST", `/chat/botones/${accion.button.id}`, c.ana, {});
    assert.equal(r.estado, 202, JSON.stringify(r.cuerpo));
    await c.puerta.esperar();
    // A la fuente solo se le pregunta por las fechas de la sierra; al que mira, solo por los de la sierra.
    assert.ok(c.cuenta.length > 0);
    assert.deepEqual([...new Set(c.cuenta)], [`${sierra.entrada}>${sierra.salida}`]);
    const run = c.lanzados.find((l) => l.asiento === "lodging-viewer")?.run;
    assert.ok(run !== undefined);
    const quienes = leerJson(join(run, "mirar.json")).quienes as { puesto: string; alojamiento: string }[];
    const mirados = c.lanzados
      .filter((l) => l.asiento === "lodging-viewer")
      .map((l) => quienes.find((q) => q.puesto === l.puesto)!.alojamiento);
    assert.ok(mirados.length > 0 && mirados.length <= 2, mirados.join(", "));
    assert.ok(
      mirados.every((x) => x.startsWith("z3-")),
      mirados.join(", "),
    );
  });
});

test("sin base no se lanza: el conductor recibe que falta, con las bases para preguntar cuál", async () => {
  await conCasa(async (c) => {
    const id = await c.enElMapa(c.ana, true);
    pideUna(c, "other_lodging", { search: MINIMOS });
    const hablado = await c.habla(c.ana, { trip: id, screen: null, said: "Búscame otro con gimnasio de verdad" });
    const accion = hablado.messages.at(-1).actions[0];
    assert.equal(accion.state, "refused");
    assert.equal(accion.why, "base_needed");
    assert.deepEqual(
      accion.options.map((o: { id: string }) => o.id),
      ["b1", "b2", "b3"],
    );
    assert.deepEqual(c.cuenta, []);
    // El turno siguiente, el conductor lo ve en lo hablado.
    pideUna(c, "other_lodging", { search: MINIMOS, base: null });
    const otra = await c.habla(c.ana, { trip: id, screen: null, said: "¿Y entonces?" });
    assert.equal(otra.messages.at(-1).actions[0].why, "base_needed");
    assert.match(c.conductor.visto.at(-1)!.texto, /base_needed/);
    // La web tiene su frase, en los dos idiomas.
    for (const t of [TEXTOS.en, TEXTOS.es]) assert.ok(!t.chat.porQue("base_needed").includes("base_needed"));
  });
});

test("una base que no es del viaje, bad_base; con una base, darla tampoco vale", async () => {
  await conCasa(async (c) => {
    const id = await c.enElMapa(c.ana, true);
    pideUna(c, "other_lodging", { base: "b9", search: MINIMOS });
    const hablado = await c.habla(c.ana, { trip: id, screen: null, said: "Otro en la base nueve" });
    assert.equal(hablado.messages.at(-1).actions[0].why, "bad_base");
    pideUna(c, "add_own_lodging", { lodging: "Casa Tuya del Lago", base: "Sierra Inventada" });
    const otro = await c.habla(c.ana, { trip: id, screen: null, said: "Añade la Casa Tuya del Lago" });
    assert.equal(otro.messages.at(-1).actions[0].why, "bad_base");
    assert.deepEqual(c.cuenta, []);
  });
});

// ---------- 3. todas a la vez, solo con tus palabras

test("en todas las bases, solo con tus palabras: el botón dice «en las 3 bases» y lo que costaría", async () => {
  await conCasa(async (c) => {
    const id = await c.enElMapa(c.ana, true);
    const dicho = "Quiero más nota en todos los alojamientos de todas las bases.";
    // Sin sus palabras, no.
    pideUna(c, "other_lodging", { base: "all", search: MINIMOS });
    let hablado = await c.habla(c.ana, { trip: id, screen: null, said: dicho });
    assert.equal(hablado.messages.at(-1).actions[0].why, "bad_search");
    // Con unas palabras que no son las suyas, tampoco.
    pideUna(c, "other_lodging", { base: "all", search: MINIMOS, said: "en todas las bases" });
    hablado = await c.habla(c.ana, { trip: id, screen: null, said: dicho });
    assert.equal(hablado.messages.at(-1).actions[0].why, "not_your_words");
    // Una zona es de una base: en todas, no.
    const sierra = porBasesDe(viajeDe(c.mesa, id)).bases[1].punto;
    pideUna(c, "other_lodging", {
      base: "all",
      search: { zone: { lat: sierra.lat, lon: sierra.lon, radius_m: 1500 } },
      said: dicho,
    });
    hablado = await c.habla(c.ana, { trip: id, screen: null, said: dicho });
    assert.equal(hablado.messages.at(-1).actions[0].why, "bad_search");
    // Con sus palabras y sus mínimos, sí: el botón lo dice, con lo que costaría en las tres.
    pideUna(c, "other_lodging", { base: "all", search: MINIMOS, said: dicho });
    hablado = await c.habla(c.ana, { trip: id, screen: null, said: dicho });
    const accion = hablado.messages.at(-1).actions[0];
    assert.equal(accion.state, "your_button", JSON.stringify(accion));
    assert.deepEqual(accion.button.impact.bases, { of: 3, all: true });
    assert.equal(accion.button.impact.looks.at_most, 6);
    assert.ok(accion.button.asked.some((l: { quote?: boolean }) => l.quote === true));
    c.cuenta.length = 0;
    const r = await c.pide("POST", `/chat/botones/${accion.button.id}`, c.ana, {});
    assert.equal(r.estado, 202, JSON.stringify(r.cuerpo));
    await c.puerta.esperar();
    const bases = porBasesDe(viajeDe(c.mesa, id)).bases;
    assert.deepEqual([...new Set(c.cuenta)].sort(), bases.map((b) => `${b.entrada}>${b.salida}`).sort());
  });
});

// ---------- 4. uno tuyo, en su base

test("uno tuyo por el chat lleva su base: el botón la nombra; sin ella, falta; se busca alrededor de esa", async () => {
  await conCasa(async (c) => {
    const id = await c.enElMapa(c.ana, true);
    pideUna(c, "add_own_lodging", { lodging: "Casa Tuya del Lago" });
    let hablado = await c.habla(c.ana, { trip: id, screen: null, said: "Añade la Casa Tuya del Lago" });
    assert.equal(hablado.messages.at(-1).actions[0].why, "base_needed");
    // Buscarlo no cambia nada: va sin base, o con la que se diga.
    pideUna(c, "find_own_lodging", { lodging: "Casa Tuya del Lago", base: "b3" });
    hablado = await c.habla(c.ana, { trip: id, screen: null, said: "¿Está la Casa Tuya del Lago?" });
    assert.equal(hablado.messages.at(-1).actions[0].state, "done");
    pideUna(c, "add_own_lodging", { lodging: "Casa Tuya del Lago", base: "b3" });
    hablado = await c.habla(c.ana, { trip: id, screen: null, said: "Añade la Casa Tuya del Lago" });
    const accion = hablado.messages.at(-1).actions[0];
    assert.equal(accion.state, "your_button", JSON.stringify(accion));
    assert.deepEqual(
      accion.button.asked.find((l: { field: string }) => l.field === "base"),
      { field: "base", value: "b3", name: "Lago Inventado" },
    );
    assert.deepEqual(accion.button.impact.bases, { of: 3, only: { id: "b3", name: "Lago Inventado" } });
    const r = await c.pide("POST", `/chat/botones/${accion.button.id}`, c.ana, {});
    assert.equal(r.estado, 202, JSON.stringify(r.cuerpo));
    await c.puerta.esperar();
    const nuevo = viajeDe(c.mesa, id);
    assert.equal(porBasesDe(nuevo).deLaCasa?.alojamientos[TUYO.id], "b3");
  });
});

// ---------- 5. un viaje de una base, como antes

test("un viaje de una base, como antes: sin base, el botón; sin base ni bases en lo que costaría", async () => {
  await conCasa(async (c) => {
    const id = await c.enElMapa(c.ana, false);
    pideUna(c, "other_lodging", { search: MINIMOS });
    const hablado = await c.habla(c.ana, { trip: id, screen: null, said: "Búscame otro mejor" });
    const accion = hablado.messages.at(-1).actions[0];
    assert.equal(accion.state, "your_button", JSON.stringify(accion));
    assert.equal(accion.button.impact.bases, undefined);
    assert.ok(!accion.button.asked.some((l: { field: string }) => l.field === "base"));
    pideUna(c, "other_lodging", { search: MINIMOS, base: "b1" });
    const otro = await c.habla(c.ana, { trip: id, screen: null, said: "Búscame otro mejor" });
    assert.equal(otro.messages.at(-1).actions[0].why, "bad_base");
  });
});

// ---------- 6. la web

test("la web lee de qué bases es tu botón, y lo dice en los dos idiomas", async () => {
  const { basesDelBoton } = await import("../../web/src/lib/chat.ts");
  assert.deepEqual(basesDelBoton({ bases: { of: 3, only: { id: "b2", name: "Sierra Inventada" } } }), {
    de: 3,
    sola: { id: "b2", nombre: "Sierra Inventada" },
  });
  assert.deepEqual(basesDelBoton({ bases: { of: 3, all: true } }), { de: 3, todas: true });
  // Sin bases (un viaje de una base), o sin su forma: nada.
  assert.equal(basesDelBoton({}), null);
  assert.equal(basesDelBoton({ bases: { of: 1, all: true } }), null);
  assert.equal(basesDelBoton({ bases: { of: 3, only: { id: "b2" } } }), null);
  for (const t of [TEXTOS.en, TEXTOS.es]) {
    assert.match(t.chat.soloEstaBase("Sierra Inventada", 2), /Sierra Inventada/);
    assert.match(t.chat.enTodas(3), /3/);
    assert.ok(t.chat.campos.base !== undefined);
    assert.match(t.alojamiento.topeDeLaBase("Sierra Inventada"), /Sierra Inventada/);
    assert.ok(!t.tuyo.fallo("bad_base").startsWith(t.tuyo.fallo("otra_clave")));
    for (const clave of ["base_needed", "bad_base"]) assert.notEqual(t.chat.porQue(clave), t.chat.porQue("otra_clave"));
  }
});
