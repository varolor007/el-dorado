// Volver a llamar, sin IA (16.1): un asiento que no entrega una vez por algo que se pasa solo tiene su llamada de más,
// con el mismo material; una fuente que falla una vez se vuelve a pedir; y la casa no tiene en marcha más asientos a
// la vez de los que dice, contando los de detrás. Con el caso inventado: sin internet y sin gastar.

import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { LLAMADAS_DE_MAS, VARIABLE_DE_LOS_LANZAMIENTOS } from "../../agent/data/pasos.ts";
import { actaDe } from "../../agent/launcher/acta.ts";
import {
  esSinRemedio,
  lanzamientosALaVez,
  sinRemedio,
  type Gasto,
  type Lanzador,
} from "../../agent/launcher/asiento.ts";
import { darElAdelante, esperarLoDeDetras, llevar } from "../../agent/launcher/casa.ts";
import { leerSalida } from "../../agent/launcher/ia_de_claude_code.ts";
import { lanzadorDirecto } from "../../agent/launcher/ia.ts";
import { apartadas, lanzarConOtraLlamada } from "../../agent/launcher/llamadas.ts";
import { montarPuesto } from "../../agent/launcher/puesto.ts";
import { reintentar } from "../../agent/launcher/reintentar.ts";
import { gastoDe, trabajosDe } from "../../agent/launcher/trabajos.ts";
import { ErrorDeFuente, pedirJson, reloj } from "../../agent/tools/fuentes/http.ts";
import { liteapi } from "../../agent/tools/fuentes/liteapi.ts";
import { sitiosDe, type Respuesta } from "../../agent/tools/sitios.ts";
import {
  fuentesInventadas,
  GASTO,
  lanzadorDeMentira,
  pensarDeMentira,
  runNuevo,
  type DeMentira,
} from "../cases/inventado/asientos.ts";
import { ESTANCIA, MINIMOS } from "../cases/inventado/inventado.ts";

async function conRun(prueba: (run: string) => Promise<void>): Promise<void> {
  const run = runNuevo();
  try {
    await prueba(run);
  } finally {
    await esperarLoDeDetras(run);
    rmSync(run, { recursive: true, force: true });
  }
}

type Falla = ReturnType<NonNullable<DeMentira["falla"]>>;

/** Falla una sola vez, en el primer puesto que se lance de ese asiento; después trabaja bien. */
function unaVez(asiento: string, como: Falla = "rompe y lo dice"): NonNullable<DeMentira["falla"]> {
  let ya = false;
  return (a) => {
    if (a !== asiento || ya) return null;
    ya = true;
    return como;
  };
}

/** Los asientos que trabajan en una investigación entera del caso inventado. */
async function asientosDelRun(): Promise<string[]> {
  let asientos: string[] = [];
  await conRun(async (run) => {
    darElAdelante(run, 5);
    const r = await llevar(run, fuentesInventadas(), lanzadorDeMentira());
    assert.equal(r.hecho, true);
    await esperarLoDeDetras(run);
    asientos = [...new Set(trabajosDe(run).map((t) => t.asiento))].sort();
  });
  return asientos;
}

