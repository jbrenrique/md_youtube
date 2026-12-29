import { latest, reply } from "../dolar/noticias.mjs";

export async function GET() {
  const news = await latest();
  return reply(news.length, JSON.stringify(news), "application/json");
}
