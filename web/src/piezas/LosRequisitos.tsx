"use client";

// El motor de los requisitos, suelto (17.2): tus papeles sin un viaje entero. Lo que pide (los pasaportes y las edades
// de quienes viajan, a dónde y cuándo), dentro de la forma común de una consulta (`MotorSuelto.tsx`), y lo que sale:
// la tabla de los papeles como se enseña en un viaje (`TusPapeles`), con sus fuentes oficiales y sus fechas. Su botón
// gasta, y nada empieza sin él. Sin nombres: solo pasaportes, edades, países y fechas.

import { useEffect, useMemo, useState } from "react";
import { REQUISITOS } from "../../../agent/data/acciones.ts";
import { MONEDA_DE } from "../../../agent/data/monedas.ts";
import type { Respuestas } from "../../../agent/scripts/empezar.ts";
import { diaCorto } from "../lib/formato.ts";
import { motorDeLaWeb, type Consulta } from "../lib/motores.ts";
import { pedirLaConsulta, useConsulta, useTusConsultas } from "../lib/usarMotores.ts";
import { pedidoDeLosRequisitos, type PedidoDeLaWeb } from "../lib/requisitos.ts";
import type { Textos } from "../lib/textos.ts";
import { QuienesViajan } from "./Empezar.tsx";
import { PantallaDeLaConsulta } from "./MotorSuelto.tsx";
import { TusPapeles } from "./Pantallas.tsx";

type Comun = { t: Textos; idioma: string };

const MOTOR = motorDeLaWeb("requirements")!;

/** Los países, con su nombre en el idioma de quien mira. */
function usePaises(idioma: string): { codigo: string; nombre: string }[] {
  return useMemo(() => {
    const nombres = new Intl.DisplayNames(idioma, { type: "region" });
    return [...MONEDA_DE.keys()]
      .map((codigo) => ({ codigo, nombre: nombres.of(codigo) ?? codigo }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, idioma));
  }, [idioma]);
}

/** Lo que pediste en una consulta, en palabras: quién viaja, a dónde y cuándo. */
function LoPedido({ t, idioma, c }: Comun & { c: Consulta }) {
  const x = t.motores;
  const a = c.asked as Partial<PedidoDeLaWeb>;
  const pais = useMemo(() => new Intl.DisplayNames(idioma, { type: "region" }), [idioma]);
  const nombre = (codigo: string): string => pais.of(codigo) ?? codigo;
  return (
    <dl className="consulta__pedido">
      {Array.isArray(a.passports) && (
        <div>
          <dt className="dato">{x.pedido.passports}</dt>
          <dd>{a.passports.map(nombre).join(", ")}</dd>
        </div>
      )}
      {Array.isArray(a.children) && a.children.length > 0 && (
        <div>
          <dt className="dato">{x.pedido.children}</dt>
          <dd>{a.children.map((e) => t.preguntas.anos(e)).join(", ")}</dd>
        </div>
      )}
      {Array.isArray(a.countries) && (
        <div>
          <dt className="dato">{x.pedido.countries}</dt>
          <dd>{a.countries.map(nombre).join(", ")}</dd>
        </div>
      )}
      {a.dates !== undefined && (
        <div>
          <dt className="dato">{x.pedido.dates}</dt>
          <dd>
            {diaCorto(a.dates.check_in, idioma)} → {diaCorto(a.dates.check_out, idioma)}
          </dd>
        </div>
      )}
    </dl>
  );
}

type Props = Comun & {
  /** Lo dicho para empezar: el sitio del mapa, las fechas y, si ya los dijiste, quién viaja y con qué pasaporte. */
  inicial: Respuestas;
  /** El número de tu consulta, si ya la pediste. */
  n: number | null;
  /** Tu botón dio su número: la pantalla pasa a esa consulta. */
  alPedida: (n: number, r: Respuestas) => void;
  /** «Hacer el viaje entero con esto»: con lo dicho aquí, o con lo pedido en la consulta. */
  alEntero: (c: Consulta | null, r: Respuestas) => void;
  /** Pedirla otra vez, con lo mismo para cambiarlo. */
  alOtraVez: (r: Respuestas) => void;
  /** Lo que vas diciendo, para que la página lo guarde si buscas otro sitio en la barra. */
  alCambiar?: (r: Respuestas) => void;
  /** La consulta, cuando llega: la página lleva el mapa y la barra a su sitio y sus fechas. */
  alConsulta?: (c: Consulta) => void;
  alVolver: () => void;
};