test("un solo «no contesta» en cada asiento del run, de uno en uno: otra llamada y sale el viaje", async () => {
  assert.equal(LLAMADAS_DE_MAS, 1);
  const asientos = await asientosDelRun();
  // Los que paran, el de los papeles, el del calendario, las capas y los que miran.
  for (const a of ["route-planner", "sights-picker", "trip-crosser", "trip-explainer", "papers", "calendar"])
    assert.ok(asientos.includes(a), a);
  for (const a of ["getting-around", "local-knowledge", "tickets", "lodging-viewer"])
    assert.ok(asientos.includes(a), a);
  for (const asiento of asientos) {
    await conRun(async (run) => {
      darElAdelante(run, 5);
      const r = await llevar(run, fuentesInventadas(), lanzadorDeMentira({ falla: unaVez(asiento) }));
      await esperarLoDeDetras(run);
      assert.equal(r.parado, null, asiento);
      assert.equal(r.hecho, true, asiento);
      const trabajos = trabajosDe(run);
      const apartada = trabajos.find((t) => t.asiento === asiento && /-llamada-1$/.test(t.puesto));
      assert.ok(apartada !== undefined, asiento);
      assert.equal(apartada.estado, "failed");
      // Lo que gastó la que falló sigue contando, y el total se sabe entero.
      assert.deepEqual(apartada.gasto, GASTO);
      assert.equal(gastoDe(run).sabido, true);
      const suyo = trabajos.find((t) => t.puesto === apartada.puesto.replace(/-llamada-1$/, ""));
      assert.equal(suyo?.estado, "done", asiento);
      assert.equal(suyo?.llamada, 2, asiento);
      // Lo apartado queda en el run: su puesto y su sello. Y el acta lo dice.
      assert.ok(existsSync(join(run, "llamadas", apartada.puesto, "puesto", "in")), asiento);
      assert.ok(existsSync(join(run, "llamadas", apartada.puesto, "sello.json")), asiento);
      const acta = actaDe(run);
      assert.equal(acta.vuelto_a_llamar.trabajos, 1, asiento);
      assert.equal(acta.trabajos.find((t) => t.puesto === apartada.puesto)?.apartada, true);
      // No es una vuelta: ni lleva lo devuelto ni cuenta como rojo.
      assert.ok(!existsSync(join(run, "puestos", suyo?.puesto ?? "", "in", "returned.json")), asiento);
      assert.equal(acta.vueltas_en_rojo.length, 0, asiento);
    });
  }
});

test("la segunda llamada lleva el mismo contrato y el mismo material que la primera", async () => {
  await conRun(async (run) => {
    darElAdelante(run, 5);
    const r = await llevar(run, fuentesInventadas(), lanzadorDeMentira({ falla: unaVez("route-planner") }));
    assert.equal(r.hecho, true);
    const antes = JSON.parse(readFileSync(join(run, "llamadas", "ruta-v1-llamada-1", "sello.json"), "utf8"));
    const ahora = JSON.parse(readFileSync(join(run, "sellos", "ruta-v1.json"), "utf8"));
    assert.deepEqual(ahora, antes);
  });
});

test("sin techo, también se le vuelve a llamar al que falla sin decir lo que gastó", async () => {
  await conRun(async (run) => {
    darElAdelante(run, null);
    const r = await llevar(run, fuentesInventadas(), lanzadorDeMentira({ falla: unaVez("route-planner", "rompe") }));
    assert.equal(r.hecho, true);
    assert.equal(trabajosDe(run).find((t) => t.puesto === "ruta-v1")?.llamada, 2);
  });
});

test("dos «no contesta» seguidos en un asiento que para: para como hoy, y se sabe qué puesto lo paró", async () => {
  await conRun(async (run) => {
    darElAdelante(run, 5);
    const lanzador = lanzadorDeMentira({ falla: (a) => (a === "route-planner" ? "rompe y lo dice" : null) });
    const r = await llevar(run, fuentesInventadas(), lanzador, { conductor: false });
    assert.equal(r.parado?.en, "route");
    assert.equal(r.parado?.paso, "un asiento no entregó");
    assert.equal(r.parado?.rojos[0].donde, "ruta-v1");
    // Dos llamadas, y no más.
    assert.equal(trabajosDe(run).filter((t) => t.asiento === "route-planner").length, 2);
    assert.equal(apartadas(run, "ruta-v1"), 1);
    // El acta, el conductor y «volver a intentarlo» siguen viendo el puesto que paró el run.
    const causa = actaDe(run).parada;
    assert.equal(causa?.clase, "seat_did_not_finish");
    assert.equal(causa?.puesto, "ruta-v1");
    assert.equal(reintentar(run).puesto, "ruta-v2");
    // Otra vez a la casa, sin que el viajero pida nada: no se le vuelve a llamar por encima.
    const otra = await llevar(run, fuentesInventadas(), lanzadorDeMentira(), { conductor: false });
    assert.equal(otra.hecho, true);
    assert.equal(apartadas(run, "ruta-v1"), 1);
  });
});

