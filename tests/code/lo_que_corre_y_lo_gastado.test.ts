// Los arreglos del bloque 16 sobre lo gastado y lo que está en marcha: lo cortado a medias cuenta como no sabido y se
// cierra al arrancar la casa; la captura que se lee y no entra dice por qué, y se puede volver a pedir tras un corte;
// las rutas de antes miran lo nuevo que está en marcha; una fuente no repite un POST que puede cobrar; y un asiento que
// espera su hueco no arranca si mientras tanto se llegó al techo. Con el caso inventado, sin gastar.

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { VARIABLE_DE_LOS_LANZAMIENTOS } from "../../agent/data/pasos.ts";
import { lanzarAsiento, type Lanzador } from "../../agent/launcher/asiento.ts";
import { carpetaDeLaCaptura, pedirLectura, sigueLectura } from "../../agent/launcher/captura.ts";
import { darElAdelante, esperarLoDeDetras, llevar } from "../../agent/launcher/casa.ts";
import { pedirMensaje } from "../../agent/launcher/chat.ts";
import { gastoDeLaCuenta } from "../../agent/launcher/gasto.ts";
import { leerViaje, nuevoRun, pasar } from "../../agent/launcher/mesa.ts";
import { CABECERA_DE_LA_SESION, puertaALaWeb, type Puerta } from "../../agent/launcher/puerta_a_la_web.ts";
import { montarPuesto } from "../../agent/launcher/puesto.ts";
import { carpetaDeLaConsulta, pedirRequisitos } from "../../agent/launcher/requisitos.ts";
import { apuntarTrabajo, cerrarLoCortado, gastoDe, trabajosDe } from "../../agent/launcher/trabajos.ts";
import { ErrorDeFuente, pedirJson, reloj } from "../../agent/tools/fuentes/http.ts";
import { fuentesInventadas, lanzadorDeMentira, leerJson, seisPasos } from "../cases/inventado/asientos.ts";
import { entregaDelLector } from "../cases/inventado/captura.ts";
import { ENTENDIDO } from "../cases/inventado/investigacion.ts";

const LLAVE = "una-llave-larga-e-inventada-para-la-web";
const CORREO = "ana@inventado.example";
const DESDE = new Date("2027-01-01T00:00:00Z").getTime();
const CORTADO = "la casa se cortó mientras trabajaba";

/** Un lector de capturas de mentira: entrega lo inventado; antes de entregar puede esperar o hacer algo más. */
function conLector(o: { antes?: () => Promise<void> | void } = {}): Lanzador & { lecturas: number } {
  const base = lanzadorDeMentira();
  const l = (async (orden, puesto, corte) => {
    if (puesto.asiento !== "flight-reader") return base(orden, puesto, corte);
    l.lecturas++;
    await o.antes?.();
    const textos = seisPasos(["screenshot.jpg"], entregaDelLector());
    for (const [nombre, texto] of Object.entries(textos)) writeFileSync(join(puesto.carpeta, "out", nombre), texto);
    return { turnos: 1, entrada: 100, salida: 50, usd: 0.02 };
  }) as Lanzador & { lecturas: number };
  l.lecturas = 0;
  return l;
}

type Casa = {
  puerta: Puerta;
  pide: (metodo: string, ruta: string, cuerpo?: unknown) => Promise<{ estado: number; cuerpo: any }>;
};

const hoy = (): Date => new Date(DESDE);

