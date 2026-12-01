// Las costuras del chat (16.4 con el 16.3): la web del chat se hizo contra una casa de mentira, y la casa a la vez.
// Aquí, la casa de verdad (`puertaALaWeb`) con un conductor de mentira, y lo que manda cada ruta pasado por lo que lee
// la web (`web/src/lib/chat.ts`) y por sus frases (`textos.ts`): lo hablado, lo que cuesta un mensaje, la forma del
// impacto de cada acción que gasta, lo que contesta pulsar un botón, las claves de error de cada ruta, los mensajes
// sin texto, las claves de pantalla, y el tope de mensajes, sin IA y uno a la vez. Sin gastar.

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { CHAT, CLAVES_DEL_CHAT, PANTALLAS_DEL_CHAT } from "../../agent/data/chat.ts";
import { darElAdelante, esperarLoDeDetras, llevar } from "../../agent/launcher/casa.ts";
import { pedirMensaje } from "../../agent/launcher/chat.ts";
import { leerViaje, nuevoRun, pasar } from "../../agent/launcher/mesa.ts";
import { CABECERA_DE_LA_SESION, puertaALaWeb, type Puerta } from "../../agent/launcher/puerta_a_la_web.ts";
import { fuentesInventadas, lanzadorDeMentira, leerJson } from "../cases/inventado/asientos.ts";
import {
  conductorDeMentira,
  entregaDelChat,
  GASTO_DEL_CHAT,
  lanzadorConChat,
  type LoQueVe,
} from "../cases/inventado/chat.ts";
import { ENTENDIDO } from "../cases/inventado/investigacion.ts";
import {
  cambiaElViaje,
  CLAVES_DE_PANTALLA,
  comoEstaElBoton,
  costeDelBoton,
  hechasQueCambian,
  LETRAS_DE_UN_MENSAJE,
  loHabladoQueVale,
  loQueMandas,
  PANTALLAS,
  rutaDeLoHablado,
  type Mensaje,
} from "../../web/src/lib/chat.ts";
import { IDIOMAS, TEXTOS } from "../../web/src/lib/textos.ts";

const LLAVE = "una-llave-larga-e-inventada-para-la-web";
const CORREO = "ana@inventado.example";
const DESDE = new Date("2027-01-01T00:00:00Z").getTime();

type Casa = {
  puerta: Puerta;
  mesa: string;
  reloj: { ms: number };
  conductor: { responde: (m: LoQueVe) => Record<string, any> | null; visto: LoQueVe[]; antes?: () => Promise<void> };
  pide: (
    metodo: string,
    ruta: string,
    sesion: string | null,
    cuerpo?: unknown,
  ) => Promise<{ estado: number; cuerpo: any }>;
  sesion: (correo: string) => Promise<string>;
  enElMapa: (sesion: string) => Promise<string>;
  /** Manda lo que mandaría la web y lee lo hablado como lo lee la web. */
  habla: (
    sesion: string,
    cuerpo: ReturnType<typeof loQueMandas>,
  ) => Promise<NonNullable<ReturnType<typeof loHabladoQueVale>>>;
};

