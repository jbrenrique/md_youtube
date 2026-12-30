/* Busca en internet con Tavily, porque el plan gratis de Gemini no trae la búsqueda
   de Google. Sin clave funciona con un límite bajo que Tavily no publica; con
   TAVILY_API_KEY, gratis y sin tarjeta, son 1,000 búsquedas al mes. */
import { access, json } from "../lib/acceso.mjs";

const API = "https://api.tavily.com/search";
const HEADLINES = "https://mdyoutube.vercel.app/api/noticias";   // los titulares de la app de Noticias
const RANGE = { dia: "day", semana: "week", mes: "month" };
const site = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const cut = (s, max) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

async function search(query, range) {
  const key = process.env.TAVILY_API_KEY?.trim();
  const r = await fetch(API, {
    method: "POST", signal: AbortSignal.timeout(12000),
    headers: { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${key}` } : { "X-Tavily-Access-Mode": "keyless" }) },
    body: JSON.stringify({ query, country: "mexico", max_results: 6, include_published_date: true, ...(range && { time_range: range }) })
  });
  if (!r.ok) throw Object.assign(new Error(`Tavily ${r.status}`), { status: r.status });
  const { results = [] } = await r.json();
  return results.map(x => ({ titulo: cut(x.title, 200), sitio: site(x.url), fecha: x.published_date ?? "sin fecha", texto: cut(x.content, 1000) }));
}

async function headlines() {
  const r = await fetch(HEADLINES, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Noticias ${r.status}`);
  return (await r.json()).map(n => ({ titulo: cut(n.title, 200), sitio: site(n.link), fecha: new Date(n.time).toISOString(), texto: cut(n.text, 240) }));
}

export async function POST(request) {
  if (!access(request).allowed) return json(401, { error: "Este acceso no es válido." });
  const { consulta, periodo } = (await request.json().catch(() => null)) ?? {};
  if (typeof consulta !== "string" || !consulta.trim() || consulta.length > 400) return json(400, { error: "Falta qué buscar." });
  const range = Object.hasOwn(RANGE, periodo ?? "") ? RANGE[periodo] : undefined;
  try {
    const resultados = await search(consulta.trim(), range);
    return json(200, resultados.length ? { resultados } : { error: "La búsqueda no encontró nada. Dilo así: no significa que no haya pasado." });
  } catch (e) {
    console.error("buscar", e.message);
    const why = e.status === 401 ? "Tavily no aceptó la clave de búsqueda; hay que revisarla en Vercel."
      : [429, 432, 433].includes(e.status) ? "Se llegó al límite gratis de búsquedas." : "El buscador no respondió.";
    // Para algo reciente todavía sirven los titulares generales de México.
    const resultados = range ? await headlines().catch(x => { console.error("buscar", x.message); return []; }) : [];
    return json(200, resultados.length ? { aviso: `${why} Estos son solo los titulares generales de México; si no traen lo que preguntó, dilo.`, resultados } : { error: why });
  }
}
