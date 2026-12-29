import { latest, card, reply } from "../dolar/noticias.mjs";

export async function GET() {
  const news = await latest();
  return reply(news.length, card(news), "text/html");
}
