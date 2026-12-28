/* Escribe tarjeta.html, la tarjeta de los lentes. Ahí no corre JavaScript, así que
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
const [first, before] = rates.find(e => e[0] >= last - 7 * DAY);
const diff = Math.round((rate - before) * 100) / 100;
const change = diff === 0 ? "Sin cambio" : `${diff > 0 ? "▲" : "▼"} ${Math.abs(diff).toFixed(2)}`;
const day = t => new Date(t).toLocaleDateString("es-MX", { day: "numeric", month: "short", timeZone: "UTC" });
const sameMonth = new Date(first).getUTCMonth() === new Date(last).getUTCMonth();
const window = `Del ${sameMonth ? new Date(first).getUTCDate() : day(first)} al ${day(last)}`;

/* Formato "Trend" de Meta (render-contract.md en github.com/meta/meta-wearables-webapp).
   Los lentes ignoran sin avisar las etiquetas, tamaños y colores fuera de su lista. */
const card = `<div class="row" style="margin-bottom:8px"><div><svg class="icon" data-icon="chart_line_filled_24" width="24" height="24" viewBox="0 0 24 24"><polyline points="3,18 8,13 12,15 20,6" fill="none" stroke="#FFFFFF" stroke-width="2" /><line x1="3" y1="20" x2="21" y2="20" stroke="#FFFFFF" stroke-width="2" /></svg></div><span class="tp">Dólar a peso</span></div>
<div class="col">
  <div class="row" style="width:100%"><span class="tl" style="flex:1">$${rate.toFixed(2)}</span><span style="font-size:22px;flex:1;text-align:right">${change}</span></div>
  <span class="ts" style="font-size:22px">${window}</span>
</div>
`;
// Solo ASCII, para no depender de cómo lean los lentes los acentos y las flechas.
await writeFile(new URL("tarjeta.html", import.meta.url), card.replace(/[^\x00-\x7f]/gu, c => `&#${c.codePointAt(0)};`));
console.log(`${rate.toFixed(2)} · ${change} · ${day(last)}`);
