"use client";

// El chat con el conductor (16.4): va contigo en todas las pantallas del panel, «un super user que te acompaña allí en
// la hoja que estés y con lo que veas» (el PM, 30-nov). Recogido de partida, para no tapar el mapa; se abre con un
// toque y recuerda si lo dejaste abierto. Le escribes, y él lanza lo que toca con las acciones de la casa: debajo de
// cada mensaje suyo va cada acción con su estado. Lo que gasta o cambia tu viaje no arranca solo: se enseña lo que va
// a hacer, campo a campo y como lo resume la casa (tus palabras, como tu cita), lo que costaría, y tu botón. Cada
// mensaje gasta de tu IA, y se dice debajo de la caja antes de mandarlo. Los mandos de un toque siguen donde están:
// el chat convive con ellos. Todo lo que no escribe el conductor va por claves.

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { Impacto } from "../../../agent/scripts/impacto.ts";
import {
  basesDelBoton,
  clavesDeCara,
  comoEstaElBoton,
  conMapa,
  costeDelBoton,
  dondeSeVe,
  esperaTuBoton,
  LETRAS_DE_UN_MENSAJE,
  nombreDelSitio,
  sitioParaLaCasa,
  sitiosQueValen,
  type AccionDelChat,
  type LineaPedida,
  type LoTuyoAlPulsar,
  type Mensaje,
} from "../lib/chat.ts";
import type { Lugar } from "../lib/lugares.ts";
import { useCuenta } from "../lib/cuenta.ts";
import { gastoDeIA } from "../lib/formato.ts";
import { TEXTOS, type Textos } from "../lib/textos.ts";
import { tuIa } from "../lib/tuIa.ts";
import { useIdioma } from "../lib/usar.ts";
import { useAbierto, useDelante, useLoHablado, type FalloDelChat } from "../lib/usarChat.ts";
import { SenalDeTrabajo } from "./Carrusel.tsx";
import { ParaCuantos, TuCaptura } from "./LoTuyo.tsx";
import { ElImpacto } from "./Momentos.tsx";

type Comun = { t: Textos; idioma: string };

/**
 * Lo que costaría lo que espera tu botón, con la forma que deja cada acción (`costeDelBoton`): el impacto de un cambio
 * (con la pieza de siempre), lo que gasta de media un asiento o una investigación, cada pregunta, o que sigue bajo tu
 * adelante.
 */
function LoQueCostaria({ t, idioma, impacto }: Comun & { impacto: Record<string, unknown> }) {
  const m = t.momentos;
  const cuesta = (usd: number | null): string => (usd === null ? m.noSeSabe : m.cuesta(gastoDeIA(usd, idioma)));
  const c = costeDelBoton(impacto);
  if (c.como === "gratis") return <p className="dato impacto__cuesta">{t.chat.noCuesta}</p>;
  if (c.como === "cambio")
    return (
      <>
        {c.buscara.length > 0 && (
          <p className="suave">{t.diaADia.buscara(c.buscara.map((x) => t.diaADia.clases[x] ?? x).join(", "))}</p>
        )}
        <ElImpacto t={t} idioma={idioma} impacto={c.impacto as unknown as Impacto} breve />
      </>
    );
  if (c.como === "cada_pregunta")
    return (
      <p className="dato impacto__cuesta">
        {c.usd === null ? m.noSeSabe : t.chat.cadaPregunta(gastoDeIA(c.usd, idioma))}
      </p>
    );
  if (c.como === "sigue") return <p className="dato impacto__cuesta">{t.chat.sigue}</p>;
  return <p className="dato impacto__cuesta">{cuesta(c.usd)}</p>;
}

/**
 * De qué bases es lo que espera tu botón, en un viaje de varias (arreglo del bloque 15): la única que cambia, por su
 * nombre, y que las demás se quedan como están; o que es en todas.
 */
function LasBases({ c, impacto }: { c: Textos["chat"]; impacto: Record<string, unknown> }) {
  const b = basesDelBoton(impacto);
  if (b === null) return null;
  return <p className="dato">{"todas" in b ? c.enTodas(b.de) : c.soloEstaBase(b.sola.nombre, b.de - 1)}</p>;
}

