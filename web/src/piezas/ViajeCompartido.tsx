"use client";

// Un viaje compartido (11.5): lo que ve quien abre el enlace. El viaje en el mapa, sus días y sus cuentas, con las
// mismas piezas y las mismas cuentas que tu viaje (el mapa, la hoja, el reparto de los días y las cuentas por base),
// pero sin nada que cambie algo: sin chat, sin ritmo, sin quitar ni mover, sin elegir, sin cerrar, sin cuenta y sin
// carril. Se puede ir de un día a otro y de una pestaña a otra: eso es mirar.

import { useMemo, useState } from "react";
import type { Compartido } from "../../../agent/output/compartido.ts";
import type { Alojamiento, Manera, Parada, Punto, Transporte, Viaje } from "../../../agent/output/viaje.ts";
import { caminosDe } from "../../../agent/tools/caminos.ts";
import {
  alojamientosPorBase,
  baseDelDia,
  cuentasPorBase,
  ENCIMA_DE_LA_BASE,
  esDeVariasBases,
  maneraPorBasesDe,
  porBasesDe,
  repartirPorBases,
  trasladoDelDia,
  trasladosDeLaManera,
} from "../lib/bases.ts";
import { andar, diaCorto, diaDeLaSemana, dinero, duracion, irEntre, noches, type Ir } from "../lib/formato.ts";
import { vistaDelCompartido } from "../lib/lo_tuyo.ts";
import type { Textos } from "../lib/textos.ts";
import { foto, useAlto, useMovil, useTema } from "../lib/usar.ts";
import { Hoja } from "./Hoja.tsx";
import { Mapa, type Camara, type Marca } from "./Mapa.tsx";
import { ElTraslado, MirarElModo, modoDicho } from "./Traslado.tsx";

type Listo = Extract<Compartido, { listo: true }>;
const conMayuscula = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);
type Pestana = "days" | "stay" | "money";
const PESTANAS: Pestana[] = ["days", "stay", "money"];

const encuadreDe = (puntos: Punto[], margen = 0.12) => {
  const lats = puntos.map((p) => p.lat);
  const lons = puntos.map((p) => p.lon);
  const alto = Math.max(...lats) - Math.min(...lats) || 0.01;
  const ancho = Math.max(...lons) - Math.min(...lons) || 0.01;
  return {
    oeste: Math.min(...lons) - ancho * margen,
    sur: Math.min(...lats) - alto * margen,
    este: Math.max(...lons) + ancho * margen,
    norte: Math.max(...lats) + alto * margen,
  };
};

/** Un trayecto, dicho como en tu viaje: andando, con sus minutos, o con lo que tenga sentido coger. */
function tramo(t: Textos, x: Ir): string {
  if (x.cogiendo.length === 0)
    return x.segun === "fuente" ? t.viaje.andandoMedido(x.lejos, x.minutos) : t.viaje.andando(x.lejos, x.minutos);
  const maneras = x.cogiendo.map((m) => t.viaje.maneraDeIr[m] ?? m);
  return x.segun === "fuente"
    ? t.viaje.enCoche(x.lejos, x.minutos, maneras)
    : t.viaje.cogiendo(x.lejos, x.minutos, maneras);
}

function FotoDeParada({ p, n }: { p: Parada; n: number | null }) {
  return (
    <span
      className="parada-fila__foto"
      style={p.foto ? { backgroundImage: `url(${foto(p.foto.url, 128)})` } : undefined}
    >
      {p.foto ? null : p.nombre.slice(0, 1)}
      {n !== null && <span className="parada-fila__n">{n}</span>}
    </span>
  );
}

