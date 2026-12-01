// Los arreglos de la web de los motores sueltos tras la revisión del bloque 17 (1-dic), sin gastar: que cada clave
// de fallo que manda la casa de los motores tenga su frase en la web; que el tope de consultas se diga como es; que lo
// que costaría no prometa un máximo ni lo típico; que el viaje entero desde unas actividades vaya en el idioma de la
// consulta; y que dónde dormir diga que los gustos no pasan al viaje.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { MOTORES } from "../../agent/data/acciones.ts";
import { respuestasDe } from "../../agent/scripts/empezar.ts";
import { pedidoDeLasActividades, respuestasDeLaConsulta } from "../../web/src/lib/actividades.ts";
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

test("lo que costaría no promete un máximo, ni lo dice como lo típico", () => {
  for (const idioma of IDIOMAS) {
    const f = TEXTOS[idioma].motores.costaria("$1.20");
    assert.ok(f.includes("$1.20"));
    assert.doesNotMatch(f, /usually|suele|at most|como mucho|máximo|maximum|no more than|no pasa/i, idioma);
  }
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
