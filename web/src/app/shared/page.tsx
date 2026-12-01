"use client";

// La página del viaje compartido (11.5): abre el enlace con el secreto que va detrás de «#» y enseña el viaje, solo
// para mirar. Si el enlace no vale (no existe, se quitó o caducó, sin decir cuál), lo dice claro.

import { Cargando } from "../../piezas/Cargando.tsx";
import { ViajeCompartido } from "../../piezas/ViajeCompartido.tsx";
import { useViajeCompartido } from "../../lib/usarCompartir.ts";
import { TEXTOS } from "../../lib/textos.ts";
import { useIdioma } from "../../lib/usar.ts";

export default function PaginaDelCompartido() {
  const idioma = useIdioma();
  const t = TEXTOS[idioma];
  const x = t.compartir;
  const visto = useViajeCompartido();
  if (visto.como === "llegando") return <Cargando texto={x.llegando} />;
  if (visto.como === "visto" && visto.compartido.listo)
    return (
      <ViajeCompartido
        key={`${visto.compartido.caduca}|${visto.compartido.viaje.destino.nombre}`}
        t={t}
        idioma={idioma}
        c={visto.compartido}
      />
    );
  const [titulo, texto] =
    visto.como === "visto"
      ? [x.rotulo, x.sinMapa]
      : visto.como === "no_vale"
        ? [x.noVale, x.noValeTexto]
        : visto.como === "espera"
          ? [x.rotulo, x.espera]
          : [x.rotulo, x.sinCasa];
  return (
    <main className="pagina pagina--estrecha compartido-fuera">
      <header className="pagina__cab">
        <span className="rotulo">El Dorado</span>
        <h1 className="lugar">{titulo}</h1>
        <p className="suave">{texto}</p>
      </header>
      <a className="boton" href="/">
        {x.tuyo}
      </a>
    </main>
  );
}
