/* Lo que comparten las funciones de api/: solo atienden a quien trae el código. */
import { createHash, timingSafeEqual } from "node:crypto";

const MIN_CODE = 16;   // un código corto se podría adivinar
const hash = s => createHash("sha256").update(s).digest();

export const json = (status, body) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export function access(request) {
  const code = process.env.CODIGO_ACCESO?.trim() ?? "";
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const ready = code.length >= MIN_CODE;
  return { ready, allowed: ready && timingSafeEqual(hash(code), hash(given)) };
}
