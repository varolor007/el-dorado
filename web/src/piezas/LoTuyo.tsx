"use client";

// Lo tuyo (16.5) y los vuelos (3.7), en la web: lo justo. En la ficha de un alojamiento, la marca de uno tuyo con lo
// que no cumple, y dónde añadir uno que has encontrado (lo buscamos en la fuente; si no está, se dice). En el
// transporte, la media de los días de alrededor dicha como cuenta, el enlace para comprobar tu vuelo en Google Flights
// y dónde pasar tu captura, que también se abre desde el chat. Para cuántos es el precio lo dices tú, sin nada marcado
// de partida (`ParaCuantos`). Todo por claves y números: ninguna frase de un asiento.

import { useEffect, useRef, useState } from "react";
import { CAPTURA } from "../../../agent/data/tuyo.ts";
import type { Alojamiento, MediaDelTransporte, Viaje } from "../../../agent/output/viaje.ts";
import type { Impacto } from "../../../agent/scripts/impacto.ts";
import { esDeVariasBases, porBasesDe } from "../lib/bases.ts";
import { comoQuedaLaLectura, cuerpoDeLaLectura, type LecturaEnLaWeb } from "../lib/chat.ts";
import { pideALaCasa } from "../lib/cuenta.ts";
import { diaCorto, dinero, gastoDeIA } from "../lib/formato.ts";
import type { Textos } from "../lib/textos.ts";
import { ElImpacto } from "./Momentos.tsx";

type Comun = { t: Textos; idioma: string };
const error = (r: { cuerpo: Record<string, unknown> }): string =>
  typeof r.cuerpo.error === "string" ? r.cuerpo.error : "house_down";

// ---------- un alojamiento tuyo