async function conCasa(prueba: (c: Casa) => Promise<void>): Promise<void> {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-costuras-"));
  const reloj = { ms: DESDE };
  const hoy = (): Date => new Date(reloj.ms);
  const conductor: Casa["conductor"] = { responde: () => entregaDelChat(), visto: [] };
  const deMentira = conductorDeMentira((m) => conductor.responde(m), {
    antes: () => conductor.antes?.() ?? Promise.resolve(),
  });
  conductor.visto = deMentira.visto;
  const puerta = puertaALaWeb({
    mesa,
    llave: LLAVE,
    secreto: Buffer.alloc(32, 7),
    fuentes: fuentesInventadas,
    hoy,
    cadaMs: 15,
    comprobarEnlace: async () => "ok",
    lanzadorDeLaCasa: lanzadorConChat(deMentira),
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
  const sesion: Casa["sesion"] = async (correo) =>
    (await pide("POST", "/cuentas", null, { email: correo, password: "una contraseña larga" })).cuerpo.session;
  const enElMapa: Casa["enElMapa"] = async (s) => {
    const id = (await pide("POST", "/viajes", s, { understood: ENTENDIDO })).cuerpo.trip.id as string;
    const dueno = leerJson(join(mesa, "viajes", id, "ficha.json")).dueno as string;
    const v = leerViaje(id, dueno, mesa);
    pasar(v, "confirmed", hoy());
    const run = nuevoRun(v, hoy());
    darElAdelante(run, null, hoy());
    const r = await llevar(run, fuentesInventadas(), lanzadorDeMentira());
    await esperarLoDeDetras(run);
    assert.equal(r.hecho, true);
    return id;
  };
  const habla: Casa["habla"] = async (s, cuerpo) => {
    const r = await pide("POST", "/chat", s, cuerpo);
    assert.equal(r.estado, 202, JSON.stringify(r.cuerpo));
    await puerta.esperar();
    const hablado = await pide("GET", `/${rutaDeLoHablado(cuerpo.trip)}`, s);
    assert.equal(hablado.estado, 200);
    const h = loHabladoQueVale(hablado.cuerpo);
    assert.ok(h !== null, "lo hablado de la casa tiene la forma que lee la web");
    // Nada de lo que manda la casa se queda fuera al leerlo.
    assert.equal(h.messages.length, hablado.cuerpo.messages.length);
    for (const [i, m] of hablado.cuerpo.messages.entries()) {
      const leido: Mensaje = h.messages[i];
      assert.deepEqual([leido.n, leido.who, leido.at, leido.keys], [m.n, m.who, m.at, m.keys]);
      assert.equal(leido.text, m.text);
      assert.deepEqual(leido.actions, m.who === "you" ? [] : m.actions);
    }
    return h;
  };
  try {
    await prueba({ puerta, mesa, reloj, conductor, pide, sesion, enElMapa, habla });
  } finally {
    await puerta.esperar();
    await puerta.cerrar();
    rmSync(mesa, { recursive: true, force: true });
  }
}

const ultimo = <T>(h: { messages: T[] }): T => h.messages.at(-1) as T;
const deSiempre = (idioma: (typeof IDIOMAS)[number]): string => TEXTOS[idioma].chat.porQue("una_clave_que_no_existe");

test("lo hablado y lo que cuesta un mensaje: la web lee todo lo que manda la casa", async () => {
  await conCasa(async ({ conductor, sesion, enElMapa, habla, pide }) => {
    const ana = await sesion(CORREO);
    // Antes de hablar, aún no se sabe lo que cuesta un mensaje.
    const antes = loHabladoQueVale((await pide("GET", "/chat", ana)).cuerpo);
    assert.deepEqual(antes?.each, { usd: null, from: 0 });
    const id = await enElMapa(ana);
    conductor.responde = () =>
      entregaDelChat({ text: "Tienes tus versiones.", actions: [{ key: "versions", fields: {} }] });
    let h = await habla(ana, loQueMandas("¿Qué versiones hay?", { trip: id, at: "trip", ref: null }));
    assert.deepEqual(ultimo(h).actions, [{ key: "versions", state: "done", why: null, button: null }]);
    assert.deepEqual(h.each, { usd: GASTO_DEL_CHAT.usd, from: 1 });
    assert.deepEqual(h.spent, { usd: GASTO_DEL_CHAT.usd, known: true });
    // Lo que cuesta un mensaje es de la cuenta, no del chat: también sin viaje.
    h = await habla(ana, loQueMandas("Hola", null));
    assert.deepEqual(h.each, { usd: GASTO_DEL_CHAT.usd, from: 2 });
    for (const idioma of IDIOMAS) assert.match(TEXTOS[idioma].chat.cadaMensaje("$0.02"), /0\.02/);
  });
});

test("una acción hecha que cambia lo que ves y una que lee: la web sabe cuál pone al día la pantalla", async () => {
  await conCasa(async ({ conductor, sesion, enElMapa, habla }) => {
    const ana = await sesion(CORREO);
    const id = await enElMapa(ana);
    conductor.responde = () =>
      entregaDelChat({
        actions: [
          { key: "trip_state", fields: {} },
          { key: "search_transport", fields: {} },
          { key: "back_to_version", fields: { version: 1 } },
        ],
      });
    const h = await habla(ana, loQueMandas("Vuelve a la primera", { trip: id, at: "trip", ref: null }));
    // Buscar otra vez el transporte no cambia el viaje y se hace; volver a una versión lo cambia y espera tu botón.
    assert.deepEqual(
      ultimo(h).actions.map((a) => [a.key, a.state]),
      [
        ["trip_state", "done"],
        ["search_transport", "done"],
        ["back_to_version", "your_button"],
      ],
    );
    assert.deepEqual(hechasQueCambian(h), [`${ultimo(h).n}:1`]);
  });
});

test("cada acción que gasta deja un impacto que la web lee, y pulsar su botón contesta con su clave", async () => {
  await conCasa(async ({ mesa, conductor, sesion, enElMapa, habla, pide, puerta }) => {
    const ana = await sesion(CORREO);
    const id = await enElMapa(ana);
    const dueno = leerJson(join(mesa, "viajes", id, "ficha.json")).dueno as string;
    const viaje = JSON.parse(
      readFileSync(join(leerViaje(id, dueno, mesa).carpeta, "versiones", "1", "viaje.json"), "utf8"),
    );
    const alojamiento = viaje.viaje?.alojamientos?.[0]?.id ?? viaje.alojamientos?.[0]?.id;
    const pedidas: [string, Record<string, unknown>, string][] = [
      [
        "change_request",
        {
          understood: {
            ...ENTENDIDO,
            travellers: { ...ENTENDIDO.travellers, adults: 3, passports: ["YY", "YY", "YY"] },
          },
        },
        "cambio",
      ],
      ["other_lodging", { search: { max_price: 90 } }, "cambio"],
      ["day_message", { said: "I want more markets" }, "cambio"],
      ["ask_lodging", { lodging: alojamiento, question: "Is there a lift?" }, "cada_pregunta"],
      ["close", { way: "best_value" }, "asiento"],
    ];
    for (const [key, fields, como] of pedidas) {
      conductor.responde = () => entregaDelChat({ actions: [{ key, fields }] });
      // Lo que va con tus palabras, con tu mensaje entero como su cita.
      const dicho = typeof fields.said === "string" ? fields.said : (fields.question as string | undefined);
      const h = await habla(ana, loQueMandas(dicho ?? `Haz ${key}`, { trip: id, at: "trip", ref: null }));
      const a = ultimo(h).actions[0];
      assert.equal(a.state, "your_button", `${key}: ${JSON.stringify(a)}`);
      assert.ok(a.button !== null, key);
      const c = costeDelBoton(a.button.impact);
      assert.equal(c.como, como, `${key}: ${JSON.stringify(a.button.impact)}`);
      if (c.como === "cambio") assert.ok(Array.isArray(c.impacto.redo), key);
    }
    // Empezar, con un viaje que aún no ha empezado: lo que costó de media una investigación, aunque no se sepa.
    const otro = (await pide("POST", "/viajes", ana, { understood: ENTENDIDO })).cuerpo.trip.id as string;
    pasar(leerViaje(otro, dueno, mesa), "confirmed", new Date(DESDE));
    conductor.responde = () => entregaDelChat({ actions: [{ key: "start", fields: {} }] });
    const h = await habla(ana, loQueMandas("Empieza", { trip: otro, at: "research", ref: null }));
    const empezar = ultimo(h).actions[0];
    assert.equal(empezar.state, "your_button", JSON.stringify(empezar));
    assert.deepEqual(costeDelBoton(empezar.button!.impact).como, "suelto");

    // Pulsar el botón de un cambio: la casa contesta con su clave, y la web sabe que cambia el viaje.
    conductor.responde = () => entregaDelChat({ actions: [{ key: "day_message", fields: { said: "Más mercados" } }] });
    const conBoton = await habla(ana, loQueMandas("Más mercados", { trip: id, at: "day", ref: "2" }));
    const boton = ultimo(conBoton).actions[0].button!.id;
    // Mientras no se pulsa, la casa lo da por vivo; la web lo ofrece.
    assert.ok(conBoton.alive?.has(boton));
    assert.equal(comoEstaElBoton(ultimo(conBoton).actions[0].button, DESDE, conBoton.alive, false), "vale");
    const pulsado = await pide("POST", `/chat/botones/${boton}`, ana, { ceiling: null });
    assert.equal(pulsado.estado, 202, JSON.stringify(pulsado.cuerpo));
    assert.equal(pulsado.cuerpo.key, "day_message");
    assert.ok("response" in pulsado.cuerpo);
    assert.equal(cambiaElViaje(pulsado.cuerpo.key), true);
    await puerta.esperar();
    // Pulsado, ya no está vivo: al volver a la página, la web no lo ofrece otra vez.
    const despues = loHabladoQueVale((await pide("GET", `/chat?trip=${id}`, ana)).cuerpo);
    assert.ok(despues !== null && despues.alive !== null && !despues.alive.has(boton));
    const elDeAntes = despues.messages.find((m) => m.actions[0]?.button?.id === boton)!.actions[0].button;
    assert.equal(comoEstaElBoton(elDeAntes, DESDE, despues.alive, false), "usado");
    // Pulsado otra vez: ya no está, y la web lo dice con su frase.
    const otraVez = await pide("POST", `/chat/botones/${boton}`, ana, { ceiling: null });
    assert.equal(otraVez.cuerpo.error, "no_button");
    for (const idioma of IDIOMAS) assert.notEqual(TEXTOS[idioma].chat.porQue("no_button"), deSiempre(idioma));
  });
});

test("seguir bajo tu adelante, y los impactos sin cifra: la web los lee sin inventar", () => {
  // La forma de `conSuTecho` (confirm_understood, papers_go_on, retry_step), con lo que añade siempre la casa.
  const base = { action: "retry_step", spends: true, cost_from: "research_ceiling" };
  assert.deepEqual(costeDelBoton({ ...base, spent: { usd: 1.2, known: true }, ceiling: 5, stopped_at: "route" }), {
    como: "sigue",
  });
  assert.deepEqual(costeDelBoton({ ...base, spent: null, ceiling: null, stopped_at: null }), { como: "sigue" });
  assert.deepEqual(costeDelBoton({ ...base, seat: { usd: null, from: 0 } }), { como: "asiento", usd: null });
  assert.deepEqual(costeDelBoton({ ...base, seat: { usd: 0.3, from: 2 }, questions: 4 }), {
    como: "asiento",
    usd: 0.3,
  });
  assert.deepEqual(costeDelBoton({ ...base, each_usd: null }), { como: "cada_pregunta", usd: null });
  assert.deepEqual(costeDelBoton({ ...base, usd: "mucho" }), { como: "suelto", usd: null });
  assert.deepEqual(costeDelBoton({ ...base, usd: -1 }), { como: "suelto", usd: null });
});

test("las claves de error de cada ruta del chat tienen su frase en la web", async () => {
  await conCasa(async ({ mesa, reloj, conductor, sesion, enElMapa, pide, puerta }) => {
    const ana = await sesion(CORREO);
    const id = await enElMapa(ana);
    const claves = new Set<string>();
    const mira = async (ruta: string, s: string, cuerpo: unknown, estado: number): Promise<void> => {
      const r = await pide("POST", ruta, s, cuerpo);
      assert.equal(r.estado, estado, JSON.stringify(r.cuerpo));
      claves.add(r.cuerpo.error);
    };
    await mira("/chat", ana, { trip: id, screen: null, said: "" }, 400);
    await mira("/chat", ana, { trip: id, screen: null, said: "a".repeat(CHAT.letrasDeLoDicho + 1) }, 400);
    await mira("/chat", ana, { trip: id, screen: { at: "Pantalla rara" }, said: "a" }, 400);
    await mira("/chat", ana, { said: "a", go: true }, 400);
    const luis = await sesion("luis@inventado.example");
    await mira("/chat", luis, { trip: null, screen: null, said: "Hola" }, 503);
    await mira("/chat", luis, { trip: id, screen: null, said: "Hola" }, 404);
    await mira("/chat/botones/0123456789abcdef01234567", ana, { ceiling: null }, 404);
    await mira("/chat/botones/0123456789abcdef01234567", ana, { ceiling: -1 }, 400);
    // Uno a la vez.
    let suelta = (): void => {};
    conductor.antes = () => new Promise<void>((r) => (suelta = r));
    assert.equal((await pide("POST", "/chat", ana, loQueMandas("Uno", null))).estado, 202);
    await mira("/chat", ana, loQueMandas("Dos", null), 409);
    await new Promise((r) => setTimeout(r, 30));
    conductor.antes = undefined;
    suelta();
    await puerta.esperar();
    // El tope al día.
    const dueno = leerJson(join(mesa, "viajes", id, "ficha.json")).dueno as string;
    for (let i = 0; i < CHAT.mensajesPorCuenta; i++)
      try {
        pedirMensaje({ mesa, dueno, viaje: null, pantalla: null, dicho: "x", hoy: new Date(reloj.ms) });
      } catch {
        break;
      }
    await mira("/chat", ana, loQueMandas("Uno más", null), 429);
    // Sin sesión.
    await mira("/chat", "una-sesion-que-no-existe", loQueMandas("Hola", null), 401);
    assert.deepEqual([...claves].sort(), [
      "already_running",
      "bad_ceiling",
      "bad_request",
      "bad_said",
      "bad_screen",
      "no_ai",
      "no_button",
      "no_session",
      "not_found",
      "too_long",
      "too_many_messages",
    ]);
    for (const idioma of IDIOMAS) {
      const c = TEXTOS[idioma].chat;
      for (const clave of claves)
        assert.ok(
          c.fallo(clave) !== null || c.porQue(clave) !== deSiempre(idioma),
          `falta la frase de «${clave}» en ${idioma}`,
        );
    }
  });
});

test("un mensaje sin texto, por cada clave de la casa, llega a la web con su frase", async () => {
  await conCasa(async ({ conductor, sesion, enElMapa, habla }) => {
    const ana = await sesion(CORREO);
    const id = await enElMapa(ana);
    const aqui = { trip: id, at: "trip", ref: null } as const;
    const vistas = new Set<string>();
    // Sin contestar.
    conductor.responde = () => null;
    vistas.add(ultimo(await habla(ana, loQueMandas("¿Hola?", aqui))).keys.join());
    // Demasiadas acciones.
    const muchas = Array.from({ length: CHAT.accionesPorMensaje + 1 }, () => ({ key: "versions", fields: {} }));
    conductor.responde = () => entregaDelChat({ actions: muchas });
    vistas.add(ultimo(await habla(ana, loQueMandas("Todo", aqui))).keys.join());
    // Una cifra inventada, las dos veces.
    conductor.responde = () => entregaDelChat({ text: "Te costará 4321 euros." });
    vistas.add(ultimo(await habla(ana, loQueMandas("¿Cuánto?", aqui))).keys.join());
    // En un idioma en el que la casa no sabe mirar las palabras.
    conductor.responde = () => entregaDelChat({ language: "fi", text: "Hyvää matkaa sinulle." });
    vistas.add(ultimo(await habla(ana, loQueMandas("Kiitos paljon ystävä", aqui))).keys.join());
    assert.deepEqual([...vistas].sort(), [...CLAVES_DEL_CHAT].sort());
    for (const idioma of IDIOMAS)
      for (const clave of vistas) assert.ok((TEXTOS[idioma].chat.claves[clave] ?? "") !== "", `${clave} (${idioma})`);
  });
});

test("cada clave de pantalla de la web pasa la casa, y el conductor recibe lo que quiere decir", async () => {
  await conCasa(async ({ conductor, sesion, enElMapa, habla }) => {
    const ana = await sesion(CORREO);
    const id = await enElMapa(ana);
    assert.equal(PANTALLAS, PANTALLAS_DEL_CHAT, "una sola lista, la de los datos del chat");
    conductor.responde = () => entregaDelChat({ text: "Vale." });
    for (const at of CLAVES_DE_PANTALLA) {
      const ref = at === "day" ? "2" : at === "stop" || at === "lodging" ? "p-1" : null;
      await habla(ana, loQueMandas("Hola", { trip: id, at, ref }));
      assert.deepEqual(conductor.visto.at(-1)?.screen, { at, ref, means: PANTALLAS_DEL_CHAT[at] });
    }
    // Sin pantalla, o con una que la web no conoce, sin lo que quiere decir.
    await habla(ana, loQueMandas("Hola", null));
    assert.deepEqual(conductor.visto.at(-1)?.screen, { at: null, ref: null, means: null });
  });
});

test("lo que mandas cabe en la casa: su largo y sin lo que la casa no admite", async () => {
  await conCasa(async ({ conductor, sesion, habla }) => {
    const ana = await sesion(CORREO);
    assert.equal(LETRAS_DE_UN_MENSAJE, CHAT.letrasDeLoDicho);
    conductor.responde = () => entregaDelChat({ text: "Vale." });
    // Un tabulador pegado y un carácter invisible: la casa los rechazaría; la web los limpia.
    await habla(ana, loQueMandas("menos\tmuseos\u200b y\nmás mercados", null));
    assert.equal(conductor.visto.at(-1)?.said, "menos museos y\nmás mercados");
    // Lo más largo que se manda cabe entero.
    await habla(ana, loQueMandas("a".repeat(LETRAS_DE_UN_MENSAJE + 30), null));
    assert.equal(conductor.visto.at(-1)?.said.length, CHAT.letrasDeLoDicho);
  });
});

test("lo que cuesta un mensaje se lee con su forma: sin ella, o sin ninguno, no se sabe", () => {
  const con = (each: unknown) => loHabladoQueVale({ messages: [], each })?.each;
  assert.deepEqual(con({ usd: 0.02, from: 3 }), { usd: 0.02, from: 3 });
  assert.deepEqual(con({ usd: null, from: 0 }), { usd: null, from: 0 });
  assert.deepEqual(con({ usd: 0.02, from: 0 }), { usd: null, from: 0 });
  assert.deepEqual(con({ usd: -1, from: 2 }), { usd: null, from: 0 });
  assert.deepEqual(con("mucho"), { usd: null, from: 0 });
  assert.deepEqual(con(undefined), { usd: null, from: 0 });
});

test("una parada dice cuántas veces se intentó arreglar, sin nombres de asientos ni de pasos", () => {
  for (const idioma of IDIOMAS) {
    const c = TEXTOS[idioma].casa;
    assert.notEqual(c.yaIntentado(1), c.yaIntentado(2));
    assert.match(c.yaIntentado(3), /3/);
    for (const n of [1, 2, 4]) assert.doesNotMatch(c.yaIntentado(n), /conductor|seat|asiento|step|paso/i);
  }
});

test("un botón se ofrece solo si vale: pulsado, caducado o ya usado lo dice; sin la lista, por su hora", () => {
  const b = { id: "abc123", asked: [], impact: {}, expires: "2031-01-02T10:30:00Z" };
  const ahora = Date.parse("2031-01-02T10:10:00Z");
  assert.equal(comoEstaElBoton(b, ahora, new Set(["abc123"]), false), "vale");
  assert.equal(comoEstaElBoton(b, ahora, new Set(["abc123"]), true), "pulsado");
  assert.equal(comoEstaElBoton(b, ahora, new Set(), false), "usado");
  assert.equal(comoEstaElBoton(b, ahora, null, false), "vale");
  assert.equal(comoEstaElBoton(b, Date.parse("2031-01-02T11:00:00Z"), new Set(["abc123"]), false), "caducado");
  assert.equal(comoEstaElBoton(null, ahora, null, false), "caducado");
  assert.deepEqual(loHabladoQueVale({ messages: [], alive: ["a1", 3] })?.alive, new Set(["a1"]));
  assert.equal(loHabladoQueVale({ messages: [] })?.alive, null);
  for (const idioma of IDIOMAS) assert.ok(TEXTOS[idioma].chat.usado.length > 0);
});
