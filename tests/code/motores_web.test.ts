// Los arreglos de la web de los motores sueltos tras la revisión del bloque 17 (1-dic), sin gastar: que cada clave
// de fallo que manda la casa de los motores tenga su frase en la web; que el tope de consultas se diga como es; que lo
// que costaría no prometa un máximo ni lo típico; que el viaje entero desde unas actividades vaya en el idioma de la
// consulta; y que dónde dormir diga que los gustos no pasan al viaje.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { MOTORES } from "../../agent/data/acciones.ts";
import { CLAVES_DE_PARADA, loQueCostaria } from "../../agent/launcher/motor.ts";
import { SIN_MIRAR_POR } from "../../agent/output/alojamiento_suelto.ts";
import { respuestasDe } from "../../agent/scripts/empezar.ts";
import { pedidoDeLasActividades, respuestasDeLaConsulta } from "../../web/src/lib/actividades.ts";
import { consultaQueVale, loQueCostariaUnaConsulta, PARADAS_EN_LA_WEB } from "../../web/src/lib/motores.ts";
import { IDIOMAS, TEXTOS } from "../../web/src/lib/textos.ts";

const RAIZ = join(import.meta.dirname, "..", "..");
const fuente = (archivo: string): string => readFileSync(join(RAIZ, archivo), "utf8");

/** Lo de una fuente entre dos trozos de texto suyos: la parte de la puerta que es de los motores. */
function entre(texto: string, desde: string, hasta: string): string {
  const a = texto.indexOf(desde);
  const b = texto.indexOf(hasta, a + 1);
  assert.ok(a >= 0 && b > a, `no encuentro «${desde}» seguido de «${hasta}»`);
  return texto.slice(a, b);
}

/**
 * Las claves de fallo que manda la casa de los motores, leídas de su código: lo que lanza cada motor y lo común
 * (`FalloDelMotor` y los suyos), y lo que dice la puerta en sus rutas (`new Fallo(...)`, y `NO_HAY`, que es
 * `not_found`).
 */
