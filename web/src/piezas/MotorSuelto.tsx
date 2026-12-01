"use client";

// Un motor suelto, en la web (17.1): la misma página, el mapa con el conductor, y una hoja con la forma común de una
// consulta. Arriba, lo que pediste; tu botón, con lo que costaría; la espera, con la señal de que trabaja; el
// resultado; y «Hacer el viaje entero con esto». Lo de cada motor (lo que pide y lo que sale) lo pone su pieza
// (`LosRequisitos.tsx`), dentro de esta forma. Y la elección al empezar: el viaje entero, que es lo de partida, o una
// parte.

import type { ReactNode } from "react";
import type { ClaveDeMotor } from "../../../agent/data/acciones.ts";
import { gastoDeIA } from "../lib/formato.ts";
import {
  loQueCostariaUnaConsulta,
  MOTORES_DE_LA_WEB,
  type Consulta,
  type CosteDeUnMotor,
  type MotorDeLaWeb,
} from "../lib/motores.ts";
import type { Textos } from "../lib/textos.ts";
import { CarruselDeCartas, SenalDeTrabajo } from "./Carrusel.tsx";

type Comun = { t: Textos; idioma: string };

/**
 * Qué quieres: el viaje entero, marcado de partida, o una parte. Las partes que aún no están hechas se ven, sin poder
 * tocarse, con «Pronto». Elegir una parte no gasta: lleva a su pantalla.
 */
