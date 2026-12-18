const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
export async function onRequest({ request }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
  const q = (new URL(request.url).searchParams.get("q") || "").trim().slice(0, 120);
  if (q.length < 2) return json({ error: "اكتب كلمتين على الأقل للبحث." }, 400);
  try {
    const upstream = await fetch("https://api.deezer.com/search?" + new URLSearchParams({ q, limit: "15" }), { headers: { Accept: "application/json" } });
    if (!upstream.ok) return json({ error: "مصدر فهرس الموسيقى غير متاح الآن. جرّب مرة أخرى." }, 502);
    const data = await upstream.json();
    const items = (Array.isArray(data.data) ? data.data : []).slice(0, 15).map(t => ({
      id: String(t.id || ""),
      title: String(t.title || "").slice(0, 180),
      artist: String(t.artist?.name || "").slice(0, 120),
      album: String(t.album?.title || "").slice(0, 160),
      cover: t.album?.cover_medium || t.album?.cover || "",
      preview: /^https:\/\/cdns?-preview-[\w.-]+\.dzcdn\.net\//.test(t.preview || "") ? t.preview : "",
      officialUrl: /^https:\/\/www\.deezer\.com\//.test(t.link || "") ? t.link : "",
      duration: Number(t.duration || 0)
    })).filter(t => t.title && t.artist);
    return json({ items, source: "Deezer", count: items.length, query: q });
  } catch {
    return json({ error: "تعذر الاتصال بفهرس الأغاني. تحقق من الإنترنت ثم أعد المحاولة." }, 502);
  }
}