function clavesDeLaCasa(): Set<string> {
  const claves = new Set<string>();
  const motores = [
    "agent/launcher/motor.ts",
    "agent/launcher/requisitos.ts",
    "agent/launcher/alojamiento_suelto.ts",
    "agent/launcher/actividades.ts",
  ];
  for (const archivo of motores)
    for (const m of fuente(archivo).matchAll(/new Fallo(?:Del?[A-Za-z]*)\("([a-z_]+)"\)/g)) claves.add(m[1]);
  const puerta = entre(
    fuente("agent/launcher/puerta_a_la_web.ts"),
    "El motor suelto de una acción",
    "Lo que se ha estimado que cuesta un asiento",
  );
  for (const m of puerta.matchAll(/new Fallo\(\d{3}, "([a-z_]+)"/g)) claves.add(m[1]);
  if (/NO_HAY\(\)/.test(puerta)) claves.add("not_found");
  return claves;
}

test("cada clave de fallo que manda la casa de los motores tiene su frase en la web, en cada idioma", () => {
  const claves = clavesDeLaCasa();
  // Las que vio el adversario de la mecánica, para que la lectura del código no se quede corta sin avisar.
  for (const k of ["bad_language", "bad_request", "bad_ceiling", "bad_trip", "not_built", "not_found"])
    assert.ok(claves.has(k), `la casa ya no manda «${k}»: mira cómo se leen sus claves`);
  for (const idioma of IDIOMAS) {
    const x = TEXTOS[idioma].motores;
    const generica = x.fallo("una clave que no existe");
    for (const k of claves) assert.notEqual(x.fallo(k), generica, `falta la frase de «${k}» en ${idioma}`);
  }
});

test("el tope de consultas se dice como es: tantas de cada motor en unas horas corridas, sin «mañana»", () => {
  const t = MOTORES[0].tope;
  // La frase lleva un solo tope: si un motor tuviera otro, la frase mentiría.
  for (const m of MOTORES) assert.deepEqual([m.tope.deUnaCuenta, m.tope.horas], [t.deUnaCuenta, t.horas], m.clave);
  for (const idioma of IDIOMAS) {
    const f = TEXTOS[idioma].motores.fallo("too_many_checks");
    assert.doesNotMatch(f, /tomorrow|mañana|today|hoy/i, idioma);
    assert.match(f, new RegExp(`\\b${t.deUnaCuenta}\\b`), idioma);
    assert.match(f, new RegExp(`\\b${t.horas}\\b`), idioma);
    assert.match(f, idioma === "en" ? /each kind/ : /cada clase/, idioma);
  }
});

test("lo que costaría: lo que suele costar y lo más que puede costar, sumados como en la casa", () => {
  const coste = [
    { seat: "sights-picker", usd: 0.4, from: 3, calls: 1, calls_at_most: 6 },
    { seat: "tickets", usd: 0.25, from: 2, calls: 4, calls_at_most: 24 },
  ];
  const porAsiento = (a: string) => {
    const c = coste.find((x) => x.seat === a)!;
    return { usd: c.usd, from: c.from };
  };
  const de = (campo: "calls" | "calls_at_most") => Object.fromEntries(coste.map((c) => [c.seat, c[campo]]));
  assert.equal(loQueCostariaUnaConsulta(coste), loQueCostaria(de("calls"), porAsiento).usd);
  assert.equal(loQueCostariaUnaConsulta(coste, "calls_at_most"), loQueCostaria(de("calls_at_most"), porAsiento).usd);
  // Sin saber lo que costó un asiento que llama, no se sabe; y una casa de antes, sin `calls_at_most`, no da el más.
  assert.equal(loQueCostariaUnaConsulta([{ ...coste[0], usd: null }]), null);
  assert.equal(loQueCostariaUnaConsulta([{ seat: "papers", usd: 0.3, from: 1, calls: 2 }], "calls_at_most"), 0);
  for (const idioma of IDIOMAS) {
    const x = TEXTOS[idioma].motores;
    assert.match(x.costaria("$1.20"), idioma === "en" ? /usually costs about \$1\.20/ : /Suele costar unos \$1\.20/);
    assert.match(x.comoMucho("$3.40"), idioma === "en" ? /At most about \$3\.40/ : /Como mucho unos \$3\.40/);
  }
  assert.ok(fuente("web/src/piezas/MotorSuelto.tsx").includes('loQueCostariaUnaConsulta(coste, "calls_at_most")'));
});

test("el viaje entero desde unas actividades va en el idioma de la consulta, no en el de la web de ahora", () => {
  const caja = { west: 0.99, south: 0.99, east: 1.01, north: 1.01 };
  const r = {
    ...respuestasDe(
      { nombre: "Villa Inventada", pais: "ZZ", clase: "city", centro: { lat: 1, lon: 1 }, caja },
      { entrada: "2027-03-01", salida: "2027-03-04" },
      { idioma: "es", moneda: "EUR" },
    ),
    adultos: 2,
  };
  const dado = pedidoDeLasActividades(r, "2027-01-01");
  assert.ok("pedido" in dado);
  const c = { asked: dado.pedido as unknown as Record<string, unknown>, place: dado.pedido.place };
  // La web está ahora en inglés; la consulta se pidió en español: el viaje, en español, para que pasen sus entradas.
  assert.equal(respuestasDeLaConsulta(c, "en")?.idioma, "es");
  // Una consulta sin idioma que valga se queda con el de la web.
  assert.equal(respuestasDeLaConsulta({ ...c, asked: { ...c.asked, language: "xx-1" } }, "en")?.idioma, "en");
});

test("dónde dormir: lo pedido enseña el pasaporte y la moneda, y el viaje entero dice que los gustos no pasan", () => {
  for (const idioma of IDIOMAS) {
    const x = TEXTOS[idioma].motores;
    assert.ok(x.alojamiento.pedido.passport.length > 0 && x.alojamiento.pedido.currency.length > 0);
    assert.match(x.hacerEnteroTexto.lodging, idioma === "en" ? /marked as mattering/ : /marcaste como importante/);
  }
  const pieza = fuente("web/src/piezas/DondeDormir.tsx");
  for (const campo of ["x.pedido.passport", "x.pedido.currency", "x.pedido.tastes"]) assert.ok(pieza.includes(campo));
});

test("en tu panel, que no hay viajes se dice con los viajes, antes de tus consultas", () => {
  const panel = fuente("web/src/app/(panel)/trips/page.tsx");
  const vacio = panel.indexOf("t.panel.vacio");
  const consultas = panel.indexOf('className="consultas"');
  assert.ok(vacio > 0 && consultas > 0 && vacio < consultas);
});

test("la espera de una consulta enseña las cartas de la casa, miradas como en un viaje, solo trabajando", async () => {
  const { consultaQueVale } = await import("../../web/src/lib/motores.ts");
  const carta = {
    id: "Q1",
    nombre: "Torre Inventada",
    foto: { url: "https://upload.example/torre.jpg", autor: "Ana", licencia: "CC BY-SA 4.0", pagina: null },
    texto: "La Torre Inventada es una torre de piedra que se levantó junto al río.",
    articulo: "https://es.wikipedia.org/wiki/Torre",
  };
  const mala = { id: "Q2", nombre: "Sin nada", foto: { url: "http://inseguro.example/x.jpg" }, texto: null };
  const base = { engine: "activities", n: 1, when: "2027-01-10T09:00:00Z", asked: {}, place: null };
  const trabajando = consultaQueVale({ ...base, state: "working", cards: [carta, mala] });
  assert.deepEqual(
    trabajando?.cards.map((c) => c.id),
    ["Q1"],
  );
  assert.deepEqual(consultaQueVale({ ...base, state: "ready", cards: [carta] })?.cards, []);
  assert.deepEqual(consultaQueVale({ ...base, state: "working" })?.cards, []);
  assert.ok(fuente("web/src/piezas/MotorSuelto.tsx").includes("cartas={c.cards}"));
});

test("una consulta parada por la casa dice qué pasó, por cada clave de la casa y en cada idioma", () => {
  assert.deepEqual([...PARADAS_EN_LA_WEB], [...CLAVES_DE_PARADA]);
  for (const idioma of IDIOMAS) {
    const x = TEXTOS[idioma].motores;
    const frases = CLAVES_DE_PARADA.map((k) => x.paradaPor[k] ?? "");
    for (const [i, f] of frases.entries()) assert.ok(f.length > 0, `falta «${CLAVES_DE_PARADA[i]}» en ${idioma}`);
    assert.equal(new Set(frases).size, frases.length, "una frase por clave");
    assert.match(x.paradaPor.currency_not_offered, idioma === "en" ? /another currency/ : /otra moneda/);
    for (const f of frases) assert.doesNotMatch(f, /\bthe house\b|\bla casa\b|[\u2014\u00b7\u2026]/i, f);
  }
  const base = { engine: "lodging", n: 1, when: "2027-01-10T09:00:00Z", asked: {}, place: null };
  const parada = (stop_reason: unknown) => consultaQueVale({ ...base, state: "stopped", why: "house", stop_reason });
  assert.equal(parada("currency_not_offered")?.stop_reason, "currency_not_offered");
  // Una clave que no es de la lista no se enseña: sale la frase de siempre.
  assert.equal(parada("<b>hola</b>")?.stop_reason, null);
  assert.equal(parada(undefined)?.stop_reason, null);
  assert.ok(fuente("web/src/piezas/MotorSuelto.tsx").includes("x.paradaPor[c.stop_reason]"));
});

test("mientras trabaja, la espera dice el paso de ahora y sus llamadas, solo con claves de la casa", () => {
  const base = { engine: "lodging", n: 1, when: "2027-01-10T09:00:00Z", asked: {}, place: null };
  const paso = { seat: "lodging-viewer", calls_done: 2, calls_at_most: 7 };
  assert.deepEqual(consultaQueVale({ ...base, state: "working", step: paso })?.step, paso);
  assert.equal(consultaQueVale({ ...base, state: "ready", step: paso })?.step, null);
  assert.equal(consultaQueVale({ ...base, state: "working", step: { ...paso, calls_done: -1 } })?.step, null);
  assert.equal(
    consultaQueVale({ ...base, state: "working", step: { ...paso, seat: "Hola, soy un texto" } })?.step?.seat,
    null,
  );
  for (const idioma of IDIOMAS) {
    const x = TEXTOS[idioma].motores;
    for (const m of MOTORES) for (const a of m.asientos) assert.ok(x.ahora[a], `falta el paso de «${a}» en ${idioma}`);
    assert.ok(x.ahora.fuera);
    assert.match(x.paso(x.ahora.papers, 2, 7), /2.*7/);
  }
});

test("dónde dormir dice cuántos con precio no se miraron de cerca y por qué, por cada clave de la casa", () => {
  for (const idioma of IDIOMAS) {
    const x = TEXTOS[idioma].motores.alojamiento;
    const frases = SIN_MIRAR_POR.map((k) => x.sinMirarPor(k, 3, 5));
    assert.equal(new Set(frases).size, frases.length);
    for (const f of frases) assert.notEqual(f, "3", `${idioma}: falta una frase`);
    assert.match(x.sinMirarTotal(4), /4/);
    assert.match(TEXTOS[idioma].motores.fallo("too_wide"), idioma === "en" ? /too big/ : /demasiado grande/);
  }
  assert.ok(fuente("web/src/piezas/DondeDormir.tsx").includes("d.priced_not_looked"));
});
