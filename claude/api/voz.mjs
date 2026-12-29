/* Convierte una frase en audio WAV con una voz en español que corre aquí mismo:
   los lentes solo traen voz en inglés. No usa servicios externos ni cobra. */
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { access, json } from "../lib/acceso.mjs";

const MAX_CHARS = 600;
const dir = fileURLToPath(new URL("../voz", import.meta.url));
let tts;   // cargarla tarda cerca de un segundo; se reutiliza entre frases

async function load() {
  const { OfflineTts } = (await import("sherpa-onnx-node")).default;
  return new OfflineTts({
    model: { vits: { model: join(dir, "es_MX-claude-high.onnx"), tokens: join(dir, "tokens.txt"), dataDir: join(dir, "espeak-ng-data") }, numThreads: 1, provider: "cpu" },
    maxNumSentences: 1
  });
}

function wav(samples, rate) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(b.length - 8, 4); b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((x, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32767), 44 + i * 2));
  return b;
}

export async function POST(request) {
  if (!access(request).allowed) return json(401, { error: "Este acceso no es válido." });
  const text = (await request.json().catch(() => null))?.texto;
  if (typeof text !== "string" || !text.trim() || text.length > MAX_CHARS) return json(400, { error: "Texto no válido." });
  try {
    tts ??= await load();
    const { samples, sampleRate } = tts.generate({ text: text.trim(), sid: 0, speed: 1 });
    return new Response(wav(samples, sampleRate), { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(e);
    return json(500, { error: "La voz no pudo cargar." });
  }
}
