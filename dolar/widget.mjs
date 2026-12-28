/* Escribe widget.html, la tarjeta de los lentes. Ahí no corre JavaScript, así que
   el tipo de cambio va ya escrito. Lo ejecuta .github/workflows/dolar.yml. */
import { writeFile } from "node:fs/promises";

const DAY = 864e5;
const from = new Date(Date.now() - 12 * DAY).toISOString().slice(0, 10);
const r = await fetch(`https://api.frankfurter.dev/v2/rates?from=${from}&base=usd&quotes=mxn`, { signal: AbortSignal.timeout(30e3) });
if (!r.ok) throw new Error(`Frankfurter respondió ${r.status}`);
const rates = (await r.json())
  .filter(e => e.quote === "MXN" && Number.isFinite(e.rate) && e.rate > 0)
  .map(e => [Date.parse(e.date), e.rate])
  .filter(e => Number.isFinite(e[0]))
  .sort((a, b) => a[0] - b[0]);
// Si algo falla aquí, se queda publicada la tarjeta anterior, que lleva su fecha.
if (!rates.length) throw new Error("Frankfurter no mandó datos");

const [last, rate] = rates.at(-1);
const before = rates.find(e => e[0] >= last - 7 * DAY)[1];
const diff = Math.round((rate - before) * 100) / 100;
const change = diff === 0 ? "Igual que hace una semana"
  : `${diff > 0 ? "▲ Subió" : "▼ Bajó"} ${Math.abs(diff).toFixed(2)} en una semana`;
const date = new Date(last).toLocaleDateString("es-MX", { day: "numeric", month: "short", timeZone: "UTC" });

await writeFile(new URL("widget.html", import.meta.url), `<div>
  <p style="font-size:20px;color:#b9b6ad">1 dólar</p>
  <p style="font-size:44px;font-weight:700;color:#f4f1e8">${rate.toFixed(2)} pesos</p>
  <p style="font-size:20px;color:#ffd24a">${change}</p>
  <p style="font-size:18px;color:#b9b6ad">Referencia del ${date}</p>
</div>
`);
console.log(`${rate.toFixed(2)} · ${change} · ${date}`);