test("un fallo que no se pasa solo no se vuelve a llamar", async () => {
  await conRun(async (run) => {
    darElAdelante(run, 5);
    const base = lanzadorDeMentira();
    const lanzador: Lanzador = async (orden, puesto, corte, alContar) => {
      if (puesto.asiento === "route-planner")
        throw sinRemedio(
          Object.assign(new Error("a la cuenta de Claude de la casa se le ha acabado el límite de uso por ahora"), {
            gasto: GASTO,
          }),
        );
      return base(orden, puesto, corte, alContar);
    };
    const r = await llevar(run, fuentesInventadas(), lanzador, { conductor: false });
    assert.equal(r.parado?.en, "route");
    assert.equal(trabajosDe(run).filter((t) => t.asiento === "route-planner").length, 1);
    assert.equal(apartadas(run, "ruta-v1"), 0);
  });
});

test("quien lanza dice la clase del fallo: el límite, el token y el modelo no se pasan solos; lo demás, sí", () => {
  const resultado = (dicho: string): string =>
    JSON.stringify({
      type: "result",
      subtype: "error_during_execution",
      is_error: true,
      result: dicho,
      total_cost_usd: 0.02,
      usage: { input_tokens: 100, output_tokens: 20 },
      num_turns: 1,
    });
  const falla = (dicho: string): unknown => {
    try {
      leerSalida(resultado(dicho));
    } catch (e) {
      return e;
    }
    throw new Error("tenía que fallar");
  };
  for (const dicho of ["Claude AI usage limit reached", "Invalid API key, please log in", "model not found: x"])
    assert.equal(esSinRemedio(falla(dicho)), true, dicho);
  const pasajero = falla("Request was aborted by an internal error");
  assert.equal(esSinRemedio(pasajero), false);
  // Lo que costó el fallo, si lo dice, va con su error: así sigue contando.
  assert.equal((pasajero as { gasto?: Gasto }).gasto?.usd, 0.02);
  // Un error que se envuelve no pierde su clase.
  assert.equal(esSinRemedio(sinRemedio(new Error("x"))), true);
});

/** Un precio inventado: sin él, lo que costó no se sabe, y eso no tiene remedio. */
const PRECIO = { entrada: 1, salida: 5 };

test("la llamada directa: una negativa del filtro se vuelve a llamar; un material que no se manda, no", async () => {
  await conRun(async (run) => {
    const puesto = montarPuesto(run, "ruta-v1", "route-planner", [{ ruta: "trip.json", contenido: "{}" }]);
    const negativa = await lanzarConOtraLlamada(
      run,
      puesto,
      lanzadorDirecto(pensarDeMentira({ fin: "refusal" }), PRECIO),
      {
        ahora: () => new Date(),
        tope: { segundos: 5 },
        puedeGastar: () => true,
      },
    );
    assert.equal(negativa.estado, "failed");
    assert.equal(negativa.r.sePasaSolo, true);
    assert.equal(apartadas(run, "ruta-v1"), 1);
    const raro = montarPuesto(run, "otro-v1", "route-planner", [{ ruta: "trip.bin", contenido: "x" }]);
    const r = await lanzarConOtraLlamada(run, raro, lanzadorDirecto(pensarDeMentira(), PRECIO), {
      ahora: () => new Date(),
      tope: { segundos: 5 },
      puedeGastar: () => true,
    });
    assert.equal(r.estado, "failed");
    assert.equal(r.r.sePasaSolo, false);
    assert.equal(apartadas(run, "otro-v1"), 0);
  });
});