/** Un alojamiento, en una tarjeta que solo enseña: su foto, su nombre, cómo es por sus números y su precio. */
function UnAlojamiento({
  t,
  idioma,
  a,
  de,
  elegido,
}: {
  t: Textos;
  idioma: string;
  a: Alojamiento;
  de: number;
  elegido: boolean;
}) {
  const x = t.compartir;
  return (
    <div className="compartido-cama" data-elegida={elegido}>
      {a.fotos[0] !== undefined && (
        <span className="compartido-cama__foto" style={{ backgroundImage: `url(${foto(a.fotos[0], 640)})` }} />
      )}
      <span className="compartido-cama__texto">
        <b className="compartido-cama__nombre">{a.nombre}</b>
        <span className="cabecera__linea">
          {elegido && <span className="pastilla pastilla--oro">{x.elegida}</span>}
          {a.estrellas !== null && a.estrellas > 0 && <span className="pastilla">{x.estrellas(a.estrellas)}</span>}
          {a.nota !== null && <span className="pastilla">{x.nota(a.nota)}</span>}
          {a.opiniones !== null && a.opiniones > 0 && <span className="pastilla">{x.opiniones(a.opiniones)}</span>}
        </span>
        {a.zona != null && <span className="dato">{x.zona(a.zona)}</span>}
        <span className="compartido-cama__precio">
          <b>{dinero(a.precio.total, a.precio.moneda, idioma)}</b> {x.porNoches(de)}
        </span>
        <span className="credito">{x.visto(diaCorto(a.precio.visto.slice(0, 10), idioma))}</span>
      </span>
    </div>
  );
}

/** Las cuentas de la manera elegida, por base, como en tu viaje: dormir en cada base, llegar, cambiar y volver. */
function PartesPorBase({ t, idioma, viaje, manera }: { t: Textos; idioma: string; viaje: Viaje; manera: Manera }) {
  const cuentas = cuentasPorBase(viaje, manera);
  const din = (n: number): string => dinero(n, manera.moneda, idioma);
  const traslados = trasladosDeLaManera(viaje, manera);
  const vuelta = maneraPorBasesDe(viaje, manera);
  return (
    <div className="partes">
      <h3 className="fechas__sub">{t.bases.titulo(t.viaje.manera[manera.id])}</h3>
      <dl className="partes__lista">
        {cuentas.partes.map((p) => (
          <div key={p.que === "dormir" ? `dormir-${p.base.id}` : p.que} className="partes__fila">
            <dt>
              {p.que === "dormir"
                ? t.bases.dormirEn(p.base.nombre, t.bases.noches(p.base.noches))
                : t.bases.parte[p.que]}
              {p.que === "dormir" && p.alojamiento !== null && <span className="dato">{p.alojamiento.nombre}</span>}
              {/* De cada base a la siguiente: el modo, lo que tarda, lo que cuesta si se sabe y su enlace. */}
              {p.que === "traslados" &&
                traslados.map((x) => (
                  <span key={x.traslado.id} className="dato">
                    {t.bases.traslado(x.de.nombre, x.a.nombre)}:{" "}
                    {x.modo === null ? t.bases.vaEn(null) : modoDicho(t, idioma, x.modo)}{" "}
                    <MirarElModo t={t} m={x.modo} />
                  </span>
                ))}
            </dt>
            <dd data-sabido={p.total !== null}>
              {p.total === null
                ? t.bases.noSabido
                : p.que === "volver" && p.total === 0 && vuelta.vuelta === manera.transporte
                  ? t.bases.enElBillete
                  : din(p.total)}
            </dd>
          </div>
        ))}
        <div className="partes__fila partes__fila--total">
          <dt>{t.bases.suma}</dt>
          <dd>{din(cuentas.total)}</dd>
        </div>
      </dl>
    </div>
  );
}

