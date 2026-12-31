/* Una búsqueda en Tavily. La usan la función de Vercel, si hay clave, y los lentes
   si no la hay: sin clave Tavily limita por conexión, y las de servidores se comparten
   con muchos otros sitios que agotan ese límite. */
const RANGE = { dia: "day", semana: "week", mes: "month" };
export const site = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
export const cut = (s, max) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
export const recent = periodo => Object.hasOwn(RANGE, periodo ?? "");

// Las fallas y la falta de resultados se devuelven como texto para que Gemini se las explique a la persona.
export async function find({ consulta, periodo }, key, signal) {
  try {
    const wait = AbortSignal.timeout(12000);
    const r = await fetch("https://api.tavily.com/search", {
      method: "POST", signal: signal ? AbortSignal.any([signal, wait]) : wait,
      headers: { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${key}` } : { "X-Tavily-Access-Mode": "keyless" }) },
      body: JSON.stringify({ query: cut(consulta, 400), country: "mexico", max_results: 6, include_published_date: true, ...(recent(periodo) && { time_range: RANGE[periodo] }) })
    });
    if (!r.ok) throw Object.assign(new Error(`Tavily ${r.status}`), { status: r.status });
    const { results = [] } = await r.json();
    if (!results.length) return { error: "La búsqueda no encontró nada. Dilo así: no significa que no haya pasado." };
    return { resultados: results.map(x => ({ titulo: cut(x.title, 200), sitio: site(x.url), fecha: x.published_date ?? "sin fecha", texto: cut(x.content, 1000) })) };
  } catch (e) {
    if (signal?.aborted) throw e;
    console.error("buscar", e.message);
    return { falla: true, error: e.status === 401 ? "Tavily no aceptó la clave de búsqueda; hay que revisarla en Vercel."
      : [429, 432, 433].includes(e.status) ? "Se llegó al límite gratis de búsquedas." : "El buscador no respondió." };
  }
}