test("los momentos que lanzan un asiento suelto también le vuelven a llamar una vez, si se puede gastar", async () => {
  await conRun(async (run) => {
    // La primera llamada no contesta; la segunda deja su entrega.
    let llamadas = 0;
    const lanzador: Lanzador = async (_orden, puesto) => {
      if (++llamadas === 1) throw Object.assign(new Error("la IA no contestó"), { gasto: GASTO });
      writeFileSync(join(puesto.carpeta, "out", "delivery.json"), "{}");
      return GASTO;
    };
    const puesto = montarPuesto(run, "guia-v1", "guide-writer", [{ ruta: "trip.json", contenido: "{}" }]);
    const r = await lanzarConOtraLlamada(run, puesto, lanzador, {
      ahora: () => new Date(),
      tope: { segundos: 5 },
      puedeGastar: () => true,
    });
    assert.equal(r.estado, "done");
    assert.equal(trabajosDe(run).find((t) => t.puesto === "guia-v1")?.llamada, 2);
    assert.equal(trabajosDe(run).find((t) => t.puesto === "guia-v1-llamada-1")?.estado, "failed");
    // Si no se puede gastar, no.
    const otro = montarPuesto(run, "guia-v2", "guide-writer", [{ ruta: "trip.json", contenido: "{}" }]);
    const sin = await lanzarConOtraLlamada(run, otro, lanzadorDeMentira({ falla: () => "rompe y lo dice" }), {
      ahora: () => new Date(),
      tope: { segundos: 5 },
      puedeGastar: () => false,
    });
    assert.equal(sin.estado, "failed");
    assert.equal(apartadas(run, "guia-v2"), 0);
  });
});

test("el techo de gasto, con la llamada de más: si con lo de la fallida se llega, no se vuelve a llamar", async () => {
  await conRun(async (run) => {
    darElAdelante(run, 5);
    const base = lanzadorDeMentira();
    const lanzador: Lanzador = async (orden, puesto, corte, alContar) => {
      if (puesto.asiento === "route-planner")
        throw Object.assign(new Error("la IA no contestó"), { gasto: { ...GASTO, usd: 6 } });
      return base(orden, puesto, corte, alContar);
    };
    const r = await llevar(run, fuentesInventadas(), lanzador, { conductor: false });
    assert.equal(r.hecho, false);
    assert.equal(trabajosDe(run).filter((t) => t.asiento === "route-planner").length, 1);
    assert.equal(apartadas(run, "ruta-v1"), 0);
    assert.ok(gastoDe(run).usd >= 6);
  });
  // Y si de la fallida no se sabe lo que gastó, con techo no se le vuelve a llamar a ciegas.
  await conRun(async (run) => {
    darElAdelante(run, 5);
    const r = await llevar(run, fuentesInventadas(), lanzadorDeMentira({ falla: unaVez("route-planner", "rompe") }), {
      conductor: false,
    });
    assert.equal(r.hecho, false);
    assert.equal(apartadas(run, "ruta-v1"), 0);
  });
});

test("el tope de a la vez cuenta también lo que corre por detrás, y se baja desde el entorno", async () => {
  assert.equal(lanzamientosALaVez({}), 6);
  assert.equal(lanzamientosALaVez({ [VARIABLE_DE_LOS_LANZAMIENTOS]: "3" }), 3);
  // Subir no se puede, y lo que no es un número entero de uno o más no cuenta.
  for (const dicho of ["9", "0", "-1", "dos", "2.5", ""])
    assert.equal(lanzamientosALaVez({ [VARIABLE_DE_LOS_LANZAMIENTOS]: dicho }), 6, dicho);
  // De partida: aunque delante trabajen seis a la vez, con los de detrás no pasan de seis.
  await conRun(async (run) => {
    darElAdelante(run, 5);
    const lanzador = lanzadorDeMentira();
    const r = await llevar(run, fuentesInventadas(), lanzador, { aLaVez: 6 });
    assert.equal(r.hecho, true);
    assert.ok(lanzador.aLaVez <= 6, String(lanzador.aLaVez));
  });
  // Bajado a dos desde el entorno: dos, contando los de detrás, y el viaje sale igual.
  const antes = process.env[VARIABLE_DE_LOS_LANZAMIENTOS];
  process.env[VARIABLE_DE_LOS_LANZAMIENTOS] = "2";
  try {
    await conRun(async (run) => {
      darElAdelante(run, 5);
      const lanzador = lanzadorDeMentira();
      const r = await llevar(run, fuentesInventadas(), lanzador, { aLaVez: 6 });
      assert.equal(r.hecho, true);
      assert.ok(lanzador.aLaVez <= 2, String(lanzador.aLaVez));
      assert.equal(lanzador.aLaVez, 2);
    });
  } finally {
    if (antes === undefined) delete process.env[VARIABLE_DE_LOS_LANZAMIENTOS];
    else process.env[VARIABLE_DE_LOS_LANZAMIENTOS] = antes;
  }
});

