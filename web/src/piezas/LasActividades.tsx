"use client";

// El motor de las actividades, suelto (17.4): qué ver en un sitio, sin un viaje entero. Lo que pide (el sitio del
// mapa, cuándo, quiénes, qué buscas y tu ritmo), dentro de la forma común de una consulta (`MotorSuelto.tsx`), y lo
// que sale: tus días como en un viaje, con las mismas piezas (`Dias`, con cada parada, su entrada y su horario), sin
// lo que es de un viaje (dónde duermes, cómo llegas, el presupuesto); lo que no merece tu tiempo, con su porqué; y lo
// que falta para lo que buscas. El ritmo, quitar y mover una parada se hacen aquí, al instante y sin gastar: no se
// guardan en la casa ni dejan una versión. Su botón gasta, y nada empieza sin él.

import { useEffect, useMemo, useState } from "react";
import { MONEDA_DE } from "../../../agent/data/monedas.ts";
import { RITMOS, type Dia, type Parada, type Ritmo } from "../../../agent/output/viaje.ts";
import type { Respuestas } from "../../../agent/scripts/empezar.ts";
import { cierraEnElViaje } from "../../../agent/scripts/capa_entradas.ts";
import { fechasDe, repartir } from "../../../agent/scripts/ritmo.ts";
import { comoUnViaje, loQueMira, pedidoDeLasActividades, type PedidoDeLaWeb } from "../lib/actividades.ts";
import { monedaDelNavegador } from "../lib/empezar.ts";
import { diaCorto } from "../lib/formato.ts";
import { motorDeLaWeb, type Consulta } from "../lib/motores.ts";
import { pedirLaConsulta, useConsulta, useTusConsultas } from "../lib/usarMotores.ts";
import type { Textos } from "../lib/textos.ts";
import { LoQueBuscas, QuienesViajan, Una } from "./Empezar.tsx";
import { PantallaDeLaConsulta } from "./MotorSuelto.tsx";
import { Dias } from "./Pantallas.tsx";

type Comun = { t: Textos; idioma: string };

const MOTOR = motorDeLaWeb("activities")!;

/** Lo que se pinta en el mapa: las paradas y tus días como los tienes, con tu ritmo y tus cambios. */
export type VistaDeLasActividades = { paradas: Parada[]; dias: Dia[] };

/** Lo que pediste en una consulta, en palabras: cuándo, quiénes, qué buscas y tu ritmo. */
function LoPedido({ t, idioma, c }: Comun & { c: Consulta }) {
  const x = t.motores;
  const a = c.asked as Partial<PedidoDeLaWeb>;
  return (
    <dl className="consulta__pedido">
      {a.dates !== undefined && (
        <div>
          <dt className="dato">{x.pedido.dates}</dt>
          <dd>
            {diaCorto(a.dates.check_in, idioma)} → {diaCorto(a.dates.check_out, idioma)}
          </dd>
        </div>
      )}
      {a.travellers !== undefined && (
        <div>
          <dt className="dato">{x.pedido.travellers}</dt>
          <dd>
            {t.vistazo.adultos(a.travellers.adults)}, {t.vistazo.ninos(a.travellers.children)}
          </dd>
        </div>
      )}
      {Array.isArray(a.looking_for) && (
        <div>
          <dt className="dato">{x.pedido.looking_for}</dt>
          <dd>{a.looking_for.length > 0 ? a.looking_for.join(", ") : x.actividades.nadaEnConcreto}</dd>
        </div>
      )}
      {a.pace !== undefined && (
        <div>
          <dt className="dato">{x.pedido.pace}</dt>
          <dd>{t.viaje.ritmos[a.pace]}</dd>
        </div>
      )}
    </dl>
  );
}

type Props = Comun & {
  /** Lo dicho para empezar: el sitio del mapa, las fechas y, si ya los dijiste, quiénes, qué buscas y tu ritmo. */
  inicial: Respuestas;
  /** El número de tu consulta, si ya la pediste. */
  n: number | null;
  /** El día abierto y la parada abierta, que comparte con el mapa. */
  dia: number | null;
  parada: string | null;
  alDia: (d: number | null) => void;
  aLaParada: (id: string | null) => void;
  /** Lo que se pinta en el mapa, cuando hay días; null si no los hay. */
  alPintar: (v: VistaDeLasActividades | null) => void;
  alPedida: (n: number, r: Respuestas) => void;
  alEntero: (c: Consulta | null, r: Respuestas) => void;
  alOtraVez: (r: Respuestas) => void;
  alCambiar?: (r: Respuestas) => void;
  alConsulta?: (c: Consulta) => void;
  alVolver: () => void;
};

