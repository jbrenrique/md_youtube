/* Recibe la conversación desde los lentes, se la pasa a Claude y devuelve la
   respuesta conforme se escribe, una línea JSON por trozo:
   {"t": texto}, {"paso": "busca"}, {"fuentes": [sitios]}, {"fin": motivo} o
   {"error": mensaje}.
   La clave y el código viven solo en las variables de entorno de Vercel. */
import { createHash, timingSafeEqual } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";

const MIN_CODE = 16;       // un código corto se podría adivinar
const MAX_MESSAGES = 21;
const MAX_CHARS = 20000;   // tope de lo que se paga por pregunta
const MAX_SEARCHES = 2;    // cada búsqueda se cobra aparte
const MAX_RESUMES = 3;

const SYSTEM = `Eres Claude y hablas con una persona que lleva unos lentes con una pantalla muy pequeña.
Contesta en español de México, salvo que te pidan otro idioma. Ve directo a la respuesta, en menos de 60 palabras; si te piden más detalle, puedes llegar a 150.
Escribe texto corrido, sin Markdown, listas, emojis ni enlaces, porque también puede leerse en voz alta.
Los mensajes llegan por dictado y pueden traer palabras mal reconocidas, sin acentos o partidas. Interpreta lo que la persona quiso decir por cómo suena, sin comentar los errores. Solo si de verdad no se entiende, pregunta en una frase corta qué quiso decir.
Puedes buscar en internet. Hazlo solo cuando la respuesta dependa de datos del momento, como clima, noticias, precios, horarios o resultados. No anuncies que vas a buscar.
No puedes ver la cámara ni el calendario.`;

const json = (status, body) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const hash = s => createHash("sha256").update(s).digest();

function access(request) {
  const code = process.env.CODIGO_ACCESO?.trim() ?? "";
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const ready = code.length >= MIN_CODE;
  return { ready, allowed: ready && timingSafeEqual(hash(code), hash(given)) };
}

function valid(messages) {
  return Array.isArray(messages) && messages.length > 0 && messages.length <= MAX_MESSAGES && messages.length % 2 === 1
    && messages.every((m, i) => m?.role === (i % 2 ? "assistant" : "user") && typeof m.content === "string" && m.content.trim())
    && messages.reduce((n, m) => n + m.content.length, 0) <= MAX_CHARS;
}

// Vercel calcula la ciudad con la conexión del celular: es aproximada.
function place(request) {
  const get = k => { try { return decodeURIComponent(request.headers.get(`x-vercel-ip-${k}`) ?? "").slice(0, 80); } catch { return ""; } };
  const city = get("city"), region = get("country-region"), country = get("country");
  let zone = get("timezone") || "America/Mexico_City";
  try { new Intl.DateTimeFormat("es-MX", { timeZone: zone }); } catch { zone = "America/Mexico_City"; }
  return { zone, name: [city, region, country].filter(Boolean).join(", "),
    location: { type: "approximate", timezone: zone, ...(city && { city }), ...(region && { region }), ...(country && { country }) } };
}

function explain(e) {
  if (e instanceof Anthropic.AuthenticationError) return "La clave de Claude no es válida. Revísala en Vercel.";
  if (e instanceof Anthropic.RateLimitError) return "Demasiadas preguntas seguidas. Espera un momento.";
  if (e instanceof Anthropic.APIConnectionError) return "No pude conectar con Claude. Intenta otra vez.";
  if (e instanceof Anthropic.APIError && e.status >= 500) return "Claude está saturado. Intenta en un momento.";
  if (e instanceof Anthropic.APIError) return "Claude rechazó la pregunta. Revisa en su consola el saldo y que la búsqueda web esté permitida.";
  return "Algo falló. Intenta otra vez.";
}

// Para la página de configuración: dice qué falta, sin gastar.
export async function GET(request) {
  const { ready, allowed } = access(request);
  return json(200, { clave: Boolean(process.env.ANTHROPIC_API_KEY), codigo: ready, acceso: allowed });
}

export async function POST(request) {
  const { ready, allowed } = access(request);
  if (!ready || !process.env.ANTHROPIC_API_KEY) return json(503, { error: "Falta terminar la configuración en Vercel." });
  if (!allowed) return json(401, { error: "Este acceso no es válido. Vuelve a agregar la app desde tu celular." });

  const messages = (await request.json().catch(() => null))?.messages;
  if (!valid(messages)) return json(400, { error: "No pude leer la conversación. Empieza una nueva." });

  const { zone, name, location } = place(request);
  const now = new Date().toLocaleString("es-MX", { dateStyle: "full", timeStyle: "short", timeZone: zone });
  const system = `${SYSTEM}\nAhora es ${now}. ` + (name
    ? `Por su conexión, la persona parece estar en ${name}. Puede no ser exacto: si lo usas, menciona el lugar, y si te dice otro, usa ese.`
    : "No sabes dónde está la persona: si hace falta, pregúntale la ciudad.");
  const client = new Anthropic();
  const turns = messages.map(({ role, content }) => ({ role, content }));
  let container;
  const ask = () => client.beta.messages.stream({
    model: "claude-opus-5-6",
    max_tokens: 6000,
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system,
    tools: [{ type: "web_search_20260318", name: "web_search", max_uses: MAX_SEARCHES, user_location: location }],
    messages: turns,
    ...(container && { container })
  }, { signal: request.signal });

  let stream;
  const enc = new TextEncoder();
  return new Response(new ReadableStream({
    async start(out) {
      const send = o => out.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      try {
        const sites = new Set();
        for (let i = 0; ; i++) {
          stream = ask();
          for await (const e of stream) {
            if (e.type === "content_block_start" && e.content_block.type === "server_tool_use") { sites.clear(); send({ paso: "busca" }); }
            if (e.type !== "content_block_delta") continue;
            if (e.delta.type === "text_delta") send({ t: e.delta.text });
            if (e.delta.type === "citations_delta" && URL.canParse(e.delta.citation.url)) sites.add(new URL(e.delta.citation.url).hostname.replace(/^www\./, ""));
          }
          const m = await stream.finalMessage();
          if (m.stop_reason === "pause_turn" && i < MAX_RESUMES) {
            // La búsqueda va larga: se devuelve tal cual para que Claude la continúe.
            turns.push({ role: "assistant", content: m.content });
            container = m.container?.id ?? container;
            continue;
          }
          if (sites.size) send({ fuentes: [...sites].slice(0, 3) });
          send({ fin: m.stop_reason });
          break;
        }
      } catch (e) {
        if (request.signal?.aborted) return;
        console.error(e?.status, e?.name, e?.message);
        try { send({ error: explain(e) }); } catch { return; }
      }
      out.close();
    },
    cancel() { stream?.abort(); }
  }), { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
