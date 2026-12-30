/* Junta los titulares de los RSS y arma con ellos la tarjeta de los lentes. Ahí no corre
   JavaScript, así que los titulares van ya escritos. Lo usan las funciones de api/, en Vercel. */
// La nota se lee dentro de la app, porque los lentes no abren el sitio del medio. Por eso van
// primero los que mandan texto en su RSS: El Universal, la nota entera; El País, solo el inicio.
// Los de "backup" mandan nada más un resumen, y se usan si faltan notas.
// La tarjeta muestra la primera nota de los dos primeros medios que respondan.
// "only" deja las secciones de noticias, sin deportes, espectáculos ni columnas.
const FEEDS = [
  { name: "El País", url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/mexico/portada" },
  { name: "El Universal", url: "https://www.eluniversal.com.mx/arc/outboundfeeds/rss/?outputType=xml", only: /\/(nacion|metropoli|estados|mundo|cartera)\// },
  { name: "BBC Mundo", url: "https://feeds.bbci.co.uk/mundo/rss.xml", backup: true },
  { name: "La Jornada", url: "https://www.jornada.com.mx/rss/edicion.xml", backup: true, only: /\/(politica|economia|estados|mundo)\// }   // edición impresa, una vez al día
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

// Los párrafos de la nota, sin fotos, videos ni los avisos que el medio mete entre ellos.
const NOISE = /^(lee tambi[eé]n|leer tambi[eé]n|(tambi[eé]n )?te puede interesar|te recomendamos|[uú]nete a nuestro canal|suscr[ií]bete|seguir leyendo|sigue leyendo)|ya est[aá] en whatsapp/i;
export function body(item) {
  const raw = item.match(/<content:encoded>([\s\S]*?)<\/content:encoded>/i)?.[1] ?? "";
  const html = raw.includes("<![CDATA[") ? raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1") : decode(raw);
  const lines = html.replace(/\s+/g, " ")
    .replace(/<(script|style|figure|iframe|blockquote|table)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|h\d|li|div)>/gi, "\n").split("\n");
  // Un párrafo que es solo un enlace lleva a otra nota, no es parte de esta.
  const links = l => !clean(l.replace(/<a\b[\s\S]*?<\/a>/gi, ""));
  return {
    body: lines.filter(l => !links(l)).map(l => clean(l.replace(/<br\b[^>]*>/gi, " ").replace(/<[^>]*>/g, "")))
      .filter(l => l && !NOISE.test(l) && !/^[a-z]{2,5}(\/[a-z]{2,5})*$/i.test(l)),   // iniciales de quien editó
    partial: lines.some(l => /^(seguir|sigue) leyendo/i.test(clean(l)))
  };
}

// Los lentes miden 600 puntos: El País manda la foto original si no se le pide un ancho.
export function photo(item) {
  const tags = item.match(/<media:(thumbnail|content)\b[^>]*>/gi) ?? [];
  const tag = tags.find(t => /^<media:thumbnail/i.test(t)) ?? tags.find(t => /type="image\//i.test(t));
  const url = decode(tag?.match(/\burl="([^"]+)"/i)?.[1] ?? "").replace(/(ichef\.bbci\.co\.uk\/ace\/ws\/)240\//, "$1640/");
  if (!url.startsWith("https://")) return "";
  return /\/resizer\/v2\//.test(url) && !/[?&]width=/.test(url) ? `${url}&width=640` : url;
}

export function parse(xml, { name: source, only = /./ }, now = Date.now()) {
  return (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []).map(item => ({
    title: field(item, "title"),
    text: cut(field(item, "description"), 240),
    link: field(item, "link"),
    time: Date.parse(field(item, "pubDate")),
    source,
    photo: photo(item),
    ...body(item)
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
  if (!rows.length) rows.push('  <span style="font-size:22px">No se pudieron cargar</span>');
  const html = `<div class="row" style="margin-bottom:8px"><div><svg class="icon" data-icon="newspaper_stacked_filled_24" width="24" height="24" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" fill="#FFFFFF" /><line x1="6" y1="8" x2="18" y2="8" stroke="#000000" stroke-width="2" /><line x1="6" y1="12" x2="18" y2="12" stroke="#000000" stroke-width="2" /><line x1="6" y1="16" x2="13" y2="16" stroke="#000000" stroke-width="2" /></svg></div><span class="tp">Noticias</span></div>
<div class="col">
${rows.join("\n")}
</div>
`;
  return html.replace(/[^\x00-\x7f]/gu, c => `&#${c.codePointAt(0)};`);
}

export async function latest() {
  const lists = await Promise.all(FEEDS.map(async f => {
    try {
      // Los lentes esperan la respuesta: un medio lento se queda fuera de esta vuelta.
      const r = await fetch(f.url, { signal: AbortSignal.timeout(6e3) });
      if (!r.ok) throw new Error(`respondió ${r.status}`);
      return parse(await r.text(), f);
    } catch (e) { console.warn(`${f.name}: ${e.message}`); return []; }
  }));
  const pick = backup => lists.filter((_, i) => !!FEEDS[i].backup === backup);
  return [...mix(pick(false).map(l => l.filter(n => n.body.length))), ...mix(pick(true))].slice(0, MAX);
}

// Vercel guarda la respuesta 10 minutos. Si después fallan todos los medios, sigue
// dando la última buena hasta por un día, en lugar del error.
export function reply(ok, body, type) {
  return new Response(body, {
    status: ok ? 200 : 503,
    headers: { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": ok ? "s-maxage=600, stale-if-error=86400" : "no-store" }
  });
}
