// Compartir un viaje (11.5), por el lado de la casa: el enlace es solo del dueño, su secreto no está en la mesa,
// quitado y caducado dan lo mismo que inexistente, la foto no lleva nada de lo que no sale, el enlace no abre otra
// cosa que esa foto, y quien prueba enlaces se frena. Con la casa escuchando en esta máquina y el viaje inventado
// puesto en su mesa: sin gastar.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { DIAS_DE_UN_ENLACE, LO_QUE_NO_SALE, LO_QUE_SALE } from "../../agent/data/compartir.ts";
import { ACCIONES } from "../../agent/data/acciones.ts";
import { FRENOS_DE_LA_PUERTA } from "../../agent/data/frenos.ts";
import { AVISOS } from "../../agent/data/palabras.ts";
import { sesionDe } from "../../agent/launcher/cuentas.ts";
import {
  abrirViaje,
  guardarVersion,
  leerViaje,
  nuevoRun,
  pasar,
  type ViajeEnLaMesa,
} from "../../agent/launcher/mesa.ts";
import {
  CABECERA_DE_LA_SESION,
  CABECERA_DEL_CLIENTE,
  puertaALaWeb,
  type OpcionesDeLaPuerta,
  type Puerta,
} from "../../agent/launcher/puerta_a_la_web.ts";
import { fotoCompartida, type Compartido } from "../../agent/output/compartido.ts";
import { comprobarViaje, type Viaje } from "../../agent/output/viaje.ts";
import type { Elecciones } from "../../agent/scripts/elecciones.ts";
import { cuentasPorBase, maneraPorBasesDe, repartirPorBases, trasladosDeLaManera } from "../../web/src/lib/bases.ts";
import { repartirElViaje } from "../../agent/scripts/ritmo_por_base.ts";
import { conLoTuyo, vistaDelCompartido } from "../../web/src/lib/lo_tuyo.ts";
import { trasladoEnGoogleMaps } from "../../agent/tools/enlaces.ts";
import { fuentesInventadas, type Objeto } from "../cases/inventado/asientos.ts";
import { viajeDeBasesInventado } from "../cases/inventado/bases.ts";
import { ENTENDIDO } from "../cases/inventado/investigacion.ts";
import { viajeInventado } from "../cases/inventado/viaje.ts";

const LLAVE = "una-llave-larga-e-inventada-para-la-web";
const SECRETO = Buffer.alloc(32, 9);
const CONTRASENA = "una contraseña larga";
const AHORA = Date.parse("2027-01-01T00:00:00Z");
const DIA = 86_400_000;

// Lo que se mete a propósito en el viaje inventado, y no puede salir nunca.
const CORREO_DEL_DUENO = "dueno.secreto@inventado.example";
const PASAPORTE = "PASAPORTE-INVENTADO-ZQ";
const CITA = "una cita secreta del dueno";
const GASTO = 4.2424;
const AVISO_INTERNO = "aviso interno de la casa";
const EDAD = 11;

type Respuesta = { estado: number; cuerpo: Objeto; texto: string; cabeceras: Headers };
type Casa = {
  puerta: Puerta;
  mesa: string;
  reloj: { ms: number };
  pide: (
    metodo: string,
    ruta: string,
    o?: { sesion?: string | null; cuerpo?: unknown; cliente?: string },
  ) => Promise<Respuesta>;
  cuenta: (correo: string) => Promise<{ sesion: string; id: string }>;
};

async function conCasa(prueba: (c: Casa) => Promise<void>, frenos?: OpcionesDeLaPuerta["frenos"]): Promise<void> {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-compartir-"));
  const reloj = { ms: AHORA };
  const puerta = puertaALaWeb({
    mesa,
    llave: LLAVE,
    secreto: SECRETO,
    fuentes: fuentesInventadas,
    hoy: () => new Date(reloj.ms),
    ...(frenos === undefined ? {} : { frenos }),
  });
  await new Promise<void>((r) => puerta.servidor.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(puerta.servidor.address() as AddressInfo).port}`;
  const pide: Casa["pide"] = async (metodo, ruta, o = {}) => {
    const cabeceras: Record<string, string> = { authorization: `Bearer ${LLAVE}` };
    if (o.sesion != null) cabeceras[CABECERA_DE_LA_SESION] = o.sesion;
    if (o.cliente !== undefined) cabeceras[CABECERA_DEL_CLIENTE] = o.cliente;
    const r = await fetch(url + ruta, {
      method: metodo,
      headers: cabeceras,
      body: o.cuerpo === undefined ? undefined : JSON.stringify(o.cuerpo),
    });
    const texto = await r.text();
    let cuerpo: Objeto = {};
    try {
      cuerpo = JSON.parse(texto) as Objeto;
    } catch {
      // Lo que no es JSON se mira como texto.
    }
    return { estado: r.status, cuerpo, texto, cabeceras: r.headers };
  };
  const cuenta: Casa["cuenta"] = async (correo) => {
    const r = await pide("POST", "/cuentas", { cuerpo: { email: correo, password: CONTRASENA } });
    const sesion = r.cuerpo.session as string;
    return { sesion, id: sesionDe(sesion, mesa, new Date(reloj.ms))!.id };
  };
  try {
    await prueba({ puerta, mesa, reloj, pide, cuenta });
  } finally {
    await puerta.esperar();
    await puerta.cerrar();
    rmSync(mesa, { recursive: true, force: true });
  }
}

/** El viaje inventado, con todo lo que no puede salir metido dentro a propósito. */
function viajeConSecretos(base: Viaje = viajeInventado()): Viaje {
  const v = structuredClone(base) as Viaje & Record<string, unknown>;
  v.ninos = [EDAD];
  v.paradas[0].porQue = `${CITA}, escribe a ${CORREO_DEL_DUENO}`;
  v.maneras[0].gana = CITA;
  v.maneras[0].pierde = CITA;
  v.maneras[0].porQue = CITA;
  v.palancas = [{ id: "l1", clase: "dates", ahorra: 10, moneda: "EUR", que: CITA, aCambio: CITA }];
  v.avisos = [AVISO_INTERNO];
  v.papeles = {
    viajeros: [{ pasaporte: PASAPORTE, edad: EDAD, cuantos: 1 }],
    casillas: [],
    fuera: [],
    bloquea: false,
    falta: null,
    sigue: true,
  };
  v.alojamientos[0].tuyo = { cuando: "2027-01-01T00:00:00Z", noCumple: [{ que: "score", detalle: CITA }] };
  v.alojamientos[0].precio.enlace = `https://reservas.inventada.example/?mail=${CORREO_DEL_DUENO}`;
  // Lo que no es de la forma del viaje tampoco pasa: la foto no copia nada que no esté en su lista.
  v.gasto = { usd: GASTO };
  v.correo = CORREO_DEL_DUENO;
  return v;
}