export function LosRequisitos({
  t,
  idioma,
  inicial,
  n,
  alPedida,
  alEntero,
  alOtraVez,
  alCambiar,
  alConsulta,
  alVolver,
}: Props) {
  const x = t.motores;
  const c = useConsulta(n === null ? null : MOTOR, n);
  const tuyas = useTusConsultas(n === null);
  const paises = usePaises(idioma);
  const [r, setR] = useState<Respuestas>(inicial);
  const [destino, setDestino] = useState<string>(inicial.destino.pais ?? "");
  const [otros, setOtros] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const pon = (cambio: Partial<Respuestas>): void => setR((antes) => ({ ...antes, ...cambio }));
  useEffect(() => alCambiar?.(r), [r]);
  const llegada = c !== undefined && c !== null ? `${c.engine}|${c.n}` : null;
  useEffect(() => {
    if (c !== undefined && c !== null) alConsulta?.(c);
  }, [llegada]);
  const hoy = new Date().toISOString().slice(0, 10);
  const listo = pedidoDeLosRequisitos(r, destino, otros, hoy);

  const pulsa = async (): Promise<void> => {
    if (!("pedido" in listo) || ocupado) return;
    setOcupado(true);
    setFallo(null);
    const dado = await pedirLaConsulta(MOTOR, listo.pedido as unknown as Record<string, unknown>);
    setOcupado(false);
    if ("fallo" in dado) return setFallo(x.fallo(dado.fallo));
    alPedida(dado.n, r);
  };

  const elPais = (valor: string, etiqueta: string, alCambiar: (codigo: string) => void) => (
    <select className="toque" aria-label={etiqueta} value={valor} onChange={(ev) => alCambiar(ev.target.value)}>
      <option value="" disabled>
        {t.empezar.paisSinDecir}
      </option>
      {/* Un país que no está en la lista (lo dio el sitio del mapa) se enseña igual: no se cambia por otro. */}
      {valor !== "" && !paises.some((p) => p.codigo === valor) && (
        <option value={valor}>{new Intl.DisplayNames(idioma, { type: "region" }).of(valor) ?? valor}</option>
      )}
      {paises.map((p) => (
        <option key={p.codigo} value={p.codigo}>
          {p.nombre}
        </option>
      ))}
    </select>
  );

  const formulario = (
    <div className="preguntas">
      <div className="toques" role="group" aria-label={x.destino}>
        <span className="rotulo">{x.destino}</span>
        <div className="cabecera__linea">{elPais(destino, x.destino, setDestino)}</div>
      </div>
      <div className="toques" role="group" aria-label={x.otrosPaises}>
        <span className="rotulo">{x.otrosPaises}</span>
        <div className="cabecera__linea">
          {otros.map((p, i) => (
            <span key={i} className="cabecera__linea">
              {elPais(p, x.otrosPaises, (codigo) => setOtros(otros.map((o, j) => (j === i ? codigo : o))))}
              <button
                type="button"
                className="toque"
                aria-label={x.quitar(p)}
                onClick={() => setOtros(otros.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </span>
          ))}
          {otros.length < 4 && (
            <button type="button" className="toque" onClick={() => setOtros([...otros, ""])}>
              {x.otroPais}
            </button>
          )}
        </div>
      </div>
      <div className="toques" role="group" aria-label={x.pedido.dates}>
        <span className="rotulo">{x.pedido.dates}</span>
        <div className="cabecera__linea">
          <label className="consulta__fecha">
            <span className="dato">{x.desde}</span>
            <input
              className="campo"
              type="date"
              min={hoy}
              value={r.entrada}
              onChange={(ev) => pon({ entrada: ev.target.value })}
            />
          </label>
          <label className="consulta__fecha">
            <span className="dato">{x.hasta}</span>
            <input
              className="campo"
              type="date"
              min={r.entrada || hoy}
              value={r.salida}
              onChange={(ev) => pon({ salida: ev.target.value })}
            />
          </label>
        </div>
      </div>
      <QuienesViajan t={t} idioma={idioma} r={r} pon={pon} sinHabitaciones />
    </div>
  );

  const falta =
    "falta" in listo ? (listo.falta === "demasiados" ? x.demasiados(REQUISITOS.viajeros) : x[listo.falta]) : null;
  return (
    <PantallaDeLaConsulta
      t={t}
      idioma={idioma}
      motor={MOTOR}
      n={n}
      donde={(c?.place?.name ?? (n === null ? r.destino.nombre : null)) || null}
      consulta={c}
      loQuePides={
        n === null ? formulario : c !== undefined && c !== null ? <LoPedido t={t} idioma={idioma} c={c} /> : null
      }
      resultado={
        c?.papers !== undefined && c.papers !== null ? <TusPapeles t={t} idioma={idioma} papeles={c.papers} /> : null
      }
      boton={{
        coste: tuyas?.each.requirements,
        listo: "pedido" in listo,
        falta,
        fallo,
        ocupado,
        alPulsar: () => void pulsa(),
      }}
      alOtraVez={() => alOtraVez(r)}
      alEntero={c !== undefined && c !== null ? () => alEntero(c, r) : null}
      enTuViaje={
        c !== undefined && c !== null && c.trips.length > 0
          ? `/plan?trip=${c.trips[c.trips.length - 1]}&at=trip&tab=notes${idioma === "es" ? "&lang=es" : ""}`
          : null
      }
      alVolver={alVolver}
    />
  );
}