/** Abre la puerta de la web sobre una mesa, con la cuenta de la casa, y entra con su sesión. */
async function abrir(mesa: string, lanzador: Lanzador): Promise<Casa> {
  const puerta = puertaALaWeb({
    mesa,
    llave: LLAVE,
    secreto: Buffer.alloc(32, 7),
    fuentes: () => fuentesInventadas(),
    hoy,
    cadaMs: 15,
    comprobarEnlace: async () => "ok",
    lanzadorDeLaCasa: lanzador,
    correosDeLaCasa: [CORREO],
  });
  await new Promise<void>((r) => puerta.servidor.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(puerta.servidor.address() as AddressInfo).port}`;
  let sesion: string | null = null;
  const pide: Casa["pide"] = async (metodo, ruta, cuerpo) => {
    const r = await fetch(url + ruta, {
      method: metodo,
      headers: { authorization: `Bearer ${LLAVE}`, ...(sesion === null ? {} : { [CABECERA_DE_LA_SESION]: sesion }) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    return { estado: r.status, cuerpo: await r.json().catch(() => ({})) };
  };
  // Con la cuenta ya hecha (una casa que vuelve a arrancar), se entra.
  const datos = { email: CORREO, password: "una contraseña larga" };
  const r = await pide("POST", "/cuentas", datos);
  sesion = (r.estado === 201 ? r : await pide("POST", "/sesiones", datos)).cuerpo.session;
  assert.equal(typeof sesion, "string", JSON.stringify(r));
  return { puerta, pide };
}

/** Una mesa con un viaje en el mapa, de la cuenta de la casa: su id y su dueño. */
async function conViaje(mesa: string, c: Casa): Promise<{ id: string; dueno: string }> {
  const id = (await c.pide("POST", "/viajes", { understood: ENTENDIDO })).cuerpo.trip.id as string;
  const dueno = leerJson(join(mesa, "viajes", id, "ficha.json")).dueno as string;
  const v = leerViaje(id, dueno, mesa);
  pasar(v, "confirmed", hoy());
  const run = nuevoRun(v, hoy());
  darElAdelante(run, null, hoy());
  const r = await llevar(run, fuentesInventadas(), lanzadorDeMentira());
  await esperarLoDeDetras(run);
  assert.equal(r.hecho, true);
  return { id, dueno };
}

async function subir(c: Casa, id: string): Promise<number> {
  const png = await sharp({ create: { width: 60, height: 40, channels: 3, background: "#eeeeee" } })
    .png()
    .toBuffer();
  const r = await c.pide("POST", `/viajes/${id}/transporte/captura`, {
    image: { type: "image/png", data: png.toString("base64") },
  });
  assert.equal(r.estado, 201, JSON.stringify(r.cuerpo));
  return r.cuerpo.screenshot as number;
}

async function cerrar(c: Casa): Promise<void> {
  await c.puerta.esperar();
  await c.puerta.cerrar();
}

// ---------- 1. lo cortado a medias

test("un trabajo que se quedó trabajando al cortarse la casa se cierra como fallido, y su gasto no se sabe", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "el-dorado-corre-"));
  try {
    const trabajo = {
      puesto: "chat-v1",
      asiento: "conductor-chat",
      estado: "working" as const,
      desde: hoy().toISOString(),
      hasta: null,
      gasto: null,
      fallo: null,
    };
    apuntarTrabajo(carpeta, trabajo);
    apuntarTrabajo(carpeta, { ...trabajo, puesto: "chat-v2", estado: "queued" });
    assert.equal(cerrarLoCortado(carpeta, hoy()).length, 2);
    const [uno, dos] = trabajosDe(carpeta);
    assert.deepEqual([uno.estado, uno.fallo, uno.hasta], ["failed", CORTADO, hoy().toISOString()]);
    // Lo que trabajaba pudo gastar: no se sabe. Lo que esperaba su turno no arrancó: no gastó nada.
    assert.equal(uno.gasto, null);
    assert.deepEqual(dos.gasto, { turnos: 0, entrada: 0, salida: 0, usd: 0 });
    const g = gastoDe(carpeta);
    assert.equal(g.usd, 0);
    assert.equal(g.sabido, false);
    // Lo ya cerrado no se vuelve a cerrar.
    assert.equal(cerrarLoCortado(carpeta, hoy()).length, 0);
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});

test("al arrancar la casa, el chat, la lectura y la consulta que se cortaron se cierran como fallidos", async () => {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-corre-"));
  try {
    const antes = await abrir(mesa, conLector());
    const { id, dueno } = await conViaje(mesa, antes);
    const n = await subir(antes, id);
    await cerrar(antes);
    // Lo que deja en el disco una casa que se corta con los tres trabajando: su trabajo, sin acabar y sin gasto.
    const trabajando = (carpeta: string, puesto: string, asiento: string): void =>
      apuntarTrabajo(carpeta, {
        puesto,
        asiento,
        estado: "working",
        desde: hoy().toISOString(),
        hasta: null,
        gasto: null,
        fallo: null,
      });
    const chat = pedirMensaje({ mesa, dueno, viaje: id, pantalla: null, dicho: "hola", hoy: hoy() }).carpeta;
    trabajando(chat, "chat-v1", "conductor-chat");
    const v = leerViaje(id, dueno, mesa);
    pedirLectura(v, n, { paraCuantos: null, techo: null, hoy: hoy() });
    const lectura = carpetaDeLaCaptura(v, n);
    const e = sigueLectura(v, n);
    assert.equal(e.estado, "working");
    trabajando(lectura, "lector-v1", "flight-reader");
    const pedido = {
      passports: ["YY"],
      children: [],
      countries: ["ZZ"],
      dates: { check_in: "2027-02-10", check_out: "2027-02-14" },
    };
    const consulta = carpetaDeLaConsulta(
      mesa,
      dueno,
      pedirRequisitos({ mesa, dueno, pedido, techo: null, hoy: hoy() }).n,
    );
    trabajando(consulta, "papeles-v1", "papers");
    const despues = await abrir(mesa, conLector());
    try {
      for (const carpeta of [chat, lectura, consulta]) {
        const [t] = trabajosDe(carpeta);
        assert.equal(t.estado, "failed", carpeta);
        assert.equal(t.fallo, CORTADO);
        assert.equal(t.hasta, hoy().toISOString());
      }
      const g = gastoDeLaCuenta(dueno, mesa);
      assert.equal(g.chat.sabido, false);
      assert.equal(g.consultas.sabido, false);
      assert.equal(g.viajes.find((x) => x.id === id)?.sabido, false);
      assert.equal(g.total.sabido, false);
    } finally {
      await cerrar(despues);
    }
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

// ---------- 2. la captura que se lee y no entra, y la que se cortó

test("una captura que casa y no entra porque rehacer falla se guarda con su clave, y la web la dice", async () => {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-corre-"));
  try {
    let quitar = (): void => undefined;
    const c = await abrir(
      mesa,
      conLector({
        // Mientras se lee, el run de la versión que se enseña pierde su viaje: rehacer no puede partir de él.
        antes: () => quitar(),
      }),
    );
    try {
      const { id, dueno } = await conViaje(mesa, c);
      const v = leerViaje(id, dueno, mesa);
      const run = join(v.carpeta, "runs", String(v.ficha.versiones.at(-1)?.run));
      quitar = () => renameSync(join(run, "viaje.json"), join(run, "viaje.aparte.json"));
      const n = await subir(c, id);
      assert.equal((await c.pide("POST", `/viajes/${id}/transporte/tuyo`, { screenshot: n })).estado, 202);
      await c.puerta.esperar();
      const casa = leerJson(join(carpetaDeLaCaptura(v, n), "casa.json"));
      assert.equal(casa.casa, true);
      assert.equal(casa.noEntro, "not_on_map");
      const estado = (await c.pide("GET", `/viajes/${id}/transporte/tuyo`)).cuerpo.reading;
      assert.equal(estado.state, "not_in_trip", JSON.stringify(estado));
      assert.equal(estado.not_in, "not_on_map");
      assert.equal(estado.run, null);
    } finally {
      await cerrar(c);
    }
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

test("si el viaje cambia mientras se lee, lo leído no entra y se dice eso, no que es de otras fechas", async () => {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-corre-"));
  try {
    let cambiar = (): void => undefined;
    const c = await abrir(mesa, conLector({ antes: () => cambiar() }));
    try {
      const { id, dueno } = await conViaje(mesa, c);
      cambiar = () => pasar(leerViaje(id, dueno, mesa), "closed", hoy());
      const n = await subir(c, id);
      assert.equal((await c.pide("POST", `/viajes/${id}/transporte/tuyo`, { screenshot: n })).estado, 202);
      await c.puerta.esperar();
      const casa = leerJson(join(carpetaDeLaCaptura(leerViaje(id, dueno, mesa), n), "casa.json"));
      assert.equal(casa.noEntro, "trip_changed");
      assert.notDeepEqual(casa.porQue, ["other_dates"]);
    } finally {
      await cerrar(c);
    }
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

test("una lectura que se cortó con la casa se puede volver a pedir, y se lee con otra llamada", async () => {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-corre-"));
  try {
    const antes = await abrir(mesa, conLector());
    const { id, dueno } = await conViaje(mesa, antes);
    const n = await subir(antes, id);
    await cerrar(antes);
    const v = leerViaje(id, dueno, mesa);
    pedirLectura(v, n, { paraCuantos: null, techo: null, hoy: hoy() });
    sigueLectura(v, n);
    apuntarTrabajo(carpetaDeLaCaptura(v, n), {
      puesto: "lector-v1",
      asiento: "flight-reader",
      estado: "working",
      desde: hoy().toISOString(),
      hasta: null,
      gasto: null,
      fallo: null,
    });
    const lector = conLector();
    const c = await abrir(mesa, lector);
    try {
      const parada = (await c.pide("GET", `/viajes/${id}/transporte/tuyo`)).cuerpo.reading;
      assert.equal(parada.state, "stopped");
      assert.equal(parada.can_ask_again, true);
      const otra = await c.pide("POST", `/viajes/${id}/transporte/tuyo`, { screenshot: n });
      assert.equal(otra.estado, 202, JSON.stringify(otra.cuerpo));
      await c.puerta.esperar();
      const leida = (await c.pide("GET", `/viajes/${id}/transporte/tuyo`)).cuerpo.reading;
      assert.equal(leida.state, "in_trip", JSON.stringify(leida));
      assert.equal(leida.can_ask_again, false);
      assert.equal(lector.lecturas, 1);
      // La llamada cortada queda apartada, y sigue contando como no sabida.
      const trabajos = trabajosDe(carpetaDeLaCaptura(v, n));
      assert.deepEqual(
        trabajos.map((t) => [t.puesto, t.estado]),
        [
          ["lector-v1-llamada-1", "failed"],
          ["lector-v1", "done"],
        ],
      );
      assert.equal(gastoDe(carpetaDeLaCaptura(v, n)).sabido, false);
      // Leída y dentro, ya no se pide otra vez.
      assert.equal((await c.pide("POST", `/viajes/${id}/transporte/tuyo`, { screenshot: n })).estado, 409);
    } finally {
      await cerrar(c);
    }
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

// ---------- 3. las rutas de antes miran lo nuevo que está en marcha

test("con una lectura en marcha, ninguna ruta que cambia el viaje se abre", async () => {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-corre-"));
  try {
    let soltar = (): void => undefined;
    const suelta = new Promise<void>((r) => (soltar = r));
    let empezo = (): void => undefined;
    const empezada = new Promise<void>((r) => (empezo = r));
    const c = await abrir(
      mesa,
      conLector({
        antes: async () => {
          empezo();
          await suelta;
        },
      }),
    );
    try {
      const { id } = await conViaje(mesa, c);
      const n = await subir(c, id);
      assert.equal((await c.pide("POST", `/viajes/${id}/transporte/tuyo`, { screenshot: n })).estado, 202);
      await empezada;
      const rutas: [string, string, unknown][] = [
        ["POST", "volver", { version: 1 }],
        ["POST", "cambiar", { understood: ENTENDIDO }],
        ["POST", "transporte/elegir", { search: 1, option: "a" }],
        ["POST", "transporte", { move: {} }],
        ["POST", "alojamiento", { search: {} }],
        ["POST", "alojamiento/pregunta", { lodging: "a", question: "¿hay gimnasio?" }],
        ["POST", "dia", { said: "algo tranquilo", day: 1, go: true }],
        ["POST", "entradas", { sights: [], go: true }],
        ["POST", "cerrar", { way: "a" }],
        ["POST", "guia", {}],
        ["POST", "reintentar", {}],
        ["POST", "empezar", {}],
        ["PUT", "elecciones", { choices: {} }],
      ];
      for (const [metodo, ruta, cuerpo] of rutas) {
        const r = await c.pide(metodo, `/viajes/${id}/${ruta}`, cuerpo);
        assert.deepEqual([ruta, r.estado, r.cuerpo.error], [ruta, 409, "already_running"], JSON.stringify(r.cuerpo));
      }
      assert.equal((await c.pide("GET", `/viajes/${id}/cambiar`)).estado, 409);
    } finally {
      soltar();
      await cerrar(c);
    }
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

// ---------- 4. una fuente no repite un POST que puede cobrar

test("tras un fallo suyo, un GET y un POST que solo pregunta se piden otra vez; otro POST, no", async () => {
  const deVerdad = globalThis.fetch;
  const dormir = reloj.dormir;
  reloj.dormir = async () => undefined;
  let veces = 0;
  globalThis.fetch = (async () => {
    veces++;
    return new Response("{}", { status: 500 });
  }) as typeof fetch;
  try {
    const cuantas = async (p: Parameters<typeof pedirJson>[2]): Promise<number> => {
      veces = 0;
      await assert.rejects(pedirJson("inventada", "https://inventada.example/x", p), ErrorDeFuente);
      return veces;
    };
    assert.equal(await cuantas({}), 2);
    assert.equal(await cuantas({ metodo: "POST", cuerpo: {} }), 1);
    assert.equal(await cuantas({ metodo: "POST", cuerpo: {}, soloPregunta: true }), 2);
    // Lo que la fuente dice que no hizo (un 429 o un 503) se espera y se repite siempre.
    globalThis.fetch = (async () => {
      veces++;
      return new Response("{}", { status: veces === 1 ? 503 : 200 });
    }) as typeof fetch;
    veces = 0;
    await pedirJson("inventada", "https://inventada.example/x", { metodo: "POST", cuerpo: {} });
    assert.equal(veces, 2);
  } finally {
    globalThis.fetch = deVerdad;
    reloj.dormir = dormir;
  }
});

// ---------- 5. el techo, mirado otra vez al tener el hueco

test("un asiento que esperaba su hueco no arranca si mientras tanto se llegó al techo", async () => {
  const run = mkdtempSync(join(tmpdir(), "el-dorado-corre-"));
  const antes = process.env[VARIABLE_DE_LOS_LANZAMIENTOS];
  process.env[VARIABLE_DE_LOS_LANZAMIENTOS] = "1";
  try {
    mkdirSync(run, { recursive: true });
    const uno = montarPuesto(run, "a1-p1", "lodging-viewer", [{ ruta: "sheet.json", contenido: "{}" }]);
    const dos = montarPuesto(run, "a2-p1", "lodging-viewer", [{ ruta: "sheet.json", contenido: "{}" }]);
    let soltar = (): void => undefined;
    const suelta = new Promise<void>((r) => (soltar = r));
    const lanzados: string[] = [];
    const lanzador: Lanzador = async (_orden, puesto) => {
      lanzados.push(puesto.id);
      if (puesto.id === uno.id) await suelta;
      return { turnos: 1, entrada: 1, salida: 1, usd: 1 };
    };
    let sePuede = true;
    const primero = lanzarAsiento(uno, lanzador, { segundos: 30 });
    const segundo = lanzarAsiento(dos, lanzador, { segundos: 30 }, { puedeEmpezar: () => sePuede });
    // El primero gasta lo que quedaba mientras el segundo espera su hueco.
    sePuede = false;
    soltar();
    await primero;
    const r = await segundo;
    assert.deepEqual(lanzados, [uno.id]);
    assert.equal(r.cortadoDeFuera, true);
    assert.equal(r.sePasaSolo, false);
    assert.deepEqual(r.gasto, { turnos: 0, entrada: 0, salida: 0, usd: 0 });
    assert.ok(r.error !== null && /techo/.test(r.error));
    assert.equal(existsSync(join(dos.carpeta, "out", "delivery.json")), false);
  } finally {
    if (antes === undefined) delete process.env[VARIABLE_DE_LOS_LANZAMIENTOS];
    else process.env[VARIABLE_DE_LOS_LANZAMIENTOS] = antes;
    rmSync(run, { recursive: true, force: true });
  }
});
