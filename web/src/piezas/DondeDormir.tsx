"use client";

// El motor del alojamiento, suelto (17.3): dónde dormir sin un viaje entero. Lo que pide (el sitio del mapa, cuándo,
// quiénes van y en cuántas habitaciones, la moneda y tus gustos, con los mismos mandos que al empezar un viaje y que
// en la ficha de un alojamiento), dentro de la forma común de una consulta (`MotorSuelto.tsx`), y lo que sale: cada
// alojamiento con su precio para esas noches y ese grupo, su ficha como en un viaje (`Ficha`, sin las maneras ni los
// totales con vuelo), y lo que se quedó fuera de los mínimos y por qué. Su botón gasta, y nada empieza sin él.

import { useEffect, useMemo, useState } from "react";
import { ALOJAMIENTO_SUELTO } from "../../../agent/data/acciones.ts";
import { FINALISTAS } from "../../../agent/data/cribas.ts";
import { MONEDA_DE } from "../../../agent/data/monedas.ts";
import { SIN_MIRAR_POR, type DelAlojamiento } from "../../../agent/output/alojamiento_suelto.ts";
import type { GustoMarcado } from "../../../agent/scripts/alojamiento.ts";
import type { Respuestas } from "../../../agent/scripts/empezar.ts";
import { pedidoDelAlojamiento, type PedidoDelAlojamiento } from "../lib/alojamiento_suelto.ts";
import { diaCorto, dinero } from "../lib/formato.ts";
import { motorDeLaWeb, type Consulta } from "../lib/motores.ts";
import type { Textos } from "../lib/textos.ts";
import { pedirLaConsulta, useConsulta, useTusConsultas } from "../lib/usarMotores.ts";
import { MarcarGustos } from "./Alojamiento.tsx";
import { QuienesViajan } from "./Empezar.tsx";
import { PantallaDeLaConsulta } from "./MotorSuelto.tsx";
import { Ficha } from "./Pantallas.tsx";

type Comun = { t: Textos; idioma: string };

const MOTOR = motorDeLaWeb("lodging")!;

/** Las monedas que conoce la casa, una vez cada una, por orden. */
const MONEDAS = [...new Set(MONEDA_DE.values())].sort();

/**
 * Lo que pediste en una búsqueda, en palabras: dónde, cuándo, quiénes, con qué pasaporte sale el precio, en qué moneda
 * y lo que te importa (o que nada en concreto).
 */
