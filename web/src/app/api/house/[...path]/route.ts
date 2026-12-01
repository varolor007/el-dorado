// La puerta de la casa, vista desde el navegador: todo lo que la web le pide a la casa pasa por aquí. La llave de
// la web y la sesión del viajero no bajan nunca al navegador. Lo que se admite y cómo, en `lib/casa.ts`.

import { aLaCasa, type DeLaWeb } from "../../../../lib/casa.ts";

export const dynamic = "force-dynamic";
// En Vercel, lo que pasa en vivo es una conexión larga: se le da el tiempo que admiten todos sus planes. Cuando se
// corta, el navegador vuelve a conectar solo y la casa le cuenta otra vez dónde va.
export const maxDuration = 300;

async function pasa(peticion: Request, contexto: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const { path } = await contexto.params;
  const direccion = new URL(peticion.url);
  const p: DeLaWeb = {
    metodo: peticion.method,
    partes: path,
    consulta: direccion.search,
    cabeceras: {
      origen: peticion.headers.get("origin"),
      sitio: peticion.headers.get("host"),
      tipo: peticion.headers.get("content-type"),
      cookie: peticion.headers.get("cookie"),
      direccion: peticion.headers.get("x-forwarded-for") ?? peticion.headers.get("x-real-ip"),
    },
    cuerpo: peticion.method === "GET" ? null : await peticion.text(),
  };
  const r = await aLaCasa(p, process.env);
  // Nada de lo que contesta la casa se guarda en una caché compartida ni lo indexa un buscador: tampoco un viaje
  // compartido (11.5).
  const cabeceras = new Headers({
    "content-type": r.tipo,
    "cache-control": "no-store, private",
    "x-robots-tag": "noindex, nofollow",
    "referrer-policy": "no-referrer",
  });
  if (r.cookie !== null) cabeceras.append("set-cookie", r.cookie);
  if (typeof r.cuerpo !== "string" && r.cuerpo !== null) cabeceras.set("x-accel-buffering", "no");
  return new Response(r.cuerpo, { status: r.estado, headers: cabeceras });
}

export { pasa as GET, pasa as POST, pasa as PUT, pasa as DELETE };