/** Un viaje del dueño, en el mapa, con su versión hecha de ese viaje; y su chat, su captura y su gasto, al lado. */
function enElMapa(mesa: string, dueno: string, viaje: Viaje = viajeConSecretos()): ViajeEnLaMesa {
  const entendido = {
    ...ENTENDIDO,
    looking_for: { said: CITA },
    dates: { ...ENTENDIDO.dates, check_in: viaje.entrada, check_out: viaje.salida },
  };
  const v = abrirViaje({ dueno, entendido, mesa, cuando: new Date(AHORA - 2 * DIA) });
  pasar(v, "confirmed", new Date(AHORA - 2 * DIA));
  const run = nuevoRun(v, new Date(AHORA - 2 * DIA));
  writeFileSync(join(run, "viaje.json"), JSON.stringify(viaje));
  writeFileSync(join(run, "sucesos.json"), JSON.stringify([]));
  writeFileSync(join(run, "trabajos.json"), JSON.stringify([{ asiento: "x", gasto: { usd: GASTO } }]));
  guardarVersion(v, 1, "first", new Date(AHORA - DIA));
  mkdirSync(join(v.carpeta, "capturas", "1"), { recursive: true });
  writeFileSync(join(v.carpeta, "capturas", "1", "leido.json"), JSON.stringify({ said: CITA, mail: CORREO_DEL_DUENO }));
  const chat = join(mesa, "chat", dueno, v.ficha.id, "1");
  mkdirSync(chat, { recursive: true });
  writeFileSync(join(chat, "pedido.json"), JSON.stringify({ said: CITA }));
  return leerViaje(v.ficha.id, dueno, mesa);
}

/**
 * Lo que la puerta del viaje diría de la foto, menos que le faltan sus frases: es a propósito, porque no salen. Todo
 * lo demás de la forma tiene que cuadrar, para que la web lo pinte.
 */
const sinFrases = (pegas: { donde: string; que: string }[]): { donde: string; que: string }[] =>
  pegas.filter((p) => !["no dice por qué ir", "no dice qué gana o qué pierde"].includes(p.que));

/** Todos los archivos de la mesa, con lo que llevan dentro. */
function todaLaMesa(carpeta: string): { ruta: string; texto: string }[] {
  return readdirSync(carpeta, { recursive: true, encoding: "utf8" }).flatMap((r) => {
    const ruta = join(carpeta, r);
    return statSync(ruta).isFile() ? [{ ruta, texto: readFileSync(ruta, "utf8") }] : [];
  });
}

// ---------- 1. el enlace es del dueño