/** La marca de uno tuyo, en su ficha: cuándo lo añadiste y lo que no cumple de lo que pediste. */
export function MarcaTuya({ t, idioma, a }: Comun & { a: Alojamiento }) {
  const x = t.tuyo;
  if (a.tuyo === undefined) return null;
  return (
    <div className="tuyo">
      <span className="pastilla pastilla--oro">{x.marca(diaCorto(a.tuyo.cuando.slice(0, 10), idioma))}</span>
      {a.tuyo.noCumple.length > 0 && (
        <>
          <p className="dato">{x.noCumple}</p>
          <ul className="tuyo__lista">
            {a.tuyo.noCumple.map((n, i) => (
              <li key={i} className="dato">
                {x.queNoCumple[n.que]?.(n.detalle) ?? n.que}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

type Candidato = { id: string; name: string; stars: number | null; score: number | null; km: number };

/**
 * Añadir uno que has encontrado: lo buscas por su nombre o su enlace, eliges, ves lo que cuesta y das tu botón. Con
 * varias bases (15.7), dices en qué base va: de partida, la más cercana a donde está, que elige la casa al añadirlo;
 * si eliges otra, se busca alrededor de esa y entra en ella. Las demás bases no se tocan.
 */
export function UnoTuyo({ t, idioma, id, viaje }: Comun & { id: string; viaje?: Viaje }) {
  const x = t.tuyo;
  const bases = viaje !== undefined && esDeVariasBases(viaje) ? porBasesDe(viaje).bases : [];
  // La base que dices; null: la más cercana a donde está.
  const [base, setBase] = useState<string | null>(null);
  const conSuBase = base === null ? {} : { base };
  const [texto, setTexto] = useState("");
  const [buscado, setBuscado] = useState<string | null>(null);
  const [candidatos, setCandidatos] = useState<Candidato[] | null>(null);
  const [elegido, setElegido] = useState<string | null>(null);
  const [impacto, setImpacto] = useState<Impacto | null>(null);
  const [estado, setEstado] = useState<"nada" | "buscando" | "mandando" | "hecho">("nada");
  const [fallo, setFallo] = useState<string | null>(null);

  const buscar = async (): Promise<void> => {
    setEstado("buscando");
    setFallo(null);
    setCandidatos(null);
    setElegido(null);
    setImpacto(null);
    const r = await pideALaCasa("POST", `viajes/${id}/alojamiento/encontrar`, { lodging: texto, ...conSuBase });
    setEstado("nada");
    if (r.estado !== 200) return setFallo(error(r));
    const lista = r.cuerpo.candidates as Candidato[];
    setBuscado(String(r.cuerpo.looked_for ?? texto));
    setCandidatos(lista);
    if (lista.length === 1) setElegido(lista[0].id);
  };
  const ver = async (): Promise<void> => {
    setFallo(null);
    const r = await pideALaCasa("POST", `viajes/${id}/impacto`, { changes: ["own_lodging"] });
    if (r.estado === 200) setImpacto(r.cuerpo.impact as Impacto);
    else setFallo(error(r));
  };
  const anadir = async (): Promise<void> => {
    setEstado("mandando");
    const r = await pideALaCasa("POST", `viajes/${id}/alojamiento/tuyo`, {
      lodging: texto,
      choice: elegido,
      ...conSuBase,
    });
    if (r.estado === 202) {
      setEstado("hecho");
      setImpacto(null);
      return window.location.reload();
    }
    setEstado("nada");
    setFallo(error(r));
  };

  return (
    <div className="grupo">
      <h2 className="titulo">{x.alojamientoTitulo}</h2>
      <p className="suave">{x.alojamientoSub}</p>
      {bases.length > 1 && (
        <label className="buscar__campo buscar__campo--ancho">
          <span className="rotulo">{x.enQueBase}</span>
          <select
            className="toque"
            value={base ?? ""}
            onChange={(e) => {
              // Otra base es otra búsqueda: lo de antes se olvida.
              setBase(e.target.value === "" ? null : e.target.value);
              setCandidatos(null);
              setElegido(null);
              setImpacto(null);
            }}
          >
            <option value="">{x.porDondeEsta}</option>
            {bases.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nombre}
              </option>
            ))}
          </select>
          <span className="dato">{x.lasDemas}</span>
        </label>
      )}
      <form
        className="tuyo__busca"
        onSubmit={(e) => {
          e.preventDefault();
          void buscar();
        }}
      >
        <input
          className="campo"
          value={texto}
          maxLength={2048}
          placeholder={x.alojamientoCampo}
          aria-label={x.alojamientoCampo}
          onChange={(e) => setTexto(e.target.value)}
        />
        <button type="submit" className="boton" disabled={estado !== "nada" || texto.trim().length < 3}>
          {estado === "buscando" ? x.buscandolo : x.buscarlo}
        </button>
      </form>
      {candidatos !== null && candidatos.length === 0 && <p className="aviso">{x.noEsta(buscado ?? texto)}</p>}
      {candidatos !== null && candidatos.length > 0 && (
        <>
          <p className="dato">{candidatos.length === 1 ? x.uno : x.elige}</p>
          <ul className="tuyo__candidatos">
            {candidatos.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className="toque tuyo__candidato"
                  aria-pressed={elegido === c.id}
                  onClick={() => {
                    setElegido(c.id);
                    setImpacto(null);
                  }}
                >
                  <b>{c.name}</b>
                  <span className="dato">
                    {[c.stars === null ? null : "★".repeat(Math.round(c.stars)), x.aKm(c.km)]
                      .filter((d) => d !== null)
                      .join(", ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {elegido !== null && impacto === null && estado === "nada" && (
            <button type="button" className="boton boton--ancho" onClick={() => void ver()}>
              {x.verQueCambia}
            </button>
          )}
        </>
      )}
      {impacto !== null && (
        <ElImpacto
          t={t}
          idioma={idioma}
          impacto={impacto}
          mandando={estado === "mandando"}
          alAdelante={() => void anadir()}
          alAhoraNo={() => setImpacto(null)}
        />
      )}
      {estado === "hecho" && <p className="dato">{x.anadido}</p>}
      {fallo !== null && <p className="aviso">{x.fallo(fallo)}</p>}
    </div>
  );
}

// ---------- los vuelos: la media y comprobarlo

/** La media de los días de alrededor: una cuenta, no un precio, con los días de los que sale. */
export function LaMedia({ t, idioma, media }: Comun & { media: MediaDelTransporte }) {
  const x = t.tuyo;
  const dias = media.dias.map((d) => diaCorto(d.sale, idioma)).join(", ");
  return (
    <div className="tuyo tuyo--media">
      <span className="pastilla">{x.media}</span>
      <p className="dato">
        {x.mediaDice(
          dinero(media.porViajero, media.moneda, idioma),
          dinero(media.total, media.moneda, idioma),
          media.dias.length,
        )}
      </p>
      <p className="dato">{x.mediaDias(dias)}</p>
    </div>
  );
}

/** Siempre se te pide comprobarlo: el enlace a un comparador con tus datos, y dónde pasar tu captura. */
export function Comprueba({
  t,
  idioma,
  id,
  enlace,
  viajeros,
}: Comun & { id: string | null; enlace: string | null; viajeros: number }) {
  const x = t.tuyo;
  return (
    <div className="grupo">
      <h2 className="titulo">{x.comprueba}</h2>
      <p className="suave">{x.compruebaDice}</p>
      {enlace !== null && (
        <a className="enlace" href={enlace} target="_blank" rel="noopener noreferrer nofollow">
          {x.compruebaEnlace}
        </a>
      )}
      {id !== null && <TuCaptura t={t} idioma={idioma} id={id} viajeros={viajeros} />}
    </div>
  );
}

type Lectura = LecturaEnLaWeb;

/** Lee un archivo como el texto que lleva dentro, sin su cabecera: lo que la casa recibe. */
const enTexto = (archivo: File): Promise<string> =>
  new Promise((bien, mal) => {
    const r = new FileReader();
    r.onload = () => bien(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => mal(r.error);
    r.readAsDataURL(archivo);
  });

/** Cuántos viajáis, si no se sabe ya: se pregunta a la casa por el transporte del viaje. */
function useViajeros(id: string, dados?: number): number {
  const [viajeros, setViajeros] = useState(dados ?? 1);
  useEffect(() => {
    if (dados !== undefined) return setViajeros(dados);
    void pideALaCasa("GET", `viajes/${id}/transporte`).then((r) => {
      const n = (r.cuerpo.transport as { travellers?: unknown } | undefined)?.travellers;
      if (r.estado === 200 && typeof n === "number") setViajeros(n);
    });
  }, [dados, id]);
  return viajeros;
}

/**
 * Para cuántos es el precio de tu captura, si ella no lo dice: lo dices tú, y nada va marcado de partida (1-dic). Un
 * segundo toque en el marcado lo desmarca.
 */
export function ParaCuantos({
  t,
  id,
  viajeros: dados,
  valor,
  alCambiar,
}: Comun & { id: string; viajeros?: number; valor: number | null; alCambiar: (n: number | null) => void }) {
  const x = t.tuyo;
  const viajeros = useViajeros(id, dados);
  const toca = (n: number): void => alCambiar(valor === n ? null : n);
  return (
    <div className="tuyo__pesos">
      <span className="dato">{x.paraCuantos}</span>
      <button type="button" className="toque" aria-pressed={valor === 1} onClick={() => toca(1)}>
        {x.porPersona}
      </button>
      {viajeros > 1 && (
        <button type="button" className="toque" aria-pressed={valor === viajeros} onClick={() => toca(viajeros)}>
          {x.paraTodos(viajeros)}
        </button>
      )}
      <span className="dato tuyo__si">{x.paraCuantosSi}</span>
    </div>
  );
}

/**
 * Tu captura de un vuelo: la mandas (se guarda solo para ti, sin leerla ni gastar), ves lo que costaría leerla y, con
 * tu botón, se lee; si casa con tu viaje, entra como tu vuelo. Va en el transporte y en el chat.
 */
export function TuCaptura({
  t,
  idioma,
  id,
  viajeros: dados,
  corta = false,
}: Comun & { id: string; viajeros?: number; corta?: boolean }) {
  const x = t.tuyo;
  const archivo = useRef<HTMLInputElement>(null);
  // Sin nada marcado de partida: si tu captura no dice para cuántos es el precio, lo dices tú.
  const [paraCuantos, setParaCuantos] = useState<number | null>(null);
  const [n, setN] = useState<number | null>(null);
  const [impacto, setImpacto] = useState<Impacto | null>(null);
  const [cadaLectura, setCadaLectura] = useState<number | null>(null);
  const [estado, setEstado] = useState<"nada" | "subiendo" | "mandando" | "leyendo">("nada");
  const [lectura, setLectura] = useState<Lectura | null>(null);
  // Si lo que se ve es lo que había al abrir (una lectura de antes) o lo que acaba de pasar.
  const [alAbrir, setAlAbrir] = useState(true);
  const [fallo, setFallo] = useState<string | null>(null);

  // Al abrir, lo que aún te toca de tu última captura: si se está leyendo, se sigue; si se paró o no entró, se dice,
  // también tras un reinicio, con su botón de pedirla otra vez si se puede.
  useEffect(() => {
    let vivo = true;
    void pideALaCasa("GET", `viajes/${id}/transporte/tuyo`).then((g) => {
      const l = (g.cuerpo.reading ?? null) as Lectura | null;
      if (!vivo || g.estado !== 200 || comoQuedaLaLectura(l, true).frase === null) return;
      setLectura(l);
      if (l?.state === "working") setEstado("leyendo");
    });
    return () => {
      vivo = false;
    };
  }, [id]);

  // Mientras se lee, se pregunta cómo va.
  useEffect(() => {
    if (estado !== "leyendo") return;
    const r = setInterval(() => {
      void pideALaCasa("GET", `viajes/${id}/transporte/tuyo`).then((g) => {
        const l = g.cuerpo.reading as Lectura | null;
        if (g.estado !== 200 || l === null || l.state === "working") return;
        setLectura(l);
        setAlAbrir(false);
        setEstado("nada");
        if (l.state === "in_trip") window.setTimeout(() => window.location.reload(), 1500);
      });
    }, 2000);
    return () => clearInterval(r);
  }, [estado, id]);

  const subir = async (f: File): Promise<void> => {
    setFallo(null);
    setLectura(null);
    setImpacto(null);
    if (f.size > CAPTURA.bytes) return setFallo("too_large");
    if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) return setFallo("bad_type");
    setEstado("subiendo");
    const r = await pideALaCasa("POST", `viajes/${id}/transporte/captura`, {
      image: { type: f.type, data: await enTexto(f) },
    });
    setEstado("nada");
    if (r.estado !== 201) return setFallo(error(r));
    await verLoQueCuesta(r.cuerpo.screenshot as number);
  };
  /** Lo que costaría leer la captura `m`: lo que cambia y cada lectura, antes de tu botón. */
  const verLoQueCuesta = async (m: number): Promise<void> => {
    setN(m);
    const [imp, cada] = await Promise.all([
      pideALaCasa("POST", `viajes/${id}/impacto`, { changes: ["flight"] }),
      pideALaCasa("GET", `viajes/${id}/transporte/tuyo`),
    ]);
    if (imp.estado === 200) setImpacto(imp.cuerpo.impact as Impacto);
    setCadaLectura(typeof cada.cuerpo.each_usd === "number" ? cada.cuerpo.each_usd : null);
  };
  const leer = async (): Promise<void> => {
    if (n === null) return;
    setEstado("mandando");
    const r = await pideALaCasa("POST", `viajes/${id}/transporte/tuyo`, cuerpoDeLaLectura(n, paraCuantos));
    if (r.estado === 202) {
      setImpacto(null);
      setLectura(null);
      return setEstado("leyendo");
    }
    setEstado("nada");
    setFallo(error(r));
  };

  const queda = comoQuedaLaLectura(lectura, alAbrir);

  return (
    <div className="tuyo tuyo--captura" data-corta={corta}>
      {!corta && <span className="rotulo">{x.captura}</span>}
      <ParaCuantos t={t} idioma={idioma} id={id} viajeros={dados} valor={paraCuantos} alCambiar={setParaCuantos} />
      {!corta && <span className="dato">{x.capturaCampo}</span>}
      <label className="boton boton--chico tuyo__archivo" data-apagado={estado !== "nada"}>
        {x.elegir}
        <input
          ref={archivo}
          className="tuyo__oculto"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={estado !== "nada"}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f !== undefined) void subir(f);
            e.target.value = "";
          }}
        />
      </label>
      {estado === "subiendo" && <p className="dato">{x.subiendo}</p>}
      {impacto !== null && n !== null && (
        <>
          <p className="dato">
            {x.leerla}
            {cadaLectura === null ? "" : `: ${gastoDeIA(cadaLectura, idioma)}`}
          </p>
          <ElImpacto
            t={t}
            idioma={idioma}
            impacto={impacto}
            mandando={estado === "mandando"}
            alAdelante={() => void leer()}
            alAhoraNo={() => {
              setImpacto(null);
              setN(null);
            }}
          />
        </>
      )}
      {estado === "leyendo" && <p className="dato">{x.leyendo}</p>}
      {queda.frase === "leida" && <p className="dato">{x.leida}</p>}
      {lectura !== null && queda.frase === "no_casa" && (
        <>
          <p className="aviso">{x.noCasa}</p>
          <ul className="tuyo__lista">
            {lectura.why_not.map((k) => (
              <li key={k} className="dato">
                {x.porQueNo[k] ?? k}
              </li>
            ))}
          </ul>
        </>
      )}
      {queda.frase === "no_entro" && (
        <>
          <p className="aviso">{x.noEntro}</p>
          <p className="dato">{x.porQueNoEntro[queda.noEntro ?? "house"] ?? x.porQueNoEntro.house}</p>
        </>
      )}
      {queda.frase === "paro" && <p className="aviso">{queda.otraVez ? x.paroOtraVez : x.paro}</p>}
      {lectura !== null && queda.otraVez && impacto === null && estado === "nada" && (
        <div className="pie-columna">
          <button type="button" className="boton boton--chico" onClick={() => void verLoQueCuesta(lectura.screenshot)}>
            {x.otraVez}
          </button>
          <span className="dato">{x.otraVezGasta}</span>
        </div>
      )}
      {queda.frase !== null && lectura?.read?.text_asks_something === true && <p className="aviso">{x.preguntaAlgo}</p>}
      {fallo !== null && <p className="aviso">{x.fallo(fallo)}</p>}
    </div>
  );
}

/** La marca de tu vuelo, en el transporte: de tu captura, con su fecha. */
export function VueloTuyo({ t, idioma, cuando }: Comun & { cuando: string }) {
  return <span className="pastilla pastilla--oro">{t.tuyo.vueloTuyo(diaCorto(cuando.slice(0, 10), idioma))}</span>;
}