/** Un valor de lo pedido, en palabras: su nombre si la casa lo sabe; una lista, separada por comas. */
const valorDe = (l: LineaPedida, c: Textos["chat"]): string =>
  l.name ??
  (l.field === "screenshot" && typeof l.value === "number" ? c.laCaptura(l.value) : null) ??
  (l.field === "base" && l.value === "all" ? c.todasLasBases : null) ??
  (Array.isArray(l.value)
    ? l.value.map((v) => String(v)).join(", ")
    : typeof l.value === "boolean"
      ? l.value
        ? c.si
        : c.no
      : String(l.value));

/**
 * Lo que va a hacer tu botón, campo a campo, como lo resume la casa con lo pedido (no lo que diga el conductor): cada
 * campo con su nombre en la web, y tus palabras, como tu cita.
 */
/**
 * El sitio de un motor suelto que el conductor pidió por su nombre (arreglo del bloque 17): el buscador de lugares lo
 * busca con ese nombre, y eliges uno de los que salen; el primero, de partida. Si no sale ninguno, se dice, y no hay
 * botón: nada se lanza sin un sitio. Va con tu botón como lo que eliges en la pantalla del motor.
 */
function ElSitio({
  t,
  idioma,
  clave,
  nombre,
  elegido,
  alElegir,
}: Comun & { clave: string; nombre: string; elegido: Lugar | null; alElegir: (l: Lugar | null) => void }) {
  const c = t.chat;
  // null mientras busca; «sin buscador» si no contesta.
  const [sitios, setSitios] = useState<Lugar[] | "sin_buscador" | null>(null);
  useEffect(() => {
    const corta = new AbortController();
    setSitios(null);
    alElegir(null);
    const lang = idioma.startsWith("es") ? "es" : "en";
    fetch(`/api/places?q=${encodeURIComponent(nombre)}&lang=${lang}`, { signal: corta.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        const salen = sitiosQueValen(clave, ((await r.json()) as { lugares?: unknown }).lugares);
        setSitios(salen);
        alElegir(salen[0] ?? null);
      })
      .catch(() => {
        if (!corta.signal.aborted) setSitios("sin_buscador");
      });
    return () => corta.abort();
  }, [clave, nombre, idioma, alElegir]);
  return (
    <div className="chat__sitio">
      {(sitios === null || (Array.isArray(sitios) && sitios.length > 0)) && (
        <span className="dato">{c.elSitio(nombre)}</span>
      )}
      {sitios === null ? (
        <span className="suave">{c.buscandoSitio}</span>
      ) : sitios === "sin_buscador" ? (
        <p className="aviso">{c.sinBuscador}</p>
      ) : sitios.length === 0 ? (
        <p className="aviso">{c.sinSitio(nombre)}</p>
      ) : (
        <div className="chat__sitios" role="group" aria-label={c.eligeSitio}>
          {sitios.map((l, i) => (
            <button
              key={`${l.nombre}-${l.lat}-${l.lon}-${i}`}
              type="button"
              className="toque chat__sitioDe"
              aria-pressed={elegido === l}
              onClick={() => alElegir(l)}
            >
              <span>{l.nombre}</span>
              {l.donde !== "" && <span className="suave">{l.donde}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function LoPedido({ c, asked }: { c: Textos["chat"]; asked: LineaPedida[] }) {
  if (asked.length === 0) return null;
  return (
    <div className="chat__pedido">
      <span className="rotulo">{c.loPedido}</span>
      <dl>
        {asked.map((l, i) => {
          const [campo, ...resto] = l.field.split(".");
          const nombre = c.campos[campo] ?? campo.replace(/_/g, " ");
          const dentro = resto.join(" ").replace(/_/g, " ");
          return (
            <div key={i} className="chat__linea">
              <dt className="dato">{dentro === "" ? nombre : `${nombre}: ${dentro}`}</dt>
              {l.quote === true ? (
                <dd>
                  <blockquote className="chat__cita" aria-label={c.tusPalabras}>
                    {valorDe(l, c)}
                  </blockquote>
                </dd>
              ) : (
                <dd>{valorDe(l, c)}</dd>
              )}
            </div>
          );
        })}
      </dl>
    </div>
  );
}

/**
 * Lo que falló, en palabras: al mandar, por las claves de la ruta del chat; al pulsar, por el porqué de la acción,
 * salvo lo que es de la sesión o de la casa.
 */
function fraseDelFallo(c: Textos["chat"], f: FalloDelChat): string {
  const deLaRuta = c.fallo(f.clave);
  if (f.al === "pulsar" && !["no_session", "house_down", "expired"].includes(f.clave)) return c.porQue(f.clave);
  return deLaRuta ?? c.porQue(f.clave);
}

/** La hora a la que caduca un botón, en tu idioma. */
const hora = (iso: string, idioma: string): string =>
  new Intl.DateTimeFormat(idioma, { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Una acción del conductor, con su estado: hecha (y dónde se ve), rechazada (por qué) o esperando tu botón. */
function LaAccion({
  t,
  idioma,
  a,
  trip,
  lang,
  ahora,
  pulsado,
  hechoCon,
  vivos,
  alPulsar,
}: Comun & {
  a: AccionDelChat;
  /** Si tu botón abrió una consulta suelta (17.1), su número: para ir a verla. */
  hechoCon: string | null;
  vivos: ReadonlySet<string> | null;
  trip: string | null;
  lang: string | null;
  ahora: number;
  pulsado: boolean;
  alPulsar: (boton: string, mas?: LoTuyoAlPulsar) => void;
}) {
  const c = t.chat;
  const nombre = c.acciones[a.key] ?? c.otraAccion;
  // Para cuántos es el precio de tu vuelo: lo dices tú, con tu botón, y nada va marcado de partida.
  const [paraCuantos, setParaCuantos] = useState<number | null>(null);
  // El sitio de un motor suelto que el conductor pidió por su nombre: lo eliges tú entre los que salen con él.
  const [sitio, setSitio] = useState<Lugar | null>(null);
  if (a.state === "done") {
    const donde = dondeSeVe(a.key, trip, lang, a.ref ?? null);
    return (
      <div className="chat__accion" data-estado="done">
        <span className="chat__marca" aria-hidden="true" />
        <span className="chat__que">
          <span className="rotulo">{c.hecho}</span>
          <span>{nombre}</span>
        </span>
        {donde !== null && (
          <Link className="enlace" href={donde}>
            {c.verlo}
          </Link>
        )}
      </div>
    );
  }
  if (a.state === "refused")
    return (
      <div className="chat__accion" data-estado="refused">
        <span className="chat__marca" aria-hidden="true" />
        <span className="chat__que">
          <span className="rotulo">{c.rechazada}</span>
          <span>{nombre}</span>
          <span className="suave chat__porque">{c.porQue(a.why)}</span>
          {/* Si había varios con el mismo nombre (16.6): cuáles, para que digas uno. */}
          {a.options !== undefined && a.options.length > 0 && (
            <span className="suave chat__porque">{a.options.map((o) => o.name).join(", ")}</span>
          )}
        </span>
      </div>
    );
  const b = a.button;
  const como = comoEstaElBoton(b, ahora, vivos, pulsado);
  const porSuNombre = nombreDelSitio(b);
  const mas: LoTuyoAlPulsar | undefined =
    a.key === "add_own_flight"
      ? { price_for: paraCuantos }
      : porSuNombre !== null && sitio !== null
        ? { place: sitioParaLaCasa(sitio) }
        : undefined;
  return (
    <div className="chat__accion chat__accion--boton" data-estado="your_button">
      <span className="chat__que">
        <span className="rotulo">{c.tuBoton}</span>
        <span>{nombre}</span>
      </span>
      {b !== null && <LoPedido c={c} asked={b.asked} />}
      {b !== null && <LasBases c={c} impacto={b.impact} />}
      {/* Para cuántos es el precio va con lo que va a hacer, antes de lo que cuesta. */}
      {b !== null && como === "vale" && a.key === "add_own_flight" && trip !== null && (
        <ParaCuantos t={t} idioma={idioma} id={trip} valor={paraCuantos} alCambiar={setParaCuantos} />
      )}
      {/* El sitio, por el nombre que dio el conductor: lo encuentra el buscador, y lo eliges tú. */}
      {b !== null && como === "vale" && porSuNombre !== null && (
        <ElSitio t={t} idioma={idioma} clave={a.key} nombre={porSuNombre} elegido={sitio} alElegir={setSitio} />
      )}
      {b !== null && <LoQueCostaria t={t} idioma={idioma} impacto={b.impact} />}
      {como === "pulsado" ? (
        <p className="dato chat__pulsado">
          {c.pulsado}
          {hechoCon !== null && dondeSeVe(a.key, trip, lang, hechoCon) !== null && (
            <>
              {" "}
              <Link className="enlace" href={dondeSeVe(a.key, trip, lang, hechoCon) as string}>
                {c.verlo}
              </Link>
            </>
          )}
        </p>
      ) : como === "usado" ? (
        <p className="dato">{c.usado}</p>
      ) : como === "caducado" || b === null ? (
        <p className="aviso">{c.caducado}</p>
      ) : porSuNombre !== null && sitio === null ? null : (
        <div className="pie-columna">
          <button type="button" className="boton boton--ancho" onClick={() => alPulsar(b.id, mas)}>
            {c.pulsar}
          </button>
          <span className="dato">
            {b.impact.spends === false ? c.pulsarNoGasta : c.pulsarGasta} {c.caduca(hora(b.expires, idioma))}
          </span>
        </div>
      )}
    </div>
  );
}

function ElMensaje({
  t,
  idioma,
  m,
  trip,
  lang,
  ahora,
  pulsados,
  hechos,
  vivos,
  alPulsar,
}: Comun & {
  m: Mensaje;
  hechos: ReadonlyMap<string, string>;
  vivos: ReadonlySet<string> | null;
  trip: string | null;
  lang: string | null;
  ahora: number;
  pulsados: Set<string>;
  alPulsar: (boton: string, mas?: LoTuyoAlPulsar) => void;
}) {
  const c = t.chat;
  // Si el texto no llega, la web lo dice con sus palabras, por sus claves: si alguna acción espera tu botón, que lo
  // necesita, que es lo normal; que lo escrito no pasó su comprobación, solo si no (`clavesDeCara`).
  const claves = clavesDeCara(m);
  const dicho =
    m.text ??
    (claves.length > 0
      ? claves.map((k) => c.claves[k] ?? c.sinPalabras).filter((x, i, xs) => xs.indexOf(x) === i)
      : [c.sinPalabras]
    ).join(" ");
  return (
    <li className="chat__mensaje" data-quien={m.who}>
      <span className="rotulo">{m.who === "you" ? c.tu : c.conductor}</span>
      <p className={m.text === null ? "chat__texto chat__texto--claves" : "chat__texto"}>{dicho}</p>
      {m.actions.map((a, i) => (
        <LaAccion
          key={i}
          t={t}
          idioma={idioma}
          a={a}
          trip={trip}
          lang={lang}
          ahora={ahora}
          pulsado={a.button !== null && pulsados.has(a.button.id)}
          hechoCon={a.button === null ? null : (hechos.get(a.button.id) ?? null)}
          vivos={vivos}
          alPulsar={alPulsar}
        />
      ))}
    </li>
  );
}

// El dibujo del chat, en trazos: un bocadillo con tres puntos.
const BOCADILLO =
  "M4 4.5h12a1.5 1.5 0 011.5 1.5v7a1.5 1.5 0 01-1.5 1.5H9l-3.6 3v-3H4A1.5 1.5 0 012.5 13V6A1.5 1.5 0 014 4.5z" +
  "M6.6 9.5a1 1 0 102 0 1 1 0 00-2 0zm2.4 0a1 1 0 102 0 1 1 0 00-2 0zm2.4 0a1 1 0 102 0 1 1 0 00-2 0z";

export function Chat() {
  const idioma = useIdioma();
  const t = TEXTOS[idioma];
  const c = t.chat;
  const cuenta = useCuenta();
  const delante = useDelante();
  const [abierto, setAbierto] = useAbierto();
  const conIa = typeof cuenta === "object" && cuenta !== null && tuIa(cuenta) !== "none";
  const trip = delante?.trip ?? null;
  const chat = useLoHablado(conIa ? trip : undefined, abierto);
  const [escrito, setEscrito] = useState("");
  const [pulsados, setPulsados] = useState<Set<string>>(() => new Set());
  // Lo que abrió cada botón tuyo, si es una consulta suelta (17.1): su número.
  const [hechos, setHechos] = useState<Map<string, string>>(() => new Map());
  const [ahora, setAhora] = useState(() => Date.now());
  const [lang, setLang] = useState<string | null>(null);
  // La captura de un vuelo (16.5) se pasa aquí también, con el viaje que ves: no la lee el conductor.
  const [conCaptura, setConCaptura] = useState(false);
  const lista = useRef<HTMLOListElement>(null);
  const caja = useRef<HTMLTextAreaElement>(null);

  useEffect(() => setLang(new URLSearchParams(window.location.search).get("lang")), [delante]);
  // Un botón que caduca mientras miras lo dice sin recargar.
  useEffect(() => {
    if (!abierto) return;
    const r = setInterval(() => setAhora(Date.now()), 30_000);
    return () => clearInterval(r);
  }, [abierto]);
  const cuantos = chat.hablado?.messages.length ?? 0;
  // Si tu botón espera, o pasas tu captura: en el móvil, la hoja crece mientras tanto (`esperaTuBoton`).
  const conBoton = conIa && esperaTuBoton(chat.hablado, ahora, pulsados);
  useEffect(() => {
    const l = lista.current;
    if (l !== null) l.scrollTop = l.scrollHeight;
  }, [cuantos, chat.trabajando, abierto, conBoton]);
  // En una pantalla ancha, al abrir, se puede escribir ya; en el móvil no, que el teclado taparía lo que miras.
  useEffect(() => {
    if (abierto && conIa && window.matchMedia("(min-width: 861px)").matches)
      caja.current?.focus({ preventScroll: true });
  }, [abierto, conIa]);

  const manda = async (e?: FormEvent): Promise<void> => {
    e?.preventDefault();
    if (chat.trabajando || chat.mandando || escrito.trim() === "") return;
    if (await chat.decir(escrito, delante)) setEscrito("");
  };
  const alTeclear = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) void manda(e);
  };
  const pulsa = (boton: string, mas?: LoTuyoAlPulsar): void => {
    setPulsados((ya) => new Set(ya).add(boton));
    void chat.pulsar(boton, mas).then((ok) => {
      if (ok !== false && ok.ref !== null) setHechos((ya) => new Map(ya).set(boton, ok.ref as string));
      if (ok === false)
        setPulsados((ya) => {
          const sin = new Set(ya);
          sin.delete(boton);
          return sin;
        });
    });
  };

  const pantalla =
    delante === null
      ? null
      : delante.at === "day" && delante.ref !== null && /^[0-9]+$/.test(delante.ref)
        ? c.elDia(Number(delante.ref))
        : (c.pantallas[delante.at] ?? null);
  const gastado = chat.hablado?.spent ?? null;
  // Lo que costó de media un mensaje tuyo, si ya se sabe: se dice antes de mandar otro.
  const cadaUno = chat.hablado?.each.usd ?? null;

  if (!abierto)
    return (
      <div className="chat" data-mapa={conMapa(delante?.at ?? null)}>
        <button
          type="button"
          className="chat__abrir"
          aria-expanded={false}
          aria-controls="el-chat"
          onClick={() => setAbierto(true)}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path d={BOCADILLO} fillRule="evenodd" />
          </svg>
          <span>{c.abrir}</span>
          {chat.trabajando && <span className="chat__latido" aria-hidden="true" />}
        </button>
      </div>
    );

  return (
    <div
      className="chat"
      data-abierto="true"
      data-mapa={conMapa(delante?.at ?? null)}
      data-crece={conBoton || (trip !== null && conCaptura)}
    >
      <section id="el-chat" className="chat__hoja" aria-label={c.abrir}>
        <header className="chat__cabecera">
          <span className="marca__sol" aria-hidden="true" />
          <div className="chat__quien">
            <b>{c.titulo}</b>
            {pantalla !== null && <span className="dato">{c.ve(pantalla)}</span>}
          </div>
          <button
            type="button"
            className="chat__recoger"
            aria-label={c.recoger}
            aria-expanded={true}
            aria-controls="el-chat"
            onClick={() => setAbierto(false)}
          >
            <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        {cuenta === undefined ? (
          <div className="chat__vacio" />
        ) : cuenta === "no_house" ? (
          <div className="chat__vacio">
            <p className="aviso">{c.sinCasa}</p>
          </div>
        ) : cuenta === null ? (
          <div className="chat__vacio">
            <p className="suave">{c.sinCuenta}</p>
            <Link className="boton boton--chico" href={`/account${lang === null ? "" : `?lang=${lang}`}`}>
              {c.entrar}
            </Link>
          </div>
        ) : !conIa ? (
          <div className="chat__vacio">
            <p className="suave">{c.sinIa}</p>
            <Link className="boton boton--chico" href={`/key${lang === null ? "" : `?lang=${lang}`}`}>
              {c.ponerClave}
            </Link>
          </div>
        ) : (
          <>
            <ol className="chat__lista" ref={lista} role="log" aria-live="polite" aria-label={c.titulo}>
              {chat.hablado !== undefined && cuantos === 0 && (
                <li className="chat__mensaje" data-quien="dorado">
                  <span className="rotulo">{c.conductor}</span>
                  <p className="chat__texto">{c.vacio}</p>
                </li>
              )}
              {chat.hablado?.messages.map((m) => (
                <ElMensaje
                  key={m.n}
                  t={t}
                  idioma={idioma}
                  m={m}
                  trip={trip}
                  lang={lang}
                  ahora={ahora}
                  pulsados={pulsados}
                  hechos={hechos}
                  vivos={chat.hablado?.alive ?? null}
                  alPulsar={pulsa}
                />
              ))}
              {chat.trabajando && (
                <li className="chat__trabaja">
                  <SenalDeTrabajo key={chat.desde ?? 0} que={c.trabaja} desde={chat.desde ?? undefined} />
                </li>
              )}
            </ol>
            {chat.hablado === null && <p className="aviso chat__fallo">{c.noSeLee}</p>}
            {chat.fallo !== null && (
              <p className="aviso chat__fallo" role="alert">
                {fraseDelFallo(c, chat.fallo)}
              </p>
            )}
            <form className="chat__caja" onSubmit={(e) => void manda(e)}>
              <div className="chat__fila">
                <textarea
                  ref={caja}
                  className="campo chat__escribe"
                  rows={2}
                  maxLength={LETRAS_DE_UN_MENSAJE}
                  placeholder={c.escribe}
                  aria-label={c.escribe}
                  value={escrito}
                  disabled={chat.mandando}
                  onChange={(e) => setEscrito(e.target.value)}
                  onKeyDown={alTeclear}
                />
                <button
                  type="submit"
                  className="boton boton--chico"
                  disabled={chat.trabajando || chat.mandando || escrito.trim() === ""}
                >
                  {chat.mandando ? c.mandando : c.mandar}
                </button>
              </div>
              {trip !== null && (
                <button
                  type="button"
                  className="enlace chat__captura"
                  aria-expanded={conCaptura}
                  onClick={() => setConCaptura(!conCaptura)}
                >
                  {t.tuyo.enElChat}
                </button>
              )}
              {trip !== null && conCaptura && <TuCaptura t={t} idioma={idioma} id={trip} corta />}
              {chat.trabajando && <p className="dato">{c.esperaTurno}</p>}
              <p className="dato chat__gasta">
                {c.gasta} {cadaUno !== null && `${c.cadaMensaje(gastoDeIA(cadaUno, idioma))} `}
                {gastado === null || gastado.usd === 0
                  ? c.nada
                  : c.llevas(gastoDeIA(gastado.usd, idioma), gastado.known)}
              </p>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
