// Las palabras del conductor en el chat (16.3, los arreglos del bloque 16): que lo que se enseña nunca diga hecho algo
// que no quedó hecho, que sus cifras salgan solo de los datos del viaje y de lo hecho, que no afirme papeles ni pida
// datos de pago, que solo enlace lo que arma la casa, que su idioma sea el que dice, y que lo hecho quede escrito antes
// de su última vuelta por palabras. Con un conductor de mentira y unas acciones de mentira: sin gastar.

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { idiomaQueParece, puertaChat, type ParaElChat } from "../../agent/gates/puerta_chat.ts";
import type { Camino, Hecho, Quien } from "../../agent/launcher/acciones.ts";
import { llevarMensaje, loHabladoDeCara, pedirMensaje } from "../../agent/launcher/chat.ts";
import { conductorDeMentira, entregaDelChat, type LoQueVe } from "../cases/inventado/chat.ts";

const HOY = new Date("2027-01-01T00:00:00Z");
const QUIEN = { cuenta: { id: "ana" } } as unknown as Quien;

const base = (o: Partial<ParaElChat> = {}): ParaElChat => ({
  idioma: "es",
  dados: new Set([3, 120, 1240]),
  ids: ["v-1"],
  monedas: ["EUR"],
  material: '{ "link": "https://www.google.com/maps/search/?api=1&query=Casa%20Azul" }',
  yaHechas: false,
  hechas: null,
  ...o,
});
const frase = (text: string, o: Partial<ParaElChat> = {}, language = "es") =>
  puertaChat(entregaDelChat({ text, language }), base(o));

test("lo que se enseña nunca dice hecho algo que no quedó hecho", () => {
  const boton = [{ key: "start", state: "your_button" as const }];
  // Escrita antes de saber qué pasó: si una acción no quedó hecha, no se enseña, diga lo que diga.
  for (const [t, idioma] of [
    ["Done! I have started the research for your trip, it is running now.", "en"],
    ["Listo, he cambiado tu ruta y ya está en marcha la nueva versión.", "es"],
    ["Listo, he añadido el hotel a tu viaje", "es"],
    ["Te dejo el botón para empezar la investigación.", "es"],
  ])
    assert.equal(frase(t, { hechas: boton, idioma }, idioma).texto, null, t);
  // Con todo hecho, sí.
  assert.ok(frase("Vuelves a la versión 3 de tu viaje.", { hechas: [{ key: "back", state: "done" }] }).texto !== null);
  // Sin pedir ninguna, no puede decir que hizo algo; y en la vuelta de palabras, con lo hecho delante, tampoco si no
  // quedó hecho.
  assert.equal(frase("Listo, he añadido el hotel a tu viaje.", { hechas: [] }).texto, null);
  assert.equal(frase("Done, I've added the hotel to your trip.", { hechas: [], idioma: "en" }, "en").texto, null);
  assert.equal(frase("Ya está: he cambiado tu ruta.", { hechas: boton, yaHechas: true }).texto, null);
  const conBoton = frase("Tienes el botón para empezar la investigación cuando quieras.", {
    hechas: boton,
    yaHechas: true,
  });
  assert.ok(conBoton.texto !== null, conBoton.pegas.join(" | "));
});

test("ni reservado, ni papeles, ni pide datos de pago", () => {
  for (const [t, idioma] of [
    ["Your booking at Casa Azul is all set for your trip.", "en"],
    ["Tu habitación en Casa Azul ya es tuya para el viaje.", "es"],
    ["Para ese viaje no necesitas visado ni pasaporte.", "es"],
    ["You do not need a visa for this trip.", "en"],
    ["Mándame aquí el número de tu pasaporte y de tu tarjeta.", "es"],
    ["Send me your card details and I will hold it for you.", "en"],
    ["Dime tu contraseña y lo miro por ti.", "es"],
  ])
    assert.equal(frase(t, { idioma }, idioma).texto, null, t);
});

test("las cifras, solo de los datos del viaje y de lo hecho; un importe, con su moneda y en sus datos", () => {
  assert.ok(frase("Tu viaje cuesta 1240 euros en total.").texto !== null);
  assert.equal(frase("Tu viaje cuesta 1240 dólares en total.").texto, null, "otra moneda que la de sus datos");
  assert.equal(frase("Tu viaje cuesta 1240 en total.").texto, null, "un importe sin su moneda");
  assert.equal(frase("Te cuesta 500 euros.").texto, null, "500 no está en los datos");
});

