"use client";

// El mapa es la pieza central del panel. Aquí vive lo que se decide: en qué etapa estás (el mundo, el primer vistazo,
// la investigación o tu viaje), qué día miras, a qué ritmo, de qué manera, y lo que has quitado, añadido o movido.
// Lo que se enseña es un viaje tuyo, traído de la casa, si la dirección lo pide (?trip=<id>); si no, el grabado.

import { useEffect, useMemo, useRef, useState } from "react";
import type { Manera, Parada, Punto, Ritmo, Suceso, Vistazo as ElVistazo } from "../../../../../agent/output/viaje.ts";
import { RITMOS } from "../../../../../agent/output/viaje.ts";
import { puertaEntendido } from "../../../../../agent/gates/puerta_entendido.ts";
import { respuestasDe, respuestasDeLoEntendido, type Respuestas } from "../../../../../agent/scripts/empezar.ts";
import type { Entendido } from "../../../../../agent/scripts/formas.ts";
import { Buscador, type Busqueda } from "../../../piezas/Buscador.tsx";
import type { ClaveDeMotor } from "../../../../../agent/data/acciones.ts";
import { LosRequisitos } from "../../../piezas/LosRequisitos.tsx";
import { DondeDormir } from "../../../piezas/DondeDormir.tsx";
import { respuestasDeLaBusqueda } from "../../../lib/alojamiento_suelto.ts";
import type { DelAlojamiento } from "../../../../../agent/output/alojamiento_suelto.ts";
import { LasActividades, type VistaDeLasActividades } from "../../../piezas/LasActividades.tsx";
import { respuestasDeLaConsulta as respuestasDeLasActividades } from "../../../lib/actividades.ts";
import { motorDeLaWeb } from "../../../lib/motores.ts";
import { respuestasDeLaConsulta, SIN_SITIO } from "../../../lib/requisitos.ts";
import { Cargando } from "../../../piezas/Cargando.tsx";
import { Empezar, TODOS_LOS_TOQUES_DE_BUSCAR } from "../../../piezas/Empezar.tsx";
import { EnCasa } from "../../../piezas/EnCasa.tsx";
import { Hoja } from "../../../piezas/Hoja.tsx";
import { Mapa, type Camara, type Marca } from "../../../piezas/Mapa.tsx";
import { ATuGuia } from "../../../piezas/TuGuia.tsx";
import { Compartir } from "../../../piezas/Compartir.tsx";
import { EnVivo, Ficha, Mundo, TuViaje, Vistazo, type Pestana } from "../../../piezas/Pantallas.tsx";
import { ElImpacto, TuCambioParado, TusVersiones } from "../../../piezas/Momentos.tsx";
import { TuAlojamiento } from "../../../piezas/Alojamiento.tsx";
import { conTuAlojamiento, type GustoMarcado } from "../../../../../agent/scripts/alojamiento.ts";
import { ElTransporte } from "../../../piezas/ElTransporte.tsx";
import { Cambios, SeQuedaronAtras, useParaCambiar } from "../../../piezas/Cambios.tsx";
import { CLASES_DE_CAMBIO, type ClaseDeCambio } from "../../../../../agent/data/momentos.ts";
import { impactoDe } from "../../../../../agent/scripts/impacto.ts";
import { useTusElecciones, useVersiones } from "../../../lib/elecciones.ts";
import { useCuenta, useViajeDeLaCasa } from "../../../lib/cuenta.ts";
import { monedaDelNavegador, sitioDe } from "../../../lib/empezar.ts";
import { dinero, noches } from "../../../lib/formato.ts";
import { TEXTOS } from "../../../lib/textos.ts";
import { foto, useAlto, useGrabado, useIdioma, useMovil, useReproductor, useTema } from "../../../lib/usar.ts";
import { useViajeVivo } from "../../../lib/viajeVivo.ts";
import { pantallaDelPlan } from "../../../lib/chat.ts";
import { useCambiosDelChat, usePantalla } from "../../../lib/usarChat.ts";
import {
  alojamientosPorBase,
  baseDelAlojamiento,
  baseDelDia,
  ENCIMA_DE_LA_BASE,
  esDeVariasBases,
  porBasesDe,
  repartirPorBases,
  trasladoDelDia,
} from "../../../lib/bases.ts";

// Las cuatro primeras son las de un viaje que ya está hecho, el grabado o uno tuyo. Las dos últimas, las de un viaje
// tuyo que aún no está en el mapa: las preguntas de empezar y su investigación, contada por la casa.
// Y la de un motor suelto (17.1): solo una parte, sin un viaje entero, sobre el mismo mapa.
type Etapa = "mundo" | "vistazo" | "vivo" | "viaje" | "preguntas" | "casa" | "motor";

/** Un motor suelto abierto: cuál, su consulta si ya la pediste, y lo que vas diciendo. */
type ElMotor = { clave: ClaveDeMotor; n: number | null; r: Respuestas };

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

/** El trozo de mapa que encierra un círculo de un radio en metros. */
const encuadreDelCirculo = (centro: Punto, radio: number) => {
  const dLat = radio / 111_320;
  const dLon = radio / (111_320 * Math.cos((centro.lat * Math.PI) / 180));
  return { oeste: centro.lon - dLon, sur: centro.lat - dLat, este: centro.lon + dLon, norte: centro.lat + dLat };
};

