// La puerta de la casa a la web: lo único que la web puede pedir. La web entra con su llave; el viajero, con su
// cuenta: la casa sabe de quién es cada petición por su sesión, y solo da cada viaje a su dueño. Mientras se
// investiga, cuenta en vivo lo que pasa.
//
// Lo que sale por aquí lo lee un viajero: van claves y números, nunca el porqué de un rojo, ni el nombre de un
// asiento, ni una ruta del disco, ni una contraseña, ni una clave de IA. La clave de IA se guarda cifrada en su
// cuenta y solo se descifra para lanzar su investigación.
//
//   GET    /salud                      sin llave: que la casa está
//   POST   /vistazo                    el primer vistazo de lo entendido: sin sesión, con su freno, y sin guardar nada
//   POST   /cuentas                    registrarse, con correo y contraseña; deja la sesión abierta
//   POST   /sesiones                   entrar
//   DELETE /sesiones                   salir
//   GET    /cuenta                     quién soy, si tengo puesta mi clave de IA y con qué pienso
//   PUT    /cuenta/clave               pone mi clave de IA        DELETE la borra
//   GET    /cuenta/gasto               lo que ha gastado cada viaje mío, el total y lo que costaría el siguiente
//   GET    /viajes                     mis viajes
//   POST   /viajes                     abre un viaje con lo entendido hasta ahora
//   GET    /viajes/<id>                cómo está, y por dónde va su investigación
//   PUT    /viajes/<id>/entendido      cambia lo entendido, mientras no esté confirmado
//   POST   /viajes/<id>/empezar        el botón: confirma, da el adelante (con su techo, si se da) y lanza
//   POST   /viajes/<id>/confirmar      tu confirmación de lo que he entendido, o tus respuestas, o que sigues
//                                       aunque un papel bloquee ({ "papers": "go_on" }): y sigue
//   POST   /viajes/<id>/reintentar     volver a intentarlo en un run parado: solo el paso que lo paró, y sigue
//   GET    /viajes/<id>/eventos        lo que pasa, en vivo (sucesos del servidor)
//   GET    /viajes/<id>/version[/<n>]  el viaje que se enseña, o una versión de antes
//   POST   /viajes/<id>/guia           «Quiero mi guía», con el viaje cerrado, su manera ({ "way" }) y su techo
//   GET    /viajes/<id>/guia           cómo está la última guía: si sale, si salió, de qué versión y si se quedó atrás
//   GET    /viajes/<id>/guia/documento la guía hecha, como documento: la página que se ve, se imprime y se descarga
//   POST   /viajes/<id>/cerrar         «me quedo con este», con su manera y tus días ({ "way", "days", "pace" }); o
//                                       que sigues aunque un
//                                       precio haya subido mucho ({ "prices": "go_on" })
//   GET    /viajes/<id>/transporte     el transporte de tu viaje, la última búsqueda y lo que cambió (8.3)
//   POST   /viajes/<id>/transporte     buscarlo otra vez, movido a donde pides ({ "move" }): código, sin IA
//   POST   /viajes/<id>/transporte/elegir  rehacer con una opción de esa búsqueda ({ "search", "option" }), tras el
//                                      impacto y con tu adelante: el que cruza la mira, y deja una versión nueva
//   GET    /viajes/<id>/cierre         por dónde va el último cierre, de qué versión es y, si espera tu sí, lo que
//                                       ha cambiado
//   POST   /viajes/<id>/dia            un mensaje tuyo para tus días ({ "said", "day" }): lo que costaría, sin
//                                       cambiar nada; con { "go": true, "ceiling" }, tu botón, y el del día a día
//                                       se pone a ello
//   GET    /viajes/<id>/dia            cómo va tu último mensaje: lo que dijiste, por dónde va y lo que cambió
//   POST   /viajes/<id>/entradas       mirar las entradas de los sitios que no se miraron ({ "sights" }): lo que
//                                       costaría; con { "go": true, "ceiling" }, tu botón (14.7)
//   GET    /viajes/<id>/cambiar        para cambiar lo que pediste (8.5): lo entendido del que partes, cómo se
//                                       rehace y lo que se ha quedado atrás (un cierre o una guía)
//   POST   /viajes/<id>/cambiar        cambia lo que pediste ({ "understood", "go_ahead", "ceiling" }): rehace solo
//                                       lo que deja de valer, con tu adelante si gasta; otro destino es otro viaje
//   POST   /requisitos                 el motor de los requisitos, suelto (16.2, 17.2): los papeles para unos
//                                       pasaportes, unos países y unas fechas, sin un viaje ({ "passports",
//                                       "children", "countries", "dates", "place", "ceiling" }); es tu botón
//   GET    /requisitos/<n>             cómo está esa consulta, y su tabla
//   POST   /alojamiento                el motor del alojamiento, suelto (17.3): dónde dormir en un sitio, unas
//                                       noches y un grupo, sin un viaje ({ "where", "dates", "who", "tastes",
//                                       "place", "ceiling" }); es tu botón
//   GET    /alojamiento/<n>            cómo está esa búsqueda, y sus alojamientos
//   POST   /actividades                el motor de las actividades, suelto (17.4): qué ver en un sitio en unas fechas,
//                                       sin un viaje ({ "dates", "travellers", "looking_for", "pace", "language",
//                                       "currency", "place" o "trip", "ceiling" }); es tu botón
//   GET    /actividades/<n>            cómo está esa consulta, y sus días
//   GET    /consultas                  tus consultas sueltas, de todos los motores (17.1), y lo que cuesta una
//   GET    /chat                       lo hablado con el conductor (16.3): el de un viaje tuyo (`?trip=<id>`) o, sin
//                                       él, el de sin viaje; si está contestando, y lo que ha gastado ese chat
//   POST   /chat                       un mensaje al conductor ({ "trip", "screen", "said" }): gasta de tu IA, y
//                                       contesta de fondo; su número
//   POST   /chat/botones/<id>          tu botón para lo que pidió el conductor ({ "ceiling", "price_for", "place":
//                                       el sitio que elegiste con el nombre que dio, para un motor suelto })
//   GET    /viajes/<id>/compartir      tu enlace para compartir el viaje (11.5): si lo tienes y hasta cuándo vale
//   POST   /viajes/<id>/compartir      crea el enlace y lo da una sola vez; el de antes deja de valer
//                                       DELETE lo quita, y deja de abrir en el momento
//   POST   /compartido                 abre un viaje compartido ({ "secret" }): sin sesión y con su freno; la foto
//                                       de solo lectura, o lo mismo para uno que no existe, se quitó o caducó
//
// Cada ruta de un viaje y del motor es una acción de la casa (`agent/data/acciones.ts`), y pasa por su único camino
// (`agent/launcher/acciones.ts`), el mismo que usa el conductor sin HTTP (`puerta.acciones`): la ruta es el botón
// del viajero. Las cuentas, las sesiones, la clave, el primer vistazo, lo que se cuenta en vivo y el chat no son
// acciones: el chat es el conductor, que las pide por ese mismo camino (`agent/launcher/chat.ts`).

import { timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { join } from "node:path";
import { FRENOS_DE_LA_PUERTA, type FrenosDeLaPuerta } from "../data/frenos.ts";
import { PARADO, PASOS } from "../data/pasos.ts";
import { puertaEntendido } from "../gates/puerta_entendido.ts";
import type { Lanzador } from "./asiento.ts";
import { actaDe, actaDeCara, paradaDeCara } from "./acta.ts";
import { adelanteDe, darElAdelante, llevar, type AlLlevar } from "./casa.ts";
import { confirmar, FalloAlConfirmar, paraConfirmar, turnoDelViajero } from "./escuchar.ts";
import { paraElViajero, seguirConLosPapeles, turnoDeLosPapeles } from "./papeles.ts";
import {
  abrirSesion,
  borrarClave,
  claveDe,
  claveQueVale,
  correoQueVale,
  cuantasCuentas,
  entrar,
  FalloDeCuenta,
  guardarClave,
  publica,
  registrar,
  salir,
  sesionDe,
  type Cuenta,
} from "./cuentas.ts";
import { gastoDeLaCuenta, gastoPorAsiento, gastoPorLlamada } from "./gasto.ts";
import {
  estadoDelViaje,
  guardarElecciones,
  huellaDelViaje,
  leerElecciones,
  basesParaElConductor,
  nombresDelViaje,
  versionesDe,
  viajeDeLaVersion,
} from "./momentos.ts";
import { CLASES_DE_CAMBIO, type ClaseDeCambio } from "../data/momentos.ts";
import { EleccionQueNoVale, paraElCierre } from "../scripts/elecciones.ts";
// Dos momentos llaman igual a su pedido que no vale: el del transporte entra aquí con su apellido.
import { conTuTransporte, PedidoQueNoVale as PedidoDeTransporteQueNoVale } from "../scripts/otro_transporte.ts";
import { BUSQUEDAS_DE_TRANSPORTE, ELECCIONES_DE_TRANSPORTE } from "../data/transporte.ts";
import {
  buscarElTransporte,
  busquedaDeCara,
  FalloDelTransporte,
  loQuePideLaOpcion,
  transporteDeCara,
} from "./otro_transporte.ts";
import { cambioParado, FalloAlRehacer, rehacer, rehechoDe, soltarElCambio } from "./rehacer.ts";
import { clasesDelCambio, impactoDe } from "../scripts/impacto.ts";
import { Frenado, frenoDelVistazo, type Freno } from "./freno.ts";
import { conocidos, Ocupado, turnos, ventanas } from "./frenos.ts";
import { pararRun, type Fuentes } from "./investigar.ts";
import { FalloAlReintentar, reintentar } from "./reintentar.ts";
import { documentoDeLaGuia, FalloDeLaGuia, guiaDeCara, llevarLaGuia, pedirGuia, type AlLlevarLaGuia } from "./guia.ts";
import {
  abandonarElCierre,
  cierreDeCara,
  comprobarEnlace,
  elegir,
  etapaDe,
  FalloAlCerrar,
  llevarElCierre,
  seguir,
  type FuentesDelCierre,
  versionDelCierre,
} from "./cerrar.ts";
import { conTusDias } from "../scripts/cierre.ts";
import {
  abrirViaje,
  apuntar,
  cambiarLoEntendido,
  cuantosViajes,
  leerDiario,
  leerVersion,
  leerViaje,
  nuevoCierre,
  nuevoRun,
  pasar,
  ultimoCierre,
  ultimoRun,
  viajeDelRun,
  viajesDe,
  volverA,
  type ViajeEnLaMesa,
} from "./mesa.ts";
import { porBasesDe, type Viaje } from "../output/viaje.ts";
import { CAMBIOS_DE_ALOJAMIENTO, PREGUNTA } from "../data/alojamiento.ts";
import {
  comprobarGustos,
  comprobarPedido,
  comprobarPedidoEnTodas,
  conLoPedidoDeAntes,
  conTuAlojamiento,
  PedidoQueNoVale,
} from "../scripts/alojamiento.ts";
import {
  pedidoDeLaVersion,
  clasesDelPedido,
  conTusGustos,
  DEL_ALOJAMIENTO,
  FalloDeLaPregunta,
  gastoDeUnaMirada,
  impactoDelAlojamiento,
  llevarLaPregunta,
  pedirPregunta,
  preguntaDeCara,
  tusGustosDePartida,
  type AlLlevarLaPregunta,
} from "./alojamiento.ts";
import { comprobarVistazo } from "../output/viaje.ts";
import type { Entendido } from "../scripts/formas.ts";
import { claveDelVistazo, FalloDelVistazo, primerVistazo, type Esperas } from "../scripts/vistazo.ts";
import { porDondeVa } from "./pasos.ts";
import {
  FalloDeUnDia,
  mensajeDeCara,
  pedirLasEntradas,
  pedirUnDia,
  prepararLasEntradas,
  prepararUnDia,
} from "./dia_a_dia.ts";
import { impactoDeUnDia, MensajeQueNoVale } from "../scripts/dia_a_dia.ts";
import { anadirUnSitio, FalloDeLaRuta, pedirLaRuta, prepararLaRuta, quitarUnSitio } from "./ruta_y_sitios.ts";
import { SitioQueNoVale } from "../scripts/ruta_y_sitios.ts";
import { TOPE_DE_CAMBIOS, TOPES_DE_UN_VIAJE } from "../data/momentos.ts";
import { cambioQueNoVale, queTrae } from "../scripts/cambios.ts";
import { cartasDelViaje } from "./carrusel.ts";
import { guardarJson } from "./mesa.ts";
import { cerrarLoCortadoDeLaMesa, gastoDe, trabajosDe } from "./trabajos.ts";
import { leerVivo } from "./vivo.ts";
import { ACCIONES, LETRAS_DEL_NOMBRE_DEL_SITIO, MOTORES, TODAS_LAS_BASES, type Accion } from "../data/acciones.ts";
import { MIRADOS_EN_EL_VIAJE, MIRADOS_POR_BASE } from "../data/bases.ts";
import { ALOJAMIENTOS_TUYOS, BUSQUEDAS_DE_LO_TUYO, CAPTURA, PESO_DE_LA_CAPTURA } from "../data/tuyo.ts";
import { abrirConElTuyo, buscarElTuyo, FalloDeLoTuyo, impactoDeUnTuyo, prepararElTuyo } from "./tuyo.ts";
import {
  carpetaDeLaCaptura,
  guardarCaptura,
  guardarLoDecidido,
  lecturaDeCara,
  llevarLaLectura,
  loQuePideLaCaptura,
  noEntroPor,
  pedirLectura,
  type AlLlevarLaLectura,
  type Encoger,
} from "./captura.ts";
import { caminoDeLasAcciones, FalloDeAccion, type Camino, type Impacto, type Quien } from "./acciones.ts";
import {
  carpetaDelChat,
  comprobarLoDicho,
  gastoDeUnChat,
  gastoDeUnMensaje,
  llevarMensaje,
  loHabladoDeCara,
  pedirMensaje,
  type AlLlevarElChat,
} from "./chat.ts";
import {
  apuntarElViaje,
  carpetaDeUnaConsulta,
  consultaDeCara,
  consultasDeLaCuenta,
  FalloDelMotor,
  llevarConsulta,
  lugarQueVale,
  llevarLasConsultasAlRun,
  pedirConsulta,
  type AlLlevarUnaConsulta,
  type DeUnaLlamada,
  type MotorSuelto,
} from "./motor.ts";
import { construidos, motorSuelto } from "./motores.ts";
import { abrirEnlace, crearEnlace, enlaceDe, quitarEnlace, viajeCompartido } from "./compartir.ts";

/** Lo más que pesa lo que manda la web en una petición, los viajes que puede tener un dueño y los que le escuchan. */
export const PESO_DE_UNA_PETICION = 64 * 1024;
export const VIAJES_DE_UN_DUENO = FRENOS_DE_LA_PUERTA.viajes.deUnDueno;
export const OYENTES_DE_UN_VIAJE = FRENOS_DE_LA_PUERTA.oyentes.deUnViaje;
/** La cabecera donde la web pasa la sesión del viajero, que guarda en una cookie que su navegador no deja leer. */
export const CABECERA_DE_LA_SESION = "x-eldorado-session";
/** Cuántas veces se puede fallar al entrar con un correo desde un mismo sitio, y en cuánto tiempo, antes de esperar. */
export const INTENTOS_DE_ENTRAR = {
  fallos: FRENOS_DE_LA_PUERTA.fallos.porCorreoYCliente,
  minutos: FRENOS_DE_LA_PUERTA.fallos.minutos,
};
/**
 * La cabecera donde la web dice quién pide, resumido (no su dirección tal cual), para que cada freno lleve la cuenta
 * de cada uno: el primer vistazo, registrarse, entrar y comprobar una clave. Sin ella, solo cuentan el freno de cada
 * cuenta y el de toda la casa.
 */
export const CABECERA_DEL_CLIENTE = "x-eldorado-client";

export type OpcionesDeLaPuerta = {
  mesa: string;
  /** La llave con la que entra la web. Larga: no es una contraseña de persona. */
  llave: string;
  /** El secreto con el que se cifra la clave de IA de cada cuenta: 32 bytes, del entorno de la casa. */
  secreto: Buffer;
  fuentes: () => Fuentes;
  /** Quien piensa en los asientos, para la clave de IA de un viajero. Sin él, el botón dice que no hay IA. */
  lanzador?: (clave: string) => Lanzador;
  /** Si una clave de IA sirve, preguntado a la IA. Sin ello, la clave se guarda sin comprobar. */
  claveQueFunciona?: (clave: string) => Promise<boolean>;
  /**
   * Quien piensa con la cuenta de la casa, y los correos que la usan. Solo esos: cualquier otra cuenta piensa con
   * su clave o con nada, aunque la casa tenga la suya.
   */
  lanzadorDeLaCasa?: Lanzador;
  correosDeLaCasa?: string[];
  hoy?: () => Date;
  alLlevar?: AlLlevar;
  /** Cómo se lleva una guía: su tope y de dónde se bajan sus fotos. */
  alLlevarLaGuia?: AlLlevarLaGuia;
  /** Cómo se lleva una pregunta sobre un alojamiento (8.2): su tope de tiempo, para las pruebas. */
  alLlevarLaPregunta?: AlLlevarLaPregunta;
  /** Cómo se lleva una consulta de un motor suelto (16.2, 17.1): su tope de tiempo, para las pruebas. */
  alLlevarLosRequisitos?: AlLlevarUnaConsulta;
  /** Cómo se lleva un mensaje al conductor en el chat (16.3): su tope de tiempo, para las pruebas. */
  alLlevarElChat?: AlLlevarElChat;
  /** Cómo se lleva la lectura de la captura de un vuelo (16.5): su tope y su reloj, para las pruebas. */
  alLlevarLaLectura?: AlLlevarLaLectura;
  /** Cómo se encoge una captura que sube el viajero (16.5); de partida, con `sharp`. */
  encogerCaptura?: Encoger;
  /** Cada cuánto mira la casa si hay algo nuevo que contar a quien escucha, y cada cuánto le da señal de vida. */
  cadaMs?: number;
  latidoMs?: number;
  /** El freno del primer vistazo, si no es el de `agent/data/vistazo.ts`, y lo que espera a cada fuente. */
  freno?: Partial<Freno>;
  /** Los frenos de la puerta, si no son los de `agent/data/frenos.ts`: cada grupo, en parte. */
  frenos?: {
    [K in keyof FrenosDeLaPuerta]?: FrenosDeLaPuerta[K] extends object
      ? Partial<FrenosDeLaPuerta[K]>
      : FrenosDeLaPuerta[K];
  };
  esperasDelVistazo?: Esperas;
  /**
   * Lo que responde un enlace al cerrar un viaje. Sin ello, se pregunta a cada web con una sola petición de su
   * cabecera (`comprobarEnlace`).
   */
  comprobarEnlace?: FuentesDelCierre["comprobar"];
};

export type Puerta = {
  servidor: Server;
  /** Los viajes que se están investigando ahora mismo en esta casa. */
  enMarcha: () => string[];
  /** Espera a que acaben las investigaciones en marcha: para las pruebas y para apagar con orden. */
  esperar: () => Promise<void>;
  cerrar: () => Promise<void>;
  /**
   * Las acciones de la casa, por su único camino (16.2), sin pasar por HTTP: lo que usa el conductor. Lo que gasta no
   * se hace sin el botón del viajero (`agent/launcher/acciones.ts`).
   */
  acciones: Pick<Camino<unknown>, "claves" | "comprobar" | "hacer" | "pulsar" | "botones">;
};

type Peticion = {
  metodo: string;
  partes: string[];
  consulta: URLSearchParams;
  dueno: string;
  cuerpo: unknown;
  cuenta: Cuenta;
  /** Quien pide, como lo dice la web, resumido; null si no lo dice. */
  cliente: string | null;
};
type Entrada = { metodo: string; partes: string[]; cuerpo: unknown; sesion: unknown; cliente: string | null };
type Respuesta = { estado: number; cuerpo: unknown };

/** Por qué no se hace lo pedido: su estado y su clave. Es el de las acciones, que la puerta dice con su estado. */
class Fallo extends FalloDeAccion {}

const NO_HAY = (): Fallo => new Fallo(404, "not_found");

/**
 * Las rutas de los motores sueltos construidos (17.1), de sus acciones: `POST /<raíz>` es la que pide una consulta (y
 * gasta), y `GET /<raíz>/<n>`, la que la mira.
 */
function rutasDeLosMotores(): Map<string, { pide: string; mira: string }> {
  const rutas = new Map<string, { pide: string; mira: string }>();
  for (const m of MOTORES) {
    if (m.estado !== "built") continue;
    const suyas = ACCIONES.filter((a) => a.motor === m.clave && a.estado === "built" && a.ruta !== undefined);
    const pide = suyas.find((a) => a.gasta !== "never");
    const mira = suyas.find((a) => a.lee);
    const raiz = /^POST \/([a-z]+)$/.exec(pide?.ruta ?? "")?.[1];
    if (pide !== undefined && mira !== undefined && raiz !== undefined)
      rutas.set(raiz, { pide: pide.clave, mira: mira.clave });
  }
  return rutas;
}
const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function leerJson(ruta: string): Record<string, unknown> | null {
  try {
    const leido: unknown = JSON.parse(readFileSync(ruta, "utf8"));
    return objeto(leido) ? leido : null;
  } catch {
    return null;
  }
}

/** Lo que se dice de un viaje en una lista: quién es, cómo está y a dónde va. */
function resumen(v: ViajeEnLaMesa): Record<string, unknown> {
  const e = leerJson(join(v.carpeta, "entendido.json"));
  const destino = objeto(e?.destination) ? e.destination : {};
  const fechas = objeto(e?.dates) ? e.dates : {};
  const texto = (x: unknown): string | null => (typeof x === "string" ? x.slice(0, 200) : null);
  return {
    id: v.ficha.id,
    state: v.ficha.estado,
    version: v.ficha.version,
    versions: v.ficha.versiones.map((x) => ({ n: x.n, when: x.cuando })),
    created: v.ficha.creado,
    changed: v.ficha.cambiado,
    destination: texto(destino.name),
    country: texto(destino.country),
    check_in: texto(fechas.check_in),
    check_out: texto(fechas.check_out),
  };
}

/** A qué paso de la investigación pertenece un asiento: al viajero se le dice el paso, nunca el asiento. */
const pasoDelAsiento = (asiento: string): string => PASOS.find((p) => p.quien === asiento)?.id ?? "other";

/** Cómo está un viaje y por dónde va su investigación, dicho para la web. */
function estadoDe(v: ViajeEnLaMesa, enMarcha: boolean): Record<string, unknown> {
  const run = ultimoRun(v);
  if (run === null) return { trip: resumen(v), research: null };
  const gasto = gastoDe(run);
  return {
    trip: resumen(v),
    research: {
      running: enMarcha,
      steps: porDondeVa(run).map((p) => ({ id: p.id, state: p.estado, waiting: p.esperan.length })),
      jobs: trabajosDe(run).map((t) => ({
        step: pasoDelAsiento(t.asiento),
        state: t.estado,
        usd: t.gasto?.usd ?? null,
      })),
      spent: { usd: gasto.usd, turns: gasto.turnos, known: gasto.sabido },
      ceiling: adelanteDe(run)?.techo ?? null,
      // Si se paró: dónde, qué clase de parada es y qué puede hacer el viajero, por claves (y la frase del conductor,
      // solo si pasó su puerta de palabras).
      stopped: existsSync(join(run, PARADO)) ? paradaDeCara(run) : null,
      // Si es un cambio, de qué versión parte: con el viaje como su versión, es tu cambio el que se paró.
      change: cambioDeCara(v, run),
      told: leerVivo(run).length,
      // Su turno: lo que he entendido, para que lo confirme; o los papeles, si algo bloquea. Solo lo lee su dueño.
      waiting_for_you: turnoDelViajero(run) || turnoDeLosPapeles(run),
      heard: paraConfirmar(run),
      papers: paraElViajero(run),
    },
  };
}

/** De qué versión parte el último run si rehace una por un cambio, y su número; null si no la rehace. */
function cambioDeCara(v: ViajeEnLaMesa, run: string): { from: number; run: number; changes: string[] } | null {
  const r = rehechoDe(run);
  return r === null ? null : { from: r.version, run: v.ficha.runs.length, changes: [...r.cambio] };
}

/** Lo que ha gastado una cuenta, dicho para la web: números y fechas, y de cada viaje, a dónde va. */
function gastoDeCara(g: ReturnType<typeof gastoDeLaCuenta>): Record<string, unknown> {
  return {
    trips: g.viajes.map((v) => ({
      id: v.id,
      destination: v.destino,
      check_in: v.entrada,
      check_out: v.salida,
      usd: v.usd,
      calls: v.llamadas,
      known: v.sabido,
      // Lo que, de `usd`, es de asientos cortados: contado hasta el corte (14.7).
      cut_usd: v.deCortados,
      last: v.ultima,
      researches: v.investigaciones,
    })),
    total: { usd: g.total.usd, calls: g.total.llamadas, known: g.total.sabido, cut_usd: g.total.deCortados },
    // Lo que gastaron tus mensajes al conductor (16.3): ya va dentro del total.
    chat: { usd: g.chat.usd, calls: g.chat.llamadas, known: g.chat.sabido },
    next: g.siguiente === null ? null : { usd: g.siguiente.usd, from: g.siguiente.de },
  };
}

/** Lo que se contó, sin la hora de reloj: a la web le basta el orden y los milisegundos desde el principio. */
function contado(run: string, desde: number): unknown[] {
  return leerVivo(run, desde).map((s) => {
    const { cuando: _cuando, ...suceso } = s as typeof s & { cuando?: string };
    return suceso;
  });
}

export function puertaALaWeb(o: OpcionesDeLaPuerta): Puerta {
  if (o.llave.length < 24) throw new Error("la llave de la web es demasiado corta");
  if (o.secreto.length !== 32) throw new Error("el secreto de la casa tiene que ser de 32 bytes");
  const llave = Buffer.from(o.llave);
  const hoy = o.hoy ?? ((): Date => new Date());
  const marchas = new Map<string, Promise<void>>();
  /** Las guías que se están escribiendo ahora, por su viaje: una a la vez por viaje. */
  const guias = new Map<string, Promise<void>>();
  /** Los viajes que están buscando otra vez su transporte ahora: una búsqueda a la vez por viaje (8.3). */
  const buscandoTransporte = new Set<string>();
  /** Lo tuyo que se está haciendo ahora, por su viaje (16.5): buscar uno tuyo en la fuente, o leer una captura. */
  const conLoTuyo = new Set<string>();
  const lecturas = new Map<string, Promise<void>>();
  /** Los viajes que están buscando un sitio por su nombre ahora, para añadirlo (16.6): uno a la vez por viaje. */
  const buscandoSitio = new Set<string>();
  /**
   * Las consultas sueltas de los motores (17.1) que se están llevando ahora, por su dueño: una a la vez por cuenta, de
   * cualquier motor, con cuál es.
   */
  const consultas = new Map<string, Promise<void>>();
  const deLaConsulta = new Map<string, { motor: string; n: number }>();
  /** Los mensajes al conductor que se están contestando ahora, por su dueño: uno a la vez por cuenta (16.3). */
  const chats = new Map<string, { viaje: string | null; marcha: Promise<void> }>();
  const oyentes = new Map<string, number>();
  const oyentesDeCuenta = new Map<string, number>();
  const abiertos = new Set<ServerResponse>();
  const deLaCasa = new Set((o.correosDeLaCasa ?? []).flatMap((c) => correoQueVale(c) ?? []));
  // Al arrancar, nada de esta casa trabaja aún: lo que se quedó trabajando en un chat, en la lectura de una captura o
  // en una consulta suelta se cortó con la casa de antes, y se cierra, con lo que gastó como no sabido.
  cerrarLoCortadoDeLaMesa(o.mesa, hoy());

  /** Con qué piensa una cuenta: la de la casa, solo si su correo está en la lista; si no, su clave, o nada. */
  const conQuePiensa = (c: Cuenta): "house" | "key" | null => {
    const correo = correoQueVale(c.correo);
    if (o.lanzadorDeLaCasa !== undefined && correo !== null && correo === c.correo && deLaCasa.has(correo))
      return "house";
    return o.lanzador !== undefined && c.clave !== null ? "key" : null;
  };
  /** Lo que se dice de una cuenta a la web: lo público suyo y con qué piensa, y nada de la casa. */
  const deCara = (c: Cuenta): Record<string, unknown> => ({ ...publica(c), thinks_with: conQuePiensa(c) });
  const freno = frenoDelVistazo(o.freno, hoy);

  // Los frenos de registrarse, entrar y comprobar claves. Cada uno cuenta por su clave, en su ventana.
  const f: FrenosDeLaPuerta = Object.fromEntries(
    Object.entries(FRENOS_DE_LA_PUERTA).map(([k, v]) => {
      const dado = (o.frenos as Record<string, unknown> | undefined)?.[k];
      return [k, typeof v === "object" ? { ...v, ...(dado as object | undefined) } : (dado ?? v)];
    }),
  ) as FrenosDeLaPuerta;
  const ventana = (tope: number, minutos: number) => ventanas(tope, minutos, hoy, f.enMemoria);
  const frenos = {
    fallosPorPar: ventana(f.fallos.porCorreoYCliente, f.fallos.minutos),
    fallosPorCorreo: ventana(f.fallos.porCorreo, f.fallos.minutos),
    fallosPorCliente: ventana(f.fallos.porCliente, f.fallos.minutos),
    intentosPorCliente: ventana(f.intentos.porCliente, f.intentos.minutos),
    intentosEnLaCasa: ventana(f.intentos.enLaCasa, f.intentos.minutos),
    registrosPorCliente: ventana(f.registros.porCliente, f.registros.minutos),
    registrosEnLaCasa: ventana(f.registros.enLaCasa, f.registros.minutos),
    clavesPorCuenta: ventana(f.claves.porCuenta, f.claves.minutos),
    clavesPorCliente: ventana(f.claves.porCliente, f.claves.minutos),
  };
  const yaEntraron = conocidos(5, f.enMemoria);
  const unaContrasena = turnos(f.contrasenas.aLaVez, f.contrasenas.enCola, f.contrasenas.segundosDeEspera);
  /** La clave de toda la casa en los frenos que no son de nadie. */
  const CASA = "casa";

  /** Lo que tiene que esperar un cliente que ya ha gastado lo suyo: 429, por su clave, con los segundos. */
  const siEspera = (clave: string, ...esperas: number[]): void => {
    const espera = Math.max(0, ...esperas);
    if (espera > 0) throw new Fallo(429, clave, { wait: espera });
  };

  /** Registrarse, entrar y salir: lo único que se puede pedir sin una sesión abierta. */
  async function deLaCuenta(e: Entrada, cuerpo: () => Promise<unknown>): Promise<Respuesta | null> {
    const [raiz, mas] = e.partes;
    if (mas !== undefined || (raiz !== "cuentas" && raiz !== "sesiones")) return null;
    const leido = await cuerpo();
    const dado = objeto(leido) ? leido : {};
    if (raiz === "sesiones" && e.metodo === "DELETE") {
      salir(e.sesion, o.mesa);
      return { estado: 200, cuerpo: { ok: true } };
    }
    if (e.metodo !== "POST") throw new Fallo(405, "method");
    const cliente = e.cliente;
    // El correo se cuenta igual que se entra: normalizado. Uno que no tiene forma de correo no entra en ninguna
    // cuenta, pero cuesta lo mismo: cuenta para el cliente y para toda la casa.
    const correo = correoQueVale(dado.email);
    const par = `${correo ?? "-"}|${cliente ?? "-"}`;
    if (cliente !== null) siEspera("too_many_attempts", frenos.intentosPorCliente.espera(cliente));
    const enLaCasa = frenos.intentosEnLaCasa.espera(CASA);
    if (enLaCasa > 0) throw new Fallo(503, "busy", { wait: enLaCasa });
    if (raiz === "cuentas") {
      if (cliente !== null) siEspera("too_many_attempts", frenos.registrosPorCliente.espera(cliente));
      const registros = frenos.registrosEnLaCasa.espera(CASA);
      if (registros > 0) throw new Fallo(503, "busy", { wait: registros });
      if (cuantasCuentas(o.mesa) >= f.cuentasDeLaCasa) throw new Fallo(503, "house_full");
    } else {
      siEspera(
        "too_many_attempts",
        frenos.fallosPorPar.espera(par),
        cliente === null ? 0 : frenos.fallosPorCliente.espera(cliente),
        // Lo que se falla con un correo desde muchos sitios no frena a quien entra desde donde ya entró.
        correo === null || yaEntraron.conoce(correo, cliente) ? 0 : frenos.fallosPorCorreo.espera(correo),
      );
    }
    if (cliente !== null) frenos.intentosPorCliente.apunta(cliente);
    frenos.intentosEnLaCasa.apunta(CASA);

    let dentro: { sesion: string; cuenta: Cuenta } | null;
    try {
      dentro = await unaContrasena(async () => {
        if (raiz === "sesiones")
          return entrar({
            correo: dado.email,
            contrasena: dado.password,
            mesa: o.mesa,
            cuando: hoy(),
            sesiones: f.sesionesDeUnaCuenta,
          });
        try {
          const cuenta = await registrar({
            correo: dado.email,
            contrasena: dado.password,
            mesa: o.mesa,
            cuando: hoy(),
          });
          return { cuenta, sesion: abrirSesion(cuenta, o.mesa, hoy(), f.sesionesDeUnaCuenta) };
        } catch (error) {
          if (error instanceof FalloDeCuenta) throw new Fallo(error.message === "exists" ? 409 : 400, error.message);
          throw error;
        }
      });
    } catch (error) {
      if (error instanceof Ocupado) throw new Fallo(503, "busy", { wait: error.espera });
      throw error;
    }
    if (dentro === null) {
      frenos.fallosPorPar.apunta(par);
      if (cliente !== null) frenos.fallosPorCliente.apunta(cliente);
      if (correo !== null) frenos.fallosPorCorreo.apunta(correo);
      throw new Fallo(401, "bad_login");
    }
    if (raiz === "cuentas") {
      if (cliente !== null) frenos.registrosPorCliente.apunta(cliente);
      frenos.registrosEnLaCasa.apunta(CASA);
    } else frenos.fallosPorPar.olvida(par);
    if (correo !== null) yaEntraron.apunta(correo, cliente);
    return {
      estado: raiz === "cuentas" ? 201 : 200,
      cuerpo: { account: deCara(dentro.cuenta), session: dentro.sesion },
    };
  }

  /** Mi cuenta y mi clave de IA: de la clave solo sale cómo acaba. */
  async function miCuenta(p: Peticion, cuenta: Cuenta): Promise<Respuesta | null> {
    const [raiz, que, mas] = p.partes;
    if (raiz !== "cuenta" || mas !== undefined) return null;
    if (que === undefined) {
      if (p.metodo !== "GET") throw new Fallo(405, "method");
      return { estado: 200, cuerpo: { account: deCara(cuenta) } };
    }
    if (que === "gasto") {
      if (p.metodo !== "GET") throw new Fallo(405, "method");
      return { estado: 200, cuerpo: { spend: gastoDeCara(gastoDeLaCuenta(cuenta.id, o.mesa)) } };
    }
    if (que !== "clave") throw NO_HAY();
    try {
      if (p.metodo === "PUT") {
        const dado = objeto(p.cuerpo) ? p.cuerpo.key : undefined;
        // Una clave se comprueba contra la IA antes de guardarla, si la casa tiene con qué. Lo que no tiene forma de
        // clave no llega a salir de aquí.
        if (o.claveQueFunciona !== undefined && claveQueVale(dado)) {
          // Cada comprobación es una pregunta a la IA: con freno, para que la puerta no sirva para saber qué claves
          // siguen valiendo.
          siEspera(
            "too_many_attempts",
            frenos.clavesPorCuenta.espera(cuenta.id),
            p.cliente === null ? 0 : frenos.clavesPorCliente.espera(p.cliente),
          );
          frenos.clavesPorCuenta.apunta(cuenta.id);
          if (p.cliente !== null) frenos.clavesPorCliente.apunta(p.cliente);
          let sirve: boolean;
          try {
            sirve = await o.claveQueFunciona(dado);
          } catch {
            throw new Fallo(503, "ai_unreachable");
          }
          if (!sirve) throw new Fallo(400, "key_rejected");
        }
        return { estado: 200, cuerpo: { account: deCara(guardarClave(cuenta.id, dado, o.secreto, o.mesa, hoy())) } };
      }
      if (p.metodo === "DELETE") return { estado: 200, cuerpo: { account: deCara(borrarClave(cuenta.id, o.mesa)) } };
    } catch (error) {
      if (error instanceof FalloDeCuenta) throw new Fallo(400, error.message);
      throw error;
    }
    throw new Fallo(405, "method");
  }

  /**
   * El primer vistazo: no pide sesión, porque no gasta IA, pero sí la llave de la web. Lo entendido pasa la puerta 1
   * antes de buscar nada, y no se guarda en la mesa. Lo que se le dice a la web es el vistazo y si salió de la memoria.
   */
  async function vistazo(metodo: string, cuerpo: unknown, cliente: string | null): Promise<Respuesta> {
    if (metodo !== "POST") throw new Fallo(405, "method");
    const dado = objeto(cuerpo) ? cuerpo.understood : undefined;
    const claro = puertaEntendido(dado, { hoy: hoy().toISOString().slice(0, 10) });
    if (!claro.verde) throw new Fallo(422, "unclear", { fields: [...new Set(claro.rojos.map((r) => r.donde))] });
    const e = dado as Entendido;
    try {
      const { valor, deMemoria } = await freno.pedir(claveDelVistazo(e), cliente, async () => {
        let fuentes: Fuentes;
        try {
          fuentes = o.fuentes();
        } catch {
          throw new FalloDelVistazo("no_sources");
        }
        const v = await primerVistazo(e, fuentes, o.esperasDelVistazo);
        if (comprobarVistazo(v).length > 0) throw new Error("el vistazo no cuadra");
        return v;
      });
      return { estado: 200, cuerpo: { look: valor, cached: deMemoria } };
    } catch (error) {
      if (error instanceof Frenado) throw new Fallo(429, "busy", { wait: error.espera });
      if (error instanceof FalloDelVistazo) throw new Fallo(error.message === "too_slow" ? 504 : 503, error.message);
      throw error;
    }
  }

  const conLlave = (req: IncomingMessage): boolean => {
    const dada = Buffer.from(/^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1] ?? "");
    return dada.length === llave.length && timingSafeEqual(dada, llave);
  };

  // ---------- un viaje compartido (11.5): la única ruta de un viaje que se abre sin sesión
  //
  // Con la llave de la web, como todo, pero sin mirar ninguna sesión: el enlace no da ninguna, y su secreto solo abre
  // la foto de solo lectura de ese viaje (`viajeCompartido`), nunca otra ruta ni otro viaje. Cada cliente tiene su
  // freno, y sus fallos uno más corto; toda la casa, el suyo, solo de fallos. Un enlace que no existe, uno quitado y
  // uno caducado contestan lo mismo, sin decir cuál; y nada de la respuesta dice de quién es. No se guarda en ninguna
  // caché compartida ni lo indexa un buscador.
  const frenosDelCompartido = {
    porCliente: ventana(f.compartidos.porCliente, f.compartidos.minutos),
    fallosPorCliente: ventana(f.compartidos.fallosPorCliente, f.compartidos.minutos),
    enLaCasa: ventana(f.compartidos.enLaCasa, f.compartidos.minutos),
  };
  /** El cliente de quien abre un enlace sin decir quién es: más corto que cualquier cliente, que tiene de 8 a 128. */
  const SIN_CLIENTE = "anonimo";
  /** Lo más que pesa lo que se manda para abrir un enlace: su secreto, y poco más. */
  const PESO_DEL_COMPARTIDO = 1024;
  const CABECERAS_DEL_COMPARTIDO = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store, private",
    "x-robots-tag": "noindex, nofollow, noarchive",
    "referrer-policy": "no-referrer",
  };

  async function abrirElCompartido(req: IncomingMessage, cliente: string | null): Promise<Respuesta> {
    if (req.method !== "POST") throw new Fallo(405, "method");
    const fr = frenosDelCompartido;
    // Sin cliente (la web no supo quién pide), cuenta como uno solo de la casa, con el mismo freno que cualquiera:
    // no es un camino sin freno. Su nombre no tiene la forma de un cliente, y nadie puede hacerse pasar por él.
    const quien = cliente ?? SIN_CLIENTE;
    siEspera("too_many_attempts", fr.porCliente.espera(quien), fr.fallosPorCliente.espera(quien));
    fr.porCliente.apunta(quien);
    let cuerpo: unknown = null;
    try {
      cuerpo = await cuerpoDe(req, PESO_DEL_COMPARTIDO);
    } catch {
      // Lo que no se deja leer cuenta como un enlace que no abre.
    }
    // El tope de toda la casa cuenta solo los fallos, que es de lo que protege: quien prueba secretos desde muchos
    // sitios. Un secreto que abre se sirve aunque esté lleno: con 256 bits, contestar distinto a uno bueno no da
    // ninguna pista, y así llenarlo no deja sin servicio a todos los enlaces.
    const abierto = abrirEnlace(objeto(cuerpo) ? cuerpo.secret : undefined, o.mesa, hoy());
    if (abierto === null) {
      fr.fallosPorCliente.apunta(quien);
      const enLaCasa = fr.enLaCasa.espera(CASA);
      if (enLaCasa > 0) throw new Fallo(503, "busy", { wait: enLaCasa });
      fr.enLaCasa.apunta(CASA);
      throw NO_HAY();
    }
    return { estado: 200, cuerpo: { shared: viajeCompartido(abierto.viaje, abierto.caduca) } };
  }

  async function compartido(req: IncomingMessage, res: ServerResponse, cliente: string | null): Promise<void> {
    let r: Respuesta;
    try {
      r = await abrirElCompartido(req, cliente);
    } catch (e) {
      r =
        e instanceof Fallo
          ? { estado: e.estado, cuerpo: { error: e.message, ...e.mas } }
          : { estado: 500, cuerpo: { error: "house" } };
    }
    if (res.headersSent) return void res.end();
    res.writeHead(r.estado, CABECERAS_DEL_COMPARTIDO);
    res.end(JSON.stringify(r.cuerpo));
  }

  // Un viaje que no es del dueño, o que no existe, es lo mismo para quien pregunta: no hay tal viaje.
  const suViaje = (p: Peticion): ViajeEnLaMesa => {
    let v: ViajeEnLaMesa;
    try {
      v = leerViaje(p.partes[1] ?? "", p.dueno, o.mesa);
    } catch {
      throw NO_HAY();
    }
    return alDia(v);
  };

  /**
   * Un cambio que se paró, o que se quedó a medias sin nadie que lo lleve porque la casa se cortó, deja el viaje
   * como su versión (`soltarElCambio`): se ve, se elige, se cierra y se vuelve como siempre, y se dice que se paró.
   */
  function alDia(v: ViajeEnLaMesa): ViajeEnLaMesa {
    if (v.ficha.estado === "researching") soltarElCambio(v, hoy(), !marchas.has(v.ficha.id));
    return v;
  }

  function empezar(p: Peticion): Respuesta {
    const v = suViaje(p);
    const id = v.ficha.id;
    // Ni con un cierre en marcha (va en `marchas`, como la investigación) ni con su guía escribiéndose.
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    const conQue = conQuePiensa(p.cuenta);
    if (conQue !== "house" && o.lanzador === undefined) throw new Fallo(503, "no_ai");
    const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
    // El techo de gasto es de quien lo quiera poner: la web no lo pregunta (el PM, 24-nov: cada uno limita su gasto
    // en su cuenta de Claude). Sin techo, la casa no para por gasto; con uno, tiene que ser un importe de verdad.
    const techo = pedido.ceiling === undefined || pedido.ceiling === null ? null : pedido.ceiling;
    if (techo !== null && (typeof techo !== "number" || !Number.isFinite(techo) || techo <= 0))
      throw new Fallo(400, "bad_ceiling");
    // Con la cuenta de la casa no hace falta clave. Si no, la clave de IA es la de su cuenta: se descifra aquí, para
    // esta investigación, y no se escribe en ningún sitio.
    const clave = conQue === "house" ? null : claveDe(p.dueno, o.secreto, o.mesa);
    if (conQue !== "house" && clave === null) throw new Fallo(409, "no_key");
    // Lo entendido se mira antes de confirmar nada: dice qué campo no está claro, no con qué palabras.
    const claro = puertaEntendido(leerJson(join(v.carpeta, "entendido.json")), {
      hoy: hoy().toISOString().slice(0, 10),
    });
    if (!claro.verde) throw new Fallo(422, "unclear", { fields: [...new Set(claro.rojos.map((r) => r.donde))] });
    let run: string;
    // Lo que ya hizo una consulta suelta tuya que pide lo mismo pasa al run antes de lanzar nada (17.1): la
    // investigación lo encuentra hecho y no lo vuelve a pagar.
    let llevadas: { motor: string; n: number }[] = [];
    try {
      if (v.ficha.estado === "started") pasar(v, "confirmed", hoy());
      run = nuevoRun(v, hoy(), (aparte) => {
        llevadas = llevarLasConsultasAlRun(construidos(), {
          mesa: o.mesa,
          dueno: p.dueno,
          run: aparte,
          viaje: leerJson(join(aparte, "entendido.json")) as unknown as Entendido,
          hoy: hoy(),
        });
      });
    } catch {
      throw new Fallo(409, "not_now");
    }
    for (const l of llevadas) {
      const m = motorSuelto(l.motor);
      if (m !== null) apuntarElViaje(o.mesa, p.dueno, m.datos, l.n, id, hoy());
    }
    // El cierre que esperaba tu sí era del viaje de antes: queda abandonado, y ya no se sigue.
    abandonarElCierre(v);
    darElAdelante(run, techo, hoy());
    apuntar(v, "button", { boton: "start", techo }, hoy());
    const lanzador =
      conQue === "house"
        ? (o.lanzadorDeLaCasa as Lanzador)
        : (o.lanzador as (clave: string) => Lanzador)(clave as string);
    marchar(id, run, lanzador);
    return { estado: 202, cuerpo: { run: v.ficha.runs.length } };
  }

  /**
   * Tu confirmación de lo que he entendido, o tus respuestas a sus preguntas: solo en tu turno, y la investigación
   * sigue sola, con la misma clave y el mismo adelante que diste con el botón.
   */
  function confirmarLoEntendido(p: Peticion): Respuesta {
    const v = suViaje(p);
    const id = v.ficha.id;
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    const run = ultimoRun(v);
    const deLosPapeles = run !== null && !turnoDelViajero(run) && turnoDeLosPapeles(run);
    if (run === null || !(turnoDelViajero(run) || deLosPapeles)) throw new Fallo(409, "not_now");
    const conQue = conQuePiensa(p.cuenta);
    if (conQue !== "house" && o.lanzador === undefined) throw new Fallo(503, "no_ai");
    const clave = conQue === "house" ? null : claveDe(p.dueno, o.secreto, o.mesa);
    if (conQue !== "house" && clave === null) throw new Fallo(409, "no_key");
    let hecho: "answered" | "confirmed" | "papers_go_on";
    try {
      if (deLosPapeles) {
        try {
          hecho = seguirConLosPapeles(run, p.cuerpo, hoy());
        } catch {
          throw new FalloAlConfirmar("bad_request");
        }
      } else hecho = confirmar(run, p.cuerpo, hoy());
    } catch (error) {
      if (error instanceof FalloAlConfirmar) throw new Fallo(error.message === "not_now" ? 409 : 400, error.message);
      throw error;
    }
    apuntar(v, "confirmation", { hecho }, hoy());
    const lanzador =
      conQue === "house"
        ? (o.lanzadorDeLaCasa as Lanzador)
        : (o.lanzador as (clave: string) => Lanzador)(clave as string);
    marchar(id, run, lanzador);
    return { estado: 202, cuerpo: { done: hecho } };
  }

  /**
   * Volver a intentarlo, en el último run de un viaje parado por un asiento (o porque la casa se rompió): una vuelta
   * más de ese paso, y solo de ese, sin volver a empezar. Solo su dueño, nunca con el run en marcha, y con la misma
   * cuenta o clave con la que piensa. Lo demás del run se queda como está.
   */
  function reintentarElPaso(p: Peticion): Respuesta {
    const v = suViaje(p);
    const id = v.ficha.id;
    // Sin nada en marcha. Con el viaje como su versión, solo se reintenta el cambio que se paró: el último run, de la
    // versión que se enseña.
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    const enSuVersion = v.ficha.estado === "on_map" || v.ficha.estado === "closed";
    if (enSuVersion && cambioParado(v) === null) throw new Fallo(409, "not_now");
    const run = ultimoRun(v);
    if (run === null) throw new Fallo(409, "not_now");
    const conQue = conQuePiensa(p.cuenta);
    if (conQue !== "house" && o.lanzador === undefined) throw new Fallo(503, "no_ai");
    const clave = conQue === "house" ? null : claveDe(p.dueno, o.secreto, o.mesa);
    if (conQue !== "house" && clave === null) throw new Fallo(409, "no_key");
    let hecho: { n: number; en: string | null };
    try {
      hecho = reintentar(run, hoy());
    } catch (error) {
      if (error instanceof FalloAlReintentar) throw new Fallo(409, error.message);
      throw error;
    }
    if (enSuVersion) {
      // El cambio vuelve a investigar; el cierre que esperaba tu sí era de la versión de antes, y se abandona.
      abandonarElCierre(v);
      pasar(v, "researching", hoy());
    }
    apuntar(v, "button", { boton: "retry", n: hecho.n, paso: hecho.en }, hoy());
    const lanzador =
      conQue === "house"
        ? (o.lanzadorDeLaCasa as Lanzador)
        : (o.lanzador as (clave: string) => Lanzador)(clave as string);
    marchar(id, run, lanzador);
    return { estado: 202, cuerpo: { retry: hecho.n } };
  }

  /**
   * «Me quedo con este»: cierra el viaje que se enseña con la manera que se diga, solo su dueño y solo si está en el
   * mapa; o, si el cierre espera su sí porque un precio subió mucho, sigue con él. Corre de fondo: la web pregunta
   * por dónde va en `/cierre`. Sin IA, el viaje se cierra igual, con el orden del código y sin las frases.
   */
  function cerrarElViaje(p: Peticion): Respuesta {
    const v = suViaje(p);
    const id = v.ficha.id;
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
    let cierre: { carpeta: string; n: number };
    if (pedido.prices !== undefined) {
      const ultimo = ultimoCierre(v);
      if (pedido.prices !== "go_on") throw new Fallo(400, "bad_request");
      // Solo se sigue un cierre que espera tu sí y es de la versión que se enseña.
      if (
        ultimo === null ||
        v.ficha.estado !== "on_map" ||
        etapaDe(ultimo.carpeta) !== "yours" ||
        versionDelCierre(ultimo.carpeta) !== v.ficha.version
      )
        throw new Fallo(409, "not_now");
      seguir(ultimo.carpeta, hoy(), v);
      cierre = ultimo;
      apuntar(v, "button", { boton: "close_go_on", cierre: ultimo.n }, hoy());
    } else {
      if (v.ficha.estado !== "on_map") throw new Fallo(409, "not_now");
      if (apuntadoDesde(v, "closing", f.cierres.horas) >= f.cierres.deUnViaje)
        throw new Fallo(429, "too_many_closings");
      const viaje = leerVersion(v)?.viaje as Viaje | undefined;
      // Lo que no manda la web sale de lo que elegiste y quedó guardado en la casa: la manera y tus días.
      const tuyas = leerElecciones(v);
      const manera = pedido.way === undefined ? tuyas.way : pedido.way;
      if (typeof manera !== "string" || !viaje?.maneras.some((m) => m.id === manera)) throw new Fallo(400, "bad_way");
      const guardados = pedido.days === undefined ? paraElCierre(viaje, tuyas) : null;
      const dias = pedido.days ?? guardados?.dias;
      const ritmo = pedido.days === undefined ? guardados?.ritmo : pedido.pace;
      if (dias !== undefined) {
        try {
          conTusDias(viaje, dias, ritmo);
        } catch {
          throw new Fallo(400, "bad_days");
        }
      }
      // El alojamiento, el que mandas o el que elegiste y quedó guardado (8.2), se mira antes de abrir el cierre: si
      // no vale (de otra moneda, por ejemplo), no se gasta un intento del día en un cierre que va a fallar.
      const alojamiento = pedido.lodging ?? tuyas.lodging;
      if (alojamiento !== null && alojamiento !== undefined) {
        try {
          if (typeof alojamiento !== "string") throw new Error("bad_lodging");
          conTuAlojamiento(
            viaje,
            viaje.maneras.find((m) => m.id === manera)!,
            alojamiento,
          );
        } catch {
          throw new Fallo(400, "bad_lodging");
        }
      }
      // El transporte, el que mandas o el que elegiste y quedó guardado (8.3); sin ninguno, el de la manera.
      const transporte = pedido.transport === undefined ? tuyas.transport : pedido.transport;
      if (transporte !== null && transporte !== undefined) {
        try {
          conTuTransporte(
            viaje,
            viaje.maneras.find((m) => m.id === manera)!,
            transporte as string,
          );
        } catch {
          throw new Fallo(400, "bad_transport");
        }
      }
      cierre = nuevoCierre(v, hoy());
      try {
        elegir(v, cierre.carpeta, manera, hoy(), {
          dias,
          ritmo,
          alojamiento,
          transporte,
        });
      } catch (error) {
        if (error instanceof FalloAlCerrar) throw new Fallo(409, error.message);
        throw error;
      }
      apuntar(v, "button", { boton: "close", cierre: cierre.n, manera }, hoy());
    }
    const conQue = conQuePiensa(p.cuenta);
    const clave = conQue === "key" ? claveDe(p.dueno, o.secreto, o.mesa) : null;
    const lanzador =
      conQue === "house"
        ? (o.lanzadorDeLaCasa as Lanzador)
        : conQue === "key" && clave !== null
          ? (o.lanzador as (clave: string) => Lanzador)(clave)
          : null;
    const todas = o.fuentes();
    const fuentes: FuentesDelCierre = {
      alojamiento: todas.alojamiento,
      transporte: todas.transporte,
      comprobar: o.comprobarEnlace ?? ((url) => comprobarEnlace(url)),
    };
    const marcha = llevarElCierre(v, cierre, { fuentes, lanzador, ahora: hoy })
      .then(() => undefined)
      .catch(() => {
        // Si la casa se rompe a medias, el cierre no se queda colgado: queda parado, y el viaje sigue en el mapa.
        if (!existsSync(join(cierre.carpeta, "parado.json")))
          writeFileSync(
            join(cierre.carpeta, "parado.json"),
            JSON.stringify({
              paso: "la casa",
              motivo: "house",
              rojos: [{ donde: "house", que: "la casa se rompió mientras cerraba" }],
            }),
          );
      })
      .finally(() => marchas.delete(id));
    marchas.set(id, marcha);
    return { estado: 202, cuerpo: { closing: cierre.n } };
  }

  /** La casa lleva la investigación de un run, de fondo: si se rompe a medias, queda parada, y se cuenta. */
  function marchar(id: string, run: string, lanzador: Lanzador): void {
    const marcha = llevar(run, o.fuentes(), lanzador, o.alLlevar)
      .then(() => undefined)
      .catch(() => {
        // Si la casa se rompe a medias, el run no se queda colgado: queda parado, y se cuenta.
        const donde = porDondeVa(run).find((x) => x.estado !== "done")?.id ?? "trip";
        if (!existsSync(join(run, PARADO)))
          pararRun(run, donde, "la casa", [{ donde: "house", que: "la casa se rompió mientras investigaba" }]);
      })
      .finally(() => {
        marchas.delete(id);
        // Si era un cambio y se paró, el viaje vuelve a estar como su versión.
        const suyo = viajeDelRun(run);
        if (suyo !== null) soltarElCambio(suyo.viaje, hoy());
      });
    marchas.set(id, marcha);
  }

  /**
   * Cuántas veces se apuntó algo en el diario de un viaje en las últimas horas. Con ello se frena lo que gasta
   * después de la investigación: sale del disco, así que un corte de la casa no pone la cuenta a cero.
   */
  function apuntadoDesde(v: ViajeEnLaMesa, que: string, horas: number): number {
    const desde = hoy().getTime() - horas * 3_600_000;
    return leerDiario(v).filter((a) => a.que === que && Date.parse(a.cuando) >= desde).length;
  }

  /**
   * «Quiero mi guía»: solo su dueño, con el viaje cerrado y sin otra guía en marcha, y con la misma cuenta o clave con
   * la que piensa. Sale de la versión que se enseña, con la manera que diga si el viaje tiene más de una.
   */
  function pedirLaGuia(p: Peticion): Respuesta {
    const v = suViaje(p);
    const id = v.ficha.id;
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    if (v.ficha.estado !== "closed") throw new Fallo(409, "not_closed");
    if (apuntadoDesde(v, "guide", f.guias.horas) >= f.guias.deUnViaje) throw new Fallo(429, "too_many_guides");
    const conQue = conQuePiensa(p.cuenta);
    if (conQue !== "house" && o.lanzador === undefined) throw new Fallo(503, "no_ai");
    const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
    const techo = pedido.ceiling === undefined || pedido.ceiling === null ? null : pedido.ceiling;
    if (techo !== null && (typeof techo !== "number" || !Number.isFinite(techo) || techo <= 0))
      throw new Fallo(400, "bad_ceiling");
    const manera = pedido.way === undefined || pedido.way === null ? null : pedido.way;
    if (manera !== null && (typeof manera !== "string" || !/^[a-z_]{1,32}$/.test(manera)))
      throw new Fallo(400, "bad_way");
    const clave = conQue === "house" ? null : claveDe(p.dueno, o.secreto, o.mesa);
    if (conQue !== "house" && clave === null) throw new Fallo(409, "no_key");
    let n: number;
    try {
      n = pedirGuia(v, { manera, techo, hoy: hoy() }).n;
    } catch (error) {
      if (error instanceof FalloDeLaGuia) throw new Fallo(error.message === "which_way" ? 400 : 409, error.message);
      throw error;
    }
    apuntar(v, "button", { boton: "guide", guia: n, techo }, hoy());
    const lanzador =
      conQue === "house"
        ? (o.lanzadorDeLaCasa as Lanzador)
        : (o.lanzador as (clave: string) => Lanzador)(clave as string);
    // Si la casa se rompe a medias, la guía no se queda colgada: sin nadie que la lleve, se cuenta como parada.
    const marcha = llevarLaGuia(v, n, lanzador, { hoy, ...o.alLlevarLaGuia })
      .then(() => undefined)
      .catch(() => undefined)
      .finally(() => guias.delete(id));
    guias.set(id, marcha);
    return { estado: 202, cuerpo: { guide: n } };
  }

  /**
   * Tus elecciones sobre la versión que se enseña: leerlas y guardarlas, solo su dueño y solo con el viaje en el mapa.
   * Se guardan encima, sin versión nueva, y no gastan. Lo que no es del viaje se dice por su campo, y no se guarda.
   * Al guardar se dice de qué versión son (`version`): si no es la que se enseña, 409 y no se guarda.
   */
  function tusElecciones(p: Peticion): Respuesta {
    const v = suViaje(p);
    if (v.ficha.estado !== "on_map" || v.ficha.version === null) throw new Fallo(409, "not_now");
    if (p.metodo === "GET") return { estado: 200, cuerpo: { version: v.ficha.version, choices: leerElecciones(v) } };
    if (p.metodo !== "PUT") throw new Fallo(405, "method");
    if (algoEnMarcha(v.ficha.id)) throw new Fallo(409, "already_running");
    if (!objeto(p.cuerpo) || !objeto(p.cuerpo.choices)) throw new Fallo(400, "bad_request");
    // Lo que se guarda dice de qué versión es: si mientras tanto se enseña otra, no se guarda encima de ella.
    const de = p.cuerpo.version;
    if (de !== undefined && (typeof de !== "number" || !Number.isInteger(de))) throw new Fallo(400, "bad_request");
    if (de !== undefined && de !== v.ficha.version) throw new Fallo(409, "not_shown");
    try {
      const choices = guardarElecciones(v, p.cuerpo.choices, hoy());
      return { estado: 200, cuerpo: { version: v.ficha.version, choices } };
    } catch (error) {
      if (error instanceof EleccionQueNoVale) throw new Fallo(400, "bad_choice", { field: error.message });
      throw error;
    }
  }

  /**
   * El impacto de un cambio, antes de rehacer nada: qué deja de valer, qué se rehace y quién, y lo que costaría. Sin
   * IA y sin gastar: no cambia nada. El cambio llega por sus clases (`changes`, las de una pieza) o como lo entendido
   * de después (`understood`), que se compara con el de la versión que se enseña.
   */
  function elImpacto(p: Peticion): Respuesta {
    const v = suViaje(p);
    if (v.ficha.estado !== "on_map" && v.ficha.estado !== "closed") throw new Fallo(409, "not_now");
    const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
    let clases: ClaseDeCambio[];
    if (Array.isArray(pedido.changes)) {
      if (pedido.changes.some((c) => !CLASES_DE_CAMBIO.includes(c as ClaseDeCambio)))
        throw new Fallo(400, "bad_change");
      clases = CLASES_DE_CAMBIO.filter((c) => (pedido.changes as unknown[]).includes(c));
    } else if (objeto(pedido.understood)) {
      if (!puertaEntendido(pedido.understood).verde) throw new Fallo(422, "unclear");
      const antes = leerVersion(v)?.entendido as Entendido | undefined;
      if (antes === undefined) throw NO_HAY();
      clases = clasesDelCambio(antes, pedido.understood as Entendido);
    } else throw new Fallo(400, "bad_request");
    return { estado: 200, cuerpo: { impact: impactoDe(clases, gastoPorAsiento(p.dueno, o.mesa)) } };
  }

  /**
   * El transporte, otra vez (8.3): buscarlo movido a donde pides. Código, sin IA y sin gastar; pregunta a la fuente,
   * con su freno, y deja la búsqueda guardada. Solo su dueño, con el viaje en el mapa y sin nada en marcha.
   */
  async function buscarOtroTransporte(p: Peticion): Promise<Respuesta | null> {
    const [raiz, , que, cual] = p.partes;
    if (raiz !== "viajes" || que !== "transporte" || cual !== undefined || p.metodo !== "POST") return null;
    const v = suViaje(p);
    const id = v.ficha.id;
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    if (v.ficha.estado !== "on_map") throw new Fallo(409, "not_now");
    if (!objeto(p.cuerpo)) throw new Fallo(400, "bad_request");
    if (apuntadoDesde(v, "transport_search", BUSQUEDAS_DE_TRANSPORTE.horas) >= BUSQUEDAS_DE_TRANSPORTE.deUnViaje)
      throw new Fallo(429, "too_many_searches");
    buscandoTransporte.add(id);
    try {
      const b = await buscarElTransporte(v, o.fuentes().transporte, p.cuerpo.move ?? {}, hoy());
      return { estado: 200, cuerpo: { search: busquedaDeCara(b) } };
    } catch (error) {
      if (error instanceof PedidoDeTransporteQueNoVale) throw new Fallo(400, "bad_move", { field: error.message });
      if (error instanceof FalloDelTransporte)
        throw new Fallo(error.message === "no_source" ? 503 : 409, error.message);
      // Lo que falla en la fuente lleva un trozo de lo que contestó: no se dice.
      throw new Fallo(502, "source_failed");
    } finally {
      buscandoTransporte.delete(id);
    }
  }

  /**
   * Tu elección de una opción de la búsqueda (8.3), tras ver su impacto: rehace lo que deja de valer con ella (otro
   * vuelo en los mismos días, la tabla y el que cruza; en otros, las fechas nuevas, con el alojamiento para sus
   * noches), con tu adelante y tu techo, y la lleva la casa. La versión de antes no se pisa.
   */
  function elegirOtroTransporte(p: Peticion): Respuesta {
    const v = suViaje(p);
    const id = v.ficha.id;
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    // Cada elección rehace y puede gastar: tiene su freno, contado del diario.
    if (apuntadoDesde(v, "transport_choice", ELECCIONES_DE_TRANSPORTE.horas) >= ELECCIONES_DE_TRANSPORTE.deUnViaje)
      throw new Fallo(429, "too_many_choices");
    const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
    const techo = pedido.ceiling === undefined || pedido.ceiling === null ? null : pedido.ceiling;
    if (techo !== null && (typeof techo !== "number" || !Number.isFinite(techo) || techo <= 0))
      throw new Fallo(400, "bad_ceiling");
    let pide: ReturnType<typeof loQuePideLaOpcion>;
    try {
      pide = loQuePideLaOpcion(v, pedido.search, pedido.option);
    } catch (error) {
      if (error instanceof FalloDelTransporte)
        throw new Fallo(["bad_search", "bad_option"].includes(error.message) ? 400 : 409, error.message);
      throw error;
    }
    // El que cruza es un asiento: rehacer siempre piensa, con la cuenta de la casa o con tu clave.
    const conQue = conQuePiensa(p.cuenta);
    if (conQue !== "house" && o.lanzador === undefined) throw new Fallo(503, "no_ai");
    const clave = conQue === "house" ? null : claveDe(p.dueno, o.secreto, o.mesa);
    if (conQue !== "house" && clave === null) throw new Fallo(409, "no_key");
    let hecho: ReturnType<typeof rehacer>;
    try {
      hecho = rehacer(v, { ...pide, cuando: hoy() });
    } catch (error) {
      if (error instanceof FalloAlRehacer) throw new Fallo(409, error.message);
      throw error;
    }
    // El cierre que esperaba tu sí era del viaje de antes: queda abandonado.
    abandonarElCierre(v);
    if (hecho.impacto.spends) darElAdelante(hecho.run, techo, hoy());
    apuntar(v, "transport_choice", { busqueda: pedido.search, opcion: pedido.option, run: hecho.n }, hoy());
    apuntar(v, "button", { boton: "transport", busqueda: pedido.search, opcion: pedido.option, run: hecho.n }, hoy());
    const lanzador =
      conQue === "house"
        ? (o.lanzadorDeLaCasa as Lanzador)
        : (o.lanzador as (clave: string) => Lanzador)(clave as string);
    marchar(id, hecho.run, lanzador);
    return { estado: 202, cuerpo: { run: hecho.n, changes: pide.clases } };
  }

  /**
   * Volver a una versión de antes: solo su dueño, con el viaje en el mapa o cerrado y sin nada en marcha. No borra
   * ninguna, y el viaje pasa a estar como esa versión: cerrado si es la de un cierre.
   */
  function volverALaVersion(p: Peticion): Respuesta {
    const v = suViaje(p);
    if (algoEnMarcha(v.ficha.id)) throw new Fallo(409, "already_running");
    if (v.ficha.estado !== "on_map" && v.ficha.estado !== "closed") throw new Fallo(409, "not_now");
    const n = objeto(p.cuerpo) ? p.cuerpo.version : undefined;
    if (typeof n !== "number" || !v.ficha.versiones.some((x) => x.n === n)) throw new Fallo(400, "bad_version");
    volverA(v, n, hoy());
    return { estado: 200, cuerpo: { trip: resumen(v) } };
  }

  // ---------- lo tuyo (16.5): un alojamiento que has visto tú y un vuelo con su captura

  /** Lo tuyo dicho como la puerta dice sus fallos: su estado, su clave y lo que trae. */
  const falloDeLoTuyo = (error: unknown): unknown =>
    error instanceof FalloDeLoTuyo ? new Fallo(error.estado, error.message, error.mas) : error;

  /** Con qué piensa quien pide, y el lanzador que le toca: lo que gasta, con la cuenta de la casa o con su clave. */
  function lanzadorDe(p: Peticion): Lanzador {
    const conQue = conQuePiensa(p.cuenta);
    if (conQue !== "house" && o.lanzador === undefined) throw new Fallo(503, "no_ai");
    const clave = conQue === "house" ? null : claveDe(p.dueno, o.secreto, o.mesa);
    if (conQue !== "house" && clave === null) throw new Fallo(409, "no_key");
    return conQue === "house"
      ? (o.lanzadorDeLaCasa as Lanzador)
      : (o.lanzador as (clave: string) => Lanzador)(clave as string);
  }

  const techoDe = (dado: Record<string, unknown>): number | null => {
    const techo = dado.ceiling === undefined || dado.ceiling === null ? null : dado.ceiling;
    if (techo !== null && (typeof techo !== "number" || !Number.isFinite(techo) || techo <= 0))
      throw new Fallo(400, "bad_ceiling");
    return techo as number | null;
  };

  /**
   * Busca en la fuente un alojamiento que has visto tú, por su nombre o por un enlace: los que se llaman así cerca de
   * tu destino, para que elijas. Código, sin IA y sin gastar; no abre ninguna web. Con su freno, contado del diario.
   */
  async function encontrarElTuyo(p: Peticion): Promise<Respuesta> {
    const v = suViaje(p);
    const id = v.ficha.id;
    if (conLoTuyo.has(id)) throw new Fallo(409, "already_running");
    if (apuntadoDesde(v, "own_lodging_search", BUSQUEDAS_DE_LO_TUYO.horas) >= BUSQUEDAS_DE_LO_TUYO.deUnViaje)
      throw new Fallo(429, "too_many_searches");
    const dado = objeto(p.cuerpo) ? p.cuerpo : {};
    conLoTuyo.add(id);
    try {
      apuntar(v, "own_lodging_search", {}, hoy());
      const r = await buscarElTuyo(v, dado.lodging, o.fuentes().alojamiento, dado.base);
      return {
        estado: 200,
        cuerpo: {
          looked_for: r.looked_for,
          from_link: r.from_link,
          candidates: r.candidates,
          found: r.candidates.length > 0,
        },
      };
    } catch (error) {
      throw falloDeLoTuyo(error);
    } finally {
      conLoTuyo.delete(id);
    }
  }

  /**
   * Un alojamiento tuyo en tu viaje, tras tu botón: se busca y se le pone precio en la fuente; si está y es uno, entra
   * en una versión nueva, marcado como tuyo, y la casa lo mira y rehace las maneras con él. Si no está, o hay varios,
   * se dice y no se gasta nada.
   */
  async function anadirElTuyo(p: Peticion): Promise<Respuesta> {
    const v = suViaje(p);
    const id = v.ficha.id;
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    if (apuntadoDesde(v, "own_lodging", ALOJAMIENTOS_TUYOS.horas) >= ALOJAMIENTOS_TUYOS.deUnViaje)
      throw new Fallo(429, "too_many_changes");
    const dado = objeto(p.cuerpo) ? p.cuerpo : {};
    const techo = techoDe(dado);
    const lanzador = lanzadorDe(p);
    conLoTuyo.add(id);
    let hecho: ReturnType<typeof rehacer>;
    try {
      const t = await prepararElTuyo(
        v,
        { lodging: dado.lodging, choice: dado.choice, base: dado.base, hoy: hoy() },
        o.fuentes().alojamiento,
      );
      // Mientras se buscaba, el viaje pudo cambiar: el tuyo entra en la versión que se ve ahora, o en ninguna.
      const ahora = leerViaje(id, p.dueno, o.mesa);
      if (ahora.ficha.version !== v.ficha.version) throw new Fallo(409, "stale_version");
      hecho = abrirConElTuyo(ahora, t, hoy());
    } catch (error) {
      if (error instanceof FalloAlRehacer)
        throw new Fallo(error.message === "too_many_versions" ? 429 : 409, error.message);
      throw falloDeLoTuyo(error);
    } finally {
      conLoTuyo.delete(id);
    }
    abandonarElCierre(v);
    darElAdelante(hecho.run, techo, hoy());
    apuntar(v, "own_lodging", { run: hecho.n }, hoy());
    apuntar(v, "button", { boton: "own_lodging", run: hecho.n, techo }, hoy());
    marchar(id, hecho.run, lanzador);
    return { estado: 202, cuerpo: { run: hecho.n, impact: hecho.impacto } };
  }

  /**
   * La captura de un vuelo que subes (16.5): mirada, encogida y guardada en la mesa, solo para ti. No gasta ni la lee
   * nadie: leerla es otra cosa, con tu botón. Ninguna ruta la devuelve.
   */
  async function subirLaCaptura(p: Peticion): Promise<Respuesta> {
    const v = suViaje(p);
    const id = v.ficha.id;
    if (conLoTuyo.has(id) || lecturas.has(id)) throw new Fallo(409, "already_running");
    if (apuntadoDesde(v, "flight_screenshot", CAPTURA.subidas.horas) >= CAPTURA.subidas.deUnViaje)
      throw new Fallo(429, "too_many_screenshots");
    const dado = objeto(p.cuerpo) ? p.cuerpo : {};
    conLoTuyo.add(id);
    try {
      const n = await guardarCaptura(v, dado.image, { hoy: hoy(), encoger: o.encogerCaptura });
      apuntar(v, "flight_screenshot", { captura: n }, hoy());
      return { estado: 201, cuerpo: { screenshot: n } };
    } catch (error) {
      throw falloDeLoTuyo(error);
    } finally {
      conLoTuyo.delete(id);
    }
  }

  /**
   * Leer tu captura, tras tu botón: la lee el que lee capturas, pasa su puerta y, si casa con el viaje (de donde sales
   * a donde vas, en sus fechas y con su precio en su moneda), entra en una versión nueva como tu vuelo, y la casa
   * rehace con él lo que deja de valer, como al elegir otro transporte en los mismos días (8.3). Corre de fondo; la
   * web pregunta por ella en `transporte/tuyo`.
   */
  function leerLaCaptura(p: Peticion): Respuesta {
    const v = suViaje(p);
    const id = v.ficha.id;
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    if (apuntadoDesde(v, "flight_reading", CAPTURA.lecturas.horas) >= CAPTURA.lecturas.deUnViaje)
      throw new Fallo(429, "too_many_readings");
    const dado = objeto(p.cuerpo) ? p.cuerpo : {};
    const techo = techoDe(dado);
    const lanzador = lanzadorDe(p);
    let n: number;
    try {
      n = pedirLectura(v, dado.screenshot, { paraCuantos: dado.price_for, techo, hoy: hoy() });
    } catch (error) {
      throw falloDeLoTuyo(error);
    }
    apuntar(v, "flight_reading", { captura: n }, hoy());
    apuntar(v, "button", { boton: "own_flight", captura: n, techo }, hoy());
    const carpeta = carpetaDeLaCaptura(v, n);
    const marcha = llevarLaLectura(v, n, lanzador, { hoy, ...o.alLlevarLaLectura })
      .then((e) => {
        if (e.estado !== "ready") return;
        const ahora = leerViaje(id, p.dueno, o.mesa);
        const { decidido, pedido } = loQuePideLaCaptura(ahora, n, e.entrega);
        if (!decidido.casa || pedido === null) return guardarLoDecidido(ahora, n, decidido);
        // Si el viaje cambió de versión mientras se leía, tu vuelo no entra en otra que no es la que veías, y se dice.
        if (ahora.ficha.version !== v.ficha.version || ahora.ficha.estado !== "on_map")
          return guardarLoDecidido(ahora, n, { ...decidido, run: null, noEntro: "trip_changed" });
        let hecho: ReturnType<typeof rehacer>;
        try {
          hecho = rehacer(ahora, { clases: decidido.clases, pedido, cuando: hoy() });
        } catch (error) {
          // Leída y pagada, pero no entra: queda dicho por qué, con su clave, y la web lo enseña.
          return guardarLoDecidido(ahora, n, { ...decidido, run: null, noEntro: noEntroPor(error) });
        }
        guardarLoDecidido(ahora, n, { ...decidido, run: hecho.n });
        abandonarElCierre(ahora);
        // Lo que queda del techo que diste, después de leerla.
        const leido = gastoDe(join(ahora.carpeta, "capturas", String(n)));
        const queda = techo === null ? null : Math.max(0.01, Math.round((techo - leido.usd) * 100) / 100);
        if (hecho.impacto.spends) darElAdelante(hecho.run, queda, hoy());
        apuntar(ahora, "transport_choice", { captura: n, run: hecho.n }, hoy());
        marchar(id, hecho.run, lanzador);
      })
      .catch(() => {
        // Si la casa se rompe a medias, la lectura no se queda colgada: queda parada, y se puede volver a pedir.
        if (!existsSync(join(carpeta, "casa.json")) && !existsSync(join(carpeta, "parada.json")))
          guardarJson(join(carpeta, "parada.json"), {
            rojos: [{ donde: "house", que: "la casa se rompió mientras leía la captura" }],
          });
      })
      .finally(() => lecturas.delete(id));
    lecturas.set(id, marcha);
    return { estado: 202, cuerpo: { screenshot: n } };
  }

  // ---------- el alojamiento, a ratos (8.2)

  /** Las preguntas sobre un alojamiento que se están contestando ahora, por su viaje: una a la vez por viaje. */
  const preguntas = new Map<string, Promise<void>>();

  /**
   * Tus gustos de las cosas del alojamiento, cruzados al instante con la ficha de cada alojamiento de la versión que
   * se enseña: código, sin IA y sin gastar, y sin guardar nada (se guardan con tus elecciones). Sin gustos en el
   * cuerpo, los de partida.
   */
  function tusGustos(p: Peticion): Respuesta {
    const v = suViaje(p);
    if ((v.ficha.estado !== "on_map" && v.ficha.estado !== "closed") || v.ficha.version === null)
      throw new Fallo(409, "not_now");
    const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
    let marcados = null;
    try {
      marcados = pedido.tastes === undefined || pedido.tastes === null ? null : comprobarGustos(pedido.tastes);
    } catch {
      throw new Fallo(400, "bad_tastes");
    }
    const alojamientos = conTusGustos(v, marcados);
    if (alojamientos === null) throw NO_HAY();
    return {
      estado: 200,
      cuerpo: { version: v.ficha.version, from: tusGustosDePartida(v), lodgings: alojamientos },
    };
  }

  /**
   * Desde la ficha de un alojamiento: lo que costaría lo pedido (`impacto`), buscar otra vez con otra zona, otros
   * mínimos u otro tope, o cruzar con tus gustos (la raíz), y una pregunta sobre un alojamiento (`pregunta`).
   */
  function delAlojamiento(p: Peticion, cual: string | undefined): Respuesta {
    if (cual === "impacto") {
      if (p.metodo !== "POST") throw new Fallo(405, "method");
      const v = suViaje(p);
      const { pedido } = elPedidoDelAlojamiento(v, p.cuerpo);
      const hecho = impactoDelAlojamiento(
        pedido,
        gastoPorAsiento(p.dueno, o.mesa),
        gastoDeUnaMirada(p.dueno, o.mesa),
        tusGustosDePartida(v),
      );
      return { estado: 200, cuerpo: hecho };
    }
    if (cual === "pregunta") {
      if (p.metodo === "POST") return preguntarPorUnAlojamiento(p);
      if (p.metodo !== "GET") throw new Fallo(405, "method");
      const v = suViaje(p);
      return {
        estado: 200,
        cuerpo: {
          question: preguntaDeCara(v, preguntas.has(v.ficha.id)),
          each_usd: gastoDeUnaMirada(p.dueno, o.mesa),
        },
      };
    }
    if (cual !== undefined) throw NO_HAY();
    if (p.metodo !== "POST") throw new Fallo(405, "method");
    return otroAlojamiento(p);
  }

  /** Lo que pide el viajero desde la ficha, mirado contra el viaje que se enseña: lo que no vale no sale. */
  function elPedidoDelAlojamiento(v: ViajeEnLaMesa, cuerpo: unknown) {
    if (v.ficha.estado !== "on_map" && v.ficha.estado !== "closed") throw new Fallo(409, "not_now");
    const viaje = leerVersion(v)?.viaje as Viaje | undefined;
    if (viaje === undefined) throw NO_HAY();
    const dado = objeto(cuerpo) ? cuerpo : {};
    const { bases } = porBasesDe(viaje);
    try {
      // Con varias bases (15.7), lo que se busca otra vez es de una base: la que dice la web, dentro de lo que se
      // busca, o el conductor, al lado (arreglo del bloque 15); si van las dos, la misma.
      let search = dado.search;
      if (dado.base !== undefined && dado.base !== null) {
        if (!objeto(search)) throw new PedidoQueNoVale("search");
        if (search.base != null && search.base !== dado.base) throw new PedidoQueNoVale("base");
        search = { ...search, base: dado.base };
      }
      // En todas a la vez, solo con las palabras del viajero que lo piden: así lo deja el conductor, con su cita.
      if (bases.length > 1 && objeto(search) && search.base === TODAS_LAS_BASES) {
        if (typeof dado.said !== "string" || dado.said.trim() === "") throw new PedidoQueNoVale("said");
        return { pedido: comprobarPedidoEnTodas(search), dado, bases };
      }
      return { pedido: comprobarPedido(search, viaje.destino.punto, bases), dado, bases };
    } catch (error) {
      if (error instanceof PedidoQueNoVale) throw new Fallo(400, "bad_search", { field: error.message });
      throw error;
    }
  }

  /**
   * Otro alojamiento: la misma búsqueda con otra zona, otros mínimos u otro tope de gasto (o cruzar otra vez con tus
   * gustos), en una investigación que parte de la de la versión que se enseña. Pregunta a la fuente y, si gasta, lo
   * lanza con tu adelante, como `empezar`. Lo de antes se queda en su versión.
   */
  function otroAlojamiento(p: Peticion): Respuesta {
    const v = suViaje(p);
    const id = v.ficha.id;
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    const { pedido, dado } = elPedidoDelAlojamiento(v, p.cuerpo);
    const techo = dado.ceiling === undefined || dado.ceiling === null ? null : dado.ceiling;
    if (techo !== null && (typeof techo !== "number" || !Number.isFinite(techo) || techo <= 0))
      throw new Fallo(400, "bad_ceiling");
    if (apuntadoDesde(v, "lodging_change", CAMBIOS_DE_ALOJAMIENTO.horas) >= CAMBIOS_DE_ALOJAMIENTO.deUnViaje)
      throw new Fallo(429, "too_many_changes");
    const conQue = conQuePiensa(p.cuenta);
    if (conQue !== "house" && o.lanzador === undefined) throw new Fallo(503, "no_ai");
    const clave = conQue === "house" ? null : claveDe(p.dueno, o.secreto, o.mesa);
    if (conQue !== "house" && clave === null) throw new Fallo(409, "no_key");
    const clases = clasesDelPedido(pedido, tusGustosDePartida(v));
    let hecho: ReturnType<typeof rehacer>;
    try {
      // Con varias bases, lo pedido para esta base se junta con lo pedido antes para las demás (15.7).
      const deLaVersion = leerVersion(v)?.viaje as Viaje | undefined;
      const varias = deLaVersion !== undefined && porBasesDe(deLaVersion).bases.length > 1;
      const ids = porBasesDe(deLaVersion ?? ({} as Viaje)).bases.map((b) => b.id);
      hecho = rehacer(v, {
        clases,
        pedido: { [DEL_ALOJAMIENTO]: conLoPedidoDeAntes(pedido, pedidoDeLaVersion(v), varias, ids) },
        cuando: hoy(),
      });
    } catch (error) {
      if (error instanceof FalloAlRehacer)
        throw new Fallo(error.message === "too_many_versions" ? 429 : 409, error.message);
      throw error;
    }
    // El cierre que esperaba tu sí era de la versión de antes: queda abandonado, y ya no se sigue.
    abandonarElCierre(v);
    darElAdelante(hecho.run, techo, hoy());
    apuntar(v, "lodging_change", { run: hecho.n, busca: clases.includes("lodging") }, hoy());
    apuntar(v, "button", { boton: "lodging", run: hecho.n, techo }, hoy());
    const lanzador =
      conQue === "house"
        ? (o.lanzadorDeLaCasa as Lanzador)
        : (o.lanzador as (clave: string) => Lanzador)(clave as string);
    marchar(id, hecho.run, lanzador);
    return { estado: 202, cuerpo: { run: hecho.n, impact: hecho.impacto } };
  }

  /**
   * Una pregunta sobre un alojamiento que se miró («¿el gimnasio tiene pesas?»): la contesta el que mira, con su
   * prueba, tras tu adelante. Corre de fondo; la web pregunta por ella en `alojamiento/pregunta`.
   */
  function preguntarPorUnAlojamiento(p: Peticion): Respuesta {
    const v = suViaje(p);
    const id = v.ficha.id;
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    if (apuntadoDesde(v, "lodging_question", PREGUNTA.horas) >= PREGUNTA.deUnViaje)
      throw new Fallo(429, "too_many_questions");
    const conQue = conQuePiensa(p.cuenta);
    if (conQue !== "house" && o.lanzador === undefined) throw new Fallo(503, "no_ai");
    const dado = objeto(p.cuerpo) ? p.cuerpo : {};
    const techo = dado.ceiling === undefined || dado.ceiling === null ? null : dado.ceiling;
    if (techo !== null && (typeof techo !== "number" || !Number.isFinite(techo) || techo <= 0))
      throw new Fallo(400, "bad_ceiling");
    const clave = conQue === "house" ? null : claveDe(p.dueno, o.secreto, o.mesa);
    if (conQue !== "house" && clave === null) throw new Fallo(409, "no_key");
    let n: number;
    try {
      n = pedirPregunta(v, { alojamiento: dado.lodging, pregunta: dado.question, techo, hoy: hoy() }).n;
    } catch (error) {
      if (error instanceof FalloDeLaPregunta) throw new Fallo(error.message === "not_now" ? 409 : 400, error.message);
      throw error;
    }
    apuntar(v, "button", { boton: "lodging_question", pregunta: n, techo }, hoy());
    const lanzador =
      conQue === "house"
        ? (o.lanzadorDeLaCasa as Lanzador)
        : (o.lanzador as (clave: string) => Lanzador)(clave as string);
    const marcha = llevarLaPregunta(v, n, lanzador, { hoy, ...o.alLlevarLaPregunta })
      .then(() => undefined)
      .catch(() => undefined)
      .finally(() => preguntas.delete(id));
    preguntas.set(id, marcha);
    return { estado: 202, cuerpo: { question: n } };
  }

  /**
   * Un mensaje tuyo para tus días (8.6), solo su dueño, con el viaje en el mapa o cerrado y sin nada en marcha. Sin
   * `go`, lo que costaría, sin cambiar nada: el del día a día otra vez, los sitios si pides algo que no estaba, y el
   * que cruza y el que explica solo si cambia lo que deciden. Con `go: true` es tu botón: se abre la investigación
   * que lo rehace, con tu adelante, y la lleva la casa como cualquier otra.
   */
  function unMensajeParaElDia(p: Peticion): Respuesta {
    const v = suViaje(p);
    const id = v.ficha.id;
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
    const al = { said: pedido.said, day: pedido.day, cuando: hoy() };
    const techo = pedido.ceiling === undefined || pedido.ceiling === null ? null : pedido.ceiling;
    if (techo !== null && (typeof techo !== "number" || !Number.isFinite(techo) || techo <= 0))
      throw new Fallo(400, "bad_ceiling");
    const conQue = conQuePiensa(p.cuenta);
    if (pedido.go !== true) {
      try {
        const previsto = prepararUnDia(v, al);
        const impact = impactoDeUnDia(gastoPorAsiento(p.dueno, o.mesa), previsto.look_for.length > 0);
        return { estado: 200, cuerpo: { impact, look_for: previsto.look_for } };
      } catch (error) {
        throw falloDeUnDia(error);
      }
    }
    if (conQue !== "house" && o.lanzador === undefined) throw new Fallo(503, "no_ai");
    const clave = conQue === "house" ? null : claveDe(p.dueno, o.secreto, o.mesa);
    if (conQue !== "house" && clave === null) throw new Fallo(409, "no_key");
    let hecho: ReturnType<typeof pedirUnDia>;
    try {
      hecho = pedirUnDia(v, al);
    } catch (error) {
      throw falloDeUnDia(error);
    }
    // El cierre que esperaba tu sí era de la versión de antes: queda abandonado.
    abandonarElCierre(v);
    darElAdelante(hecho.run, techo, hoy());
    apuntar(v, "day_message", { run: hecho.n, day: hecho.pedido.day }, hoy());
    apuntar(v, "button", { boton: "day", run: hecho.n, techo }, hoy());
    const lanzador =
      conQue === "house"
        ? (o.lanzadorDeLaCasa as Lanzador)
        : (o.lanzador as (clave: string) => Lanzador)(clave as string);
    marchar(id, hecho.run, lanzador);
    return { estado: 202, cuerpo: { run: hecho.n, look_for: hecho.pedido.look_for } };
  }

  /**
   * Mirar las entradas de los sitios de tus paradas que no se miraron (14.7), solo su dueño, como un mensaje para un
   * día: sin `go`, lo que costaría (el de las entradas, solo para ellos; los días y la cuenta, que son código); con
   * `go: true`, tu botón, con tu adelante. Lo demás de las entradas se queda como estaba.
   */
  function mirarLasEntradas(p: Peticion): Respuesta {
    const v = suViaje(p);
    const id = v.ficha.id;
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
    const al = { sights: pedido.sights, cuando: hoy() };
    const techo = pedido.ceiling === undefined || pedido.ceiling === null ? null : pedido.ceiling;
    if (techo !== null && (typeof techo !== "number" || !Number.isFinite(techo) || techo <= 0))
      throw new Fallo(400, "bad_ceiling");
    const conQue = conQuePiensa(p.cuenta);
    if (pedido.go !== true) {
      try {
        const previsto = prepararLasEntradas(v, al);
        return {
          estado: 200,
          cuerpo: { impact: impactoDe(["tickets"], gastoPorAsiento(p.dueno, o.mesa)), sights: previsto.sights },
        };
      } catch (error) {
        throw falloDeUnDia(error);
      }
    }
    if (conQue !== "house" && o.lanzador === undefined) throw new Fallo(503, "no_ai");
    const clave = conQue === "house" ? null : claveDe(p.dueno, o.secreto, o.mesa);
    if (conQue !== "house" && clave === null) throw new Fallo(409, "no_key");
    let hecho: ReturnType<typeof pedirLasEntradas>;
    try {
      hecho = pedirLasEntradas(v, al);
    } catch (error) {
      throw falloDeUnDia(error);
    }
    abandonarElCierre(v);
    darElAdelante(hecho.run, techo, hoy());
    apuntar(v, "tickets_look", { run: hecho.n, sights: hecho.pedido.sights }, hoy());
    apuntar(v, "button", { boton: "tickets", run: hecho.n, techo }, hoy());
    const lanzador =
      conQue === "house"
        ? (o.lanzadorDeLaCasa as Lanzador)
        : (o.lanzador as (clave: string) => Lanzador)(clave as string);
    marchar(id, hecho.run, lanzador);
    return { estado: 202, cuerpo: { run: hecho.n, sights: hecho.pedido.sights } };
  }

  // ---------- la ruta y los sitios, con un mensaje (16.6)

  /**
   * Cambiar la ruta con tus palabras (16.6), solo su dueño, con el viaje en el mapa o cerrado y sin nada en marcha.
   * Sin `go`, lo que costaría, sin cambiar nada: la ruta otra vez y lo que sale de ella. Con `go: true` es tu botón: se
   * abre la investigación que la rehace, con tu adelante, y la lleva la casa como cualquier otra.
   */
  function cambiarLaRuta(p: Peticion): Respuesta {
    const v = suViaje(p);
    const id = v.ficha.id;
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
    const al = { said: pedido.said, cuando: hoy() };
    const techo = pedido.ceiling === undefined || pedido.ceiling === null ? null : pedido.ceiling;
    if (techo !== null && (typeof techo !== "number" || !Number.isFinite(techo) || techo <= 0))
      throw new Fallo(400, "bad_ceiling");
    if (pedido.go !== true) {
      try {
        prepararLaRuta(v, al);
      } catch (error) {
        throw falloDeLaRuta(error);
      }
      return { estado: 200, cuerpo: { impact: impactoDe(["route"], gastoPorAsiento(p.dueno, o.mesa)) } };
    }
    const conQue = conQuePiensa(p.cuenta);
    if (conQue !== "house" && o.lanzador === undefined) throw new Fallo(503, "no_ai");
    const clave = conQue === "house" ? null : claveDe(p.dueno, o.secreto, o.mesa);
    if (conQue !== "house" && clave === null) throw new Fallo(409, "no_key");
    let hecho: ReturnType<typeof pedirLaRuta>;
    try {
      hecho = pedirLaRuta(v, al);
    } catch (error) {
      throw falloDeLaRuta(error);
    }
    // El cierre que esperaba tu sí era de la versión de antes: queda abandonado.
    abandonarElCierre(v);
    darElAdelante(hecho.run, techo, hoy());
    apuntar(v, "button", { boton: "route", run: hecho.n, techo }, hoy());
    const lanzador =
      conQue === "house"
        ? (o.lanzadorDeLaCasa as Lanzador)
        : (o.lanzador as (clave: string) => Lanzador)(clave as string);
    marchar(id, hecho.run, lanzador);
    return { estado: 202, cuerpo: { run: hecho.n } };
  }

  /**
   * Añadir un sitio que has visto, por su nombre (16.6), solo su dueño y con el viaje en el mapa. No gasta: si es una
   * de tus paradas, se guarda como tu elección, como el mando de la web; si no lo era, la versión nueva que lo pone en
   * tus días la hace el código, sin IA ni adelante. Varios con ese nombre: se dicen, para elegir uno por su id.
   */
  async function anadirElSitio(p: Peticion): Promise<Respuesta> {
    const v = suViaje(p);
    const id = v.ficha.id;
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
    buscandoSitio.add(id);
    let r: Awaited<ReturnType<typeof anadirUnSitio>>;
    try {
      r = await anadirUnSitio(v, {
        sight: pedido.sight,
        day: pedido.day,
        cuando: hoy(),
        buscar: o.fuentes().sitiosPorNombre,
      });
    } catch (error) {
      throw falloDeLaRuta(error);
    } finally {
      buscandoSitio.delete(id);
    }
    if (r.estado === "choose") throw new Fallo(409, "several_sights", { candidates: r.candidates });
    if (r.estado === "already") return { estado: 200, cuerpo: { state: "already", sight: r.sight } };
    if (r.estado === "in_your_days")
      return { estado: 200, cuerpo: { state: "in_your_days", sight: r.sight, choices: r.choices } };
    abandonarElCierre(v);
    // No lanza ningún asiento: los días son código. Si alguno lo pidiera, sin adelante no se lanza, y se para.
    const sinIA: Lanzador = async () => {
      throw new Error("añadir un sitio no lanza asientos");
    };
    marchar(id, r.run, sinIA);
    return { estado: 202, cuerpo: { state: "new_version", sight: r.sight, run: r.n } };
  }

  /** Quitar un sitio de tus días (16.6), por su nombre o su id: tu elección, la misma que el mando de la web. */
  function quitarElSitio(p: Peticion): Respuesta {
    const v = suViaje(p);
    if (algoEnMarcha(v.ficha.id)) throw new Fallo(409, "already_running");
    const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
    let r: ReturnType<typeof quitarUnSitio>;
    try {
      r = quitarUnSitio(v, { sight: pedido.sight, cuando: hoy() });
    } catch (error) {
      throw falloDeLaRuta(error);
    }
    if (r.estado === "choose") throw new Fallo(409, "several_sights", { candidates: r.candidates });
    if (r.estado === "already") return { estado: 200, cuerpo: { state: "already", sight: r.sight } };
    return { estado: 200, cuerpo: { state: "out_of_your_days", sight: r.sight, choices: r.choices } };
  }

  /** Por qué no se hace lo que pides de la ruta o de un sitio, con su estado. */
  function falloDeLaRuta(error: unknown): unknown {
    if (error instanceof MensajeQueNoVale || error instanceof SitioQueNoVale) return new Fallo(400, error.message);
    if (error instanceof FalloDeLaRuta) {
      const m = error.message;
      if (m.startsWith("too_many_")) return new Fallo(429, m);
      if (m === "bad_day" || m === "bad_choice") return new Fallo(400, m);
      if (m === "no_such_sight" || m === "not_in_your_trip") return new Fallo(404, m);
      if (m === "source_failed") return new Fallo(502, m);
      return new Fallo(409, m);
    }
    if (error instanceof FalloAlRehacer)
      return new Fallo(error.message === "too_many_versions" ? 429 : 409, error.message);
    return error;
  }

  /** Por qué no se manda un mensaje, con su estado: tus palabras, el momento, el tope o que no se puede rehacer. */
  function falloDeUnDia(error: unknown): unknown {
    if (error instanceof MensajeQueNoVale) return new Fallo(400, error.message);
    if (error instanceof FalloDeUnDia)
      return new Fallo(
        error.message === "too_many_messages"
          ? 429
          : error.message === "bad_day" || error.message === "bad_sights"
            ? 400
            : 409,
        error.message,
      );
    if (error instanceof FalloAlRehacer) return new Fallo(409, error.message);
    return error;
  }

  /**
   * Cómo se cambia lo que pediste en un viaje (8.5): rehaciendo desde la versión que se enseña (`redo`), o, si su
   * primera investigación se paró sin dar ninguna, empezándola otra vez con lo cambiado (`again`). Null si ahora no
   * se puede: algo en marcha, un viaje sin confirmar o una investigación que corre o espera tu turno.
   */
  function comoSeCambia(v: ViajeEnLaMesa): { modo: "redo" | "again"; antes: Entendido } | null {
    if (algoEnMarcha(v.ficha.id)) return null;
    const estado = v.ficha.estado;
    const run = ultimoRun(v);
    const parado = run !== null && existsSync(join(run, PARADO));
    const conVersion = v.ficha.version !== null && leerVersion(v) !== null;
    if (conVersion && (estado === "on_map" || estado === "closed" || (estado === "researching" && parado)))
      return { modo: "redo", antes: leerVersion(v)?.entendido as Entendido };
    if (!conVersion && estado === "researching" && parado) {
      const antes = leerJson(join(v.carpeta, "entendido.json"));
      return antes === null ? null : { modo: "again", antes: antes as unknown as Entendido };
    }
    return null;
  }

  /** Lo que se ha quedado atrás tras un cambio: el último cierre y la última guía, si son de otra versión. */
  function seQuedaronAtras(v: ViajeEnLaMesa): { closed: number | null; guide: number | null } {
    const vista = v.ficha.versiones.find((x) => x.n === v.ficha.version);
    const cerrada =
      vista?.cierre !== undefined ? null : (v.ficha.versiones.filter((x) => x.cierre !== undefined).at(-1) ?? null);
    const guia = guiaDeCara(v, guias.has(v.ficha.id));
    return {
      closed: cerrada?.n ?? null,
      guide: guia !== null && guia.state === "ready" && guia.behind ? guia.version : null,
    };
  }

  /** Para cambiar lo que pediste: de qué lo entendido partes, cómo se rehace y lo que se ha quedado atrás. */
  function paraCambiar(p: Peticion): Respuesta {
    const v = suViaje(p);
    const como = comoSeCambia(v);
    if (como === null) throw new Fallo(409, "not_now");
    return { estado: 200, cuerpo: { mode: como.modo, understood: como.antes, behind: seQuedaronAtras(v) } };
  }

  /**
   * Cambiar lo que pediste (8.5): las fechas, quién viaja, lo que quieres gastar o un gusto. Lo entendido de después
   * pasa la puerta 1 y se compara con el de la versión que se enseña; el impacto lo dice el código, sin IA. Si
   * rehacer gasta, hace falta tu adelante (`go_ahead`), con su techo si lo das; si no gasta, se rehace sin más. Se
   * rehace solo lo que dejó de valer (`rehacer`), cada paso por su dueño y por sus puertas, y deja una versión nueva;
   * la de antes se queda. Otro destino no es un cambio: es un viaje nuevo, y este no se toca. Con una primera
   * investigación parada, sin versión, se empieza otra vez con lo cambiado, y siempre con tu adelante.
   */
  function cambiarLoPedido(p: Peticion): Respuesta {
    const v = suViaje(p);
    const id = v.ficha.id;
    if (algoEnMarcha(id)) throw new Fallo(409, "already_running");
    const { como, pedido, despues, clases, impacto, gasta } = elCambioPedido(p, v);
    if (gasta && pedido.go_ahead !== true) throw new Fallo(409, "go_ahead_needed", { impact: impacto });
    const techo = pedido.ceiling === undefined || pedido.ceiling === null ? null : pedido.ceiling;
    if (techo !== null && (typeof techo !== "number" || !Number.isFinite(techo) || techo <= 0))
      throw new Fallo(400, "bad_ceiling");
    return seguirConElCambio(p, v, { como, despues, clases, impacto, gasta, techo });
  }

  /**
   * Lo pedido en un cambio (8.5), mirado como se miraba al cambiarlo: cómo se cambia, lo entendido de después, sus
   * clases y su impacto, y si gasta. No cambia nada: lo usan cambiar y lo que costaría.
   */
  function elCambioPedido(p: Peticion, v: ViajeEnLaMesa) {
    const como = comoSeCambia(v);
    if (como === null) throw new Fallo(409, "not_now");
    const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
    if (!objeto(pedido.understood)) throw new Fallo(400, "bad_request");
    const claro = puertaEntendido(pedido.understood, { hoy: hoy().toISOString().slice(0, 10) });
    if (!claro.verde) throw new Fallo(422, "unclear", { fields: [...new Set(claro.rojos.map((r) => r.donde))] });
    const despues = pedido.understood as Entendido;
    // Lo de después tiene que poder salir de las preguntas de un cambio: lo demás no se cree.
    const noVale = cambioQueNoVale(como.antes, despues);
    if (noVale === "language") throw new Fallo(409, "language_change");
    if (noVale !== null) throw new Fallo(400, "bad_change", { field: noVale });
    const { clases, viajeNuevo } = queTrae(como.antes, despues);
    if (viajeNuevo) throw new Fallo(409, "new_trip");
    if (clases.length === 0) throw new Fallo(409, "nothing_changed");
    const impacto = como.modo === "redo" ? impactoDe(clases, gastoPorAsiento(p.dueno, o.mesa)) : null;
    const gasta = impacto === null || impacto.spends;
    return { como, pedido, despues, clases, impacto, gasta };
  }

  /** El cambio, ya mirado y con el botón si gasta: lo rehace, con su tope. */
  function seguirConElCambio(
    p: Peticion,
    v: ViajeEnLaMesa,
    c: Omit<ReturnType<typeof elCambioPedido>, "pedido"> & { techo: number | null },
  ): Respuesta {
    const { como, despues, clases, impacto, gasta, techo } = c;
    const id = v.ficha.id;
    const conQue = conQuePiensa(p.cuenta);
    const clave = conQue === "key" ? claveDe(p.dueno, o.secreto, o.mesa) : null;
    if (gasta && conQue !== "house" && o.lanzador === undefined) throw new Fallo(503, "no_ai");
    if (gasta && conQue !== "house" && clave === null) throw new Fallo(409, "no_key");
    if (apuntadoDesde(v, "change", TOPE_DE_CAMBIOS.horas) >= TOPE_DE_CAMBIOS.deUnViaje)
      throw new Fallo(429, "too_many_changes");
    let run: string;
    let n: number;
    try {
      if (como.modo === "redo") {
        // Un cambio que se paró deja el viaje investigando: se vuelve a la versión que se enseña, y se parte de ella.
        if (v.ficha.estado === "researching") {
          pasar(v, "on_map", hoy());
          if (v.ficha.versiones.find((x) => x.n === v.ficha.version)?.cierre !== undefined) pasar(v, "closed", hoy());
        }
        // El cierre que esperaba tu sí era de la versión de antes: queda abandonado, y ya no se sigue.
        abandonarElCierre(v);
        ({ run, n } = rehacer(v, { clases, entendido: despues, cuando: hoy() }));
      } else {
        // Empezar otra vez es una investigación más del viaje: con el mismo tope que rehacer.
        if (v.ficha.runs.length >= TOPES_DE_UN_VIAJE.runs) throw new FalloAlRehacer("too_many_versions");
        abandonarElCierre(v);
        guardarJson(join(v.carpeta, "entendido.json"), despues);
        run = nuevoRun(v, hoy());
        n = v.ficha.runs.length;
      }
    } catch (error) {
      if (error instanceof FalloAlRehacer) throw new Fallo(409, error.message);
      throw error;
    }
    if (gasta) darElAdelante(run, techo, hoy());
    apuntar(v, "change", { modo: como.modo, cambio: clases, run: n }, hoy());
    apuntar(v, "button", { boton: "change", techo }, hoy());
    // Sin gasto no se lanza ningún asiento; si alguno lo pidiera, sin IA no hay con qué, y se para.
    const sinIA: Lanzador = async () => {
      throw new Error("este cambio no lanza asientos");
    };
    const lanzador =
      conQue === "house"
        ? (o.lanzadorDeLaCasa as Lanzador)
        : conQue === "key" && clave !== null && o.lanzador !== undefined
          ? o.lanzador(clave)
          : sinIA;
    marchar(id, run, lanzador);
    return { estado: 202, cuerpo: { run: n, mode: como.modo, impact: impacto } };
  }

  /**
   * Qué acción pide una ruta de la web (16.2). Lo que no es una ruta, o es otro método, se dice como siempre: no hay
   * tal cosa (404), o no con ese método (405). Lo demás va por el camino de las acciones.
   */
  function claveDeLaRuta(p: Peticion): string {
    const [raiz, id, que, cual] = p.partes;
    const con = (metodo: string, clave: string): string => {
      if (p.metodo !== metodo) throw new Fallo(405, "method");
      return clave;
    };
    if (raiz === "consultas") {
      if (p.partes.length > 1) throw NO_HAY();
      return con("GET", "list_checks");
    }
    // Cada motor suelto, por su ruta (17.1): `POST /<ruta>` pide una consulta, y `GET /<ruta>/<n>` la mira.
    const delMotor = rutasDeLosMotores().get(raiz);
    if (delMotor !== undefined) {
      if (p.partes.length > 2) throw NO_HAY();
      return id === undefined ? con("POST", delMotor.pide) : con("GET", delMotor.mira);
    }
    if (raiz !== "viajes" || p.partes.length > 4) throw NO_HAY();
    if (id === undefined) {
      if (p.metodo === "GET") return "list_trips";
      if (p.metodo === "POST") return "open_trip";
      throw new Fallo(405, "method");
    }
    if (que === undefined) return con("GET", "trip_state");
    if (que === "version") return con("GET", "version");
    if (que === "alojamiento") {
      if (cual === "impacto") return con("POST", "lodging_impact");
      if (cual === "pregunta") return p.metodo === "POST" ? "ask_lodging" : con("GET", "lodging_question_state");
      if (cual === "encontrar") return con("POST", "find_own_lodging");
      if (cual === "tuyo") return con("POST", "add_own_lodging");
      if (cual !== undefined) throw NO_HAY();
      return con("POST", "other_lodging");
    }
    if (que === "transporte" && cual === "elegir") return con("POST", "choose_transport");
    if (que === "transporte" && cual === "captura") return con("POST", "flight_screenshot");
    if (que === "transporte" && cual === "tuyo")
      return p.metodo === "GET" ? "own_flight_state" : con("POST", "add_own_flight");
    if (que === "sitios" && cual === "quitar") return con("POST", "remove_sight");
    if (que === "guia" && cual === "documento") return con("GET", "guide_document");
    if (cual !== undefined) throw NO_HAY();
    // Compartir un viaje (11.5): verlo, crearlo y quitarlo, por su método.
    if (que === "compartir") {
      const clave = { GET: "share_state", POST: "share_trip", DELETE: "unshare_trip" }[p.metodo];
      if (clave === undefined) throw new Fallo(405, "method");
      return clave;
    }
    const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
    switch (que) {
      case "entendido":
        return con("PUT", "edit_understood");
      case "empezar":
        return con("POST", "start");
      case "confirmar":
        return con("POST", pedido.papers !== undefined ? "papers_go_on" : "confirm_understood");
      case "reintentar":
        return con("POST", "retry_step");
      case "acta":
        return con("GET", "research_record");
      case "cerrar":
        return con("POST", pedido.prices !== undefined ? "close_go_on" : "close");
      case "cierre":
        return con("GET", "closing_state");
      case "elecciones":
        return p.metodo === "GET" ? "choices" : con("PUT", "save_choices");
      case "carrusel":
        return con("GET", "carousel");
      case "piezas":
        return con("GET", "pieces");
      case "impacto":
        return con("POST", "impact");
      case "transporte":
        return p.metodo === "GET" ? "transport" : con("POST", "search_transport");
      case "versiones":
        return con("GET", "versions");
      case "volver":
        return con("POST", "back_to_version");
      case "gustos":
        return con("POST", "cross_tastes");
      case "cambiar":
        return p.metodo === "GET" ? "change_form" : con("POST", "change_request");
      case "guia":
        return p.metodo === "POST" ? "guide" : con("GET", "guide_state");
      case "entradas":
        return con("POST", "look_tickets");
      case "dia":
        return p.metodo === "POST" ? "day_message" : con("GET", "day_state");
      case "ruta":
        return con("POST", "change_route");
      case "sitios":
        return con("POST", "add_sight");
    }
    throw NO_HAY();
  }

  /** Lo que pide la web: su acción, por el camino de las acciones, donde la ruta es el botón del viajero. */
  function atender(p: Peticion): Respuesta | Promise<Respuesta> {
    return camino.porLaWeb(claveDeLaRuta(p), p);
  }

  // ---------- las acciones de la casa (16.2): lo que hace cada una, lo que costaría y lo que se mira antes

  /** Hay algo en marcha en un viaje: una investigación o un cierre, una guía, una pregunta o una búsqueda. */
  const algoEnMarcha = (id: string): boolean =>
    marchas.has(id) ||
    guias.has(id) ||
    preguntas.has(id) ||
    buscandoTransporte.has(id) ||
    conLoTuyo.has(id) ||
    lecturas.has(id) ||
    buscandoSitio.has(id);

  /** Lo que espera del viajero un viaje, por claves; y los botones que le esperan. */
  function loQueEspera(p: Peticion): Respuesta {
    const v = suViaje(p);
    const run = ultimoRun(v);
    const espera: string[] = [];
    if (v.ficha.estado === "started") espera.push("start");
    if (run !== null && turnoDelViajero(run)) espera.push("confirm_understood");
    else if (run !== null && turnoDeLosPapeles(run)) espera.push("papers_go_on");
    const parada = run !== null && existsSync(join(run, PARADO)) ? paradaDeCara(run) : null;
    if (parada !== null && !marchas.has(v.ficha.id)) espera.push("stopped");
    const cierre = ultimoCierre(v);
    if (v.ficha.estado === "on_map" && cierre !== null && etapaDe(cierre.carpeta) === "yours")
      espera.push("close_go_on");
    return {
      estado: 200,
      cuerpo: {
        waiting: espera,
        stopped: parada,
        buttons: camino.botones({ cuenta: p.cuenta }, v.ficha.id),
      },
    };
  }

  /** Dormir en uno de los alojamientos del viaje: tu elección, con las demás que ya tenías; no gasta. */
  function dormirAqui(p: Peticion): Respuesta {
    const v = suViaje(p);
    if (v.ficha.estado !== "on_map" || v.ficha.version === null) throw new Fallo(409, "not_now");
    if (algoEnMarcha(v.ficha.id)) throw new Fallo(409, "already_running");
    const alojamiento = objeto(p.cuerpo) ? p.cuerpo.lodging : undefined;
    try {
      const choices = guardarElecciones(v, { ...leerElecciones(v), lodging: alojamiento }, hoy());
      return { estado: 200, cuerpo: { version: v.ficha.version, choices } };
    } catch (error) {
      if (error instanceof EleccionQueNoVale) throw new Fallo(400, "bad_choice", { field: error.message });
      throw error;
    }
  }

  /** El motor suelto de una acción, por su fila (`motor`): lanza si no está construido. */
  const motorDeLaAccion = (clave: string): MotorSuelto<never> => {
    const m = motorSuelto(ACCIONES.find((a) => a.clave === clave)?.motor ?? "");
    if (m === null) throw new Fallo(501, "not_built");
    return m;
  };

  /** Si una consulta de esa cuenta se está llevando ahora. */
  const enMarchaLaConsulta = (dueno: string, motor: string, n: number): boolean => {
    const c = deLaConsulta.get(dueno);
    return consultas.has(dueno) && c !== undefined && c.motor === motor && c.n === n;
  };

  /**
   * Pedir una consulta a un motor suelto (17.1; el de los requisitos, 16.2): sin un viaje. Con el botón del viajero y
   * su techo, una consulta a la vez por cuenta, de cualquier motor; corre de fondo, y se pregunta por ella en
   * `/<ruta del motor>/<n>`.
   */
  const pedirUnaConsulta =
    (clave: string) =>
    (p: Peticion): Respuesta => {
      const motor = motorDeLaAccion(clave);
      const dueno = p.dueno;
      if (consultas.has(dueno)) throw new Fallo(409, "already_running");
      const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
      const techo = pedido.ceiling === undefined || pedido.ceiling === null ? null : pedido.ceiling;
      if (techo !== null && (typeof techo !== "number" || !Number.isFinite(techo) || techo <= 0))
        throw new Fallo(400, "bad_ceiling");
      const conQue = conQuePiensa(p.cuenta);
      if (conQue !== "house" && o.lanzador === undefined) throw new Fallo(503, "no_ai");
      const clave_ = conQue === "house" ? null : claveDe(dueno, o.secreto, o.mesa);
      if (conQue !== "house" && clave_ === null) throw new Fallo(409, "no_key");
      let n: number;
      try {
        n = pedirConsulta({ motor, mesa: o.mesa, dueno, pedido, techo: techo as number | null, hoy: hoy() }).n;
      } catch (error) {
        if (error instanceof FalloDelMotor)
          throw new Fallo(
            error.message === "too_many_checks" ? 429 : error.message === "not_found" ? 404 : 400,
            error.message,
          );
        throw error;
      }
      const lanzador =
        conQue === "house"
          ? (o.lanzadorDeLaCasa as Lanzador)
          : (o.lanzador as (clave: string) => Lanzador)(clave_ as string);
      const carpeta = carpetaDeUnaConsulta(o.mesa, dueno, motor.datos, n);
      // Lo común, con las fuentes de la casa para el motor que las usa (`conLasFuentes`).
      const marcha = llevarConsulta(motor, carpeta, lanzador, { hoy, fuentes: o.fuentes(), ...o.alLlevarLosRequisitos })
        .then(() => undefined)
        .catch(() => undefined)
        .finally(() => {
          consultas.delete(dueno);
          deLaConsulta.delete(dueno);
        });
      consultas.set(dueno, marcha);
      deLaConsulta.set(dueno, { motor: motor.datos.clave, n });
      return { estado: 202, cuerpo: { check: n } };
    };

  /** El número de una consulta, de su ruta (`/<ruta>/<n>`) o de lo pedido por el camino; si no vale, no hay tal. */
  const numeroDeLaConsulta = (p: Peticion): number => {
    const n = p.partes[1] ?? "";
    if (!/^[1-9]\d{0,5}$/.test(n)) throw NO_HAY();
    return Number(n);
  };

  /** Cómo está una consulta de un motor suelto, solo para su dueño. */
  const unaConsulta =
    (clave: string) =>
    (p: Peticion): Respuesta => {
      const motor = motorDeLaAccion(clave);
      const n = numeroDeLaConsulta(p);
      const c = consultaDeCara(motor, o.mesa, p.dueno, n, enMarchaLaConsulta(p.dueno, motor.datos.clave, n));
      if (c === null) throw NO_HAY();
      return { estado: 200, cuerpo: { check: c } };
    };

  /**
   * El sitio de una consulta de las actividades (17.4) cuando la pide el conductor, que no puede dar uno del mapa: el
   * destino de un viaje tuyo (`trip`), sacado por el código de lo entendido de ese viaje, con su idioma y su moneda si
   * no los dice. Sin sitio del mapa ni viaje, no hay dónde mirar.
   */
  const conElSitioDelViaje = (p: Peticion): Peticion => {
    const cuerpo = objeto(p.cuerpo) ? p.cuerpo : {};
    if (cuerpo.place != null) return p;
    if (typeof cuerpo.trip !== "string") throw new Fallo(400, "no_place");
    let e: Entendido;
    try {
      e = leerJson(join(leerViaje(cuerpo.trip, p.dueno, o.mesa).carpeta, "entendido.json")) as unknown as Entendido;
    } catch {
      throw NO_HAY();
    }
    const d = e.destination;
    const place = {
      name: d.name,
      country: /^[A-Za-z]{2}$/.test(d.country) ? d.country : null,
      kind: d.kind,
      centre: d.centre,
      box: d.box,
    };
    const suyo = { language: e.language, currency: e.currency, ...cuerpo, place };
    return { ...p, cuerpo: suyo };
  };
  /** Lo que no puede llevar el nombre de un sitio: los caracteres de control y los que cambian cómo se ve. */
  const CONTROL_EN_UN_NOMBRE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u;

  /**
   * El nombre del sitio de un motor suelto, como lo pide el conductor (arreglo del bloque 17): solo un nombre, que la
   * web busca y el viajero confirma; null si no lo da. Si no es un nombre que se pueda buscar, no vale.
   */
  const nombreDelSitio = (x: unknown): string | null => {
    if (x === undefined || x === null) return null;
    const t = typeof x === "string" ? x.trim() : "";
    if (t.length < 2 || t.length > LETRAS_DEL_NOMBRE_DEL_SITIO || CONTROL_EN_UN_NOMBRE.test(t))
      throw new Fallo(400, "bad_request", { field: "place_name" });
    return t;
  };

  /**
   * Con el sitio que eligió el viajero (arreglo del bloque 17). Una consulta que el conductor pidió con el nombre de un
   * sitio se hace con el que el viajero eligió en la web con ese nombre (`place`, que pone su botón), y nunca sin él;
   * el nombre no llega al motor. El alojamiento busca alrededor de ese sitio (`where`), hecho aquí con él. Sin nombre,
   * como siempre.
   */
  const conElSitioElegido = (clave: string, p: Peticion): Peticion => {
    const cuerpo = objeto(p.cuerpo) ? p.cuerpo : {};
    if (!Object.hasOwn(cuerpo, "place_name")) return p;
    const { place_name, ...resto } = cuerpo;
    if (nombreDelSitio(place_name) === null) return { ...p, cuerpo: resto };
    let lugar: ReturnType<typeof lugarQueVale>;
    try {
      lugar = lugarQueVale(resto.place);
    } catch (error) {
      if (error instanceof FalloDelMotor) throw new Fallo(400, error.message);
      throw error;
    }
    if (lugar === null) throw new Fallo(400, "no_place");
    if (clave !== "search_lodging") return { ...p, cuerpo: resto };
    // Donde dormir se busca en un sitio con su país, alrededor de su punto o en su caja: lo mismo que pide la web.
    if (lugar.country === null) throw new Fallo(400, "no_place");
    const where = { name: lugar.name, country: lugar.country, centre: lugar.centre, radius_m: null, box: lugar.box };
    return { ...p, cuerpo: { ...resto, where } };
  };

  /** Pedir una consulta a un motor suelto, con el sitio que eligió el viajero si el conductor dio su nombre. */
  const pedirConSuSitio =
    (clave: string) =>
    (p: Peticion): Respuesta =>
      pedirUnaConsulta(clave)(conElSitioElegido(clave, p));

  /** Pedir una consulta al motor de las actividades: lo común, con el sitio de tu viaje si lo pide el conductor. */
  const pedirLasActividades = (p: Peticion): Respuesta =>
    pedirUnaConsulta("find_activities")(conElSitioDelViaje(conElSitioElegido("find_activities", p)));

  /**
   * Tus consultas sueltas, de todos los motores, de la más nueva a la más vieja (17.1), sin su resultado; y, de cada
   * motor, lo que costó de media en tu cuenta una llamada de cada asiento suyo y cuántas le hace como mucho, para decir
   * antes de tu botón lo que costaría.
   */
  function lasConsultas(p: Peticion): Respuesta {
    const motores = construidos();
    // Lo que costó cada llamada se mira una vez por petición: recorre todos tus viajes y tus consultas.
    const porLlamada = gastoPorLlamada(p.dueno, o.mesa);
    const checks = consultasDeLaCuenta(o.mesa, p.dueno, motores, (m, n) => enMarchaLaConsulta(p.dueno, m, n));
    const each = Object.fromEntries(
      motores.map((m) => {
        // Cada asiento, con lo que costó una llamada suya y cuántas le hace el motor normalmente: la web las suma.
        const llamadas = m.llamadas(null);
        // Y cuántas como mucho de verdad, con su otra llamada y sus vueltas: para lo más que puede costar.
        const comoMucho = m.llamadasComoMucho(null);
        return [
          m.datos.clave,
          m.datos.asientos.map((a) => ({
            seat: a,
            ...deUnaLlamada(porLlamada, a),
            calls: llamadas[a] ?? 0,
            calls_at_most: comoMucho[a] ?? 0,
          })),
        ];
      }),
    );
    return { estado: 200, cuerpo: { checks, each, running: consultas.has(p.dueno) } };
  }

  /** Lo que se ha estimado que cuesta un asiento en esta cuenta, de media; null si no ha trabajado nunca en ella. */
  const deUnAsiento = (p: Peticion, asiento: string): { usd: number | null; from: number } => {
    const g = gastoPorAsiento(p.dueno, o.mesa)[asiento];
    return { usd: g?.usd ?? null, from: g?.de ?? 0 };
  };

  /**
   * Lo que costó de media una llamada de ese asiento en tu cuenta, en tus viajes y en tus consultas sueltas, de lo
   * mirado una vez por petición (`gastoPorLlamada`).
   */
  const deUnaLlamada = (porLlamada: ReturnType<typeof gastoPorLlamada>, asiento: string): DeUnaLlamada => {
    const g = porLlamada[asiento];
    return { usd: g?.usd ?? null, from: g?.de ?? 0 };
  };

  /** Lo que costaría una consulta de un motor suelto (17.1), sin gastar: lo dice su motor con lo pedido. */
  const impactoDeUnaConsulta = (clave: string, p: Peticion): Impacto => {
    const motor = motorDeLaAccion(clave);
    const { ceiling: _techo, place, place_name, ...suyo } = objeto(p.cuerpo) ? p.cuerpo : {};
    const nombre = nombreDelSitio(place_name);
    // El sitio: de un viaje tuyo o, por su nombre, el que elijas en la web; nunca los dos, y donde dormir, con uno.
    if (clave === "find_activities") {
      const conViaje = typeof suyo.trip === "string";
      if (conViaje && nombre !== null) throw new Fallo(400, "bad_request", { field: "place_name" });
      if (!conViaje && nombre === null && (place === undefined || place === null)) throw new Fallo(400, "no_place");
    }
    if (clave === "search_lodging" && suyo.where === undefined) {
      if (nombre === null) throw new Fallo(400, "no_place");
      // Lo demás se mira con un sitio de muestra, que no se guarda ni se busca: el de verdad lo elige el viajero.
      suyo.where = { name: nombre, country: "ZZ", centre: { lat: 0, lon: 0 } };
    }
    let pedido: never;
    try {
      lugarQueVale(place);
      pedido = motor.comprobar(suyo, hoy().toISOString().slice(0, 10));
    } catch (error) {
      if (error instanceof FalloDelMotor) throw new Fallo(400, error.message);
      throw error;
    }
    const porLlamada = gastoPorLlamada(p.dueno, o.mesa);
    return { gasta: true, impacto: motor.impacto(pedido, (a) => deUnaLlamada(porLlamada, a)) };
  };

  /** Sigue la investigación en marcha: lo gastado y el techo que se dio al empezar. */
  const conSuTecho = (p: Peticion): Impacto => {
    const run = ultimoRun(suViaje(p));
    const g = run === null ? null : gastoDe(run);
    return {
      gasta: true,
      impacto: {
        spent: g === null ? null : { usd: g.usd, known: g.sabido },
        ceiling: run === null ? null : (adelanteDe(run)?.techo ?? null),
        stopped_at: run === null ? null : (paradaDeCara(run)?.at ?? null),
      },
    };
  };

  /** Lo que hace cada acción: lo que ya hacían las rutas. */
  const hacer: Record<string, (p: Peticion) => Respuesta | Promise<Respuesta>> = {
    open_trip: (p) => {
      if (!objeto(p.cuerpo) || !objeto(p.cuerpo.understood)) throw new Fallo(400, "bad_request");
      if (viajesDe(p.dueno, o.mesa).length >= f.viajes.deUnDueno) throw new Fallo(429, "too_many_trips");
      if (cuantosViajes(o.mesa) >= f.viajes.enLaCasa) throw new Fallo(503, "house_full");
      const v = abrirViaje({ dueno: p.dueno, entendido: p.cuerpo.understood, mesa: o.mesa, cuando: hoy() });
      return { estado: 201, cuerpo: { trip: resumen(v) } };
    },
    edit_understood: (p) => {
      if (!objeto(p.cuerpo) || !objeto(p.cuerpo.understood)) throw new Fallo(400, "bad_request");
      const v = suViaje(p);
      if (v.ficha.estado !== "started") throw new Fallo(409, "not_now");
      cambiarLoEntendido(v, p.cuerpo.understood, hoy());
      return { estado: 200, cuerpo: { trip: resumen(v) } };
    },
    start: empezar,
    confirm_understood: confirmarLoEntendido,
    papers_go_on: confirmarLoEntendido,
    retry_step: reintentarElPaso,
    change_request: cambiarLoPedido,
    save_choices: tusElecciones,
    choices: tusElecciones,
    sleep_here: dormirAqui,
    cross_tastes: tusGustos,
    other_lodging: (p) => delAlojamiento(p, undefined),
    lodging_impact: (p) => delAlojamiento(p, "impacto"),
    ask_lodging: (p) => delAlojamiento(p, "pregunta"),
    lodging_question_state: (p) => delAlojamiento(p, "pregunta"),
    search_transport: async (p) => {
      const r = await buscarOtroTransporte(p);
      if (r === null) throw NO_HAY();
      return r;
    },
    choose_transport: elegirOtroTransporte,
    transport: (p) => {
      const v = suViaje(p);
      if (v.ficha.estado !== "on_map" && v.ficha.estado !== "closed") throw new Fallo(409, "not_now");
      return { estado: 200, cuerpo: { transport: transporteDeCara(v) } };
    },
    day_message: unMensajeParaElDia,
    day_state: (p) => {
      const v = suViaje(p);
      return { estado: 200, cuerpo: { message: mensajeDeCara(v, marchas.has(v.ficha.id)) } };
    },
    look_tickets: mirarLasEntradas,
    change_route: cambiarLaRuta,
    add_sight: anadirElSitio,
    remove_sight: quitarElSitio,
    close: cerrarElViaje,
    close_go_on: cerrarElViaje,
    closing_state: (p) => {
      const v = suViaje(p);
      const c = ultimoCierre(v);
      if (c === null) throw NO_HAY();
      const corre = marchas.has(v.ficha.id);
      return { estado: 200, cuerpo: { closing: { ...cierreDeCara(v, c, corre), running: corre } } };
    },
    guide: pedirLaGuia,
    guide_state: (p) => {
      const v = suViaje(p);
      return { estado: 200, cuerpo: { guide: guiaDeCara(v, guias.has(v.ficha.id)) } };
    },
    guide_document: (p) => {
      const documento = documentoDeLaGuia(suViaje(p));
      if (documento === null) throw NO_HAY();
      return { estado: 200, cuerpo: { html: documento } };
    },
    back_to_version: volverALaVersion,
    list_trips: (p) => ({ estado: 200, cuerpo: { trips: listar(p.dueno) } }),
    trip_state: (p) => {
      const v = suViaje(p);
      // A su dueño se le devuelve también lo que he entendido, con sus propias palabras: es suyo, y con ello retoma
      // las preguntas donde las dejó.
      const entendido = leerJson(join(v.carpeta, "entendido.json"));
      return { estado: 200, cuerpo: { ...estadoDe(v, marchas.has(v.ficha.id)), understood: entendido } };
    },
    research_progress: (p) => {
      const v = suViaje(p);
      return { estado: 200, cuerpo: { research: estadoDe(v, marchas.has(v.ficha.id)).research } };
    },
    spent: (p) => ({ estado: 200, cuerpo: { spend: gastoDeCara(gastoDeLaCuenta(p.dueno, o.mesa)) } }),
    waiting_for_you: loQueEspera,
    versions: (p) => {
      const v = suViaje(p);
      return { estado: 200, cuerpo: { shown: v.ficha.version, versions: versionesDe(v) } };
    },
    version: (p) => {
      const cual = p.partes[3];
      const v = suViaje(p);
      const n = cual === undefined ? v.ficha.version : /^[1-9]\d{0,5}$/.test(cual) ? Number(cual) : Number.NaN;
      const version = Number.isNaN(n) ? null : leerVersion(v, n);
      if (version === null) throw NO_HAY();
      return { estado: 200, cuerpo: { n, trip: version.viaje, events: version.sucesos } };
    },
    pieces: (p) => {
      const v = suViaje(p);
      const piezas = estadoDelViaje(v, hoy());
      if (piezas === null) throw NO_HAY();
      // Con varias bases, cada una en datos: para que el conductor sepa de qué base le hablan (arreglo del bloque 15).
      const bases = basesParaElConductor(v);
      return {
        estado: 200,
        cuerpo: { version: v.ficha.version, pieces: piezas, ...(bases.length > 0 ? { bases } : {}) },
      };
    },
    impact: elImpacto,
    change_form: paraCambiar,
    research_record: (p) => {
      const run = ultimoRun(suViaje(p));
      if (run === null) throw NO_HAY();
      return { estado: 200, cuerpo: { record: actaDeCara(actaDe(run)) } };
    },
    carousel: (p) => ({ estado: 200, cuerpo: { cards: cartasDelViaje(suViaje(p)) } }),
    // Los motores sueltos (17.1): lo común, con la clave de su acción.
    check_requirements: pedirConSuSitio("check_requirements"),
    requirements_state: unaConsulta("requirements_state"),
    search_lodging: pedirConSuSitio("search_lodging"),
    lodging_search_state: unaConsulta("lodging_search_state"),
    find_activities: pedirLasActividades,
    activities_state: unaConsulta("activities_state"),
    list_checks: lasConsultas,
    find_own_lodging: encontrarElTuyo,
    add_own_lodging: anadirElTuyo,
    flight_screenshot: subirLaCaptura,
    add_own_flight: leerLaCaptura,
    own_flight_state: (p) => {
      const v = suViaje(p);
      return {
        estado: 200,
        cuerpo: { reading: lecturaDeCara(v, lecturas.has(v.ficha.id)), each_usd: deUnAsiento(p, "flight-reader").usd },
      };
    },
    // Compartir un viaje (11.5): solo su dueño ve, crea y quita su enlace. El secreto sale una vez, al crearlo.
    share_state: (p) => ({ estado: 200, cuerpo: { link: enlaceDe(suViaje(p), o.mesa, hoy()) } }),
    share_trip: (p) => {
      return { estado: 201, cuerpo: { link: crearEnlace(suViaje(p), o.mesa, hoy()) } };
    },
    unshare_trip: (p) => {
      quitarEnlace(suViaje(p), o.mesa);
      return { estado: 200, cuerpo: { link: null } };
    },
  };

  /** Lo que cambiaría y costaría cada acción que gasta, sin gastar ni cambiar nada: lo que el viajero ve antes. */
  const impacto: Record<string, (p: Peticion) => Impacto> = {
    start: (p) => {
      suViaje(p);
      const g = gastoDeLaCuenta(p.dueno, o.mesa).siguiente;
      return { gasta: true, impacto: { usd: g?.usd ?? null, from: g?.de ?? 0 } };
    },
    confirm_understood: conSuTecho,
    papers_go_on: conSuTecho,
    retry_step: conSuTecho,
    change_request: (p) => {
      const { clases, impacto: imp, gasta } = elCambioPedido(p, suViaje(p));
      return { gasta, impacto: { changes: clases, impact: imp } };
    },
    other_lodging: (p) => {
      const v = suViaje(p);
      const { pedido, bases } = elPedidoDelAlojamiento(v, p.cuerpo);
      // Lo que costaría mirar: en una base, los nuevos de esa base; en todas, los de cada una, con el tope del viaje.
      const nuevos = pedido.todas === true ? Math.min(bases.length * MIRADOS_POR_BASE, MIRADOS_EN_EL_VIAJE) : undefined;
      const imp = impactoDelAlojamiento(
        pedido,
        gastoPorAsiento(p.dueno, o.mesa),
        gastoDeUnaMirada(p.dueno, o.mesa),
        tusGustosDePartida(v),
        nuevos,
      );
      return { gasta: true, impacto: { ...imp } };
    },
    ask_lodging: (p) => {
      suViaje(p);
      return { gasta: true, impacto: { each_usd: gastoDeUnaMirada(p.dueno, o.mesa) } };
    },
    choose_transport: (p) => {
      const v = suViaje(p);
      const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
      try {
        const pide = loQuePideLaOpcion(v, pedido.search, pedido.option);
        const imp = impactoDe(pide.clases, gastoPorAsiento(p.dueno, o.mesa));
        return { gasta: imp.spends, impacto: { changes: pide.clases, impact: imp } };
      } catch (error) {
        if (error instanceof FalloDelTransporte)
          throw new Fallo(["bad_search", "bad_option"].includes(error.message) ? 400 : 409, error.message);
        throw error;
      }
    },
    day_message: (p) => {
      const v = suViaje(p);
      const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
      try {
        const previsto = prepararUnDia(v, { said: pedido.said, day: pedido.day, cuando: hoy() });
        const imp = impactoDeUnDia(gastoPorAsiento(p.dueno, o.mesa), previsto.look_for.length > 0);
        return { gasta: true, impacto: { impact: imp, look_for: previsto.look_for } };
      } catch (error) {
        throw falloDeUnDia(error);
      }
    },
    look_tickets: (p) => {
      const v = suViaje(p);
      const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
      try {
        const previsto = prepararLasEntradas(v, { sights: pedido.sights, cuando: hoy() });
        return {
          gasta: true,
          impacto: { impact: impactoDe(["tickets"], gastoPorAsiento(p.dueno, o.mesa)), sights: previsto.sights },
        };
      } catch (error) {
        throw falloDeUnDia(error);
      }
    },
    add_own_lodging: (p) => {
      suViaje(p);
      return {
        gasta: true,
        impacto: { impact: impactoDeUnTuyo(gastoPorAsiento(p.dueno, o.mesa), gastoDeUnaMirada(p.dueno, o.mesa)) },
      };
    },
    add_own_flight: (p) => {
      suViaje(p);
      // Leerla, y si casa, otro vuelo en los mismos días: la tabla, el que cruza y el que explica (8.3).
      return {
        gasta: true,
        impacto: {
          seat: deUnAsiento(p, "flight-reader"),
          impact: impactoDe(["flight"], gastoPorAsiento(p.dueno, o.mesa)),
        },
      };
    },
    change_route: (p) => {
      const v = suViaje(p);
      const pedido = objeto(p.cuerpo) ? p.cuerpo : {};
      try {
        prepararLaRuta(v, { said: pedido.said, cuando: hoy() });
      } catch (error) {
        throw falloDeLaRuta(error);
      }
      return {
        gasta: true,
        impacto: { changes: ["route"], impact: impactoDe(["route"], gastoPorAsiento(p.dueno, o.mesa)) },
      };
    },
    close: (p) => (suViaje(p), { gasta: true, impacto: { seat: deUnAsiento(p, "trip-explainer") } }),
    close_go_on: (p) => (suViaje(p), { gasta: true, impacto: { seat: deUnAsiento(p, "trip-explainer") } }),
    guide: (p) => (suViaje(p), { gasta: true, impacto: { seat: deUnAsiento(p, "guide-writer") } }),
    check_requirements: (p) => impactoDeUnaConsulta("check_requirements", p),
    search_lodging: (p) => impactoDeUnaConsulta("search_lodging", p),
    find_activities: (p) => impactoDeUnaConsulta("find_activities", p),
  };

  /**
   * Lo que la casa mira antes de cualquier acción, de lo que dice su fila: que el viaje es tuyo, su momento, que no hay
   * nada en marcha, que hay con qué pensar si gasta, y el orden de los pasos donde se sabe mirar sin hacerla. Lo demás
   * lo mira lo que hace la acción, como antes.
   */
  function comprobarAccion(a: Accion, p: Peticion): void {
    if (a.necesita === "trip") {
      const v = suViaje(p);
      if (a.momentos !== undefined && !a.momentos.includes(v.ficha.estado)) throw new Fallo(409, "not_now");
      if (a.comprueba.includes("nothing_running") && algoEnMarcha(v.ficha.id)) throw new Fallo(409, "already_running");
      if (a.comprueba.includes("step_order")) {
        const run = ultimoRun(v);
        const enSuTurno =
          a.clave === "confirm_understood"
            ? run !== null && turnoDelViajero(run)
            : a.clave === "papers_go_on"
              ? run !== null && !turnoDelViajero(run) && turnoDeLosPapeles(run)
              : a.clave === "close_go_on"
                ? (() => {
                    const c = ultimoCierre(v);
                    return c !== null && etapaDe(c.carpeta) === "yours";
                  })()
                : run !== null;
        if (!enSuTurno) throw new Fallo(409, "not_now");
      }
    }
    if (a.comprueba.includes("ai")) {
      const conQue = conQuePiensa(p.cuenta);
      if (conQue !== "house" && o.lanzador === undefined) throw new Fallo(503, "no_ai");
      if (conQue !== "house" && claveDe(p.dueno, o.secreto, o.mesa) === null) throw new Fallo(409, "no_key");
    }
    // La que mira una consulta suelta: que es de quien la pide (17.1).
    if (a.motor !== undefined && a.lee) {
      const motor = motorDeLaAccion(a.clave);
      if (consultaDeCara(motor, o.mesa, p.dueno, numeroDeLaConsulta(p), false) === null) throw NO_HAY();
    }
  }

  /** La petición de una acción como la haría la web por su ruta: el método, las partes y lo pedido. */
  function peticionDe(a: Accion, quien: Quien, viaje: string | null, cuerpo: Record<string, unknown>): Peticion {
    const [metodo, plantilla] = (a.ruta ?? (a.necesita === "trip" ? "GET /viajes/<id>" : "GET /")).split(" ");
    const n = cuerpo.n;
    const partes = plantilla
      .replace("[/<n>]", n === undefined ? "" : "/<n>")
      .split("/")
      .filter((x) => x !== "")
      .map((x) => (x === "<id>" ? (viaje ?? "") : x === "<n>" ? String(n) : x));
    // Lo que es de la ruta no va en el cuerpo.
    const { n: _n, ...resto } = cuerpo;
    return {
      metodo: a.ruta === undefined ? "POST" : metodo,
      partes,
      consulta: new URLSearchParams(),
      dueno: quien.cuenta.id,
      cuerpo: resto,
      cuenta: quien.cuenta,
      cliente: quien.cliente ?? null,
    };
  }

  /**
   * El viaje del que sale una acción: el de su ruta, o el que lleva lo pedido de un motor suelto (`trip`, de donde
   * sale su sitio). Así su botón deja de valer si ese viaje cambia. Null sin viaje; si no es tuyo, no hay tal.
   */
  const elViajeDeLaAccion = (p: Peticion): ViajeEnLaMesa | null => {
    if (p.partes[0] === "viajes") return suViaje(p);
    const trip = objeto(p.cuerpo) ? p.cuerpo.trip : undefined;
    if (typeof trip !== "string") return null;
    try {
      return alDia(leerViaje(trip, p.dueno, o.mesa));
    } catch {
      throw NO_HAY();
    }
  };

  const camino = caminoDeLasAcciones<Peticion>({
    mesa: o.mesa,
    hoy,
    peticion: peticionDe,
    hacer,
    impacto,
    comprobar: comprobarAccion,
    huellaDe: (p) => {
      const v = elViajeDeLaAccion(p);
      return v === null ? null : huellaDelViaje(v);
    },
    bases: (p) => {
      if (p.partes[0] !== "viajes") return [];
      const viaje = viajeDeLaVersion(suViaje(p));
      const bases = viaje === null ? [] : porBasesDe(viaje).bases;
      return bases.length > 1 ? bases.map((b) => ({ id: b.id, nombre: b.nombre })) : [];
    },
    nombres: (p) => {
      const v = elViajeDeLaAccion(p);
      if (v === null) return {};
      if (p.partes[0] === "viajes") return nombresDelViaje(v);
      // Un motor suelto con un viaje tuyo detrás: el viaje, por su destino.
      let destino: unknown = null;
      try {
        destino = (leerJson(join(v.carpeta, "entendido.json")) as unknown as Entendido).destination.name;
      } catch {
        destino = null;
      }
      return typeof destino === "string" ? { [v.ficha.id]: destino } : {};
    },
  });

  // ---------- el conductor en el chat (16.3)

  /** El viaje de un chat, si es tuyo; si no lo es, o no existe, no hay tal viaje. Sin viaje, null. */
  const elViajeDelChat = (p: Peticion, id: unknown): string | null => {
    if (id === null || id === undefined) return null;
    if (typeof id !== "string") throw NO_HAY();
    try {
      leerViaje(id, p.dueno, o.mesa);
    } catch {
      throw NO_HAY();
    }
    return id;
  };

  /**
   * El chat: lo hablado, un mensaje nuevo y tu botón para lo que pidió el conductor. Un mensaje gasta de tu IA: sin
   * ella, no se apunta. Uno a la vez por cuenta, y con su tope al día. El conductor pide las acciones por el mismo
   * camino que la web, como quien tiene tu sesión, pero sin tu botón: lo que gasta te espera.
   */
  async function delChat(p: Peticion): Promise<Respuesta | null> {
    if (p.partes[0] !== "chat") return null;
    try {
      return await enElChat(p);
    } catch (error) {
      // Lo que no vale en el chat se dice con su clave, como cualquier otra cosa de la puerta.
      if (error instanceof FalloDeAccion && !(error instanceof Fallo))
        throw new Fallo(error.estado, error.message, error.mas);
      throw error;
    }
  }

  async function enElChat(p: Peticion): Promise<Respuesta> {
    const [, que, id, mas] = p.partes;
    if (que === "botones") {
      if (id === undefined || mas !== undefined) throw NO_HAY();
      if (p.metodo !== "POST") throw new Fallo(405, "method");
      const dado = objeto(p.cuerpo) ? p.cuerpo : {};
      const techo = dado.ceiling ?? null;
      // Un techo que no vale se dice antes de pulsar: así el botón sigue ahí.
      if (techo !== null && (typeof techo !== "number" || !Number.isFinite(techo) || techo <= 0))
        throw new Fallo(400, "bad_ceiling");
      // Para cuántos es el precio de tu vuelo, si lo dices tú (16.5): solo con tu botón.
      const para = dado.price_for ?? null;
      if (para !== null && (typeof para !== "number" || !Number.isInteger(para) || para <= 0))
        throw new Fallo(400, "bad_price_for");
      // El sitio que elegiste en la web con el nombre que dio el conductor, para un motor suelto: solo con tu botón.
      const lugar = dado.place ?? null;
      if (lugar !== null && !objeto(lugar)) throw new Fallo(400, "bad_place");
      const h = await camino.pulsar({ cuenta: p.cuenta, cliente: p.cliente }, id, {
        techo: techo as number | null,
        ...(para === null ? {} : { paraCuantos: para as number }),
        ...(lugar === null ? {} : { lugar }),
      });
      if (!h.hecho) throw new Fallo(h.estado, h.por, "mas" in h ? h.mas : {});
      return { estado: 202, cuerpo: { key: h.clave, response: h.respuesta.cuerpo } };
    }
    if (que !== undefined) throw NO_HAY();
    if (p.metodo === "GET") {
      const viaje = elViajeDelChat(p, p.consulta.get("trip"));
      const chat = carpetaDelChat(o.mesa, p.dueno, viaje);
      const enMarcha = chats.has(p.dueno) && chats.get(p.dueno)?.viaje === viaje;
      const g = gastoDeUnChat(chat);
      return {
        estado: 200,
        cuerpo: {
          messages: loHabladoDeCara(chat, enMarcha),
          working: enMarcha,
          spent: { usd: g.usd, known: g.sabido },
          // Lo que costó de media un mensaje tuyo: lo que la web dice antes de mandar otro.
          each: gastoDeUnMensaje(o.mesa, p.dueno),
          // Tus botones que aún se pueden pulsar: uno ya pulsado o caducado no se ofrece otra vez.
          alive: camino.botones({ cuenta: p.cuenta }).map((b) => b.button),
        },
      };
    }
    if (p.metodo !== "POST") throw new Fallo(405, "method");
    const dicho = comprobarLoDicho(p.cuerpo);
    const viaje = elViajeDelChat(p, dicho.viaje);
    if (chats.has(p.dueno)) throw new Fallo(409, "already_running");
    const conQue = conQuePiensa(p.cuenta);
    if (conQue !== "house" && o.lanzador === undefined) throw new Fallo(503, "no_ai");
    const clave = conQue === "house" ? null : claveDe(p.dueno, o.secreto, o.mesa);
    if (conQue !== "house" && clave === null) throw new Fallo(409, "no_key");
    const { pedido, carpeta } = pedirMensaje({ mesa: o.mesa, dueno: p.dueno, ...dicho, viaje, hoy: hoy() });
    const lanzador =
      conQue === "house"
        ? (o.lanzadorDeLaCasa as Lanzador)
        : (o.lanzador as (clave: string) => Lanzador)(clave as string);
    const quien: Quien = { cuenta: p.cuenta, cliente: p.cliente };
    const marcha = llevarMensaje(carpeta, quien, camino, lanzador, { hoy, ...o.alLlevarElChat })
      .then(() => undefined)
      .catch(() => undefined)
      .finally(() => chats.delete(p.dueno));
    chats.set(p.dueno, { viaje, marcha });
    return { estado: 202, cuerpo: { n: 2 * pedido.t - 1 } };
  }

  function listar(dueno: string): unknown[] {
    return viajesDe(dueno, o.mesa).flatMap((ficha) => {
      try {
        return [resumen(alDia(leerViaje(ficha.id, dueno, o.mesa)))];
      } catch {
        return [];
      }
    });
  }

  /** Lo que pasa en un viaje, en vivo: su estado cuando cambia y lo nuevo que se haya contado. */
  function escuchar(p: Peticion, req: IncomingMessage, res: ServerResponse): void {
    const v = suViaje(p);
    const id = v.ficha.id;
    const dueno = p.dueno;
    if (
      (oyentes.get(id) ?? 0) >= f.oyentes.deUnViaje ||
      (oyentesDeCuenta.get(dueno) ?? 0) >= f.oyentes.deUnaCuenta ||
      abiertos.size >= f.oyentes.enLaCasa
    )
      throw new Fallo(429, "too_many_listeners");
    oyentes.set(id, (oyentes.get(id) ?? 0) + 1);
    oyentesDeCuenta.set(dueno, (oyentesDeCuenta.get(dueno) ?? 0) + 1);
    abiertos.add(res);
    res.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    });
    const pedido = Number(p.consulta.get("desde") ?? "0");
    let enviados = Number.isInteger(pedido) && pedido >= 0 ? pedido : 0;
    let ultimo = "";
    const mira = (): void => {
      let ahora: ViajeEnLaMesa;
      try {
        ahora = alDia(leerViaje(id, p.dueno, o.mesa));
      } catch {
        return;
      }
      const run = ultimoRun(ahora);
      const nuevos = run === null ? [] : contado(run, enviados);
      const estado = JSON.stringify(estadoDe(ahora, marchas.has(id)));
      if (estado === ultimo && nuevos.length === 0) return;
      ultimo = estado;
      res.write(`event: state\ndata: ${JSON.stringify({ ...JSON.parse(estado), from: enviados, events: nuevos })}\n\n`);
      enviados += nuevos.length;
    };
    mira();
    const reloj = setInterval(mira, o.cadaMs ?? 500);
    const latido = setInterval(() => res.write(": vivo\n\n"), o.latidoMs ?? 15_000);
    const soltar = (): void => {
      clearInterval(reloj);
      clearInterval(latido);
      if (!abiertos.delete(res)) return;
      // Lo que llega a cero se quita, para que los contadores no crezcan con cada viaje escuchado.
      const quedan = (oyentes.get(id) ?? 1) - 1;
      if (quedan > 0) oyentes.set(id, quedan);
      else oyentes.delete(id);
      const suyos = (oyentesDeCuenta.get(dueno) ?? 1) - 1;
      if (suyos > 0) oyentesDeCuenta.set(dueno, suyos);
      else oyentesDeCuenta.delete(dueno);
    };
    req.on("close", soltar);
    res.on("close", soltar);
  }

  async function cuerpoDe(req: IncomingMessage, tope = PESO_DE_UNA_PETICION): Promise<unknown> {
    if (req.method === "GET") return null;
    const trozos: Buffer[] = [];
    let peso = 0;
    for await (const trozo of req) {
      peso += (trozo as Buffer).length;
      if (peso > tope) throw new Fallo(413, "too_large");
      trozos.push(trozo as Buffer);
    }
    if (peso === 0) return null;
    try {
      return JSON.parse(Buffer.concat(trozos).toString("utf8"));
    } catch {
      throw new Fallo(400, "bad_json");
    }
  }

  const responder = (res: ServerResponse, estado: number, cuerpo: unknown): void => {
    if (res.headersSent) return void res.end();
    res.writeHead(estado, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(JSON.stringify(cuerpo));
  };

  const servidor = createServer((req, res) => {
    void (async (): Promise<void> => {
      try {
        const direccion = new URL(req.url ?? "/", "http://casa");
        const partes = direccion.pathname.split("/").filter((x) => x !== "");
        if (partes.length === 1 && partes[0] === "salud" && req.method === "GET")
          return responder(res, 200, { ok: true });
        if (!conLlave(req)) throw new Fallo(401, "unauthorized");
        const metodo = req.method ?? "GET";
        const sesion = req.headers[CABECERA_DE_LA_SESION];
        const dicho = req.headers[CABECERA_DEL_CLIENTE];
        const cliente = typeof dicho === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(dicho) ? dicho : null;
        // Un viaje compartido (11.5): antes de mirar ninguna sesión, que no da ni usa.
        if (partes.length === 1 && partes[0] === "compartido") return await compartido(req, res, cliente);
        if (partes.length === 1 && partes[0] === "vistazo") {
          const r = await vistazo(metodo, await cuerpoDe(req), cliente);
          return responder(res, r.estado, r.cuerpo);
        }
        // Registrarse, entrar y salir es lo único que no pide una sesión abierta.
        const sinSesion = await deLaCuenta({ metodo, partes, cuerpo: null, sesion, cliente }, () => cuerpoDe(req));
        if (sinSesion !== null) return responder(res, sinSesion.estado, sinSesion.cuerpo);
        const cuenta = sesionDe(sesion, o.mesa, hoy());
        if (cuenta === null) throw new Fallo(401, "no_session");
        const p: Peticion = {
          metodo,
          partes,
          consulta: direccion.searchParams,
          dueno: cuenta.id,
          cuerpo: null,
          cuenta,
          cliente,
        };
        if (partes[0] === "viajes" && partes[2] === "eventos" && partes.length === 3) {
          if (p.metodo !== "GET") throw new Fallo(405, "method");
          return escuchar(p, req, res);
        }
        // La captura de un vuelo (16.5) es la única petición que lleva una imagen: tiene su propio tope.
        const conCaptura =
          partes.length === 4 && partes[0] === "viajes" && partes[2] === "transporte" && partes[3] === "captura";
        p.cuerpo = await cuerpoDe(req, conCaptura ? PESO_DE_LA_CAPTURA : PESO_DE_UNA_PETICION);
        const r = (await miCuenta(p, cuenta)) ?? (await delChat(p)) ?? (await atender(p));
        responder(res, r.estado, r.cuerpo);
      } catch (e) {
        // Lo que falla por dentro no se cuenta fuera: a la web le llega una clave, y nada más.
        if (e instanceof Fallo) responder(res, e.estado, { error: e.message, ...e.mas });
        else responder(res, 500, { error: "house" });
      }
    })();
  });

  return {
    servidor,
    enMarcha: () => [...marchas.keys()],
    esperar: async () => {
      while (
        marchas.size > 0 ||
        guias.size > 0 ||
        preguntas.size > 0 ||
        consultas.size > 0 ||
        chats.size > 0 ||
        lecturas.size > 0
      )
        await Promise.all([
          ...marchas.values(),
          ...lecturas.values(),
          ...guias.values(),
          ...preguntas.values(),
          ...consultas.values(),
          ...[...chats.values()].map((c) => c.marcha),
        ]);
    },
    cerrar: async () => {
      for (const res of abiertos) res.end();
      await new Promise<void>((resuelve) => servidor.close(() => resuelve()));
    },
    acciones: {
      claves: camino.claves,
      comprobar: camino.comprobar,
      hacer: camino.hacer,
      pulsar: camino.pulsar,
      botones: camino.botones,
    },
  };
}