// Las fuentes: un corte, un tiempo agotado o un 5xx se piden otra vez, una sola; un 4xx que no es 429, no.

/** Pone una red de mentira que contesta por orden lo que se le diga (o lanza, si es un error) y cuenta lo pedido. */
async function conRed<T>(
  respuestas: (Response | Error)[],
  que: () => Promise<T>,
): Promise<{ sale: T | unknown; pedidos: string[]; esperas: number[] }> {
  const deVerdad = { fetch: globalThis.fetch, dormir: reloj.dormir };
  const pedidos: string[] = [];
  const esperas: number[] = [];
  globalThis.fetch = (async (url: string | URL) => {
    pedidos.push(String(url));
    const r = respuestas.shift() ?? new Response('{"data":[]}', { status: 200 });
    if (r instanceof Error) throw r;
    return r;
  }) as typeof fetch;
  reloj.dormir = async (ms) => void esperas.push(ms);
  try {
    return { sale: await que().catch((e: unknown) => e), pedidos, esperas };
  } finally {
    globalThis.fetch = deVerdad.fetch;
    reloj.dormir = deVerdad.dormir;
  }
}

const corte = (): Error => new TypeError("fetch failed", { cause: new Error("other side closed") });
const tiempo = (): Error =>
  Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });

test("una fuente que falla una vez (corte, tiempo o 5xx) se vuelve a pedir, y sale", async () => {
  for (const primera of [corte(), tiempo(), new Response("boom", { status: 500 }), new Response("", { status: 502 })]) {
    const { sale, pedidos, esperas } = await conRed([primera, new Response('{"data":[1]}', { status: 200 })], () =>
      pedirJson("inventada", "https://fuente.invalid/x"),
    );
    assert.deepEqual(sale, { data: [1] });
    assert.equal(pedidos.length, 2);
    assert.equal(esperas.length, 1);
  }
  // Dos seguidas: se dice, sin inventar nada.
  const dos = await conRed([corte(), corte()], () => pedirJson("inventada", "https://fuente.invalid/x"));
  assert.ok(dos.sale instanceof ErrorDeFuente && dos.sale.estado === 0);
  assert.equal(dos.pedidos.length, 2);
  // Un 4xx que no es 429 no se repite.
  const mal = await conRed([new Response("no", { status: 404 })], () =>
    pedirJson("inventada", "https://fuente.invalid/x"),
  );
  assert.ok(mal.sale instanceof ErrorDeFuente && mal.sale.estado === 404);
  assert.equal(mal.pedidos.length, 1);
});

test("la lista de alojamientos y sus precios: si fallan una vez, se vuelven a pedir y salen", async () => {
  // La lista (y el catálogo, que se pide con ella): el primer pedido se corta.
  const lista = await conRed([corte()], () => liteapi.lista(ESTANCIA, MINIMOS));
  assert.ok(Array.isArray(lista.sale), String(lista.sale));
  // Los precios: el primero contesta con un fallo suyo.
  const precios = await conRed([new Response("", { status: 500 })], () => liteapi.precios(["h1"], ESTANCIA));
  assert.ok(Array.isArray(precios.sale), String(precios.sale));
  assert.equal(precios.pedidos.length, 2);
});

test("los sitios: si fallan una vez (corte o 5xx), se vuelven a pedir y salen", async () => {
  const caja = { oeste: 20, sur: 10, este: 20.2, norte: 10.1 };
  const vacio: Respuesta = { estado: 200, cuerpo: JSON.stringify({ results: { bindings: [] } }), esperar: null };
  for (const primera of ["corte", 500, 502] as const) {
    let pedidas = 0;
    const traer = async (): Promise<Respuesta> => {
      pedidas++;
      if (pedidas > 1) return vacio;
      if (primera === "corte") throw new Error("fetch failed");
      return { estado: primera, cuerpo: "boom", esperar: null };
    };
    const sitios = await sitiosDe(caja, {}, { traer, dormir: async () => {} });
    assert.deepEqual(sitios, []);
    assert.equal(pedidas, 2, String(primera));
  }
});
