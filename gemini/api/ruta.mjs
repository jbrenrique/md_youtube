/* Cuánto se tarda en llegar a un lugar, con el tráfico del momento. Usa TomTom,
   que tiene plan gratis: 2,500 búsquedas y 20,000 rutas al mes. */
import { access, json } from "../lib/acceso.mjs";

const API = "https://api.tomtom.com";
const MODES = { auto: "car", moto: "motorcycle", bicicleta: "bicycle", "a pie": "pedestrian" };
const isPoint = p => Number.isFinite(p?.lat) && Number.isFinite(p?.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;
const isText = s => typeof s === "string" && s.trim() && s.length <= 200;

async function get(path, params) {
  const r = await fetch(`${API}${path}?${new URLSearchParams({ key: process.env.TOMTOM_API_KEY.trim(), ...params })}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw Object.assign(new Error(`TomTom ${r.status}`), { status: r.status });
  return r.json();
}

// Busca el lugar por su nombre o dirección, de preferencia cerca de la persona.
async function find(text, near) {
  const { results = [] } = await get(`/search/2/search/${encodeURIComponent(text.trim())}.json`, { limit: 1, language: "es-419", ...(near && { lat: near.lat, lon: near.lon }) });
  const hit = results[0];
  if (!hit) return null;
  const door = hit.entryPoints?.find(e => e.type === "main")?.position ?? hit.position;
  return { ...door, name: [hit.poi?.name, hit.address?.freeformAddress].filter(Boolean).join(", ") };
}

export async function POST(request) {
  if (!access(request).allowed) return json(401, { error: "Este acceso no es válido." });
  if (!process.env.TOMTOM_API_KEY?.trim()) return json(503, { error: "Falta la clave de rutas en Vercel." });
  const { destino, origen, modo, aqui } = (await request.json().catch(() => null)) ?? {};
  if (!isText(destino)) return json(400, { error: "Falta el destino." });
  const here = isPoint(aqui) ? aqui : null;
  if (!here && !isText(origen)) return json(400, { error: "No sé desde dónde sale la persona." });
  try {
    const from = isText(origen) ? await find(origen, here) : here;
    if (!from) return json(200, { error: `No encontré el lugar de salida: ${origen}.` });
    const to = await find(destino, from);
    if (!to) return json(200, { error: `No encontré el destino: ${destino}.` });
    const mode = MODES[modo] ? modo : "auto";
    const { routes } = await get(`/routing/1/calculateRoute/${from.lat},${from.lon}:${to.lat},${to.lon}/json`, { travelMode: MODES[mode], traffic: true, computeTravelTimeFor: "all" });
    const s = routes[0].summary, minutes = n => Math.max(1, Math.round(n / 60));
    return json(200, {
      salida: from.name || "ubicación actual", destino: to.name, modo: mode, kilometros: Math.round(s.lengthInMeters / 100) / 10,
      minutos: minutes(s.travelTimeInSeconds), hora_de_llegada: s.arrivalTime,
      ...((mode === "auto" || mode === "moto") && { minutos_sin_trafico: minutes(s.noTrafficTravelTimeInSeconds ?? s.travelTimeInSeconds) }),
      fuente: "tomtom.com"
    });
  } catch (e) {
    console.error("ruta", e.message);
    return json(200, { error: e.status === 403 ? "TomTom no aceptó la clave de rutas; hay que revisarla en Vercel." : e.status === 429 ? "Se llegó al límite gratis de rutas." : e.status === 400 ? "No hay ruta entre esos dos lugares." : "El servicio de rutas no respondió." });
  }
}
