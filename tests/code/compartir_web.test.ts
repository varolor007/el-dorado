// Compartir un viaje (11.5), por el lado de la web: lo que la pasarela deja pasar y cómo (abrir un enlace va sin la
// sesión de quien mira, aunque la tenga, y con quién pide para el freno), el enlace con su secreto detrás de «#», lo
// que la página dice de cada respuesta de la casa, y sus textos en los dos idiomas.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
  aLaCasa,
  admitida,
  CABECERA_DE_LA_SESION,
  CABECERA_DEL_CLIENTE,
  type DeLaWeb,
} from "../../web/src/lib/casa.ts";
import { alAbrirDe, alLlegar, enlaceDe, PAGINA_DEL_COMPARTIDO, secretoDe } from "../../web/src/lib/compartir.ts";
import { TEXTOS } from "../../web/src/lib/textos.ts";

const RAIZ = join(import.meta.dirname, "..", "..");
const CASA = { ELDORADO_CASA_URL: "http://127.0.0.1:4320/", ELDORADO_LLAVE: "una-llave-larga-e-inventada-para-la-web" };
const SESION = "s".repeat(43);
/** La raya larga, el punto medio y el carácter de puntos suspensivos, por su número: aquí no se escriben. */
const PROHIBIDOS = String.fromCharCode(0x2014, 0xb7, 0x2026);
const SECRETO = "Ab3_-".repeat(8) + "xyz";

const deLaWeb = (metodo: string, ruta: string, cookie: string | null, cuerpo: string | null = null): DeLaWeb => ({
  metodo,
  partes: ruta.split("/"),
  consulta: "",
  cabeceras: {
    origen: "https://eldorado.example",
    sitio: "eldorado.example",
    tipo: "application/json",
    cookie,
    direccion: "203.0.113.7",
  },
  cuerpo,
});

function casaDeMentira(estado: number, cuerpo: unknown) {
  const llegadas: { url: string; metodo: string; cabeceras: Record<string, string>; cuerpo: unknown }[] = [];
  const pedir = (async (url: string, o: RequestInit) => {
    llegadas.push({ url, metodo: o.method ?? "GET", cabeceras: o.headers as Record<string, string>, cuerpo: o.body });
    return new Response(JSON.stringify(cuerpo), { status: estado });
  }) as unknown as typeof fetch;
  return { pedir, llegadas };
}

test("la pasarela deja ver, crear y quitar tu enlace, y abrir uno solo por POST", () => {
  for (const metodo of ["GET", "POST", "DELETE"])
    assert.equal(admitida(metodo, ["viajes", "un-viaje", "compartir"]), "ok");
  assert.equal(admitida("PUT", ["viajes", "un-viaje", "compartir"]), "method");
  assert.equal(admitida("POST", ["compartido"]), "ok");
  assert.equal(admitida("GET", ["compartido"]), "method");
  // El secreto nunca va en la dirección.
  assert.equal(admitida("POST", ["compartido", SECRETO]), "not_found");
  assert.equal(admitida("GET", ["viajes", "un-viaje", "compartir", SECRETO]), "not_found");
});

test("abrir un enlace va sin la sesión de quien mira, con quién pide y con el secreto en el cuerpo", async () => {
  const casa = casaDeMentira(200, { shared: { formato: "compartido/1", listo: false, caduca: "2027-02-01" } });
  const cuerpo = JSON.stringify({ secret: SECRETO });
  const r = await aLaCasa(deLaWeb("POST", "compartido", `eldorado_session=${SESION}`, cuerpo), CASA, casa.pedir);
  assert.equal(r.estado, 200);
  assert.equal(r.cookie, null);
  const llegada = casa.llegadas[0];
  assert.equal(llegada.url, "http://127.0.0.1:4320/compartido");
  assert.equal(llegada.cabeceras[CABECERA_DE_LA_SESION], undefined, "sin sesión, aunque quien mira la tenga");
  assert.match(llegada.cabeceras[CABECERA_DEL_CLIENTE] ?? "", /^[A-Za-z0-9_-]{32}$/);
  assert.ok(!llegada.url.includes(SECRETO));
  assert.equal(llegada.cuerpo, cuerpo);
  // Tu enlace, en cambio, es tuyo: va con tu sesión.
  const tuya = casaDeMentira(200, { link: null });
  await aLaCasa(deLaWeb("GET", "viajes/un-viaje/compartir", `eldorado_session=${SESION}`), CASA, tuya.pedir);
  assert.equal(tuya.llegadas[0].cabeceras[CABECERA_DE_LA_SESION], SESION);
  // Y abrir uno tiene que venir de esta misma web.
  const fuera = await aLaCasa(
    {
      ...deLaWeb("POST", "compartido", null, cuerpo),
      cabeceras: { ...deLaWeb("POST", "x", null).cabeceras, origen: "https://otra.example" },
    },
    CASA,
    casa.pedir,
  );
  assert.equal(fuera.estado, 403);
});

