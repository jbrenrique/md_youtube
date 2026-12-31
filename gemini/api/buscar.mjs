/* Busca en internet con Tavily, porque el plan gratis de Gemini no trae la búsqueda
   de Google. Con TAVILY_API_KEY, gratis y sin tarjeta, son 1,000 búsquedas al mes.
   Sin ella contesta {sinClave} y buscan los lentes, con un límite bajo por conexión. */
import { access, json } from "../lib/acceso.mjs";
import { cut, find, recent, site } from "../busqueda.mjs";

const HEADLINES = "https://mdyoutube.vercel.app/api/noticias";   // los titulares de la app de Noticias

async function headlines() {
  const r = await fetch(HEADLINES, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Noticias ${r.status}`);
  return (await r.json()).map(n => ({ titulo: cut(n.title, 200), sitio: site(n.link), fecha: new Date(n.time).toISOString(), texto: cut(n.text, 240) }));
}

export async function POST(request) {
  if (!access(request).allowed) return json(401, { error: "Este acceso no es válido." });
  const { consulta, periodo, falla } = (await request.json().catch(() => null)) ?? {};
  if (typeof consulta !== "string" || !consulta.trim() || consulta.length > 400) return json(400, { error: "Falta qué buscar." });
  const key = process.env.TAVILY_API_KEY?.trim();
  if (!key && !falla) return json(200, { sinClave: true });
  // "falla" es el motivo por el que los lentes no pudieron buscar.
  const got = key ? await find({ consulta, periodo }, key) : { falla: true, error: cut(falla, 200) };
  if (!got.falla) return json(200, got);
  // Para algo reciente todavía sirven los titulares generales de México.
  const resultados = recent(periodo) ? await headlines().catch(e => { console.error("buscar", e.message); return []; }) : [];
  return json(200, resultados.length ? { aviso: `${got.error} Estos son solo los titulares generales de México; si no traen lo que preguntó, dilo.`, resultados } : { error: got.error });
}