export function ViajeCompartido({ t, idioma, c }: { t: Textos; idioma: string; c: Listo }) {
  const x = t.compartir;
  const tema = useTema();
  const movil = useMovil();
  const alto = useAlto();
  // El viaje con lo que eligió el dueño: su otro alojamiento y su otro billete, con su total, como lo ve él.
  const { viaje, elegida } = useMemo(() => vistaDelCompartido(c), [c]);
  const [pestana, setPestana] = useState<Pestana>("days");
  const [dia, setDia] = useState<number | null>(null);

  const ritmo = c.elegido.ritmo ?? viaje.ritmo;
  const varias = esDeVariasBases(viaje);
  const cama = viaje.alojamientos.find((a) => a.id === (c.elegido.alojamiento ?? elegida?.alojamiento)) ?? null;
  const camas = useMemo(() => (varias ? alojamientosPorBase(viaje, elegida) : []), [viaje, varias, elegida]);
  // Los días, con lo que eligió el dueño: su ritmo y sus paradas quitadas, añadidas o movidas. Las mismas cuentas
  // que en su viaje.
  const reparto = useMemo(() => {
    const camaDe = (base: string): Punto | null =>
      varias ? (camas.find((k) => k.base.id === base)?.alojamiento?.punto ?? null) : (cama?.punto ?? null);
    return repartirPorBases(viaje, ritmo, camaDe, {
      quitadas: c.elegido.quitadas,
      anadidas: c.elegido.anadidas,
      fijadas: c.elegido.fijadas,
    });
  }, [viaje, varias, camas, cama, ritmo, c.elegido]);
  const deParada = useMemo(() => new Map(viaje.paradas.map((p) => [p.id, p])), [viaje]);
  const { bases, traslados: suyos } = porBasesDe(viaje);
  const n = noches(viaje.entrada, viaje.salida);
  const abierto = dia === null ? null : (reparto.dias[dia] ?? null);
  const caminos = caminosDe(viaje.caminos);

  // ---------- el mapa: solo enseña
  const marcas: Marca[] = [];
  let ruta: Punto[] = [];
  const otrasRutas: Punto[][] = [];
  const traslados: { linea: Punto[]; encendido: boolean }[] = [];
  reparto.dias.forEach((d, i) => {
    const puntos = d.paradas.flatMap((id) => deParada.get(id)?.punto ?? []);
    if (i === dia) ruta = puntos;
    else otrasRutas.push(puntos);
    d.paradas.forEach((id, k) => {
      const p = deParada.get(id);
      if (!p) return;
      const tenue = (dia !== null || varias) && i !== dia;
      marcas.push({
        id: `parada-${p.id}`,
        punto: p.punto,
        encima: tenue ? 1 : 5,
        pieza: (
          <div
            className={`pin-parada${tenue ? " pin-parada--tenue" : dia === null ? " pin-parada--chica" : ""}`}
            title={p.nombre}
            style={p.foto && !tenue ? { backgroundImage: `url(${foto(p.foto.url, 128)})` } : undefined}
          >
            {p.foto ? null : p.nombre.slice(0, 1)}
            {i === dia && <span className="pin-parada__n">{k + 1}</span>}
          </div>
        ),
      });
    });
  });
  const pinDeCama = (a: Alojamiento): void => {
    marcas.push({
      id: `cama-${a.id}`,
      punto: a.punto,
      encima: 6,
      pieza: (
        <div className="pin-cama" data-elegida="true" title={a.nombre}>
          {dinero(a.precio.total, a.precio.moneda, idioma)}
        </div>
      ),
    });
  };
  const baseAbierta = abierto === null ? null : baseDelDia(bases, abierto.fecha);
  const hoy = abierto === null ? null : trasladoDelDia(viaje, abierto.fecha);
  const aLaVista = (abierto?.paradas ?? reparto.dias.flatMap((d) => d.paradas)).flatMap(
    (id) => deParada.get(id)?.punto ?? [],
  );
  let enfoque: Punto[];
  if (!varias) {
    if (cama !== null) pinDeCama(cama);
    enfoque = [...aLaVista, ...(cama ? [cama.punto] : [])];
  } else {
    for (const s of suyos) {
      const de = bases.find((b) => b.id === s.de);
      const a = bases.find((b) => b.id === s.a);
      if (de && a) traslados.push({ linea: [de.punto, a.punto], encendido: hoy?.traslado.id === s.id });
    }
    const camaAbierta = camas.find((k) => k.base.id === baseAbierta)?.alojamiento ?? null;
    if (camaAbierta !== null) pinDeCama(camaAbierta);
    for (const b of bases)
      marcas.push({
        id: `base-${b.id}`,
        punto: b.punto,
        encima: ENCIMA_DE_LA_BASE(baseAbierta !== null),
        pieza: (
          <div
            className="pin-base"
            data-tenue={baseAbierta !== null && b.id !== baseAbierta && hoy?.de.id !== b.id}
            title={t.bases.enElMapa(b.nombre, t.bases.noches(b.noches))}
          >
            <span className="pin-base__nombre">{b.nombre}</span>
            <span className="pin-base__noches">{t.bases.noches(b.noches)}</span>
          </div>
        ),
      });
    enfoque =
      abierto === null
        ? [...aLaVista, ...bases.map((b) => b.punto)]
        : [
            ...aLaVista,
            ...(camaAbierta ? [camaAbierta.punto] : []),
            ...(hoy ? [hoy.de.punto, hoy.a.punto] : []),
            ...bases.filter((b) => b.id === baseAbierta).map((b) => b.punto),
          ];
  }
  const camara: Camara =
    enfoque.length > 0
      ? { encuadre: encuadreDe(enfoque), cerca: 15.5 }
      : { encuadre: viaje.destino.encuadre, cerca: 12 };
  const hueco = movil
    ? { izquierda: 0, abajo: Math.round(alto * 0.5), arriba: 16 }
    : { izquierda: 452, abajo: 0, arriba: 16 };

  // ---------- la cifra de arriba: la de la manera elegida, o la del cierre
  const cifra = c.cerrado?.total ?? elegida?.total;
  const moneda = c.cerrado?.moneda ?? elegida?.moneda;
  const conTransporte = elegida?.transporte != null;
  const llega = viaje.transportes.find((k) => k.id === elegida?.transporte);
  const puestas = reparto.dias.reduce((s, d) => s + d.paradas.length, 0);
  const andado = reparto.dias.reduce((s, d) => s + d.metros.reduce((a, m) => a + m, 0), 0);

  const tarjeta = (d: (typeof reparto.dias)[number], i: number) => {
    const paradas = d.paradas.flatMap((id) => deParada.get(id) ?? []);
    const metros = d.metros.reduce((s, m) => s + m, 0);
    return (
      <button key={d.fecha} type="button" className="dia-tarjeta" onClick={() => setDia(i)}>
        <span className="dia-tarjeta__n">
          <small>{diaDeLaSemana(d.fecha, idioma)}</small>
          <b>{Number(d.fecha.slice(8, 10))}</b>
        </span>
        <span className="dia-tarjeta__texto">
          <b>{d.titulo || t.viaje.sinParadas}</b>
          <span className="dato">
            {t.viaje.paradas(paradas.length)}
            {metros > 0 ? `, ${andar(metros, idioma).lejos}` : ""}
          </span>
          <span className="dia-tarjeta__ruta">{paradas.map((p) => p.nombre).join(" → ")}</span>
        </span>
      </button>
    );
  };

  const camaDelAbierto =
    abierto === null ? null : varias ? (camas.find((k) => k.base.id === baseAbierta)?.alojamiento ?? null) : cama;

  return (
    <main className="app compartido">
      <Mapa
        tema={tema}
        camara={camara}
        hueco={hueco}
        ruta={ruta}
        otrasRutas={otrasRutas}
        traslados={traslados}
        marcas={marcas}
      />
      <Hoja etiqueta={x.rotulo}>
        <p className="compartido__linea" role="note">
          {x.linea}
        </p>
        <div className="cabecera">
          <span className="rotulo">{x.rotulo}</span>
          <h1 className="lugar">{viaje.destino.nombre}</h1>
          <div className="cabecera__linea">
            <span className="pastilla">
              {diaCorto(viaje.entrada, idioma)} → {diaCorto(viaje.salida, idioma)}
            </span>
            <span className="pastilla">{t.vistazo.noches(n)}</span>
            <span className="pastilla">{x.viajeros(viaje.adultos, c.ninos)}</span>
            <span className="pastilla">{t.vistazo.habitaciones(viaje.habitaciones)}</span>
          </div>
          {varias && (
            <ol className="bases-linea" aria-label={t.bases.cuantas(bases.length)}>
              {bases.map((b) => (
                <li key={b.id}>
                  <span className="bases-linea__nombre">{b.nombre}</span>
                  <span className="dato">{t.bases.noches(b.noches)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="cifras">
          <div className="oro">
            <b>{cifra !== undefined && moneda !== undefined ? dinero(cifra, moneda, idioma) : "?"}</b>
            <span>
              {varias && c.cerrado === null
                ? t.bases.total(n)
                : t.cifras.total(n, conTransporte ? (llega?.clase ?? "") : null)}
            </span>
          </div>
          <div>
            <b>{puestas}</b>
            <span>{t.cifras.paradas(puestas)}</span>
          </div>
          <div>
            <b>{andar(andado, idioma).lejos}</b>
            <span>{t.cifras.entreParadas}</span>
          </div>
        </div>
        {c.cerrado !== null && (
          <p className="dato">{x.cerrado(t.viaje.manera[c.cerrado.manera], diaCorto(c.cerrado.cuando, idioma))}</p>
        )}
        <div className="pestanas" role="tablist" aria-label={x.rotulo}>
          {PESTANAS.map((p) => (
            <button key={p} type="button" role="tab" aria-selected={pestana === p} onClick={() => setPestana(p)}>
              {x.pestanas[p]}
            </button>
          ))}
        </div>
        <div className="pestana" role="tabpanel" aria-label={x.pestanas[pestana]}>
          {pestana === "days" && (
            <>
              <div className="grupo">
                <div className="mando mando--dias" role="group" aria-label={x.pestanas.days}>
                  <button type="button" aria-pressed={dia === null} onClick={() => setDia(null)}>
                    <small>{t.viaje.todos}</small>
                    <b>{reparto.dias.length}</b>
                  </button>
                  {reparto.dias.map((d, i) => (
                    <button key={d.fecha} type="button" aria-pressed={dia === i} onClick={() => setDia(i)}>
                      <small>{diaDeLaSemana(d.fecha, idioma)}</small>
                      <b>{Number(d.fecha.slice(8, 10))}</b>
                    </button>
                  ))}
                </div>
              </div>
              {abierto === null && !varias && <div className="resumen-dias">{reparto.dias.map(tarjeta)}</div>}
              {abierto === null && varias && (
                <div className="resumen-dias">
                  {bases.map((b, k) => {
                    const suyosDias = reparto.dias.flatMap((d, i) => (b.dias.includes(d.fecha) ? [{ d, i }] : []));
                    const llegada = k === 0 ? null : trasladoDelDia(viaje, b.dias[0]);
                    const enElViaje = reparto.dias.findIndex((d) => d.fecha === b.dias[0]);
                    return (
                      <section key={b.id} className="base-grupo" aria-label={b.nombre}>
                        {llegada !== null && (
                          <ElTraslado t={t} idioma={idioma} viaje={viaje} {...llegada} dia={enElViaje + 1} />
                        )}
                        <div className="base-grupo__cab">
                          <h3 className="base-grupo__nombre">{b.nombre}</h3>
                          <span className="dato">
                            {t.bases.deA(diaCorto(b.entrada, idioma), diaCorto(b.salida, idioma))},{" "}
                            {t.bases.noches(b.noches)}
                          </span>
                        </div>
                        {suyosDias.map(({ d, i }) => tarjeta(d, i))}
                      </section>
                    );
                  })}
                  <p className="credito">{t.bases.lineaRecta}</p>
                </div>
              )}
              {abierto !== null && dia !== null && (
                <div className="grupo">
                  <h2 className="titulo">
                    {t.viaje.dia(dia + 1)}
                    {abierto.titulo ? `, ${abierto.titulo}` : ""}
                  </h2>
                  {hoy !== null && <ElTraslado t={t} idioma={idioma} viaje={viaje} {...hoy} dia={dia + 1} />}
                  <span className="dato">
                    {varias && baseAbierta !== null
                      ? `${t.bases.enLaBase(bases.find((b) => b.id === baseAbierta)?.nombre ?? "")}, `
                      : ""}
                    {diaCorto(abierto.fecha, idioma)}, {t.viaje.paradas(abierto.paradas.length)}
                  </span>
                  {abierto.paradas.length === 0 && <p className="suave">{t.viaje.sinParadas}</p>}
                  <div className="paradas">
                    {abierto.paradas
                      .flatMap((id) => deParada.get(id) ?? [])
                      .map((p, i, todas) => {
                        const antes = i === 0 ? (camaDelAbierto?.punto ?? null) : todas[i - 1].punto;
                        const hasta = antes === null ? null : irEntre(antes, p.punto, caminos, idioma);
                        return (
                          <div key={p.id}>
                            {hasta !== null && (
                              <div className="tramo">
                                <span className="tramo__texto">
                                  <span className="dato">
                                    {i === 0 ? t.viaje.desdeLaCama(tramo(t, hasta)) : tramo(t, hasta)}
                                  </span>
                                </span>
                              </div>
                            )}
                            <div className="parada-fila compartido-parada">
                              <FotoDeParada p={p} n={i + 1} />
                              <span className="parada-fila__texto">
                                <b>{p.nombre}</b>
                                <span className="cabecera__linea">
                                  <span className="dato">{duracion(p.minutos)}</span>
                                  {p.imprescindible && (
                                    <span className="pastilla pastilla--oro">{t.viaje.imprescindible}</span>
                                  )}
                                  {p.mejorHora !== undefined && t.parada.hora[p.mejorHora] !== undefined && (
                                    <span className="pastilla">{t.parada.hora[p.mejorHora]}</span>
                                  )}
                                  {p.reservar === true && <span className="pastilla">{t.parada.reservar}</span>}
                                </span>
                                {p.foto !== null && (p.foto.autor !== null || p.foto.licencia !== null) && (
                                  <span className="credito">
                                    {[p.foto.autor, p.foto.licencia].filter((k) => k !== null).join(", ")}
                                  </span>
                                )}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </>
          )}
          {pestana === "stay" && (
            <div className="grupo">
              {!varias && (
                <>
                  <div className="grupo__cab">
                    <h2 className="titulo">{x.dormirEn(t.vistazo.noches(n))}</h2>
                  </div>
                  {[...new Set([...(cama ? [cama.id] : []), ...viaje.maneras.map((m) => m.alojamiento)])]
                    .flatMap((id) => viaje.alojamientos.find((a) => a.id === id) ?? [])
                    .map((a) => (
                      <UnAlojamiento key={a.id} t={t} idioma={idioma} a={a} de={n} elegido={a.id === cama?.id} />
                    ))}
                </>
              )}
              {varias &&
                bases.map((b) => {
                  const suyas = [
                    ...new Set(
                      viaje.maneras.flatMap((m) =>
                        alojamientosPorBase(viaje, m).flatMap((k) =>
                          k.base.id === b.id && k.alojamiento ? [k.alojamiento.id] : [],
                        ),
                      ),
                    ),
                  ];
                  const laElegida = camas.find((k) => k.base.id === b.id)?.alojamiento?.id ?? null;
                  // Cómo se va de esta base a la siguiente, con la manera elegida, y su enlace.
                  const despues =
                    elegida === undefined
                      ? undefined
                      : trasladosDeLaManera(viaje, elegida).find((k) => k.de.id === b.id);
                  return (
                    <section key={b.id} className="base-grupo" aria-label={b.nombre}>
                      <div className="base-grupo__cab">
                        <h3 className="base-grupo__nombre">{b.nombre}</h3>
                        <span className="dato">{t.bases.noches(b.noches)}</span>
                      </div>
                      {suyas
                        .flatMap((id) => viaje.alojamientos.find((a) => a.id === id) ?? [])
                        .map((a) => (
                          <UnAlojamiento
                            key={a.id}
                            t={t}
                            idioma={idioma}
                            a={a}
                            de={b.noches}
                            elegido={a.id === laElegida}
                          />
                        ))}
                      {despues !== undefined && (
                        <p className="dato por-base__traslado">
                          ↓ {t.bases.traslado(despues.de.nombre, despues.a.nombre)}:{" "}
                          {despues.modo === null ? t.bases.vaEn(null) : modoDicho(t, idioma, despues.modo)}{" "}
                          <MirarElModo t={t} m={despues.modo} />
                        </p>
                      )}
                    </section>
                  );
                })}
            </div>
          )}
          {pestana === "money" && (
            <div className="grupo">
              <div className="grupo__cab">
                <h2 className="titulo">{t.viaje.maneras(viaje.maneras.length)}</h2>
              </div>
              <div className="maneras">
                {viaje.maneras.map((m) => {
                  const a = viaje.alojamientos.find((k) => k.id === m.alojamiento);
                  const tr = viaje.transportes.find((k) => k.id === m.transporte);
                  // Con varias bases, el billete de volver se enseña igual que el de llegar.
                  const idVuelta = varias ? maneraPorBasesDe(viaje, m).vuelta : null;
                  const vuelta =
                    idVuelta === null || idVuelta === m.transporte
                      ? undefined
                      : viaje.transportes.find((k) => k.id === idVuelta);
                  // Lo que no está sumado, con la regla de los totales: los cambios de sitio que no suman, y lo demás
                  // que no se sabe.
                  const cuentas = varias ? cuentasPorBase(viaje, m) : null;
                  const sinSumar = cuentas?.sinSumar ?? [];
                  const noSeSabe = (cuentas?.noSeSabe ?? []).filter((q) => q !== "traslados");
                  const esLa = m.id === elegida?.id;
                  const billete = (k: Transporte, parte: "llegar" | "volver") => (
                    <p className="dato">
                      {varias ? `${t.bases.parte[parte]}: ` : ""}
                      {x.llegar(k.clase, k.de, k.a)}
                      {k.escalas !== null ? `, ${x.escalas(k.escalas)}` : ""}
                      {varias ? `, ${dinero(k.precio.total, k.precio.moneda, idioma)}` : ""}
                      {k.guardado ? `, ${x.guardado}` : ""}
                    </p>
                  );
                  return (
                    <div key={m.id} className="manera" data-elegida={esLa}>
                      <div className="manera__cab">
                        <span className="manera__nombre">
                          {t.viaje.manera[m.id]} {esLa && <span className="pastilla pastilla--oro">{x.elegida}</span>}
                        </span>
                        <span className="manera__precio">{dinero(m.total, m.moneda, idioma)}</span>
                        <span className="manera__donde">{varias ? t.bases.unoPorBase(bases.length) : a?.nombre}</span>
                      </div>
                      {(varias || tr !== undefined) && (
                        <div className="manera__cuerpo">
                          {/* Con varias bases, junto a cada total, lo que lleva y lo que no está sumado. */}
                          {varias && <p className="dato">{conMayuscula(t.bases.total(n))}</p>}
                          {sinSumar.length > 0 && (
                            <p className="aviso">
                              {t.bases.sinSumar(sinSumar.map((k) => t.bases.traslado(k.de.nombre, k.a.nombre)))}
                            </p>
                          )}
                          {noSeSabe.length > 0 && (
                            <p className="aviso">{t.bases.noSeSabe(noSeSabe.map((q) => t.bases.parte[q]))}</p>
                          )}
                          {tr !== undefined && billete(tr, "llegar")}
                          {vuelta !== undefined && billete(vuelta, "volver")}
                          {varias && <PartesPorBase t={t} idioma={idioma} viaje={viaje} manera={m} />}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="credito">{t.cuentas.fecha}</p>
            </div>
          )}
        </div>
        <p className="credito">{t.ia}</p>
        <p className="credito">
          {x.caduca(diaCorto(c.caduca.slice(0, 10), idioma))}{" "}
          <a className="enlace" href="/">
            {x.tuyo}
          </a>
        </p>
      </Hoja>
    </main>
  );
}