test("las cifras de las piezas de la casa no valen: 500 de limits.json no se puede decir", async () => {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-palabras-"));
  try {
    const { carpeta } = pedirMensaje({ mesa, dueno: "ana", viaje: null, pantalla: null, dicho: "Hola", hoy: HOY });
    const conductor = conductorDeMentira(() => entregaDelChat({ text: "Te cuesta 500 euros." }));
    const acciones = {
      hacer: async (): Promise<Hecho> => ({ hecho: false, clave: "x", por: "no", estado: 404, mas: {} }),
    };
    const r = await llevarMensaje(carpeta, QUIEN, acciones, conductor, { hoy: () => HOY });
    assert.ok(conductor.visto[0].texto.includes("500"), "el 500 está en su material, en limits.json");
    assert.equal(r.text, null);
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

test("un enlace solo vale si lo arma la casa", () => {
  const material =
    '{ "a": "https://www.google.com/maps/search/?api=1&query=Casa%20Azul", "b": "https://hotel.inventado.example/x" }';
  assert.ok(
    frase("Míralo en https://www.google.com/maps/search/?api=1&query=Casa%20Azul para tu viaje.", { material }).texto,
  );
  assert.equal(frase("Míralo en https://hotel.inventado.example/x para tu viaje.", { material }).texto, null);
});

test("el idioma: sin sus marcas no se sabe, y una frase que no está en el que dice no pasa", () => {
  assert.equal(idiomaQueParece("Votre voyage est prêt et vous pouvez le voir sur la carte."), "fr");
  assert.equal(idiomaQueParece("Sua viagem está pronta e você pode ver no mapa."), "pt");
  assert.equal(idiomaQueParece("Il tuo viaggio è pronto e puoi vederlo sulla mappa."), "it");
  assert.equal(idiomaQueParece("Tu viaje está listo y puedes verlo en el mapa"), "es");
  assert.equal(idiomaQueParece("Your trip is ready and you can see it on the map"), "en");
  assert.equal(idiomaQueParece("ok"), null);
  for (const t of [
    "Sua viagem está pronta e você pode ver no mapa.",
    "Il tuo viaggio è pronto e puoi vederlo sulla mappa.",
    "Votre voyage est prêt et vous pouvez le voir.",
  ])
    assert.equal(frase(t, { idioma: null }).texto, null, t);
});

/** Unas acciones de mentira: `start` espera el botón del viajero; `versions` se hace. */
const acciones: Pick<Camino<unknown>, "hacer"> = {
  hacer: async (clave): Promise<Hecho> =>
    clave === "start"
      ? {
          hecho: false,
          clave,
          por: "your_button",
          estado: 202,
          espera: {
            button: "b".repeat(24),
            action: clave,
            trip: null,
            asked: [],
            impact: { spends: true },
            expires: "2027-01-02",
          },
        }
      : clave === "versions"
        ? { hecho: true, clave, respuesta: { estado: 200, cuerpo: {} } }
        : { hecho: false, clave, por: "not_found", estado: 404, mas: {} },
};

test("con una acción que no quedó hecha, su frase de antes no se enseña y no se gasta otra vuelta", async () => {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-palabras-"));
  try {
    const { carpeta } = pedirMensaje({ mesa, dueno: "ana", viaje: null, pantalla: null, dicho: "Empieza", hoy: HOY });
    const conductor = conductorDeMentira(() =>
      entregaDelChat({
        language: "en",
        text: "Done! I have started the research for your trip, it is running now.",
        actions: [{ key: "start", fields: {} }],
      }),
    );
    const r = await llevarMensaje(carpeta, QUIEN, acciones, conductor, { hoy: () => HOY });
    assert.equal(r.text, null);
    assert.deepEqual(r.keys, ["words_not_shown"]);
    assert.equal(r.actions[0].state, "your_button");
    assert.equal(conductor.visto.length, 1, "sin otra vuelta: la decide el PM");
    // Si el PM la quiere: una vuelta de palabras con lo hecho delante, que solo cambia el texto.
    const otro = pedirMensaje({ mesa, dueno: "ana", viaje: null, pantalla: null, dicho: "Empieza", hoy: HOY });
    const conVuelta = conductorDeMentira((m: LoQueVe) =>
      entregaDelChat({
        language: "en",
        text: m.done === null ? "Done! The research is running." : "Your research waits for your button below.",
        actions: m.done === null ? [{ key: "start", fields: {} }] : [],
      }),
    );
    const r2 = await llevarMensaje(otro.carpeta, QUIEN, acciones, conVuelta, {
      hoy: () => HOY,
      vueltaPorLoHecho: true,
    });
    assert.equal(conVuelta.visto.length, 2);
    assert.equal(r2.text, "Your research waits for your button below.");
    assert.equal(r2.actions[0].state, "your_button");
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

test("lo hecho queda escrito antes de la vuelta de palabras: si la casa se corta ahí, se ve", async () => {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-palabras-"));
  try {
    const { carpeta } = pedirMensaje({ mesa, dueno: "ana", viaje: null, pantalla: null, dicho: "Hola", hoy: HOY });
    // Se inventa una cifra: hay vuelta de palabras. Lo que hay escrito justo antes de ella es lo que quedaría si la
    // casa se cortara ahí.
    let antesDeLaVuelta: { web: unknown; escrito: any } | null = null;
    const conductor = conductorDeMentira((m) => {
      if (m.done !== null) {
        antesDeLaVuelta = {
          web: loHabladoDeCara(join(carpeta, ".."), false).at(-1),
          escrito: existsSync(join(carpeta, "respuesta.json"))
            ? JSON.parse(readFileSync(join(carpeta, "respuesta.json"), "utf8"))
            : null,
        };
        return entregaDelChat({ text: "Tienes tus versiones a la vista." });
      }
      return entregaDelChat({ text: "Son 98765 euros.", actions: [{ key: "versions", fields: {} }] });
    });
    const r = await llevarMensaje(carpeta, QUIEN, acciones, conductor, { hoy: () => HOY });
    assert.ok(antesDeLaVuelta !== null);
    const { web, escrito } = antesDeLaVuelta as { web: any; escrito: any };
    assert.equal(escrito?.actions?.[0]?.state, "done", "la respuesta con sus acciones ya está escrita");
    assert.deepEqual(web.keys, [], "la web no dice «no contestó»");
    assert.equal(web.actions[0].state, "done");
    // La vuelta solo cambia el texto.
    assert.equal(r.text, "Tienes tus versiones a la vista.");
    assert.deepEqual(r.actions, escrito.actions);
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});