function LoPedido({ t, idioma, c }: Comun & { c: Consulta }) {
  const x = t.motores.alojamiento;
  const a = c.asked as Partial<PedidoDelAlojamiento>;
  const gustos = (a.tastes ?? []).filter((g) => g.weight !== "indifferent");
  return (
    <dl className="consulta__pedido">
      {a.where !== undefined && (
        <div>
          <dt className="dato">{x.pedido.where}</dt>
          <dd>{c.place?.name ?? a.where.name}</dd>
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
      {a.who !== undefined && (
        <div>
          <dt className="dato">{x.pedido.who}</dt>
          <dd>{x.quienes(a.who.adults, a.who.children.length, a.who.rooms)}</dd>
        </div>
      )}
      {a.who !== undefined && /^[A-Z]{2}$/.test(a.who.passport) && (
        <div>
          <dt className="dato">{x.pedido.passport}</dt>
          <dd>{new Intl.DisplayNames(idioma, { type: "region" }).of(a.who.passport) ?? a.who.passport}</dd>
        </div>
      )}
      {a.who !== undefined && /^[A-Z]{3}$/.test(a.who.currency) && (
        <div>
          <dt className="dato">{x.pedido.currency}</dt>
          <dd>{a.who.currency}</dd>
        </div>
      )}
      <div>
        <dt className="dato">{x.pedido.tastes}</dt>
        <dd>
          {gustos.length === 0
            ? t.motores.actividades.nadaEnConcreto
            : gustos
                .map((g) => `${t.alojamiento.cosas[g.thing] ?? g.thing}: ${t.alojamiento.pesos[g.weight]}`)
                .join(", ")}
        </dd>
      </div>
    </dl>
  );
}

/** Lo que sale: la lista, con lo que se vio al buscar y lo que se quedó fuera; o la ficha del que abriste. */
function LoQueSale({
  t,
  idioma,
  d,
  abierta,
  alAbrir,
}: Comun & { d: DelAlojamiento; abierta: string | null; alAbrir: (id: string | null) => void }) {
  const x = t.motores.alojamiento;
  const a = d.lodgings.find((l) => l.id === abierta) ?? null;
  if (a !== null)
    return (
      <div className="grupo">
        <Ficha
          t={t}
          idioma={idioma}
          a={a}
          nochesDelViaje={d.stay.nights}
          alVolver={() => alAbrir(null)}
          volver={x.aLaLista}
        />
        {a.unknown_musts.length > 0 && (
          <p className="dato">{x.sinSaber(a.unknown_musts.map((c) => t.alojamiento.cosas[c] ?? c).join(", "))}</p>
        )}
        <p className="dato">{x.sinZona}</p>
      </div>
    );
  const f = d.found;
  const fuera = d.left_out;
  return (
    <>
      <div className="grupo">
        <h2 className="titulo">{x.lista}</h2>
        <p className="dato">{x.encontrados(f.devueltos, f.pasan, f.conPrecio)}</p>
        <p className="dato">
          {x.minimos(f.minimos.nota, f.minimos.opiniones, f.minimos.estrellas)}
          {f.bajados ? ` ${x.bajados}` : ""}
          {f.ensanchado ? ` ${x.ensanchado}` : ""}
        </p>
        {d.none !== null ? (
          <p className="aviso">{x.ninguno[d.none]}</p>
        ) : (
          <>
            <p className="dato">{x.mirados(d.looked, d.lodgings.length)}</p>
            <ul className="dormir-suelto">
              {d.lodgings.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    className="dormir-suelto__uno"
                    data-novale={l.descartado != null}
                    onClick={() => alAbrir(l.id)}
                  >
                    <span className="dormir-suelto__nombre">
                      <b>{l.nombre}</b>
                      <span className="dato">
                        {[
                          l.estrellas !== null && l.estrellas > 0 ? t.ficha.estrellas(l.estrellas) : null,
                          l.nota !== null && l.opiniones !== null ? t.ficha.nota(l.nota, l.opiniones) : null,
                        ]
                          .filter((s) => s !== null)
                          .join(", ")}
                      </span>
                      {l.descartado != null ? (
                        <span className="dato dormir-suelto__novale">{t.dormir.noVale}</span>
                      ) : l.comoEs.length === 0 ? (
                        <span className="dato">{x.sinMirar}</span>
                      ) : (
                        l.puntos != null && <span className="dato">{t.dormir.puntos(l.puntos)}</span>
                      )}
                    </span>
                    <span className="dormir-suelto__precio">
                      <b>{dinero(l.precio.total, l.precio.moneda, idioma)}</b>
                      <span className="dato">{x.verFicha}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="dato">{x.precioDe(d.stay.nights)}</p>
            <p className="dato">{x.sinZona}</p>
          </>
        )}
        {d.without_price > 0 && <p className="dato">{x.sinPrecio(d.without_price)}</p>}
        {(d.not_asked ?? 0) > 0 && <p className="dato">{x.sinPedir(d.not_asked ?? 0, ALOJAMIENTO_SUELTO.precios)}</p>}
      </div>
      {fuera.total > 0 && (
        <details className="grupo dormir-suelto__fuera">
          <summary className="rotulo">{x.fuera(fuera.total)}</summary>
          <ul>
            {fuera.some.map((o) => (
              <li key={o.id} className="dato">
                {o.name}: {x.porque(o.why, o.value)}
              </li>
            ))}
          </ul>
          {fuera.total > fuera.some.length && <p className="dato">{x.yMas(fuera.total - fuera.some.length)}</p>}
        </details>
      )}
      {(d.priced_not_looked?.total ?? 0) > 0 && (
        <details className="grupo dormir-suelto__fuera">
          <summary className="rotulo">{x.sinMirarTotal(d.priced_not_looked.total)}</summary>
          <ul>
            {SIN_MIRAR_POR.filter((k) => (d.priced_not_looked.by[k] ?? 0) > 0).map((k) => (
              <li key={k} className="dato">
                {x.sinMirarPor(k, d.priced_not_looked.by[k] ?? 0, FINALISTAS)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

type Props = Comun & {
  /** Lo dicho para empezar: el sitio del mapa, las fechas y, si ya los dijiste, quiénes van y con qué pasaporte. */
  inicial: Respuestas;
  /** El número de tu búsqueda, si ya la pediste. */
  n: number | null;
  /** El alojamiento cuya ficha está abierta, si hay uno. */
  abierta: string | null;
  alAbrir: (id: string | null) => void;
  alPedida: (n: number, r: Respuestas) => void;
  alEntero: (c: Consulta | null, r: Respuestas) => void;
  alOtraVez: (r: Respuestas) => void;
  alCambiar?: (r: Respuestas) => void;
  /** La búsqueda, cuando llega y cada vez que cambia de estado: la página pinta en el mapa lo que sale. */
  alConsulta?: (c: Consulta) => void;
  alVolver: () => void;
};

export function DondeDormir({
  t,
  idioma,
  inicial,
  n,
  abierta,
  alAbrir,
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
  const [r, setR] = useState<Respuestas>(inicial);
  const [gustos, setGustos] = useState<GustoMarcado[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const pon = (cambio: Partial<Respuestas>): void => setR((antes) => ({ ...antes, ...cambio }));
  useEffect(() => alCambiar?.(r), [r]);
  const llegada = c !== undefined && c !== null ? `${c.engine}|${c.n}|${c.state}` : null;
  useEffect(() => {
    if (c !== undefined && c !== null) alConsulta?.(c);
  }, [llegada]);
  const hoy = new Date().toISOString().slice(0, 10);
  const listo = pedidoDelAlojamiento(r, gustos, hoy);
  const monedas = useMemo(
    () => (r.moneda !== null && !MONEDAS.includes(r.moneda) ? [r.moneda, ...MONEDAS] : MONEDAS),
    [r.moneda],
  );

  const pulsa = async (): Promise<void> => {
    if (!("pedido" in listo) || ocupado) return;
    setOcupado(true);
    setFallo(null);
    const dado = await pedirLaConsulta(MOTOR, listo.pedido as unknown as Record<string, unknown>);
    setOcupado(false);
    if ("fallo" in dado) return setFallo(x.fallo(dado.fallo));
    alPedida(dado.n, r);
  };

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
      <QuienesViajan t={t} idioma={idioma} r={r} pon={pon} />
      <div className="toques" role="group" aria-label={x.alojamiento.moneda}>
        <span className="rotulo">{x.alojamiento.moneda}</span>
        <div className="cabecera__linea">
          <select
            className="toque"
            aria-label={x.alojamiento.moneda}
            value={r.moneda ?? ""}
            onChange={(ev) => pon({ moneda: ev.target.value })}
          >
            <option value="" disabled>
              {x.alojamiento.sinMoneda}
            </option>
            {monedas.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="toques" role="group" aria-label={x.alojamiento.gustos}>
        <span className="rotulo">{x.alojamiento.gustos}</span>
        <p className="dato">{x.alojamiento.gustosSub}</p>
        <MarcarGustos t={t} marcados={gustos} alMarcar={setGustos} />
      </div>
      <p className="dato">{x.alojamiento.mira(FINALISTAS)}</p>
    </div>
  );

  const falta =
    "falta" in listo
      ? listo.falta === "sinEdad" || listo.falta === "sinFechas"
        ? x[listo.falta]
        : x.alojamiento[listo.falta]
      : null;
  const d = c?.lodgings ?? null;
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
      resultado={d !== null ? <LoQueSale t={t} idioma={idioma} d={d} abierta={abierta} alAbrir={alAbrir} /> : null}
      boton={{
        coste: tuyas?.each.lodging,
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
          ? `/plan?trip=${c.trips[c.trips.length - 1]}&at=trip&tab=stay${idioma === "es" ? "&lang=es" : ""}`
          : null
      }
      alVolver={alVolver}
    />
  );
}