export function LasActividades(p: Props) {
  const { t, idioma, inicial, n } = p;
  const x = t.motores;
  const c = useConsulta(n === null ? null : MOTOR, n);
  const tuyas = useTusConsultas(n === null);
  const [r, setR] = useState<Respuestas>(inicial);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const pon = (cambio: Partial<Respuestas>): void => setR((antes) => ({ ...antes, ...cambio }));
  // Tu moneda, la de tu navegador si aún no la has dicho: en ella ves los precios, como al empezar un viaje.
  useEffect(() => {
    if (r.moneda === null) pon({ moneda: monedaDelNavegador(navigator.language) });
  }, []);
  useEffect(() => p.alCambiar?.(r), [r]);
  const llegada = c !== undefined && c !== null ? `${c.engine}|${c.n}` : null;
  useEffect(() => {
    if (c !== undefined && c !== null) p.alConsulta?.(c);
  }, [llegada]);
  const hoy = new Date().toISOString().slice(0, 10);
  const listo = pedidoDeLasActividades(r, hoy);
  const mira = loQueMira(r.entrada, r.salida);

  // Tus días: se reparten aquí, al instante, con tu ritmo y lo que quitas o mueves, desde el centro del sitio.
  const a = c?.activities ?? null;
  const viaje = useMemo(() => (a === null ? null : comoUnViaje(a)), [a]);
  const [ritmo, setRitmo] = useState<Ritmo | null>(null);
  const [quitadas, setQuitadas] = useState<string[]>([]);
  const [anadidas, setAnadidas] = useState<string[]>([]);
  const [fijadas, setFijadas] = useState<Record<string, number>>({});
  const suRitmo: Ritmo = ritmo ?? viaje?.ritmo ?? "normal";
  const reparto = useMemo(() => {
    if (viaje === null) return { dias: [], fuera: [], porQue: {} };
    const fechas = fechasDe(viaje.entrada, viaje.salida);
    const cambios = { quitadas, anadidas, fijadas };
    return repartir(viaje.paradas, fechas, suRitmo, viaje.destino.punto, cambios, undefined, cierraEnElViaje(viaje));
  }, [viaje, suRitmo, quitadas, anadidas, fijadas]);
  useEffect(() => {
    p.alPintar(viaje === null || viaje.paradas.length === 0 ? null : { paradas: viaje.paradas, dias: reparto.dias });
  }, [viaje, reparto]);
  useEffect(() => () => p.alPintar(null), []);

  const pulsa = async (): Promise<void> => {
    if (!("pedido" in listo) || ocupado) return;
    setOcupado(true);
    setFallo(null);
    const dado = await pedirLaConsulta(MOTOR, listo.pedido as unknown as Record<string, unknown>);
    setOcupado(false);
    if ("fallo" in dado) return setFallo(x.fallo(dado.fallo));
    p.alPedida(dado.n, r);
  };

  // Las monedas, con su nombre en el idioma de quien mira.
  const monedas = useMemo(() => {
    const nombres = new Intl.DisplayNames(idioma, { type: "currency" });
    return [...new Set(MONEDA_DE.values())]
      .map((codigo) => ({ codigo, nombre: nombres.of(codigo) ?? codigo }))
      .sort((m, o) => m.codigo.localeCompare(o.codigo));
  }, [idioma]);

  const formulario = (
    <div className="preguntas">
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
      <QuienesViajan t={t} idioma={idioma} r={r} pon={pon} sinHabitaciones sinPasaportes />
      <LoQueBuscas t={t} buscas={r.buscas} alCambiar={(buscas) => pon({ buscas })} />
      <Una
        titulo={t.viaje.ritmo}
        opciones={RITMOS.map((valor) => ({ valor, texto: t.viaje.ritmos[valor] }))}
        valor={r.ritmo ?? "normal"}
        alElegir={(ritmo) => pon({ ritmo })}
      />
      <label className="toques">
        <span className="rotulo">{t.empezar.moneda}</span>
        <select
          className="toque toque--ancho"
          value={r.moneda ?? ""}
          onChange={(ev) => pon({ moneda: ev.target.value })}
        >
          <option value="" disabled>
            {t.empezar.monedaSinDecir}
          </option>
          {monedas.map((m) => (
            <option key={m.codigo} value={m.codigo}>
              {m.codigo}, {m.nombre}
            </option>
          ))}
        </select>
      </label>
      <p className="dato">{x.actividades.loQueMira(mira.sitios, mira.entradas, mira.veces)}</p>
    </div>
  );

  const falta =
    "falta" in listo
      ? listo.falta === "sinSitio"
        ? x.actividades.sinSitio
        : listo.falta === "sinMoneda"
          ? x.actividades.sinMoneda
          : x[listo.falta]
      : null;

  const resultado =
    a === null || viaje === null ? null : a.falta === "no_sights" ? (
      <div className="grupo">
        <p className="aviso">{x.actividades.sinSitios}</p>
      </div>
    ) : (
      <>
        <div className="grupo">
          <p className="dato">{x.actividades.desdeElCentro(a.destino.nombre)}</p>
          {a.entradas.falta !== null && (
            <p className="aviso">{x.actividades.sinEntradas[a.entradas.falta] ?? x.actividades.sinEntradas.failed}</p>
          )}
          {a.sinFotos && <p className="dato">{x.actividades.sinFotos}</p>}
        </div>
        <Dias
          t={t}
          idioma={idioma}
          viaje={viaje}
          reparto={reparto}
          pestana="days"
          dia={p.dia}
          ritmo={suRitmo}
          manera="best_value"
          parada={p.parada}
          quitadas={quitadas}
          anadidas={anadidas}
          fijadas={fijadas}
          aLaPestana={() => {}}
          alDia={(d) => {
            p.alDia(d);
            p.aLaParada(null);
          }}
          alRitmo={setRitmo}
          aLaManera={() => {}}
          aLaParada={(id) => p.aLaParada(p.parada === id ? null : id)}
          alAlojamiento={() => {}}
          alQuitar={(id) => {
            setQuitadas((q) => [...q.filter((y) => y !== id), id]);
            setAnadidas((s) => s.filter((y) => y !== id));
            setFijadas(({ [id]: _, ...resto }) => resto);
            p.aLaParada(null);
          }}
          alAnadir={(id) => {
            setQuitadas((q) => q.filter((y) => y !== id));
            setAnadidas((s) => [...s.filter((y) => y !== id), id]);
          }}
          alReponer={(id) => setQuitadas((q) => q.filter((y) => y !== id))}
          alMover={(id, d) => {
            setFijadas((f) => ({ ...f, [id]: d }));
            p.alDia(d);
          }}
        />
        {a.noVan.length > 0 && (
          <div className="grupo">
            <h2 className="titulo">{x.actividades.noVan(a.noVan.length)}</h2>
            <ul className="consulta__lista">
              {a.noVan.map((s) => (
                <li key={s.id}>
                  <b>{s.nombre}</b>
                  <span className="suave">{s.porQue}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {a.echaEnFalta.length > 0 && (
          <div className="grupo">
            <h2 className="titulo">{x.actividades.echaEnFalta}</h2>
            <ul className="consulta__lista">
              {a.echaEnFalta.map((m) => (
                <li key={m.what}>
                  <b>{m.what}</b>
                  <span className="suave">{m.why}</span>
                </li>
              ))}
            </ul>
            <p className="dato">{x.actividades.echaEnFaltaTexto}</p>
          </div>
        )}
        <p className="dato">{x.actividades.alViaje}</p>
      </>
    );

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
      resultado={resultado}
      boton={{
        coste: tuyas?.each.activities,
        listo: "pedido" in listo,
        falta,
        fallo,
        ocupado,
        alPulsar: () => void pulsa(),
      }}
      alOtraVez={() => p.alOtraVez(r)}
      alEntero={c !== undefined && c !== null && c.place !== null ? () => p.alEntero(c, r) : null}
      enTuViaje={
        c !== undefined && c !== null && c.trips.length > 0
          ? `/plan?trip=${c.trips[c.trips.length - 1]}&at=trip${idioma === "es" ? "&lang=es" : ""}`
          : null
      }
      alVolver={p.alVolver}
    />
  );
}