test("solo el dueño crea, ve y quita el enlace de su viaje; otra cuenta no llega a él", async () => {
  await conCasa(async ({ mesa, pide, cuenta }) => {
    const ana = await cuenta("ana@inventado.example");
    const eva = await cuenta("eva@inventado.example");
    const v = enElMapa(mesa, ana.id);
    const ruta = `/viajes/${v.ficha.id}/compartir`;

    assert.deepEqual((await pide("GET", ruta, { sesion: ana.sesion })).cuerpo, { link: null });
    // Otra cuenta, ni lo ve, ni lo crea, ni lo quita: para ella no hay tal viaje.
    for (const metodo of ["GET", "POST", "DELETE"]) {
      const r = await pide(metodo, ruta, { sesion: eva.sesion });
      assert.equal(r.estado, 404, metodo);
      assert.deepEqual(r.cuerpo, { error: "not_found" });
    }
    // Y sin sesión, nada.
    assert.equal((await pide("POST", ruta, { sesion: null })).estado, 401);

    const creado = await pide("POST", ruta, { sesion: ana.sesion });
    assert.equal(creado.estado, 201);
    const link = creado.cuerpo.link as { secret: string; created: string; expires: string };
    assert.match(link.secret, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(Date.parse(link.expires) - Date.parse(link.created), DIAS_DE_UN_ENLACE * DIA);
    // Lo que se ve después, sin el secreto.
    const visto = await pide("GET", ruta, { sesion: ana.sesion });
    assert.deepEqual(visto.cuerpo, { link: { created: link.created, expires: link.expires } });

    // Eva no puede quitarlo: sigue abriendo.
    await pide("DELETE", ruta, { sesion: eva.sesion });
    assert.equal((await pide("POST", "/compartido", { cuerpo: { secret: link.secret } })).estado, 200);
    // Ana sí: deja de abrir en el momento.
    assert.deepEqual((await pide("DELETE", ruta, { sesion: ana.sesion })).cuerpo, { link: null });
    assert.equal((await pide("POST", "/compartido", { cuerpo: { secret: link.secret } })).estado, 404);
    assert.deepEqual((await pide("GET", ruta, { sesion: ana.sesion })).cuerpo, { link: null });
    // Un método que no es de la ruta.
    assert.equal((await pide("PUT", ruta, { sesion: ana.sesion })).estado, 405);
  });
});

test("un enlace por viaje: crear otro quita el de antes", async () => {
  await conCasa(async ({ mesa, pide, cuenta }) => {
    const ana = await cuenta("ana@inventado.example");
    const v = enElMapa(mesa, ana.id);
    const ruta = `/viajes/${v.ficha.id}/compartir`;
    const uno = ((await pide("POST", ruta, { sesion: ana.sesion })).cuerpo.link as { secret: string }).secret;
    const dos = ((await pide("POST", ruta, { sesion: ana.sesion })).cuerpo.link as { secret: string }).secret;
    assert.notEqual(uno, dos);
    assert.equal((await pide("POST", "/compartido", { cuerpo: { secret: uno } })).estado, 404);
    assert.equal((await pide("POST", "/compartido", { cuerpo: { secret: dos } })).estado, 200);
    assert.equal(readdirSync(join(mesa, "compartidos")).length, 1);
  });
});

// ---------- 2. el secreto no está en la mesa

test("en la mesa solo está la huella del secreto, nunca el secreto", async () => {
  await conCasa(async ({ mesa, pide, cuenta }) => {
    const ana = await cuenta("ana@inventado.example");
    const v = enElMapa(mesa, ana.id);
    const secreto = (
      (await pide("POST", `/viajes/${v.ficha.id}/compartir`, { sesion: ana.sesion })).cuerpo.link as { secret: string }
    ).secret;
    const archivos = todaLaMesa(mesa);
    for (const a of archivos) {
      assert.ok(!a.texto.includes(secreto), a.ruta);
      assert.ok(!a.ruta.includes(secreto), a.ruta);
    }
    const huellas = readdirSync(join(mesa, "compartidos"));
    assert.equal(huellas.length, 1);
    assert.match(huellas[0], /^[0-9a-f]{64}\.json$/);
    const delViaje = JSON.parse(readFileSync(join(v.carpeta, "compartido.json"), "utf8")) as { huella: string };
    assert.equal(`${delViaje.huella}.json`, huellas[0]);
  });
});

// ---------- 3. quitado, caducado e inexistente dan lo mismo

test("un enlace que no existe, uno quitado y uno caducado contestan exactamente lo mismo", async () => {
  await conCasa(async ({ mesa, pide, cuenta, reloj }) => {
    const ana = await cuenta("ana@inventado.example");
    const v = enElMapa(mesa, ana.id);
    const w = enElMapa(mesa, ana.id, viajeInventado());
    const crea = async (id: string): Promise<string> =>
      ((await pide("POST", `/viajes/${id}/compartir`, { sesion: ana.sesion })).cuerpo.link as { secret: string })
        .secret;
    const quitado = await crea(v.ficha.id);
    await pide("DELETE", `/viajes/${v.ficha.id}/compartir`, { sesion: ana.sesion });
    const caducara = await crea(w.ficha.id);
    reloj.ms += (DIAS_DE_UN_ENLACE + 1) * DIA;
    const inexistente = "A".repeat(43);
    const sinForma = "no-es-un-secreto";
    const respuestas = [];
    for (const secret of [inexistente, quitado, caducara, sinForma, undefined])
      respuestas.push(await pide("POST", "/compartido", { cuerpo: secret === undefined ? {} : { secret } }));
    for (const r of respuestas) {
      assert.equal(r.estado, 404);
      assert.equal(r.texto, respuestas[0].texto);
      assert.deepEqual(
        [...r.cabeceras.keys()].filter((k) => k !== "date"),
        [...respuestas[0].cabeceras.keys()].filter((k) => k !== "date"),
      );
    }
    assert.deepEqual(respuestas[0].cuerpo, { error: "not_found" });
    // El caducado se limpia de la mesa, y el dueño ya no lo ve (con una sesión nueva: la suya también caducó).
    const otra = await pide("POST", "/sesiones", { cuerpo: { email: "ana@inventado.example", password: CONTRASENA } });
    assert.deepEqual(
      (await pide("GET", `/viajes/${w.ficha.id}/compartir`, { sesion: otra.cuerpo.session as string })).cuerpo,
      { link: null },
    );
    assert.deepEqual(readdirSync(join(mesa, "compartidos")), []);
  });
});

// ---------- 4. la foto no lleva nada de lo que no sale

test("la foto compartida no lleva correo, edades, pasaporte, citas, gasto, avisos ni nada de la casa", async () => {
  await conCasa(async ({ mesa, pide, cuenta }) => {
    const ana = await cuenta(CORREO_DEL_DUENO);
    const v = enElMapa(mesa, ana.id);
    const secreto = (
      (await pide("POST", `/viajes/${v.ficha.id}/compartir`, { sesion: ana.sesion })).cuerpo.link as { secret: string }
    ).secret;
    const r = await pide("POST", "/compartido", { cuerpo: { secret: secreto } });
    assert.equal(r.estado, 200);
    const c = r.cuerpo.shared as Extract<Compartido, { listo: true }>;
    assert.equal(c.listo, true);

    // Buscado como texto, en la respuesta entera.
    for (const nunca of [
      CORREO_DEL_DUENO,
      "inventado.example",
      PASAPORTE,
      CITA,
      String(GASTO),
      AVISO_INTERNO,
      v.ficha.id,
      ana.id,
      mesa,
      secreto,
      "reservas.inventada",
    ])
      assert.ok(!r.texto.includes(nunca), `sale «${nunca}»`);
    for (const clave of ['"papeles"', '"edad"', '"pasaporte"', '"tuyo"', '"gasto"', '"correo"', '"cierre"', '"said"'])
      assert.ok(!r.texto.includes(clave), `sale ${clave}`);
    // Cuántos viajan sí; sus edades, no.
    assert.deepEqual(c.viaje.ninos, []);
    assert.equal(c.ninos, 1);
    assert.equal(c.viaje.adultos, 2);
    // Sin frases para el dueño, y sin el número del viaje ni el de su versión.
    assert.ok(c.viaje.paradas.every((p) => p.porQue === ""));
    assert.ok(c.viaje.maneras.every((m) => m.gana === "" && m.pierde === "" && m.porQue === undefined));
    assert.deepEqual(c.viaje.palancas, []);
    // De los avisos, solo los dos de siempre.
    assert.deepEqual(c.viaje.avisos, [AVISOS.es.ia, AVISOS.es.precios]);
    assert.equal(c.viaje.id, "shared");
    assert.equal(c.viaje.version, 1);
    // Lo que sí sale: el mapa, sus días y sus paradas, dónde se duerme, las maneras y sus totales.
    const original = viajeConSecretos();
    assert.equal(c.viaje.destino.nombre, original.destino.nombre);
    assert.deepEqual(
      c.viaje.dias.map((d) => d.paradas),
      original.dias.map((d) => d.paradas),
    );
    assert.deepEqual(
      c.viaje.maneras.map((m) => [m.id, m.total]),
      original.maneras.map((m) => [m.id, m.total]),
    );
    assert.ok(c.viaje.alojamientos.every((a) => a.precio.enlace === null && a.otrasOfertas.length === 0));
    assert.ok(c.viaje.paradas[0].foto?.autor, "la foto, con su autor");
    // Y sigue siendo un viaje con la forma de siempre, que la web sabe pintar.
    assert.deepEqual(sinFrases(comprobarViaje(c.viaje)), []);
  });
});

test("la foto se arma campo a campo: un campo nuevo del viaje no sale aunque lo traiga", () => {
  const v = viajeConSecretos() as Viaje & Record<string, unknown>;
  v.algoNuevo = { correo: CORREO_DEL_DUENO };
  (v.paradas[0] as unknown as Record<string, unknown>).nota = CITA;
  (v.maneras[0] as unknown as Record<string, unknown>).extra = CITA;
  const texto = JSON.stringify(fotoCompartida(v, null, "2027-02-01T00:00:00.000Z"));
  assert.ok(!texto.includes(CORREO_DEL_DUENO));
  assert.ok(!texto.includes(CITA));
  assert.ok(!texto.includes("algoNuevo"));
  // Las listas de lo que sale y lo que no, escritas para quien lo lea, no están vacías.
  assert.ok(LO_QUE_SALE.length > 5 && LO_QUE_NO_SALE.length > 5);
});

test("un alojamiento tuyo o tu vuelo de una captura, si son lo elegido, salen sin su marca ni su captura", () => {
  const v = viajeConSecretos();
  const deCaptura = { ...structuredClone(v.transportes[0]), id: "t-de-tu-captura", tuyo: { cuando: "2027-01-01" } };
  v.transportes.push(deCaptura);
  const tuyo = v.alojamientos[0];
  const elecciones = { way: null, lodging: tuyo.id, transport: deCaptura.id, pace: null } as unknown as Elecciones;
  const c = fotoCompartida(v, elecciones, "2027-02-01T00:00:00.000Z");
  assert.ok(c.listo);
  // La pieza elegida sale: quien viaja contigo tiene que ver dónde se duerme y cómo se llega.
  assert.equal(c.elegido.alojamiento, tuyo.id);
  assert.equal(c.elegido.transporte, deCaptura.id);
  assert.ok(c.viaje.alojamientos.some((a) => a.id === tuyo.id));
  assert.ok(c.viaje.transportes.some((t) => t.id === deCaptura.id));
  // Lo que no sale es la marca de tuyo, lo que no cumple, ni nada de la captura.
  const texto = JSON.stringify(c);
  assert.ok(!texto.includes('"tuyo"'));
  assert.ok(!texto.includes('"noCumple"'));
  assert.ok(!texto.includes(CITA));
  // Y la lista de lo que no sale lo dice así: la marca y la captura, no la pieza elegida.
  const dice = LO_QUE_NO_SALE.find((x) => x.includes("screenshot"));
  assert.ok(dice !== undefined && /mark/.test(dice) && /chosen/.test(dice), dice);
});

test("lo que eligió el dueño va en la foto, solo con lo que es del viaje y sin sus gustos", () => {
  const v = viajeInventado();
  const c = fotoCompartida(
    v,
    {
      way: "cheapest",
      lodging: v.alojamientos[1].id,
      transport: "no-existe",
      pace: "calm",
      removed: [v.paradas[0].id, "otra"],
      added: [],
      moved: { [v.paradas[1].id]: 1, otra: 0 },
      tastes: [{ thing: "gym", weight: "must" }],
    },
    "2027-02-01T00:00:00.000Z",
  );
  assert.ok(c.listo);
  assert.deepEqual(c.elegido, {
    manera: "cheapest",
    alojamiento: v.alojamientos[1].id,
    transporte: null,
    ritmo: "calm",
    quitadas: [v.paradas[0].id],
    anadidas: [],
    fijadas: { [v.paradas[1].id]: 1 },
  });
  assert.ok(!JSON.stringify(c).includes("gym"));
});

// ---------- 5. el enlace no abre nada más

test("con el enlace no se llama a ninguna otra ruta, ni se usa la sesión de quien lo abre", async () => {
  await conCasa(async ({ mesa, pide, cuenta, puerta }) => {
    const ana = await cuenta("ana@inventado.example");
    const eva = await cuenta("eva@inventado.example");
    const v = enElMapa(mesa, ana.id);
    const secreto = (
      (await pide("POST", `/viajes/${v.ficha.id}/compartir`, { sesion: ana.sesion })).cuerpo.link as { secret: string }
    ).secret;
    // El secreto no es una sesión: ninguna ruta lo admite como tal.
    for (const [metodo, ruta] of [
      ["GET", "/viajes"],
      ["GET", `/viajes/${v.ficha.id}`],
      ["GET", `/viajes/${v.ficha.id}/version`],
      ["GET", `/viajes/${v.ficha.id}/compartir`],
      ["DELETE", `/viajes/${v.ficha.id}/compartir`],
      ["PUT", `/viajes/${v.ficha.id}/elecciones`],
      ["POST", `/viajes/${v.ficha.id}/empezar`],
      ["GET", "/cuenta"],
      ["GET", "/chat"],
    ]) {
      const r = await pide(metodo, ruta, { sesion: secreto });
      assert.equal(r.estado, 401, `${metodo} ${ruta}`);
    }
    // Ni en la dirección: solo en el cuerpo, y solo por POST.
    assert.equal((await pide("GET", "/compartido")).estado, 405);
    assert.equal((await pide("POST", `/compartido/${secreto}`)).estado, 401);
    // Abrirlo con la sesión de otro no le da nada de lo suyo ni cambia lo que ve: la misma foto.
    const sin = await pide("POST", "/compartido", { cuerpo: { secret: secreto } });
    const conOtra = await pide("POST", "/compartido", { cuerpo: { secret: secreto }, sesion: eva.sesion });
    assert.equal(sin.texto, conOtra.texto);
    assert.ok(!sin.texto.includes("session"));
    assert.equal(sin.cabeceras.get("set-cookie"), null);
    // Sin la llave de la web, nada.
    const puerto = (puerta.servidor.address() as AddressInfo).port;
    const sinLlave = await fetch(`http://127.0.0.1:${puerto}/compartido`, {
      method: "POST",
      body: JSON.stringify({ secret: secreto }),
    });
    assert.equal(sinLlave.status, 401);
    // No se guarda en cachés compartidas ni lo indexa un buscador.
    assert.match(sin.cabeceras.get("cache-control") ?? "", /no-store/);
    assert.match(sin.cabeceras.get("cache-control") ?? "", /private/);
    assert.match(sin.cabeceras.get("x-robots-tag") ?? "", /noindex/);
    assert.equal(sin.cabeceras.get("referrer-policy"), "no-referrer");
    // Abrirlo no cambia nada del viaje.
    const antes = todaLaMesa(v.carpeta)
      .map((a) => a.ruta + a.texto)
      .sort();
    await pide("POST", "/compartido", { cuerpo: { secret: secreto } });
    assert.deepEqual(
      todaLaMesa(v.carpeta)
        .map((a) => a.ruta + a.texto)
        .sort(),
      antes,
    );
  });
});

test("un viaje a medias, o sin mapa todavía, se dice y no se enseña nada más", async () => {
  await conCasa(async ({ mesa, pide, cuenta }) => {
    const ana = await cuenta("ana@inventado.example");
    const v = abrirViaje({ dueno: ana.id, entendido: ENTENDIDO, mesa, cuando: new Date(AHORA) });
    const r = await pide("POST", `/viajes/${v.ficha.id}/compartir`, { sesion: ana.sesion });
    const secreto = (r.cuerpo.link as { secret: string }).secret;
    const abierto = await pide("POST", "/compartido", { cuerpo: { secret: secreto } });
    assert.equal(abierto.estado, 200);
    assert.deepEqual(Object.keys(abierto.cuerpo.shared as object).sort(), ["caduca", "formato", "listo"]);
    assert.equal((abierto.cuerpo.shared as { listo: boolean }).listo, false);
    assert.ok(!abierto.texto.includes(ENTENDIDO.destination.name));
  });
});

test("cada hoja de la foto pasa por su forma: un objeto donde iba un texto o un número no sale nunca", () => {
  // El viaje de una base, con todo lo que puede llevar puesto; y el de varias bases, como es.
  const una = structuredClone(viajeInventado()) as Viaje & Record<string, unknown>;
  const primera = una.paradas[0];
  primera.mejorHora = "morning";
  primera.reservar = true;
  Object.assign(una.alojamientos[0], { zona: "Centro", andando: 12, aPie: true, puntos: 8.1 });
  una.zonasDeLaRuta = [{ id: "z1", nombre: "Centro" }];
  una.caminos = {
    fuente: "inventada",
    visto: "2026-11-23T10:00:00.000Z",
    caminos: [{ de: primera.punto, a: una.paradas[1].punto, aPie: { metros: 800, minutos: 10 } }],
  };
  una.entradas = {
    sitios: [
      {
        parada: primera.id,
        precios: null,
        horarios: [
          {
            desde: "2027-01-01",
            hasta: "2027-12-31",
            franjas: [{ dias: ["mon", "tue"], abre: "09:00", cierra: "18:00" }],
            cierra: ["2027-02-13"],
            fuente: { url: "https://horarios.example/", visto: "2026-11-23" },
          },
        ],
        reservar: null,
        web: null,
        mirado: true,
      },
    ],
    falta: null,
  };
  una.cierre = {
    cuando: "2027-01-02T10:00:00.000Z",
    manera: "cheapest",
    moneda: "EUR",
    total: { antes: 400, hoy: 410 },
  } as unknown as Viaje["cierre"];
  const elecciones = {
    way: "cheapest",
    lodging: una.alojamientos[0].id,
    transport: una.transportes[0]?.id ?? null,
    pace: "calm",
    removed: [primera.id],
    added: [una.paradas[1].id],
    moved: { [primera.id]: 1 },
    tastes: [],
  } as unknown as Elecciones;

  /** Los caminos a cada hoja (un texto, un número, un sí o un null) de lo que se le da. */
  const hojas = (x: unknown, camino: (string | number)[] = []): (string | number)[][] =>
    typeof x === "object" && x !== null
      ? Object.entries(x).flatMap(([k, y]) => hojas(y, [...camino, Array.isArray(x) ? Number(k) : k]))
      : [camino];
  const poner = (raiz: unknown, camino: (string | number)[], valor: unknown): void => {
    let x = raiz as Record<string | number, unknown>;
    for (const k of camino.slice(0, -1)) x = x[k] as Record<string | number, unknown>;
    x[camino[camino.length - 1]] = valor;
  };
  const marcaDe = (n: number): { marca: string; toString: () => string } => {
    const marca = `MARCA-QUE-NO-SALE-${n}`;
    return { marca, toString: () => marca };
  };

  let n = 0;
  for (const original of [una, viajeDeBasesInventado()]) {
    for (const camino of hojas(original)) {
      const v = structuredClone(original);
      const marca = marcaDe(n++);
      poner(v, camino, marca);
      let c: Compartido;
      try {
        c = fotoCompartida(v, elecciones, "2027-02-01T00:00:00.000Z");
      } catch (e) {
        assert.fail(`${camino.join(".")}: la foto se rompe (${String(e)})`);
      }
      assert.ok(!JSON.stringify(c).includes(marca.marca), camino.join("."));
    }
    // Y en lo que eligió el dueño.
    for (const camino of hojas(elecciones)) {
      const e = structuredClone(elecciones);
      const marca = marcaDe(n++);
      poner(e, camino, marca);
      assert.ok(!JSON.stringify(fotoCompartida(original, e, "2027-02-01T00:00:00.000Z")).includes(marca.marca));
    }
  }
  assert.ok(n > 300, `solo se cambiaron ${n} hojas`);

  // Las fotos de un alojamiento, solo direcciones seguras; y lo que sí tiene su forma, sale tal cual.
  const conFotos = structuredClone(una);
  conFotos.alojamientos[0].fotos = ["http://fotos.invalid/a.jpg", "javascript:alert(1)", "https://fotos.invalid/b.jpg"];
  conFotos.alojamientos[0].fotosDeHabitacion = 3;
  const sale = fotoCompartida(conFotos, elecciones, "2027-02-01T00:00:00.000Z");
  assert.ok(sale.listo);
  const suyo = sale.viaje.alojamientos.find((a) => a.id === una.alojamientos[0].id)!;
  assert.deepEqual(suyo.fotos, ["https://fotos.invalid/b.jpg"]);
  assert.equal(suyo.fotosDeHabitacion, 1);
  assert.equal(suyo.zona, "Centro");
  assert.equal(sale.viaje.entradas?.sitios[0].horarios?.[0].franjas[0].abre, "09:00");
  assert.deepEqual(sale.cerrado, { manera: "cheapest", total: 410, moneda: "EUR", cuando: "2027-01-02" });
  assert.equal(sale.elegido.ritmo, "calm");
  assert.deepEqual(sinFrases(comprobarViaje(sale.viaje)), []);
});

test("comprobar un viaje no se rompe si de dónde sale una parada no es un texto: da su pega", () => {
  const v = structuredClone(viajeInventado());
  (v.paradas[0].origen as { fuente: unknown }).fuente = { marca: 1 };
  (v.paradas[1] as { porQue: unknown }).porQue = 7;
  const pegas = comprobarViaje(v);
  assert.ok(pegas.some((p) => p.donde === `paradas.${v.paradas[0].id}` && p.que === "no dice de dónde sale"));
  assert.ok(pegas.some((p) => p.donde === `paradas.${v.paradas[1].id}` && p.que === "no dice por qué ir"));
});

// ---------- 6. el freno

test("quien prueba enlaces se frena, por cliente y en toda la casa, sin frenar a los demás", async () => {
  await conCasa(
    async ({ mesa, pide, cuenta }) => {
      const ana = await cuenta("ana@inventado.example");
      const v = enElMapa(mesa, ana.id);
      const bueno = (
        (await pide("POST", `/viajes/${v.ficha.id}/compartir`, { sesion: ana.sesion })).cuerpo.link as {
          secret: string;
        }
      ).secret;
      const malo = "B".repeat(43);
      const prueba = "cliente-que-prueba-1";
      assert.equal((await pide("POST", "/compartido", { cuerpo: { secret: malo }, cliente: prueba })).estado, 404);
      assert.equal((await pide("POST", "/compartido", { cuerpo: { secret: malo }, cliente: prueba })).estado, 404);
      // Dos fallos: ya espera, también con un enlace bueno.
      const frenado = await pide("POST", "/compartido", { cuerpo: { secret: bueno }, cliente: prueba });
      assert.equal(frenado.estado, 429);
      assert.equal(frenado.cuerpo.error, "too_many_attempts");
      assert.ok((frenado.cuerpo.wait as number) > 0);
      assert.ok(!frenado.texto.includes("shared"));
      // Otro cliente abre el bueno.
      assert.equal(
        (await pide("POST", "/compartido", { cuerpo: { secret: bueno }, cliente: "otro-cliente-22" })).estado,
        200,
      );
      // Y hasta quien acierta tiene su tope por cliente.
      const muchos = "cliente-que-mira-3";
      for (let i = 0; i < 3; i++)
        assert.equal((await pide("POST", "/compartido", { cuerpo: { secret: bueno }, cliente: muchos })).estado, 200);
      assert.equal((await pide("POST", "/compartido", { cuerpo: { secret: bueno }, cliente: muchos })).estado, 429);
      // Toda la casa junta cuenta solo los fallos: con su tope lleno, quien falla espera, y quien abre, no.
      for (let i = 0; i < 4; i++)
        assert.equal(
          (await pide("POST", "/compartido", { cuerpo: { secret: malo }, cliente: `otro-que-prueba-${i}` })).estado,
          404,
        );
      const llena = await pide("POST", "/compartido", { cuerpo: { secret: malo }, cliente: "uno-nuevo-del-todo" });
      assert.equal(llena.estado, 503);
      assert.equal(llena.cuerpo.error, "busy");
      assert.ok((llena.cuerpo.wait as number) > 0);
      assert.equal(
        (await pide("POST", "/compartido", { cuerpo: { secret: bueno }, cliente: "uno-nuevo-del-todo" })).estado,
        200,
      );
    },
    { compartidos: { porCliente: 3, fallosPorCliente: 2, enLaCasa: 6 } },
  );
});

test("los aciertos no llenan el tope de la casa, y uno bueno abre aunque esté lleno de fallos", async () => {
  await conCasa(
    async ({ mesa, pide, cuenta }) => {
      const enlace = async (correo: string): Promise<string> => {
        const c = await cuenta(correo);
        const v = enElMapa(mesa, c.id);
        const r = await pide("POST", `/viajes/${v.ficha.id}/compartir`, { sesion: c.sesion });
        return (r.cuerpo.link as { secret: string }).secret;
      };
      const deAna = await enlace("ana@inventado.example");
      const deBea = await enlace("bea@inventado.example");
      // Muchas familias abren el suyo muchas veces: más aciertos que el tope de la casa.
      for (let familia = 0; familia < 4; familia++)
        for (let i = 0; i < 5; i++)
          assert.equal(
            (await pide("POST", "/compartido", { cuerpo: { secret: deAna }, cliente: `familia-de-ana-${familia}` }))
              .estado,
            200,
          );
      // Otra familia, con el suyo, abre.
      assert.equal(
        (await pide("POST", "/compartido", { cuerpo: { secret: deBea }, cliente: "familia-de-bea" })).estado,
        200,
      );
      // Con el tope lleno de fallos, desde muchos sitios, un fallo más espera; uno bueno, no.
      for (let i = 0; i < 6; i++)
        await pide("POST", "/compartido", { cuerpo: { secret: "C".repeat(43) }, cliente: `quien-prueba-${i}` });
      const otroFallo = await pide("POST", "/compartido", { cuerpo: { secret: "D".repeat(43) }, cliente: "nuevo-1" });
      assert.equal(otroFallo.estado, 503);
      assert.equal(otroFallo.cuerpo.error, "busy");
      const abre = await pide("POST", "/compartido", { cuerpo: { secret: deBea }, cliente: "familia-de-bea" });
      assert.equal(abre.estado, 200);
      assert.equal((abre.cuerpo.shared as { listo: boolean }).listo, true);
    },
    { compartidos: { porCliente: 100, fallosPorCliente: 3, enLaCasa: 6 } },
  );
});

test("sin cliente, quien abre enlaces cuenta como uno solo de la casa, con el mismo freno que cualquiera", async () => {
  await conCasa(
    async ({ mesa, pide, cuenta }) => {
      const ana = await cuenta("ana@inventado.example");
      const v = enElMapa(mesa, ana.id);
      const bueno = (
        (await pide("POST", `/viajes/${v.ficha.id}/compartir`, { sesion: ana.sesion })).cuerpo.link as {
          secret: string;
        }
      ).secret;
      const malo = "E".repeat(43);
      assert.equal((await pide("POST", "/compartido", { cuerpo: { secret: malo } })).estado, 404);
      assert.equal((await pide("POST", "/compartido", { cuerpo: { secret: malo } })).estado, 404);
      // Sin cliente, a los dos fallos ya espera, como cualquier otro.
      const frenado = await pide("POST", "/compartido", { cuerpo: { secret: bueno } });
      assert.equal(frenado.estado, 429);
      assert.equal(frenado.cuerpo.error, "too_many_attempts");
      // Una cabecera que no tiene la forma de un cliente es lo mismo que ninguna.
      assert.equal((await pide("POST", "/compartido", { cuerpo: { secret: bueno }, cliente: "x" })).estado, 429);
      // Y no frena a quien sí dice quién es.
      assert.equal(
        (await pide("POST", "/compartido", { cuerpo: { secret: bueno }, cliente: "un-cliente-con-nombre" })).estado,
        200,
      );
    },
    { compartidos: { porCliente: 5, fallosPorCliente: 2, enLaCasa: 100 } },
  );
});

test("de partida, una familia tras la misma wifi abre su enlace muchas veces, y sus fallos, pocos", async () => {
  await conCasa(async ({ mesa, pide, cuenta }) => {
    const ana = await cuenta("ana@inventado.example");
    const v = enElMapa(mesa, ana.id);
    const bueno = (
      (await pide("POST", `/viajes/${v.ficha.id}/compartir`, { sesion: ana.sesion })).cuerpo.link as {
        secret: string;
      }
    ).secret;
    const wifi = "la-wifi-de-la-familia";
    // Seis que viajan juntos, cada uno abriendo y recargando unas cuarenta veces en un cuarto de hora.
    for (let i = 0; i < 240; i++)
      assert.equal(
        (await pide("POST", "/compartido", { cuerpo: { secret: bueno }, cliente: wifi })).estado,
        200,
        `${i}`,
      );
    // Los fallos siguen con su tope corto, el de partida.
    const otra = "quien-prueba-desde-otra";
    for (let i = 0; i < FRENOS_DE_LA_PUERTA.compartidos.fallosPorCliente; i++)
      assert.equal(
        (await pide("POST", "/compartido", { cuerpo: { secret: "F".repeat(43) }, cliente: otra })).estado,
        404,
      );
    assert.equal((await pide("POST", "/compartido", { cuerpo: { secret: bueno }, cliente: otra })).estado, 429);
    assert.equal(FRENOS_DE_LA_PUERTA.compartidos.fallosPorCliente, 10);
  });
});

// ---------- 7. el conductor

test("el conductor no crea enlaces (solo la web, que lo enseña); quitarlo espera tu botón; verlo, no", async () => {
  await conCasa(async ({ mesa, pide, cuenta, puerta }) => {
    const ana = await cuenta("ana@inventado.example");
    const v = enElMapa(mesa, ana.id);
    const quien = { cuenta: sesionDe(ana.sesion, mesa, new Date(AHORA))! };
    const crear = await puerta.acciones.hacer("share_trip", quien, { viaje: v.ficha.id });
    assert.equal(crear.hecho, false);
    assert.equal((crear as { por: string }).por, "web_only");
    assert.deepEqual((await pide("GET", `/viajes/${v.ficha.id}/compartir`, { sesion: ana.sesion })).cuerpo, {
      link: null,
    });
    await pide("POST", `/viajes/${v.ficha.id}/compartir`, { sesion: ana.sesion });
    const ver = await puerta.acciones.hacer("share_state", quien, { viaje: v.ficha.id });
    assert.equal(ver.hecho, true);
    assert.ok(!JSON.stringify(ver).includes("secret"));
    const quitar = await puerta.acciones.hacer("unshare_trip", quien, { viaje: v.ficha.id });
    assert.equal(quitar.hecho, false);
    assert.equal((quitar as { por: string }).por, "your_button");
    // Sigue ahí hasta que pulses.
    assert.notEqual((await pide("GET", `/viajes/${v.ficha.id}/compartir`, { sesion: ana.sesion })).cuerpo.link, null);
    // En la lista: cambiar algo hacia fuera es `cambia`, y ninguna de las tres gasta.
    for (const clave of ["share_state", "share_trip", "unshare_trip"]) {
      const a = ACCIONES.find((x) => x.clave === clave)!;
      assert.equal(a.gasta, "never", clave);
      assert.equal(a.cambia, clave !== "share_state", clave);
    }
  });
});

// ---------- 8. con varias bases

test("un viaje de varias bases se comparte entero, y la web reparte sus días igual que con el viaje del dueño", () => {
  for (const original of [viajeDeBasesInventado(), viajeInventado()]) {
    const c = fotoCompartida(original, null, "2027-02-01T00:00:00.000Z");
    assert.ok(c.listo);
    assert.deepEqual(sinFrases(comprobarViaje(c.viaje)), [], original.destino.nombre);
    assert.deepEqual(
      c.viaje.porBases?.bases.map((b) => b.id),
      original.porBases?.bases.map((b) => b.id),
    );
    assert.deepEqual(
      c.viaje.maneras.map((m) => m.porBases?.partes),
      original.maneras.map((m) => m.porBases?.partes),
    );
    for (const ritmo of ["calm", "normal", "full"] as const) {
      const cama = () => null;
      assert.deepEqual(
        repartirPorBases(c.viaje, ritmo, cama),
        repartirPorBases(original, ritmo, cama),
        `${original.destino.nombre}, ${ritmo}`,
      );
    }
  }
});

test("con varias bases, el compartido reparte como el dueño aunque el reparto sin lo de la casa sea otro", () => {
  // Ocho sitios más en la sierra, y uno de la sierra que queda más cerca del lago: con lo que sabe la casa (de qué
  // base es cada uno y lo que tarda cada traslado) los días cambian; sin ello, cada traslado vale medio día y cada
  // sitio va a la base más cercana.
  const v = viajeDeBasesInventado();
  const sierra = v.paradas.find((p) => p.id === "Q201")!;
  for (let i = 1; i <= 8; i++)
    v.paradas.push({
      ...sierra,
      id: `Q2x${i}`,
      nombre: `Mirador inventado ${i}`,
      minutos: 45,
      imprescindible: false,
      punto: { lat: sierra.punto.lat + i * 0.002, lon: sierra.punto.lon + i * 0.002 },
    });
  v.paradas.push({ ...sierra, id: "Q2y1", nombre: "Cueva inventada", minutos: 60, punto: { lat: 11.5, lon: 21.85 } });
  const pb = v.porBases!;
  pb.deLaCasa = {
    ...pb.deLaCasa!,
    paradas: {
      ...pb.deLaCasa!.paradas,
      ...Object.fromEntries(v.paradas.map((p) => [p.id, pb.deLaCasa!.paradas[p.id] ?? "b2"])),
    },
  };
  const casa = repartirElViaje(v, "normal");
  v.dias = casa.dias;
  v.fuera = casa.fuera;
  v.porQueFuera = casa.porQue;
  const sinLoDeLaCasa: Viaje = { ...v, porBases: { ...pb, deLaCasa: undefined } };
  const cama = () => null;
  const distintos = (["calm", "normal", "full"] as const).filter(
    (r) => JSON.stringify(repartirPorBases(v, r, cama)) !== JSON.stringify(repartirPorBases(sinLoDeLaCasa, r, cama)),
  );
  assert.ok(distintos.length > 0, "el caso no distingue el reparto con y sin lo de la casa");
  const c = fotoCompartida(v, null, "2027-02-01T00:00:00.000Z");
  assert.ok(c.listo);
  assert.deepEqual(c.viaje.porBases?.deLaCasa, pb.deLaCasa);
  for (const ritmo of ["calm", "normal", "full"] as const)
    assert.deepEqual(repartirPorBases(c.viaje, ritmo, cama), repartirPorBases(v, ritmo, cama), ritmo);
});

test("lo de la casa sale hoja a hoja: lo que no es una clave o un número no pasa", () => {
  const v = viajeDeBasesInventado();
  v.porBases!.deLaCasa = {
    paradas: { Q101: "b1", Q102: { malo: true } as unknown as string },
    alojamientos: { "a-b1-1": "b1", "a-b1-2": 7 as unknown as string },
    minutos: { "b1>b2": 75, "b2>b3": null, otro: "mucho" as unknown as number },
    secreto: "no sale",
  } as never;
  const c = fotoCompartida(v, null, "2027-02-01T00:00:00.000Z");
  assert.ok(c.listo);
  assert.deepEqual(c.viaje.porBases?.deLaCasa, {
    paradas: { Q101: "b1" },
    alojamientos: { "a-b1-1": "b1" },
    minutos: { "b1>b2": 75, "b2>b3": null },
  });
});

test("con varias bases, el compartido enseña el alojamiento y el billete que eligió el dueño, con su total", () => {
  const v = viajeDeBasesInventado();
  const elecciones: Elecciones = {
    way: "cheapest",
    lodging: "a-b2-2",
    transport: null,
    pace: null,
    removed: [],
    added: [],
    moved: {},
    tastes: null,
  };
  const c = fotoCompartida(v, elecciones, "2027-02-01T00:00:00.000Z");
  assert.ok(c.listo);
  const delDueno = conLoTuyo(v, "cheapest", "a-b2-2", null, false).maneras.find((m) => m.id === "cheapest")!;
  const original = v.maneras.find((m) => m.id === "cheapest")!;
  assert.notEqual(delDueno.total, original.total);
  const vista = vistaDelCompartido(c);
  assert.equal(vista.elegida?.id, "cheapest");
  assert.deepEqual(vista.elegida?.porBases, delDueno.porBases);
  assert.equal(vista.elegida?.total, delDueno.total);
  // Cerrado, se enseña como se cerró.
  assert.equal(
    vistaDelCompartido({ ...c, cerrado: { manera: "cheapest", total: 1, moneda: "EUR", cuando: "2027-01-01" } }).elegida
      ?.total,
    original.total,
  );
});

test("cada traslado sale con su enlace a Google Maps en coche y en transporte, armado con los puntos", () => {
  const v = viajeDeBasesInventado();
  const [t1, t2] = v.porBases!.traslados;
  // Un enlace de fuera donde iba el de Google Maps, y uno en el ferri y en el avión: ninguno sale tal cual.
  t1.modos.find((m) => m.modo === "car")!.origen!.enlace = "https://otra.example/?token=secreto";
  t2.modos = [
    ...t2.modos,
    {
      modo: "flight",
      minutos: 200,
      coste: null,
      origen: { fuente: "vuelos", visto: "2027-01-01", enlace: "https://vuelos.example/reserva" },
    },
  ];
  t2.modos.find((m) => m.modo === "ferry")!.origen = {
    fuente: "pagina",
    visto: "2027-01-01",
    enlace: "https://ferri.example/",
  };
  const c = fotoCompartida(v, null, "2027-02-01T00:00:00.000Z");
  assert.ok(c.listo);
  const [c1, c2] = c.viaje.porBases!.traslados;
  const punto = (id: string) => v.porBases!.bases.find((b) => b.id === id)!.punto;
  const enlace = (t: typeof c1, modo: string) => t.modos.find((m) => m.modo === modo)?.origen?.enlace ?? null;
  assert.equal(enlace(c1, "car"), trasladoEnGoogleMaps(punto("b1"), punto("b2"), "car"));
  assert.equal(enlace(c1, "transit"), trasladoEnGoogleMaps(punto("b1"), punto("b2"), "transit"));
  assert.equal(enlace(c2, "car"), trasladoEnGoogleMaps(punto("b2"), punto("b3"), "car"));
  assert.equal(enlace(c2, "ferry"), null);
  assert.equal(enlace(c2, "flight"), null);
  const todo = JSON.stringify(c);
  for (const fuera of ["otra.example", "secreto", "vuelos.example", "ferri.example"])
    assert.ok(!todo.includes(fuera), fuera);
});

test("con varias bases, quien abre el enlace tiene las cuentas de cada manera, cómo se va y lo que no suma", () => {
  const v = viajeDeBasesInventado();
  const c = fotoCompartida(v, null, "2027-02-01T00:00:00.000Z");
  assert.ok(c.listo);
  const compartido: Viaje = c.viaje;
  for (const m of v.maneras) {
    const suya = compartido.maneras.find((x) => x.id === m.id)!;
    // El parte a parte y lo que no se sabe, igual que en el viaje del dueño.
    assert.deepEqual(cuentasPorBase(compartido, suya).noSeSabe, cuentasPorBase(v, m).noSeSabe, m.id);
    assert.equal(cuentasPorBase(compartido, suya).total, cuentasPorBase(v, m).total, m.id);
    // Cómo va de cada base a la siguiente: el mismo modo, con lo que tarda y cuesta, y su enlace si es por carretera.
    const delDueno = trasladosDeLaManera(v, m);
    const compartidos = trasladosDeLaManera(compartido, suya);
    assert.deepEqual(
      compartidos.map((x) => [x.modo?.modo ?? null, x.modo?.minutos ?? null, x.modo?.coste ?? null]),
      delDueno.map((x) => [x.modo?.modo ?? null, x.modo?.minutos ?? null, x.modo?.coste ?? null]),
    );
    for (const x of compartidos)
      if (x.modo?.modo === "car" || x.modo?.modo === "transit")
        assert.match(x.modo.origen!.enlace!, /google\.com\/maps/);
    // El billete de volver va en la foto, como el de llegar.
    const vuelta = maneraPorBasesDe(compartido, suya).vuelta;
    assert.ok(vuelta !== null && compartido.transportes.some((x) => x.id === vuelta));
  }
});
