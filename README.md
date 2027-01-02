# md_youtube

App web de YouTube para los lentes Meta Ray-Ban Display, con controles para la Neural Band.

- La app es un solo archivo: `index.html`.
- Sin cuenta de Google, abre en modo de prueba con videos libres.
- La pestaña «Risa» mezcla lo último de AuronPlay con videos cortos de humor en español. Necesita la cuenta conectada.
- La pestaña «Vistos» guarda los últimos 50 videos vistos en esta app y el minuto donde te quedaste, solo en los lentes (`localStorage`).
- Para conectar una cuenta, abre la página en el celular con `?configurar` al final de la dirección.

No guardes claves de Google en este repositorio: es público.

## TikTok

`tiktok/index.html` es otra app, aparte de la de YouTube: muestra los TikToks que elijas, no el feed «Para ti».

- La lista va en la dirección (`tiktok/?v=id.id.id`) y se arma en el celular con `tiktok/?agregar`.
- Abajo o arriba cambia de video, a los lados atrasa o adelanta, y Enter pausa.

## Dólar a peso

`dolar/index.html` es una app aparte que muestra el tipo de cambio de dólar a peso mexicano.

- Izquierda y derecha cambian la cantidad, Enter invierte las monedas y arriba o abajo cambia el periodo de la gráfica.
- Los datos son de [Frankfurter](https://frankfurter.dev), que combina tasas de referencia de bancos centrales. No pide clave.
- El widget se declara en `dolar/manifest.webmanifest` y su tarjeta es `dolar/tarjeta.html`. No la edites a mano: `.github/workflows/dolar.yml` la vuelve a escribir cada 3 horas con `dolar/widget.mjs`.
- No cambies el `id` del widget ni la dirección de la app: los lentes los usan para reconocerla.
- En los lentes se instala desde Vercel: https://mdyoutube.vercel.app/dolar/index.html. Desde GitHub Pages el widget salía en la lista, pero no su tarjeta. Una posible causa es que YouTube y TikTok están en ese mismo sitio, así que no los instales desde Vercel.

### Noticias

La misma app trae un segundo widget, «Noticias», para no instalar otra desde el mismo sitio.

- `dolar/noticias.html` muestra un titular a la vez: las flechas cambian de noticia y el pellizco abre la nota dentro de la app, porque los lentes no cargan el sitio del medio. Ahí se ve la foto, las flechas pasan de página y «atrás» regresa. El pellizco solo activa lo que tiene el foco, por eso el foco se queda en «Leer la nota».
- El texto sale del RSS de cada medio: El Universal manda la nota entera y El País solo el inicio. BBC Mundo y La Jornada mandan nada más un resumen, así que solo se usan si faltan notas.
- `noticias.json` y `noticias-tarjeta.html` no son archivos: `vercel.json` manda esas direcciones a las funciones de `api/`, que leen los RSS con `dolar/noticias.mjs` cuando alguien las pide. Vercel guarda cada respuesta 10 minutos. No crees archivos con esos nombres, porque Vercel los usaría en lugar de las funciones.
- Por eso las noticias solo funcionan en Vercel, no en GitHub Pages.
- Los medios están en la lista `FEEDS` de `dolar/noticias.mjs`. Si uno falla, se usan los demás.

## Viborita

`viborita/index.html` es el juego clásico de la viborita, en un solo archivo y sin internet después de abrir.

- Deslizar gira, el pellizco pausa o sigue y «atrás» regresa al menú con la partida en pausa. En el menú, izquierda y derecha cambian la velocidad.
- Tolera gestos que llegan tarde: antes de chocar espera 450 ms por si llega el giro (`GRACE`) y guarda hasta dos giros seguidos.
- El récord de cada velocidad se guarda solo en los lentes (`localStorage`).
- Para instalarlo, abre `viborita/?instalar` en el celular con la app Meta AI.

## Hablar con Claude

`claude/` es una app aparte: dictas una pregunta en los lentes y lees la respuesta de Claude.

- Se publica como un proyecto propio de Vercel, importando este repositorio con **Root Directory** en `claude`. Así tiene su propio sitio y no choca con las otras apps. En GitHub Pages no funciona, porque necesita la función `claude/api/hablar.mjs`.
- Usa dos variables de entorno de Vercel: `ANTHROPIC_API_KEY` (la clave de la API de Claude, que se cobra por uso) y `CODIGO_ACCESO` (16 caracteres o más, para que nadie más gaste tu saldo). No las guardes en este repositorio: es público.
- Abre el sitio en el celular con `?configurar`: genera el código, comprueba que todo esté listo y agrega la app a los lentes.
- La app no usa el micrófono directamente. El cuadro de texto abre el dictado de los lentes, y Claude recibe la instrucción de interpretar las palabras mal reconocidas.
- Claude busca en internet solo cuando hace falta (hasta 2 búsquedas por pregunta, que se cobran aparte). Para el clima usa la ciudad aproximada que Vercel calcula con la conexión.
- «Escuchar» usa `claude/api/voz.mjs`, una voz en español que corre en la misma función de Vercel, porque los lentes solo traen voz en inglés. No cobra por uso. La voz (79 MB) no está en el repositorio: `claude/lib/descargar-voz.mjs` la baja en cada publicación.
- El historial guarda las últimas 100 preguntas con su respuesta solo en los lentes (`localStorage`). Al abrir una, se puede seguir esa conversación.

## Hablar con Gemini

`gemini/` es la misma app que la de Claude, pero contesta Gemini, la IA de Google. Va aparte: otro proyecto de Vercel, con **Root Directory** en `gemini`.

- Usa dos variables de entorno de Vercel: `GEMINI_API_KEY` (de [Google AI Studio](https://aistudio.google.com/apikey)) y `CODIGO_ACCESO` (16 caracteres o más). No las guardes en este repositorio: es público. El sitio con `?configurar` te guía.
- Funciona con el plan gratis, que tiene límite de preguntas y deja que Google las use para mejorar sus productos. Pregunta primero a `gemini-helium` y, si se agota o falla, a `gemini-3.5-flash-lite`.
- El plan gratis no incluye la búsqueda de Google. Por eso el clima sale de [Open-Meteo](https://open-meteo.com) (`gemini/clima.mjs`), que no pide clave. Lo consultan los lentes y no la función, porque Open-Meteo limita por conexión y las de Vercel son compartidas.
- Las noticias y lo demás del momento salen de [Tavily](https://docs.tavily.com) (`gemini/api/buscar.mjs`). Con `TAVILY_API_KEY`, gratis y sin tarjeta, son 1,000 búsquedas al mes. Sin ella buscan los lentes (`gemini/busqueda.mjs`), con un límite bajo por conexión que puede llegar agotado. Si el buscador falla y se preguntó por algo reciente, usa los titulares de la app de noticias.
- Para «¿cuánto tardo en llegar?» agrega `TOMTOM_API_KEY`, una clave gratis de [TomTom](https://my.tomtom.com/keys). `gemini/api/ruta.mjs` busca el lugar y calcula el tiempo con tráfico desde la ubicación exacta, que solo recibe TomTom. El plan gratis incluye 2,500 búsquedas y 20,000 rutas al mes.
- El widget «Gemini» (`gemini/tarjeta.html`) abre la app. La tarjeta es pública, así que no lleva preguntas ni el código de acceso: la app toma el código que ya guardó en los lentes. No cambies su `id`.
- «Foto» toma una foto con los lentes para preguntar sobre ella. Meta solo da la cámara a apps web con la cuenta de desarrollador verificada y el modo de desarrollador encendido (lentes v131 o posterior); sin eso, la app lo avisa y lo demás funciona igual. La foto se manda a Google y no se guarda en el historial.
- «Usar mi ubicación», en la pantalla inicial, comparte la zona donde estás (`gemini/ubicacion.mjs`). Los lentes la toman del celular y la redondean a cerca de 1 km; Gemini recibe solo el nombre del lugar, que da [BigDataCloud](https://www.bigdatacloud.com), y el clima usa el punto redondeado. Sin activarla, se usa la ciudad aproximada de la conexión.
- Con el plan de pago, agrega `BUSQUEDA_GOOGLE` con el valor `si` y vuelve a publicar: Gemini buscará en Google, también para el clima. Con la búsqueda activa, las rutas se apagan.
- La pantalla, la voz, el acceso y el historial son copias de los de `claude/`, porque cada proyecto de Vercel solo publica su carpeta. Si arreglas algo en una, revisa la otra.
