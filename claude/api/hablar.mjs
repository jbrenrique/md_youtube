/* Recibe la conversación desde los lentes, se la pasa a Claude y devuelve la
   respuesta conforme se escribe, una línea JSON por trozo:
   {"t": texto}, {"fin": motivo} o {"error": mensaje}.
   La clave y el código viven solo en las variables de entorno de Vercel. */
import { createHash, timingSafeEqual } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";

const MIN_CODE = 16;       // un código corto se podría adivinar
const MAX_MESSAGES = 21;
const MAX_CHARS = 20000;   // tope de lo que se paga por pregunta

const SYSTEM = `Eres Claude y hablas con una persona que lleva unos lentes con una pantalla muy pequeña.
Contesta en español de México, salvo que te pidan otro idioma. Ve directo a la respuesta, en menos de 60 palabras; si te piden más detalle, puedes llegar a 150.
Escribe texto corrido, sin Markdown, listas, emojis ni enlaces, porque también puede leerse en voz alta.
Los mensajes llegan por dictado y pueden traer palabras mal reconocidas, sin acentos o partidas. Interpreta lo que la persona quiso decir por cómo suena, sin comentar los errores. Solo si de verdad no se entiende, pregunta en una frase corta qué quiso decir.
No puedes buscar en internet ni ver la cámara, la ubicación o el calendario. Si la respuesta depende de datos del momento, dilo en pocas palabras.`;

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

function explain(e) {
  if (e instanceof Anthropic.AuthenticationError) return "La clave de Claude no es válida. Revísala en Vercel.";
  if (e instanceof Anthropic.RateLimitError) return "Demasiadas preguntas seguidas. Espera un momento.";
  if (e instanceof Anthropic.APIConnectionError) return "No pude conectar con Claude. Intenta otra vez.";
  if (e instanceof Anthropic.APIError && e.status >= 500) return "Claude está saturado. Intenta en un momento.";
  if (e instanceof Anthropic.APIError) return "Claude rechazó la pregunta. Revisa el saldo de tu cuenta de la API.";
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

  const today = new Date().toLocaleDateString("es-MX", { dateStyle: "full", timeZone: "America/Mexico_City" });
  const stream = new Anthropic().beta.messages.stream({
    model: "claude-opus-5-6",
    max_tokens: 3000,
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: `${SYSTEM}\nHoy es ${today}.`,
    messages: messages.map(({ role, content }) => ({ role, content }))
  }, { signal: request.signal });

  const enc = new TextEncoder();
  return new Response(new ReadableStream({
    async start(out) {
      const send = o => out.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      try {
        for await (const e of stream) {
          if (e.type === "content_block_delta" && e.delta.type === "text_delta") send({ t: e.delta.text });
        }
        send({ fin: (await stream.finalMessage()).stop_reason });
      } catch (e) {
        if (request.signal?.aborted) return;
        console.error(e?.status, e?.name, e?.message);
        try { send({ error: explain(e) }); } catch { return; }
      }
      out.close();
    },
    cancel() { stream.abort(); }
  }), { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