export function ElegirQue({ t, alElegir }: { t: Textos; alElegir: (motor: ClaveDeMotor) => void }) {
  const x = t.motores;
  return (
    <div className="toques elegir-que" role="group" aria-label={x.rotulo}>
      <span className="rotulo">{x.rotulo}</span>
      <div className="cabecera__linea">
        <button type="button" className="toque" aria-pressed={true}>
          {x.entero}
        </button>
        {MOTORES_DE_LA_WEB.map((m) => (
          <button
            key={m.clave}
            type="button"
            className="toque"
            aria-pressed={false}
            disabled={!m.hecho}
            onClick={() => alElegir(m.clave)}
          >
            {x.partes[m.clave] ?? m.clave}
            {!m.hecho && <span className="elegir-que__pronto">{x.pronto}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Lo que costaría una consulta, con lo que costó de media una llamada de cada asiento del motor en tu cuenta: lo que
 * suele costar y, al lado y más discreto, lo más que puede costar, si es más.
 */
export function LoQueCostaria({ t, idioma, coste }: Comun & { coste: CosteDeUnMotor | undefined }) {
  const x = t.motores;
  const usd = loQueCostariaUnaConsulta(coste);
  const mas = loQueCostariaUnaConsulta(coste, "calls_at_most");
  if (usd === null) return <span className="dato">{x.noSeSabe}</span>;
  return (
    <span className="dato">
      {x.costaria(gastoDeIA(usd, idioma))}
      {mas !== null && mas > usd && <span className="suave"> {x.comoMucho(gastoDeIA(mas, idioma))}</span>}
    </span>
  );
}

type Props = Comun & {
  motor: MotorDeLaWeb;
  /** El número de la consulta, si ya la pediste. */
  n: number | null;
  /** El sitio que elegiste, si lo hay: el nombre de la hoja. */
  donde: string | null;
  /** La consulta, si ya la pediste: undefined mientras llega; null si no es tuya. */
  consulta: Consulta | null | undefined;
  /** Lo que pides, para cambiarlo (sin consulta), o lo que pediste (con ella). */
  loQuePides: ReactNode;
  /** El resultado, cuando está. */
  resultado: ReactNode;
  /** Tu botón: lo que costaría, si se puede pulsar ya y por qué no, y qué hace. */
  boton: {
    coste: CosteDeUnMotor | undefined;
    listo: boolean;
    falta: string | null;
    fallo: string | null;
    ocupado: boolean;
    alPulsar: () => void;
  };
  /** Pedirla otra vez, con lo mismo para cambiarlo. */
  alOtraVez: () => void;
  /** Hacer el viaje entero con lo pedido; null si no se puede desde aquí. */
  alEntero: (() => void) | null;
  /** La dirección del viaje al que pasó, si pasó a alguno. */
  enTuViaje: string | null;
  alVolver: () => void;
};

/** La hoja común de una consulta suelta: lo que pediste, tu botón, la espera, el resultado y el viaje entero. */
export function PantallaDeLaConsulta(p: Props) {
  const { t, idioma, motor, consulta: c } = p;
  const x = t.motores;
  const clave = motor.clave;
  return (
    <div className="consulta">
      <div className="cabecera">
        <span className="rotulo">{x.partes[clave] ?? clave}</span>
        <h1 className="lugar">{p.donde ?? x.titulo[clave] ?? clave}</h1>
        <p className="suave">{x.sub[clave]}</p>
      </div>

      {p.n !== null && c === undefined && <SenalDeTrabajo que={x.leyendo} />}
      {p.n !== null && c === null && <p className="aviso">{x.noEsTuya}</p>}

      <div className="grupo">
        <h2 className="titulo">{x.loQuePides}</h2>
        {p.loQuePides}
      </div>

      {p.n === null ? (
        <PieDelBoton {...p} />
      ) : c === undefined || c === null ? null : c.state === "working" ? (
        <div className="grupo consulta__espera">
          <CarruselDeCartas
            key={c.when}
            t={t}
            cartas={c.cards}
            que={x.trabaja[clave] ?? null}
            desde={Date.parse(c.when)}
          />
          {c.step !== null && (
            <p className="dato">
              {x.paso(x.ahora[c.step.seat ?? "fuera"] ?? x.ahora.fuera, c.step.calls_done, c.step.calls_at_most)}
            </p>
          )}
          <p className="dato">{x.tarda[clave]}</p>
        </div>
      ) : c.state === "stopped" ? (
        <div className="grupo">
          <p className="aviso">
            {c.why === "house" && c.stop_reason !== null ? x.paradaPor[c.stop_reason] : x.parada[c.why ?? "house"]}
          </p>
          <button type="button" className="boton boton--hueco" onClick={p.alOtraVez}>
            {x.otraVez}
          </button>
        </div>
      ) : (
        <>
          {p.resultado}
          <div className="grupo consulta__entero">
            {p.alEntero !== null && (
              <>
                <button type="button" className="boton boton--ancho" onClick={p.alEntero}>
                  {x.hacerEntero}
                </button>
                <p className="dato">{x.hacerEnteroTexto[clave]}</p>
              </>
            )}
            {p.enTuViaje !== null && (
              <a className="enlace" href={p.enTuViaje}>
                {x.enTuViaje}
              </a>
            )}
          </div>
        </>
      )}
      {c !== undefined && c !== null && (c.state !== "working" || c.spent.usd > 0) && (
        <p className="credito">{x.gastado(gastoDeIA(c.spent.usd, idioma), c.spent.known)}</p>
      )}
      <button type="button" className="enlace consulta__volver" onClick={p.alVolver}>
        {x.volver}
      </button>
    </div>
  );
}

/** Tu botón, antes de pedir: lo que costaría, que gasta, y por qué no se puede aún si falta algo. */
function PieDelBoton({ t, idioma, motor, boton: b }: Props) {
  const x = t.motores;
  return (
    <div className="grupo pie-columna consulta__boton">
      <button type="button" className="boton boton--ancho" disabled={!b.listo || b.ocupado} onClick={b.alPulsar}>
        {x.boton[motor.clave] ?? motor.clave}
      </button>
      <LoQueCostaria t={t} idioma={idioma} coste={b.coste} />
      <span className="dato">{x.gasta}</span>
      {b.falta !== null && <p className="dato">{b.falta}</p>}
      {b.fallo !== null && (
        <p className="aviso" role="alert">
          {b.fallo}
        </p>
      )}
    </div>
  );
}