test("la pasarela contesta sin caché compartida, sin buscadores y sin decir de dónde viene", () => {
  const ruta = readFileSync(join(RAIZ, "web", "src", "app", "api", "house", "[...path]", "route.ts"), "utf8");
  assert.match(ruta, /"cache-control": "no-store, private"/);
  assert.match(ruta, /"x-robots-tag": "noindex, nofollow"/);
  assert.match(ruta, /"referrer-policy": "no-referrer"/);
  const capa = readFileSync(join(RAIZ, "web", "src", "app", "shared", "layout.tsx"), "utf8");
  assert.match(capa, /robots: \{ index: false, follow: false/);
  assert.match(capa, /referrer: "no-referrer"/);
});

test("la página compartida manda por cabecera que no se indexe ni diga de dónde viene; las demás, no", async () => {
  type Cabeceras = { source: string; headers: { key: string; value: string }[] }[];
  const config = (await import(join(RAIZ, "web", "next.config.mjs"))).default as { headers: () => Promise<Cabeceras> };
  const reglas = await config.headers();
  // Como Next: cada regla que casa con la ruta pone las suyas, y la última que pone una cabecera es la que vale.
  const casa = (source: string, ruta: string): boolean =>
    source === "/:path*" || source === ruta || (source.endsWith("/:path*") && ruta.startsWith(source.slice(0, -7)));
  const de = (ruta: string): Record<string, string> => {
    const r: Record<string, string> = {};
    for (const regla of reglas)
      if (casa(regla.source, ruta)) for (const c of regla.headers) r[c.key.toLowerCase()] = c.value;
    return r;
  };
  const compartida = de(PAGINA_DEL_COMPARTIDO);
  assert.equal(compartida["referrer-policy"], "no-referrer");
  assert.equal(compartida["x-robots-tag"], "noindex, nofollow, noarchive");
  assert.equal(compartida["x-frame-options"], "DENY", "sin perder las de todas");
  for (const otra of ["/", "/trips", "/trips/un-viaje", "/sharedx"]) {
    assert.equal(de(otra)["referrer-policy"], "strict-origin-when-cross-origin", otra);
    assert.equal(de(otra)["x-robots-tag"], undefined, otra);
  }
});

test("el enlace lleva el secreto detrás de «#», y la página solo lee uno con su forma", () => {
  const enlace = enlaceDe("https://eldorado.example/", SECRETO);
  assert.equal(enlace, `https://eldorado.example${PAGINA_DEL_COMPARTIDO}#${SECRETO}`);
  const u = new URL(enlace);
  assert.equal(u.pathname, PAGINA_DEL_COMPARTIDO);
  assert.equal(u.search, "");
  assert.equal(secretoDe(u.hash), SECRETO);
  for (const malo of ["", "#", "#corto", `#${SECRETO}x`, `#${SECRETO.slice(0, 42)}!`])
    assert.equal(secretoDe(malo), null);
});

test("la página quita el secreto de la dirección y lo guarda en la pestaña, para que recargar siga abriendo", () => {
  // Llega con el enlace: se lee, se guarda en la pestaña y se quita de la dirección.
  assert.deepEqual(alLlegar(`#${SECRETO}`, null), { secreto: SECRETO, guardar: SECRETO, quitar: true });
  // Otro enlace en la misma pestaña manda sobre el guardado.
  assert.deepEqual(alLlegar(`#${SECRETO}`, "Z".repeat(43)), { secreto: SECRETO, guardar: SECRETO, quitar: true });
  // Al recargar, sin nada detrás de «#»: el de la pestaña.
  assert.deepEqual(alLlegar("", SECRETO), { secreto: SECRETO, guardar: null, quitar: false });
  // Sin nada, o con algo que no tiene la forma de un secreto: no vale, y no se guarda ni se toca.
  assert.deepEqual(alLlegar("", null), { secreto: null, guardar: null, quitar: false });
  assert.deepEqual(alLlegar("#corto", SECRETO), { secreto: null, guardar: null, quitar: false });
  assert.deepEqual(alLlegar("", "no es un secreto"), { secreto: null, guardar: null, quitar: false });
  // La memoria de la pestaña, no la del disco.
  const usa = readFileSync(join(RAIZ, "web", "src", "lib", "usarCompartir.ts"), "utf8");
  assert.match(usa, /sessionStorage/);
  assert.ok(!usa.includes("localStorage"));
  assert.match(usa, /history\.replaceState/);
});

test("lo que dice la página: el viaje, que no vale (sin decir por qué), que espere o que no hay casa", () => {
  const compartido = { formato: "compartido/1", listo: false, caduca: "2027-02-01" };
  assert.deepEqual(alAbrirDe(200, { shared: compartido }), { como: "visto", compartido });
  assert.deepEqual(alAbrirDe(404, { error: "not_found" }), { como: "no_vale" });
  assert.deepEqual(alAbrirDe(429, { error: "too_many_attempts", wait: 30 }), { como: "espera", segundos: 30 });
  assert.deepEqual(alAbrirDe(503, { error: "busy", wait: 9 }), { como: "espera", segundos: 9 });
  assert.deepEqual(alAbrirDe(503, { error: "no_house" }), { como: "sin_casa" });
  assert.deepEqual(alAbrirDe(502, { error: "house_down" }), { como: "sin_casa" });
  assert.deepEqual(alAbrirDe(200, { algo: 1 }), { como: "sin_casa" });
});

test("los textos de compartir, en los dos idiomas, sin rayas largas, puntos medios ni puntos suspensivos", () => {
  const textos = (x: unknown): string[] =>
    typeof x === "string"
      ? [x]
      : typeof x === "function"
        ? [String((x as (...a: unknown[]) => unknown)("2027-02-01", "2027-03-03"))]
        : typeof x === "object" && x !== null
          ? Object.values(x).flatMap(textos)
          : [];
  for (const idioma of ["en", "es"] as const) {
    const x = TEXTOS[idioma].compartir;
    assert.deepEqual(Object.keys(x).sort(), Object.keys(TEXTOS.en.compartir).sort(), idioma);
    for (const t of textos(x)) assert.ok(![...PROHIBIDOS].some((c) => t.includes(c)), `${idioma}: ${t}`);
    assert.notEqual(x.fallo("not_found"), x.fallo("una-clave-que-no-existe"));
    assert.equal(x.viajeros(2, 0).includes("2"), true);
    assert.ok(!/\d+ (years|años)/.test(x.viajeros(2, 1)), "cuántos niños, sin sus edades");
  }
});