export default function Planear() {
  const idioma = useIdioma();
  const t = TEXTOS[idioma];
  const tema = useTema();
  const movil = useMovil();
  const alto = useAlto();
  const [pedido, setPedido] = useState<string | null | undefined>(undefined);
  useEffect(() => setPedido(new URLSearchParams(window.location.search).get("trip")), []);
  const elGrabado = useGrabado();
  const cuenta = useCuenta();
  // Cuando una acción del chat cambia tu viaje, se pide otra vez: cómo está y la versión que enseña.
  const delChat = useCambiosDelChat();
  // Un viaje tuyo se escucha en la casa mientras no está en el mapa; cuando llega, se pide su versión y se pinta.
  const vivo = useViajeVivo(pedido ?? null, delChat);
  const comoEsta = vivo.estado?.trip.state;
  const enElMapa = comoEsta === "on_map" || comoEsta === "closed";
  const elDeLaCasa = useViajeDeLaCasa(enElMapa ? (pedido ?? null) : null, vivo.estado?.trip.version ?? null);
  // Mientras no se sabe qué se pide, no se enseña ninguno: ni un instante el grabado en lugar del tuyo.
  const grabado =
    pedido === undefined
      ? undefined
      : pedido === null
        ? elGrabado
        : vivo.estado === undefined
          ? undefined
          : vivo.estado === null || !enElMapa
            ? null
            : elDeLaCasa;
  // Lo que he entendido de un viaje tuyo, si la casa lo guarda con la forma de hoy.
  const entendido = useMemo(
    () => (puertaEntendido(vivo.entendido).verde ? (vivo.entendido as Entendido) : null),
    [vivo.entendido],
  );
  const [nuevo, setNuevo] = useState<Respuestas | null>(null);
  // El primer vistazo de un viaje nuevo, mientras se contestan las preguntas: sus puntos y sus zonas, en el mapa.
  const [vistazoNuevo, setVistazoNuevo] = useState<ElVistazo | null>(null);
  const [pintado, setPintado] = useState(false);
  const [etapa, setEtapa] = useState<Etapa>("mundo");
  // Un motor suelto (17.1): ?engine=requirements abre su pantalla, y &check=<n>, una consulta tuya.
  const [motor, setMotor] = useState<ElMotor | null>(null);
  // Las actividades sueltas (17.4): sus días en el mapa, y el día y la parada que tienes abiertos.
  const [vistaSuelta, setVistaSuelta] = useState<VistaDeLasActividades | null>(null);
  const [diaSuelto, setDiaSuelto] = useState<number | null>(null);
  const [paradaSuelta, setParadaSuelta] = useState<string | null>(null);
  // Lo que se pone en la barra al volver al mundo desde una consulta sin sitio del mapa: para buscarlo.
  const [enLaBarra, setEnLaBarra] = useState<{ texto: string; entrada: string; salida: string } | null>(null);
  // Lo que salió de una búsqueda del alojamiento suelto (17.3), para pintarlo en el mapa, y la ficha que abriste.
  const [dormirSuelto, setDormirSuelto] = useState<{ n: number; d: DelAlojamiento } | null>(null);
  const [fichaSuelta, setFichaSuelta] = useState<string | null>(null);
  const [lejos, setLejos] = useState<Camara | null>(null);
  const [pestana, setPestana] = useState<Pestana>("days");
  const [dia, setDia] = useState<number | null>(null);
  const [ritmoPedido, setRitmo] = useState<Ritmo | null>(null);
  const [manera, setManera] = useState<Manera["id"]>("best_value");
  const [parada, setParada] = useState<string | null>(null);
  const [ficha, setFicha] = useState<string | null>(null);
  const [quitadas, setQuitadas] = useState<string[]>([]);
  const [anadidas, setAnadidas] = useState<string[]>([]);
  const [fijadas, setFijadas] = useState<Record<string, number>>({});
  // Dónde duermes, si elegiste otro que el de la manera, y tus gustos de las cosas del alojamiento (8.2).
  const [alojamientoElegido, setAlojamientoElegido] = useState<string | null>(null);
  const [gustos, setGustos] = useState<GustoMarcado[] | null>(null);
  // Cómo llegas, si te quedaste con otro que el de la manera (8.3): la manera se pinta con él.
  const [transporteElegido, setTransporteElegido] = useState<string | null>(null);
  // Tus elecciones de un viaje tuyo en el mapa viven en la casa: se leen al abrirlo y se guardan al cambiarlas.
  const version = vivo.estado?.trip.version ?? null;
  const tuyas = useTusElecciones(pedido != null && comoEsta === "on_map" ? pedido : null, version);
  const versiones = useVersiones(pedido != null && enElMapa ? pedido : null, version);
  // Cambiar lo que pediste (8.5): con el viaje en el mapa, cerrado o con su investigación parada. ?at=change lo abre.
  const parado = vivo.estado?.research?.stopped != null && vivo.estado?.research?.running !== true;
  // Tu último cambio se paró sin dar su versión: el viaje sigue como esa versión, y se dice encima.
  const cambio = vivo.estado?.research?.change ?? null;
  const cambioParado = enElMapa && parado && cambio != null && cambio.from === version ? cambio : null;
  const para = useParaCambiar(pedido != null && (enElMapa || parado) ? pedido : null, `${comoEsta}|${version}`);
  const [cambiando, setCambiando] = useState(false);
  useEffect(() => {
    const pedido = new URLSearchParams(window.location.search);
    const m = motorDeLaWeb(pedido.get("engine"));
    if (m === null || !m.hecho || pedido.get("trip") !== null) return;
    const n = Number(pedido.get("check"));
    const moneda = monedaDelNavegador(navigator.language);
    setMotor({
      clave: m.clave,
      n: Number.isInteger(n) && n > 0 ? n : null,
      r: respuestasDe(SIN_SITIO, { entrada: "", salida: "" }, { idioma, moneda }),
    });
    setEtapa("motor");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => setCambiando(new URLSearchParams(window.location.search).get("at") === "change"), []);
  const conCambios = cambiando && para !== null && typeof pedido === "string";
  const tocado = useRef(false);
  const toca = (): void => {
    tocado.current = true;
  };
  useEffect(() => {
    const e = tuyas.leidas;
    if (e === null) return;
    tocado.current = false;
    if (e.way !== null) setManera(e.way);
    setRitmo(e.pace);
    setQuitadas(e.removed);
    setAnadidas(e.added);
    setFijadas(e.moved);
    setAlojamientoElegido(e.lodging);
    setTransporteElegido(e.transport);
    setGustos(e.tastes);
  }, [tuyas.leidas]);

  // Para abrir una pantalla suelta: ?at=look, ?at=live o ?at=trip, con &day=2, &tab=stay o &stay=3. Solo la primera
  // vez que llega el viaje: cuando el chat lo pone al día, la pantalla se queda donde te habías movido.
  const deLaDireccion = useRef(false);
  useEffect(() => {
    if (!grabado || deLaDireccion.current) return;
    deLaDireccion.current = true;
    const pedido = new URLSearchParams(window.location.search);
    const en = pedido.get("at");
    if (en !== null) setEtapa(en === "look" ? "vistazo" : en === "live" ? "vivo" : "viaje");
    if (pedido.get("day") !== null) setDia(Number(pedido.get("day")) - 1);
    const pedida = pedido.get("tab");
    if (pedida === "days" || pedida === "stay" || pedida === "money" || pedida === "there" || pedida === "notes")
      setPestana(pedida);
    if (pedida === "book" && grabado.viaje.cierre) setPestana("book");
    if (pedido.get("stay") !== null) setFicha(grabado.viaje.alojamientos[Number(pedido.get("stay")) - 1]?.id ?? null);
  }, [grabado]);

  // Un viaje tuyo que aún no está en el mapa va a su sitio: a las preguntas si no está confirmado, y a su
  // investigación si ya lo está. Cuando llega al mapa, se enseña.
  useEffect(() => {
    if (!comoEsta) return;
    if (comoEsta === "started") {
      if (entendido !== null) setNuevo((ya) => ya ?? respuestasDeLoEntendido(entendido, TODOS_LOS_TOQUES_DE_BUSCAR));
      setEtapa("preguntas");
    } else if (!enElMapa) setEtapa("casa");
    else setEtapa((antes) => (antes === "casa" || antes === "preguntas" ? "viaje" : antes));
  }, [comoEsta, enElMapa, entendido]);

  const viaje = grabado?.viaje ?? null;
  // Un viaje cerrado se enseña con la manera con que se cerró, y abre por lo que hay que reservar.
  const cerradaCon = viaje?.cierre?.manera;
  useEffect(() => {
    if (cerradaCon === undefined) return;
    setManera(cerradaCon);
    setPestana("book");
  }, [cerradaCon]);
  // El ritmo de partida es el del viaje, no uno puesto aquí: si quien mira lo mueve, manda el suyo.
  const ritmo: Ritmo = ritmoPedido ?? RITMOS.find((x) => x === viaje?.ritmo) ?? "normal";
  const r = useReproductor(grabado?.sucesos ?? [], etapa === "vivo");
  const elegida = viaje?.maneras.find((m) => m.id === manera) ?? viaje?.maneras[0] ?? null;
  const cama = viaje?.alojamientos.find((a) => a.id === (alojamientoElegido ?? elegida?.alojamiento)) ?? null;

  // Con varias bases (15.8), en cada base se duerme en el alojamiento que le da la manera elegida.
  const varias = viaje !== null && esDeVariasBases(viaje);
  // Con tu alojamiento, si elegiste otro: entra en la base que le toca (15.7).
  const camas = useMemo(() => {
    if (viaje === null || !varias) return [];
    let conElTuyo = elegida ?? undefined;
    try {
      if (conElTuyo !== undefined && !viaje.cierre)
        conElTuyo = conTuAlojamiento(viaje, conElTuyo, alojamientoElegido ?? null);
    } catch {
      // Uno que no se puede poner (de otra moneda, o que ya no es del viaje) deja la manera como estaba.
    }
    return alojamientosPorBase(viaje, conElTuyo);
  }, [viaje, varias, elegida, alojamientoElegido]);
  // Los días se reparten aquí, al instante, con el ritmo que pidas, desde donde duermes y con lo que has cambiado.
  // Con la tabla de caminos del viaje, si la trae, y con lo que se sabe que cierra cada sitio: los mismos números y
  // los mismos días que la casa. Con varias bases, los reparte como la casa, base a base (15.7).
  const reparto = useMemo(() => {
    if (viaje === null) return { dias: [], fuera: [], porQue: {}, noSeMueven: {} };
    const camaDe = (base: string): Punto | null =>
      varias ? (camas.find((c) => c.base.id === base)?.alojamiento?.punto ?? null) : (cama?.punto ?? null);
    return repartirPorBases(viaje, ritmo, camaDe, { quitadas, anadidas, fijadas });
  }, [viaje, varias, camas, ritmo, cama, quitadas, anadidas, fijadas]);
  const deParada = useMemo(() => new Map((viaje?.paradas ?? []).map((p) => [p.id, p])), [viaje]);
  // Lo que tocas se guarda en la casa, encima de lo de antes: elegir no gasta ni deja versión.
  useEffect(() => {
    if (!tocado.current || tuyas.leidas === null) return;
    tuyas.guardar({
      ...tuyas.leidas,
      way: manera,
      pace: ritmoPedido,
      removed: quitadas,
      added: anadidas,
      moved: fijadas,
      lodging: alojamientoElegido,
      transport: transporteElegido,
      tastes: gustos,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manera, ritmoPedido, quitadas, anadidas, fijadas, alojamientoElegido, gustos]);
  // El transporte de tu viaje (8.3), en su hoja: se abre desde las cuentas, o suelto con ?at=transport.
  const [enElTransporte, setEnElTransporte] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("at") === "transport") setEnElTransporte(true);
  }, []);
  // Para mirar suelta la pieza del impacto: ?at=impact&change=dates, sobre el viaje que se enseña, sin gastar.
  const [impactoSuelto, setImpactoSuelto] = useState<ClaseDeCambio[] | null>(null);
  useEffect(() => {
    const pedido = new URLSearchParams(window.location.search);
    if (pedido.get("at") !== "impact") return;
    const clases = (pedido.get("change") ?? "")
      .split(",")
      .filter((c): c is ClaseDeCambio => (CLASES_DE_CAMBIO as readonly string[]).includes(c));
    setImpactoSuelto(clases.length > 0 ? clases : ["dates"]);
  }, []);

  /** Lleva la dirección a lo que se ve: un motor suelto con su consulta, o nada de motor. */
  const aLaDireccion = (m: { clave: ClaveDeMotor; n: number | null } | null): void => {
    const direccion = new URL(window.location.href);
    for (const k of ["engine", "check", "trip", "at"]) direccion.searchParams.delete(k);
    if (m !== null) direccion.searchParams.set("engine", m.clave);
    if (m !== null && m.n !== null) direccion.searchParams.set("check", String(m.n));
    window.history.replaceState(null, "", direccion);
  };
  const abrirMotor = (m: ElMotor): void => {
    setMotor(m);
    setDormirSuelto(null);
    setFichaSuelta(null);
    setEtapa("motor");
    setLejos(null);
    aLaDireccion(m);
  };
  const cerrarMotor = (): void => {
    setMotor(null);
    setEtapa("mundo");
    aLaDireccion(null);
  };
  // «Hacer el viaje entero con esto»: con el sitio del mapa, a las preguntas de un viaje nuevo, con lo que pediste;
  // sin él, al mundo, con su país y sus fechas en la barra para buscarlo.
  const aViajeEntero = (r: Respuestas | null, pais: string | null): void => {
    setMotor(null);
    aLaDireccion(null);
    if (r !== null && r.destino.nombre.trim() !== "") {
      setNuevo(r);
      setEtapa("preguntas");
      return;
    }
    const nombre = pais === null ? "" : (new Intl.DisplayNames(idioma, { type: "region" }).of(pais) ?? pais);
    setEnLaBarra({ texto: nombre, entrada: r?.entrada ?? "", salida: r?.salida ?? "" });
    setEtapa("mundo");
  };

  const alBuscar = (b: Busqueda): void => {
    // Con un motor suelto abierto y aún sin pedir, buscar otro sitio lo cambia ahí: sigue siendo solo esa parte.
    if (etapa === "motor" && motor !== null && motor.n === null) {
      const sitio = respuestasDe(sitioDe(b.lugar), { entrada: b.entrada, salida: b.salida }, { idioma, moneda: null });
      abrirMotor({ ...motor, r: { ...motor.r, destino: sitio.destino, entrada: b.entrada, salida: b.salida } });
      return;
    }
    // Con la casa conectada, buscar un sitio es empezar un viaje de verdad. Sin ella, la web enseña el grabado.
    if (cuenta !== undefined && cuenta !== "no_house") {
      const moneda = monedaDelNavegador(navigator.language);
      setNuevo(respuestasDe(sitioDe(b.lugar), { entrada: b.entrada, salida: b.salida }, { idioma, moneda }));
      setLejos(null);
      setEtapa("preguntas");
      return;
    }
    const nombre = viaje?.destino.nombre.toLowerCase().slice(0, 5) ?? null;
    if (nombre !== null && b.lugar.nombre.toLowerCase().startsWith(nombre)) {
      setLejos(null);
      setEtapa("vistazo");
      return;
    }
    const c = b.lugar.caja;
    setLejos(
      c !== null
        ? { encuadre: { oeste: c[0], norte: c[1], este: c[2], sur: c[3] }, cerca: 12 }
        : { centro: { lat: b.lugar.lat, lon: b.lugar.lon }, cerca: 11 },
    );
    setEtapa("mundo");
  };
  const quita = (id: string): void => {
    toca();
    setQuitadas((q) => [...q.filter((x) => x !== id), id]);
    setAnadidas((a) => a.filter((x) => x !== id));
    setFijadas(({ [id]: _, ...resto }) => resto);
    setParada(null);
  };
  const anade = (id: string): void => {
    toca();
    setQuitadas((q) => q.filter((x) => x !== id));
    setAnadidas((a) => [...a.filter((x) => x !== id), id]);
  };
  // Volver a poner lo que quitaste: vuelve a lo propuesto, y el ritmo dice dónde cabe (8.6).
  const repone = (id: string): void => {
    toca();
    setQuitadas((q) => q.filter((x) => x !== id));
  };
  const mueve = (id: string, aDia: number): void => {
    toca();
    setFijadas((f) => ({ ...f, [id]: aDia }));
    setDia(aDia);
  };

  // ---------- lo que se pinta en el mapa, según la etapa
  let camara: Camara = lejos ?? { centro: { lat: 28, lon: 8 }, cerca: movil ? 0.6 : 1.55 };
  let tenues: Punto[] = [];
  let vivos: Punto[] = [];
  let zona = null;
  let ruta: Punto[] = [];
  const otrasRutas: Punto[][] = [];
  const traslados: { linea: Punto[]; encendido: boolean }[] = [];
  const marcas: Marca[] = [];
  const pinDeCama = (id: string, opciones: { elegida?: boolean; mirando?: boolean } = {}): void => {
    const a = viaje?.alojamientos.find((x) => x.id === id);
    if (!a) return;
    marcas.push({
      id: `cama-${a.id}`,
      punto: a.punto,
      encima: opciones.elegida ? 6 : 4,
      pieza: (
        <button
          type="button"
          className="pin-cama"
          data-elegida={opciones.elegida ?? false}
          data-mirando={opciones.mirando ?? false}
          title={a.nombre}
          onClick={() => {
            setFicha(a.id);
            setEtapa("viaje");
          }}
        >
          {dinero(a.precio.total, a.precio.moneda, idioma)}
        </button>
      ),
    });
  };
  const pinDeParada = (
    id: string,
    n: number | null,
    tenue = false,
    chica = false,
    // Las de una consulta de las actividades (17.4) van con las suyas y abren su parada.
    suelta: { de: Map<string, Parada>; abierta: string | null; alTocar: (id: string) => void } | null = null,
  ): void => {
    const p = (suelta?.de ?? deParada).get(id);
    if (!p) return;
    const abierta = suelta === null ? parada : suelta.abierta;
    const alTocar = suelta === null ? setParada : suelta.alTocar;
    marcas.push({
      id: `parada-${p.id}`,
      punto: p.punto,
      encima: tenue ? 1 : abierta === p.id ? 8 : 5,
      pieza: (
        <div
          className={`pin-parada${tenue ? " pin-parada--tenue" : chica ? " pin-parada--chica" : ""}`}
          data-activa={abierta === p.id}
          title={p.nombre}
          role="button"
          tabIndex={0}
          style={p.foto && !tenue ? { backgroundImage: `url(${foto(p.foto.url, 128)})` } : undefined}
          onClick={() => alTocar(p.id)}
          onKeyDown={(e) => e.key === "Enter" && alTocar(p.id)}
        >
          {p.foto ? null : p.nombre.slice(0, 1)}
          {n !== null && <span className="pin-parada__n">{n}</span>}
        </div>
      ),
    });
  };

  // El sitio de un viaje que aún no está en el mapa: el que se acaba de buscar, o el de lo entendido.
  const sitio =
    etapa === "preguntas"
      ? (nuevo?.destino ?? null)
      : etapa === "casa" && entendido !== null
        ? {
            centro: entendido.destination.centre,
            caja: entendido.destination.box,
          }
        : null;
  if (sitio !== null) {
    const c = sitio.caja;
    // Una caja que cruza el meridiano 180 no se encuadra: se va a su centro.
    camara =
      c !== null && c.west < c.east
        ? { encuadre: { oeste: c.west, sur: c.south, este: c.east, norte: c.north }, cerca: 12 }
        : { centro: sitio.centro, cerca: 9 };
  }
  if (etapa === "motor" && motor !== null && motor.r.destino.nombre !== "") {
    const c = motor.r.destino.caja;
    camara =
      c !== null && c.west < c.east
        ? { encuadre: { oeste: c.west, sur: c.south, este: c.east, norte: c.north }, cerca: 12 }
        : { centro: motor.r.destino.centro, cerca: 9 };
  }
  // Lo que salió de una búsqueda del alojamiento suelto (17.3): cada uno con su precio, los que pasan los mínimos y,
  // tenues, los que se quedaron fuera. Con su ficha abierta, la cámara va a él.
  if (etapa === "motor" && motor?.clave === "lodging" && dormirSuelto !== null && dormirSuelto.n === motor.n) {
    const d = dormirSuelto.d;
    tenues = d.left_out.some.map((o) => o.point);
    vivos = d.found.puntos.map((p) => p.punto);
    for (const a of d.lodgings)
      marcas.push({
        id: `cama-${a.id}`,
        punto: a.punto,
        encima: a.id === fichaSuelta ? 6 : 4,
        pieza: (
          <button
            type="button"
            className="pin-cama"
            data-elegida={a.id === fichaSuelta}
            data-mirando={false}
            title={a.nombre}
            onClick={() => setFichaSuelta(a.id)}
          >
            {dinero(a.precio.total, a.precio.moneda, idioma)}
          </button>
        ),
      });
    const abierta = d.lodgings.find((a) => a.id === fichaSuelta);
    const puntos = d.lodgings.map((a) => a.punto);
    if (abierta !== undefined) camara = { centro: abierta.punto, cerca: 15.4 };
    else if (puntos.length > 0) camara = { encuadre: encuadreDe(puntos), cerca: 15.5 };
  }
  // Los días de una consulta de las actividades (17.4), como los de un viaje: sin dónde duermes.
  if (etapa === "motor" && motor?.clave === "activities" && vistaSuelta !== null) {
    const de = new Map(vistaSuelta.paradas.map((p) => [p.id, p]));
    const suelta = {
      de,
      abierta: paradaSuelta,
      alTocar: (id: string) => setParadaSuelta((actual) => (actual === id ? null : id)),
    };
    vistaSuelta.dias.forEach((d, i) => {
      const puntos = d.paradas.flatMap((id) => de.get(id)?.punto ?? []);
      if (diaSuelto !== null && i === diaSuelto) ruta = puntos;
      else otrasRutas.push(puntos);
      d.paradas.forEach((id, n) =>
        pinDeParada(
          id,
          i === diaSuelto ? n + 1 : null,
          diaSuelto !== null && i !== diaSuelto,
          diaSuelto === null,
          suelta,
        ),
      );
    });
    const delDia = diaSuelto === null ? null : (vistaSuelta.dias[diaSuelto] ?? null);
    const aLaVista = (delDia?.paradas ?? vistaSuelta.dias.flatMap((d) => d.paradas)).flatMap(
      (id) => de.get(id)?.punto ?? [],
    );
    if (aLaVista.length > 0) camara = { encuadre: encuadreDe(aLaVista), cerca: 15.5 };
  }
  if (etapa === "preguntas" && vistazoNuevo !== null) {
    vivos = vistazoNuevo.puntos.map((p) => p.punto);
    // Las zonas, con su precio más bajo. Para que no se pisen, de las que caen muy juntas se pinta la que más tiene:
    // juntas, medido sobre el trozo de mapa que se ve, y más en el móvil, que es más estrecho y solo lleva las que
    // tienen precio.
    const caja = nuevo?.destino.caja ?? null;
    const lados =
      caja === null || caja.west >= caja.east ? null : { x: caja.east - caja.west, y: caja.north - caja.south };
    const aparte = movil ? 0.4 : 0.12;
    const puestas: Punto[] = [];
    const porTamano = [...(vistazoNuevo.zonas ?? [])]
      .filter((z) => z.pasan > 0 && (!movil || z.desde !== null))
      .sort((a, b) => b.pasan - a.pasan);
    for (const z of porTamano) {
      const cerca = (p: Punto): boolean =>
        lados !== null &&
        Math.abs(p.lon - z.punto.lon) / lados.x < aparte &&
        Math.abs(p.lat - z.punto.lat) / lados.y < aparte * (movil ? 0.8 : 0.5);
      if (puestas.some(cerca)) continue;
      puestas.push(z.punto);
      marcas.push({
        id: `zona-${z.id}`,
        punto: z.punto,
        encima: 3,
        pieza: (
          <div className="pin-zona" title={t.primerVistazo.zona(z.pasan)}>
            {z.desde !== null && <b>{dinero(z.desde, vistazoNuevo.moneda, idioma)}</b>}
            <span>{t.primerVistazo.zona(z.pasan)}</span>
          </div>
        ),
      });
    }
  }
  if (etapa === "casa") {
    // Lo que la casa va contando se pinta donde pasa: la zona que se busca, lo encontrado y lo que se mira.
    const ha = (clase: Suceso["clase"]): Suceso[] => vivo.sucesos.filter((s) => s.clase === clase);
    const z = ha("zone").at(-1);
    if (z?.punto && z.radio && ha("lodgings_priced").length === 0) {
      zona = { punto: z.punto, radio: z.radio };
      camara = { encuadre: encuadreDelCirculo(z.punto, z.radio), cerca: 14.5 };
      marcas.push({ id: "pulso-zona", punto: z.punto, encima: 2, pieza: <div className="pulso" /> });
    }
    tenues = ha("lodgings_found").flatMap((s) => s.puntos ?? []);
    vivos = ha("lodgings_pass").flatMap((s) => s.puntos ?? []);
    const mirando = [...vivo.sucesos].reverse().find((s) => s.clase === "looking" || s.clase === "looked");
    if (mirando?.clase === "looking" && mirando.punto) {
      camara = { centro: mirando.punto, cerca: 15.2 };
      marcas.push({ id: "pulso-mira", punto: mirando.punto, encima: 2, pieza: <div className="pulso" /> });
    }
  }

  if (viaje !== null && etapa === "vistazo") {
    vivos = (viaje.vistazo?.puntos ?? []).map((p) => p.punto);
    camara = { encuadre: encuadreDe(vivos.length > 0 ? vivos : [viaje.destino.punto]), cerca: 14.5 };
  }

  if (viaje !== null && etapa === "vivo") {
    const ha = (clase: Suceso["clase"]): Suceso[] => r.vistos.filter((s) => s.clase === clase);
    const z = ha("zone").at(-1);
    const conPrecio = ha("lodgings_priced").length > 0;
    let enLaZona = null;
    if (z?.punto && z.radio && !conPrecio) {
      zona = { punto: z.punto, radio: z.radio };
      enLaZona = encuadreDelCirculo(z.punto, z.radio);
      marcas.push({ id: "pulso-zona", punto: z.punto, encima: 2, pieza: <div className="pulso" /> });
    }
    tenues = ha("lodgings_found").flatMap((s) => s.puntos ?? []);
    vivos = ha("lodgings_pass").flatMap((s) => s.puntos ?? []);
    const mirando = [...r.vistos].reverse().find((s) => s.clase === "looking" || s.clase === "looked");
    for (const f of ha("finalist")) {
      pinDeCama(f.ref ?? "", { mirando: mirando?.clase === "looking" && mirando.ref === f.ref });
    }
    const sitios = ha("sight");
    for (const s of sitios) pinDeParada(s.ref ?? "", null, false, true);
    const lineas = ha("day").map((s) =>
      (viaje.dias[(s.n ?? 1) - 1]?.paradas ?? []).flatMap((id) => deParada.get(id)?.punto ?? []),
    );
    ruta = lineas.at(-1) ?? [];
    otrasRutas.push(...lineas.slice(0, -1));
    if (sitios.length > 0) vivos = [];
    // La cámara sigue a lo que pasa: primero la zona que se busca, después los que pasan y, al final, el viaje entero.
    if (sitios.length > 0) camara = { encuadre: viaje.destino.encuadre, cerca: 14 };
    else if (enLaZona !== null) camara = { encuadre: enLaZona, cerca: 14.5 };
    else camara = { encuadre: encuadreDe(vivos.length > 0 ? vivos : [viaje.destino.punto]), cerca: 14.5 };
    if (mirando?.clase === "looking" && mirando.punto && sitios.length === 0) {
      camara = { centro: mirando.punto, cerca: 15.2 };
      marcas.push({ id: "pulso-mira", punto: mirando.punto, encima: 2, pieza: <div className="pulso" /> });
    }
  }

  if (viaje !== null && etapa === "viaje") {
    const delDia = dia === null ? null : (reparto.dias[dia] ?? null);
    reparto.dias.forEach((d, i) => {
      const puntos = d.paradas.flatMap((id) => deParada.get(id)?.punto ?? []);
      if (dia !== null && i === dia) ruta = puntos;
      else otrasRutas.push(puntos);
      // Con todos los días a la vista, las paradas van pequeñas y sin número; al abrir un día, las suyas crecen. Con
      // varias bases, el viaje entero se ve de lejos: las paradas, como puntos, y cada base con su nombre (15.8).
      d.paradas.forEach((id, n) =>
        pinDeParada(id, i === dia ? n + 1 : null, (dia !== null || varias) && i !== dia, dia === null),
      );
    });
    const fichaAbierta = viaje.alojamientos.find((a) => a.id === ficha);
    const aLaVista = (delDia?.paradas ?? reparto.dias.flatMap((d) => d.paradas)).flatMap(
      (id) => deParada.get(id)?.punto ?? [],
    );
    if (!varias) {
      // Dos maneras pueden dormir en el mismo sitio: su chincheta, una vez.
      for (const id of new Set(viaje.maneras.map((m) => m.alojamiento))) pinDeCama(id, { elegida: id === cama?.id });
      if (cama && !viaje.maneras.some((m) => m.alojamiento === cama.id)) pinDeCama(cama.id, { elegida: true });
      if (fichaAbierta && fichaAbierta.id !== cama?.id && !viaje.maneras.some((m) => m.alojamiento === fichaAbierta.id))
        pinDeCama(fichaAbierta.id);
      camara = fichaAbierta
        ? { centro: fichaAbierta.punto, cerca: 15.4 }
        : { encuadre: encuadreDe([...aLaVista, ...(cama ? [cama.punto] : [])]), cerca: 15.5 };
    } else {
      // Varias bases (15.8): cada base en su punto con su nombre y sus noches, la línea de cada traslado y, en cada
      // base, su alojamiento. Al abrir un día, la cámara va a su base; el del traslado enseña también de dónde vienes.
      const { bases, traslados: suyos } = porBasesDe(viaje);
      const baseAbierta = delDia === null ? null : baseDelDia(bases, delDia.fecha);
      const hoy = delDia === null ? null : trasladoDelDia(viaje, delDia.fecha);
      for (const x of suyos) {
        const de = bases.find((b) => b.id === x.de);
        const a = bases.find((b) => b.id === x.a);
        if (de && a) traslados.push({ linea: [de.punto, a.punto], encendido: hoy?.traslado.id === x.id });
      }
      const elegidas = new Set(camas.flatMap((c) => c.alojamiento?.id ?? []));
      const enManeras = new Set(
        viaje.maneras.flatMap((m) => alojamientosPorBase(viaje, m).flatMap((c) => c.alojamiento?.id ?? [])),
      );
      // Con todo el viaje a la vista, cada base es su nombre: sus camas salen al abrir uno de sus días.
      for (const id of enManeras)
        if (baseAbierta !== null && baseDelAlojamiento(viaje, id)?.id === baseAbierta)
          pinDeCama(id, { elegida: elegidas.has(id) });
      if (fichaAbierta && !enManeras.has(fichaAbierta.id)) pinDeCama(fichaAbierta.id);
      for (const b of bases) {
        const primerDia = reparto.dias.findIndex((d) => d.fecha === b.dias[0]);
        const noches = t.bases.noches(b.noches);
        marcas.push({
          id: `base-${b.id}`,
          punto: b.punto,
          encima: ENCIMA_DE_LA_BASE(baseAbierta !== null),
          pieza: (
            <button
              type="button"
              className="pin-base"
              data-tenue={baseAbierta !== null && b.id !== baseAbierta && hoy?.de.id !== b.id}
              aria-label={t.bases.enElMapa(b.nombre, noches)}
              title={t.bases.enElMapa(b.nombre, noches)}
              onClick={() => {
                setFicha(null);
                setPestana("days");
                setParada(null);
                setDia(primerDia < 0 ? null : primerDia);
              }}
            >
              <span className="pin-base__nombre">{b.nombre}</span>
              <span className="pin-base__noches">{noches}</span>
            </button>
          ),
        });
      }
      const camaAbierta = camas.find((c) => c.base.id === baseAbierta)?.alojamiento ?? null;
      const enElDia =
        delDia === null
          ? [...aLaVista, ...bases.map((b) => b.punto), ...camas.flatMap((c) => c.alojamiento?.punto ?? [])]
          : [
              ...aLaVista,
              ...(camaAbierta ? [camaAbierta.punto] : []),
              ...(hoy ? [hoy.de.punto, hoy.a.punto] : []),
              ...bases.filter((b) => b.id === baseAbierta).map((b) => b.punto),
            ];
      camara = fichaAbierta
        ? { centro: fichaAbierta.punto, cerca: 15.4 }
        : { encuadre: encuadreDe(enElDia.length > 0 ? enElDia : [viaje.destino.punto]), cerca: 15.5 };
    }
  }

  const hueco = movil
    ? { izquierda: 0, abajo: Math.round(alto * 0.5), arriba: 64 }
    : { izquierda: 452, abajo: 0, arriba: 70 };
  const abierta = viaje?.alojamientos.find((a) => a.id === ficha) ?? null;
  const comun = { t, idioma };
  // Lo que tienes delante, para el chat: la pantalla y su pieza abierta.
  const delante = pantallaDelPlan({
    etapa,
    pestana,
    dia,
    parada,
    ficha: abierta?.id ?? null,
    transporte: enElTransporte,
    cambios: conCambios,
    motor: etapa === "motor" && motor !== null ? { clave: motor.clave, n: motor.n } : null,
  });
  usePantalla(typeof pedido === "string" ? pedido : null, delante.at, delante.ref);

  return (
    <main className="app">
      <Mapa
        tema={tema}
        alPintar={() => setPintado(true)}
        camara={camara}
        hueco={hueco}
        tenues={tenues}
        vivos={vivos}
        zona={zona}
        ruta={ruta}
        otrasRutas={otrasRutas}
        traslados={traslados}
        marcas={marcas}
      />
      <Buscador
        t={t}
        idioma={idioma}
        // Sin sitio todavía (un motor suelto abierto por su dirección), la barra no se recoge en una línea vacía.
        recogido={movil && etapa !== "mundo" && !(etapa === "motor" && motor?.r.destino.nombre === "")}
        inicial={
          etapa === "preguntas" && nuevo !== null
            ? { texto: nuevo.destino.nombre, entrada: nuevo.entrada, salida: nuevo.salida }
            : etapa === "motor" && motor !== null
              ? { texto: motor.r.destino.nombre, entrada: motor.r.entrada, salida: motor.r.salida }
              : etapa === "mundo" && enLaBarra !== null
                ? enLaBarra
                : etapa === "casa" && entendido !== null
                  ? {
                      texto: entendido.destination.name,
                      entrada: entendido.dates.check_in,
                      salida: entendido.dates.check_out,
                    }
                  : {
                      texto: etapa === "mundo" ? "" : (viaje?.destino.nombre ?? ""),
                      // En el mundo, las fechas del ejemplo solo se proponen si la web va en seco: con la casa, las
                      // de un viaje nuevo las dice quien lo empieza.
                      entrada: etapa === "mundo" && cuenta !== "no_house" ? "" : (viaje?.entrada ?? ""),
                      salida: etapa === "mundo" && cuenta !== "no_house" ? "" : (viaje?.salida ?? ""),
                    }
        }
        alBuscar={alBuscar}
      />

      {etapa === "mundo" && (
        <Hoja corta etiqueta={t.mundo.saludo}>
          <Mundo
            {...comun}
            grabado={viaje?.destino.nombre ?? null}
            alProbar={() => setEtapa("vistazo")}
            noEsTuyo={typeof pedido === "string" && vivo.estado === null}
            conCasa={cuenta !== undefined && cuenta !== "no_house"}
          />
        </Hoja>
      )}
      {etapa === "preguntas" && nuevo !== null && (
        <Empezar
          key={`${nuevo.destino.nombre}|${nuevo.entrada}|${nuevo.salida}`}
          {...comun}
          inicial={nuevo}
          viaje={comoEsta === "started" ? (pedido ?? null) : null}
          cuenta={cuenta}
          alVistazo={setVistazoNuevo}
          alMotor={comoEsta === "started" ? undefined : (clave, r) => abrirMotor({ clave, n: null, r })}
          alEmpezar={(id) => {
            // La investigación ya corre en la casa: se va a la dirección del viaje, que la escucha en vivo.
            const direccion = new URL(window.location.href);
            direccion.searchParams.set("trip", id);
            direccion.searchParams.delete("at");
            window.location.assign(direccion);
          }}
        />
      )}
      {etapa === "motor" && motor !== null && motor.clave === "requirements" && (
        <Hoja etiqueta={t.motores.partes[motor.clave] ?? motor.clave}>
          <LosRequisitos
            // Una consulta pedida es la misma pantalla aunque llegue su sitio; sin pedir, otro sitio empieza de nuevo.
            key={
              motor.n !== null
                ? `consulta-${motor.n}`
                : `${motor.r.destino.nombre}|${motor.r.entrada}|${motor.r.salida}`
            }
            {...comun}
            inicial={motor.r}
            n={motor.n}
            alCambiar={(r) => setMotor((m) => (m === null || m.n !== null ? m : { ...m, r }))}
            alConsulta={(c) => {
              const deLaConsulta = respuestasDeLaConsulta(c, { idioma, moneda: null });
              if (deLaConsulta !== null) setMotor((m) => (m === null || m.n !== c.n ? m : { ...m, r: deLaConsulta }));
            }}
            alPedida={(n, r) => abrirMotor({ clave: motor.clave, n, r })}
            alOtraVez={(r) => abrirMotor({ clave: motor.clave, n: null, r })}
            alEntero={(c, r) => {
              const moneda = monedaDelNavegador(navigator.language);
              const deLaConsulta = c === null ? null : respuestasDeLaConsulta(c, { idioma, moneda });
              const pais = c === null ? r.destino.pais : ((c.asked.countries as string[] | undefined)?.[0] ?? null);
              aViajeEntero(deLaConsulta ?? (r.destino.nombre !== "" && motor.n === null ? r : null), pais);
            }}
            alVolver={cerrarMotor}
          />
        </Hoja>
      )}
      {etapa === "motor" && motor !== null && motor.clave === "lodging" && (
        <Hoja etiqueta={t.motores.partes[motor.clave] ?? motor.clave}>
          <DondeDormir
            // Una búsqueda pedida es la misma pantalla aunque llegue su sitio; sin pedir, otro sitio empieza de nuevo.
            key={
              motor.n !== null
                ? `consulta-${motor.n}`
                : `${motor.r.destino.nombre}|${motor.r.entrada}|${motor.r.salida}`
            }
            {...comun}
            inicial={motor.r}
            n={motor.n}
            abierta={fichaSuelta}
            alAbrir={setFichaSuelta}
            alCambiar={(r) => setMotor((m) => (m === null || m.n !== null ? m : { ...m, r }))}
            alConsulta={(c) => {
              const deLaConsulta = respuestasDeLaBusqueda(c, { idioma, moneda: null });
              if (deLaConsulta !== null) setMotor((m) => (m === null || m.n !== c.n ? m : { ...m, r: deLaConsulta }));
              setDormirSuelto(c.lodgings != null ? { n: c.n, d: c.lodgings } : null);
            }}
            alPedida={(n, r) => abrirMotor({ clave: motor.clave, n, r })}
            alOtraVez={(r) => abrirMotor({ clave: motor.clave, n: null, r })}
            alEntero={(c, r) => {
              const moneda = monedaDelNavegador(navigator.language);
              const deLaConsulta = c === null ? null : respuestasDeLaBusqueda(c, { idioma, moneda });
              const pais = c === null ? r.destino.pais : (c.place?.country ?? null);
              aViajeEntero(deLaConsulta ?? (r.destino.nombre !== "" && motor.n === null ? r : null), pais);
            }}
            alVolver={cerrarMotor}
          />
        </Hoja>
      )}
      {etapa === "motor" && motor !== null && motor.clave === "activities" && (
        <Hoja etiqueta={t.motores.partes[motor.clave] ?? motor.clave}>
          <LasActividades
            // Una consulta pedida es la misma pantalla aunque llegue su sitio; sin pedir, otro sitio empieza de nuevo.
            key={
              motor.n !== null
                ? `consulta-${motor.n}`
                : `${motor.r.destino.nombre}|${motor.r.entrada}|${motor.r.salida}`
            }
            {...comun}
            inicial={motor.r}
            n={motor.n}
            dia={diaSuelto}
            parada={paradaSuelta}
            alDia={setDiaSuelto}
            aLaParada={setParadaSuelta}
            alPintar={setVistaSuelta}
            alCambiar={(r) => setMotor((m) => (m === null || m.n !== null ? m : { ...m, r }))}
            alConsulta={(c) => {
              const deLaConsulta = respuestasDeLasActividades(c, idioma);
              if (deLaConsulta !== null) setMotor((m) => (m === null || m.n !== c.n ? m : { ...m, r: deLaConsulta }));
            }}
            alPedida={(n, r) => {
              setDiaSuelto(null);
              setParadaSuelta(null);
              abrirMotor({ clave: motor.clave, n, r });
            }}
            alOtraVez={(r) => abrirMotor({ clave: motor.clave, n: null, r })}
            alEntero={(c, r) => {
              const deLaConsulta = c === null ? null : respuestasDeLasActividades(c, idioma);
              aViajeEntero(deLaConsulta ?? (r.destino.nombre !== "" ? r : null), c?.place?.country ?? r.destino.pais);
            }}
            alVolver={cerrarMotor}
          />
        </Hoja>
      )}
      {conCambios && (
        <Cambios
          key={`${comoEsta}|${version}`}
          {...comun}
          id={pedido}
          para={para}
          alVolver={() => {
            setCambiando(false);
            const direccion = new URL(window.location.href);
            direccion.searchParams.set("at", "trip");
            window.history.replaceState(null, "", direccion);
          }}
        />
      )}
      {etapa === "casa" && vivo.estado && !conCambios && (
        <Hoja etiqueta={t.casa.titulo}>
          <EnCasa
            {...comun}
            estado={vivo.estado}
            sucesos={vivo.sucesos}
            deNoches={entendido === null ? 0 : noches(entendido.dates.check_in, entendido.dates.check_out)}
          />
        </Hoja>
      )}
      {etapa === "vistazo" && viaje !== null && (
        <Hoja
          corta
          etiqueta={t.vistazo.rotulo}
          pie={
            <div className="pie-columna">
              <button type="button" className="boton boton--ancho" onClick={() => setEtapa("vivo")}>
                {t.vistazo.empezar}
              </button>
              <span className="dato">{t.vistazo.gasta}</span>
            </div>
          }
        >
          <Vistazo {...comun} viaje={viaje} />
        </Hoja>
      )}
      {etapa === "vivo" && viaje !== null && (
        <Hoja
          etiqueta={t.vivo.rotulo}
          corta={r.acabado}
          pie={
            r.acabado ? (
              <>
                <button type="button" className="boton" onClick={() => setEtapa("viaje")}>
                  {t.vivo.ver}
                </button>
                <button type="button" className="enlace" onClick={r.otraVez}>
                  {t.vivo.otra}
                </button>
              </>
            ) : (
              <button type="button" className="enlace" onClick={() => setEtapa("viaje")}>
                {t.vivo.saltar}
              </button>
            )
          }
        >
          <EnVivo {...comun} viaje={viaje} r={r} />
        </Hoja>
      )}
      {etapa === "viaje" && viaje !== null && impactoSuelto !== null && (
        <Hoja etiqueta={t.momentos.impacto}>
          <ElImpacto {...comun} impacto={impactoDe(impactoSuelto)} alAhoraNo={() => setImpactoSuelto(null)} />
        </Hoja>
      )}
      {etapa === "viaje" && viaje !== null && enElTransporte && impactoSuelto === null && !conCambios && (
        <Hoja
          etiqueta={t.transporte.titulo}
          pie={
            <button type="button" className="enlace" onClick={() => setEnElTransporte(false)}>
              {t.ficha.volver}
            </button>
          }
        >
          <ElTransporte
            {...comun}
            viaje={viaje}
            manera={elegida?.id ?? manera}
            id={pedido != null && enElMapa ? pedido : null}
            cerrado={comoEsta === "closed"}
            alQuedarte={setTransporteElegido}
          />
        </Hoja>
      )}
      {etapa === "viaje" &&
        viaje !== null &&
        abierta === null &&
        impactoSuelto === null &&
        !enElTransporte &&
        !conCambios && (
          <Hoja etiqueta={t.viaje.rotulo}>
            {cambioParado !== null && pedido != null && (
              <TuCambioParado
                {...comun}
                id={pedido}
                cambio={cambioParado}
                sePuede={vivo.estado?.research?.stopped?.options?.includes("retry") ?? false}
                bases={vivo.estado?.research?.stopped?.bases ?? null}
              />
            )}
            <TuViaje
              {...comun}
              viaje={viaje}
              reparto={reparto}
              pestana={pestana}
              dia={dia}
              ritmo={ritmo}
              manera={elegida?.id ?? manera}
              parada={parada}
              quitadas={quitadas}
              anadidas={anadidas}
              aLaPestana={setPestana}
              alDia={(d) => {
                setDia(d);
                setParada(null);
              }}
              alRitmo={(r) => {
                toca();
                setRitmo(r);
              }}
              aLaManera={(m) => {
                toca();
                setManera(m);
                // Otra manera trae su alojamiento: el que elegiste antes era sobre la de antes.
                setAlojamientoElegido(null);
              }}
              aLaParada={(id) => setParada((actual) => (actual === id ? null : id))}
              alAlojamiento={setFicha}
              alQuitar={quita}
              alAnadir={anade}
              alMover={mueve}
              alReponer={repone}
              fijadas={fijadas}
              paraMensajes={pedido != null && (comoEsta === "on_map" || comoEsta === "closed") ? pedido : null}
              tuyo={pedido != null && comoEsta === "on_map" ? pedido : null}
              version={vivo.estado?.trip.version ?? null}
              alTransporte={() => setEnElTransporte(true)}
              alojamiento={alojamientoElegido}
              transporte={transporteElegido}
            />
            {pedido != null && comoEsta === "closed" && (
              <ATuGuia viaje={pedido} manera={elegida?.id ?? manera} idioma={idioma} />
            )}
            {tuyas.guardado === "fallo" && <p className="aviso">{t.momentos.noGuardado}</p>}
            {para !== null && pedido != null && (
              <>
                <SeQuedaronAtras {...comun} atras={para.behind} />
                <div className="grupo cambiar">
                  <button type="button" className="boton boton--hueco" onClick={() => setCambiando(true)}>
                    {t.cambios.abrir}
                  </button>
                  <span className="dato">{t.cambios.abrirTexto}</span>
                </div>
              </>
            )}
            {pedido != null && versiones !== null && versiones.length > 0 && (
              <TusVersiones {...comun} id={pedido} versiones={versiones} />
            )}
            {/* Compartir tu viaje (11.5): un enlace de solo lectura para quien viaja contigo. */}
            {typeof pedido === "string" && enElMapa && <Compartir {...comun} viaje={pedido} />}
          </Hoja>
        )}
      {etapa === "viaje" && viaje !== null && abierta !== null && (
        <Hoja etiqueta={abierta.nombre}>
          <Ficha
            {...comun}
            a={abierta}
            nochesDelViaje={noches(viaje.entrada, viaje.salida)}
            base={varias ? baseDelAlojamiento(viaje, abierta.id) : null}
            alVolver={() => setFicha(null)}
          />
          {pedido != null && comoEsta === "on_map" && (
            <TuAlojamiento
              {...comun}
              id={pedido}
              viaje={viaje}
              a={abierta}
              manera={elegida}
              duermes={cama?.id ?? null}
              gustos={gustos}
              alGustos={(g) => {
                toca();
                setGustos(g);
              }}
              alElegir={(a) => {
                toca();
                setAlojamientoElegido(a);
              }}
            />
          )}
        </Hoja>
      )}
      <Cargando texto={t.cargando} fuera={pintado} />
    </main>
  );
}
