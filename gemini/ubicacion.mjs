/* Ubicación de los lentes, que la toman del celular. Se redondea a cerca de 1 km
   antes de salir de aquí; el punto exacto solo se usa para calcular una ruta.
   El nombre del lugar lo da BigDataCloud: gratis y sin
   clave, pero solo si se pide desde el dispositivo, no desde un servidor. */
const FRESH = 10 * 60000;
let last = null, asking = null;

const WHY = {
  1: "No hay permiso para usar tu ubicación. Actívalo y vuelve a intentar.",
  2: "Los lentes no pudieron obtener tu ubicación. Revisa que tu celular la tenga encendida.",
  3: "La ubicación tardó demasiado. Intenta otra vez."
};

async function find() {
  if (!navigator.geolocation) throw new Error("Estos lentes no dan la ubicación a las apps.");
  const { coords } = await new Promise((done, fail) =>
    navigator.geolocation.getCurrentPosition(done, e => fail(new Error(WHY[e.code] ?? WHY[2])), { timeout: 15000 }));
  const point = { lat: coords.latitude, lon: coords.longitude }, lat = coords.latitude.toFixed(2), lon = coords.longitude.toFixed(2);
  if (last?.name && last.lat === lat && last.lon === lon) return last = { ...last, point, at: Date.now() };
  let name = "";
  try {
    const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?${new URLSearchParams({ latitude: lat, longitude: lon, localityLanguage: "es" })}`, { signal: AbortSignal.timeout(6000) });
    const p = r.ok ? await r.json() : {};
    name = [...new Set([p.locality, p.city, p.principalSubdivision, p.countryName].filter(Boolean))].join(", ");
  } catch {}   // sin nombre, las coordenadas todavía sirven para el clima
  return last = { name, lat, lon, point, at: Date.now() };
}

// La última si es reciente; si no, la pide. Varias llamadas comparten la misma espera.
export function locate(age = FRESH) {
  if (last && Date.now() - last.at < age) return Promise.resolve(last);
  return asking ??= find().finally(() => { asking = null; });
}
