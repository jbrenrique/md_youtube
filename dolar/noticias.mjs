/* Escribe noticias.json, que lee noticias.html, y noticias-tarjeta.html, la tarjeta de los
   lentes. Ahí no corre JavaScript, así que los titulares van ya escritos.
   Lo ejecuta .github/workflows/noticias.yml. */
import { writeFile } from "node:fs/promises";

// La tarjeta muestra la primera nota de los dos primeros medios que respondan.
// "only" deja las secciones de noticias, sin deportes, espectáculos ni columnas.
const FEEDS = [
  { name: "El País", url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/mexico/portada" },
  { name: "El Universal", url: "https://www.eluniversal.com.mx/arc/outboundfeeds/rss/?outputType=xml", only: /\/(nacion|metropoli|estados|mundo|cartera)\// },
  { name: "BBC Mundo", url: "https://feeds.bbci.co.uk/mundo/rss.xml" },
  { name: "La Jornada", url: "https://www.jornada.com.mx/rss/edicion.xml", only: /\/(politica|economia|estados|mundo)\// }   // edición impresa, una vez al día
];
const MAX = 12, DAY = 864e5;

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", uuml: "ü", iquest: "¿", iexcl: "¡", laquo: "«", raquo: "»", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", hellip: "…", ndash: "–", mdash: "—" };
const point = n => n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
const decode = s => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) =>
  hex ? point(parseInt(hex, 16)) : dec ? point(+dec) : NAMED[name] ?? NAMED[name.toLowerCase()] ?? all);
// El texto viene en CDATA o con las etiquetas escapadas; a veces, escapado dos veces.
const clean = s => decode(decode(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")).replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
const field = (item, tag) => clean(item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"))?.[1] ?? "");
const cut = (s, max) => s.length <= max ? s : s.slice(0, max).replace(/\s+\S*$/, "").replace(/[\s,;:.]+$/, "") + "…";

export function parse(xml, { name: source, only = /./ }, now = Date.now()) {
  return (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []).map(item => ({
    title: field(item, "title"),
    text: cut(field(item, "description"), 240),
    link: field(item, "link"),
    time: Date.parse(field(item, "pubDate")),
    source
  })).filter(n => n.title && /^https?:\/\//.test(n.link) && only.test(n.link) && !/\/opinion\//.test(n.link)
    && n.time > now - 2 * DAY && n.time < now + DAY / 24);
}

// Un titular de cada medio por vuelta, en el orden que les dio cada uno.
export function mix(lists) {
  const out = [], seen = new Set();
  for (let i = 0; lists.some(l => i < l.length); i++)
    for (const l of lists) {
      const n = l[i];
      if (n && !seen.has(n.title.toLowerCase())) { seen.add(n.title.toLowerCase()); out.push(n); }
    }
  return out.slice(0, MAX);
}

/* Formato "Short list" de Meta (render-contract.md en github.com/meta/meta-wearables-webapp).
   Lleva la hora de cada nota y no "hace 2 horas", porque los lentes guardan la tarjeta. */
export function card(news) {
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const when = t => new Date(t).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: false, timeZone: "America/Mexico_City" });
  const rows = news.slice(0, 2).map(n => `  <div><span style="font-size:22px">${esc(cut(n.title, 70))}</span><span class="ts" style="font-size:22px">${n.source} · ${when(n.time)}</span></div>`);
  const html = `<div class="row" style="margin-bottom:8px"><div><svg class="icon" data-icon="newspaper_stacked_filled_24" width="24" height="24" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" fill="#FFFFFF" /><line x1="6" y1="8" x2="18" y2="8" stroke="#000000" stroke-width="2" /><line x1="6" y1="12" x2="18" y2="12" stroke="#000000" stroke-width="2" /><line x1="6" y1="16" x2="13" y2="16" stroke="#000000" stroke-width="2" /></svg></div><span class="tp">Noticias</span></div>
<div class="col">
${rows.join("\n")}
</div>
`;
  return html.replace(/[^\x00-\x7f]/gu, c => `&#${c.codePointAt(0)};`);
}

async function main() {
  const lists = await Promise.all(FEEDS.map(async f => {
    try {
      const r = await fetch(f.url, { signal: AbortSignal.timeout(30e3) });
      if (!r.ok) throw new Error(`respondió ${r.status}`);
      const list = parse(await r.text(), f);
      console.log(`${f.name}: ${list.length} notas`);
      return list;
    } catch (e) { console.log(`::warning::${f.name}: ${e.message}`); return []; }
  }));
  const news = mix(lists);
  // Si ninguno responde, se quedan publicados los titulares anteriores, que llevan su fecha.
  if (!news.length) throw new Error("Ningún medio mandó notas");
  await writeFile(new URL("noticias.json", import.meta.url), JSON.stringify(news, null, 1) + "\n");
  await writeFile(new URL("noticias-tarjeta.html", import.meta.url), card(news));
}
if (import.meta.main ?? process.argv[1]?.endsWith("noticias.mjs")) await main();
