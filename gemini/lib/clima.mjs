/* Clima de Open-Meteo: gratis y sin clave para uso personal. El plan gratis de
   Gemini no trae búsqueda en internet, así que esta es su forma de saberlo. */
const SKY = { 0: "despejado", 1: "casi despejado", 2: "medio nublado", 3: "nublado", 45: "niebla", 48: "niebla con escarcha",
  51: "llovizna ligera", 53: "llovizna", 55: "llovizna fuerte", 56: "llovizna helada", 57: "llovizna helada", 61: "lluvia ligera", 63: "lluvia", 65: "lluvia fuerte",
  66: "lluvia helada", 67: "lluvia helada", 71: "nieve ligera", 73: "nieve", 75: "nieve fuerte", 77: "granos de nieve",
  80: "chubascos ligeros", 81: "chubascos", 82: "chubascos fuertes", 85: "chubascos de nieve", 86: "chubascos de nieve", 95: "tormenta", 96: "tormenta con granizo", 99: "tormenta con granizo" };
const plain = s => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export const DECLARATION = {
  name: "clima",
  description: "Clima actual y pronóstico de 4 días. Sin ciudad, da el del lugar aproximado donde está la persona.",
  parametersJsonSchema: {
    type: "object",
    properties: {
      ciudad: { type: "string", description: "Solo el nombre de la ciudad, por ejemplo Monterrey. Omítelo si la persona no dijo ninguna." },
      region: { type: "string", description: "Estado o país, si se sabe, para no confundir ciudades con el mismo nombre." }
    }
  }
};

async function get(url, params, signal) {
  const r = await fetch(`${url}?${new URLSearchParams(params)}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) });
  if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
  return r.json();
}

/* here: { name, lat, lon } según la conexión. Las fallas se devuelven como
   texto para que Gemini se las explique a la persona. */
export async function weather({ ciudad, region } = {}, here, signal) {
  try {
    let { name, lat, lon } = here;
    if (ciudad) {
      const { results = [] } = await get("https://geocoding-api.open-meteo.com/v1/search", { name: ciudad, count: 10, language: "es" }, signal);
      const want = plain(region), hit = (want && results.find(x => [x.admin1, x.country, x.country_code].some(v => plain(v) === want))) || results[0];
      if (!hit) return { error: `No encontré la ciudad ${ciudad}.` };
      ({ latitude: lat, longitude: lon } = hit);
      name = [hit.name, hit.admin1, hit.country].filter(Boolean).join(", ");
    }
    if (!lat || !lon) return { error: "No sé dónde está la persona. Pregúntale la ciudad." };
    const w = await get("https://api.open-meteo.com/v1/forecast", {
      latitude: lat, longitude: lon, timezone: "auto", forecast_days: 4,
      current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max"
    }, signal);
    const c = w.current, d = w.daily;
    return {
      lugar: name, unidades: "grados Celsius, km/h y porcentaje",
      ahora: { hora: c.time, cielo: SKY[c.weather_code], temperatura: c.temperature_2m, sensacion: c.apparent_temperature, humedad: c.relative_humidity_2m, viento: c.wind_speed_10m },
      dias: d.time.map((fecha, i) => ({ fecha, cielo: SKY[d.weather_code[i]], maxima: d.temperature_2m_max[i], minima: d.temperature_2m_min[i], probabilidad_de_lluvia: d.precipitation_probability_max[i] }))
    };
  } catch (e) {
    if (signal.aborted) throw e;
    console.error("clima", e.message);
    return { error: "El servicio del clima no respondió." };
  }
}
