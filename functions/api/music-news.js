const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
function decode(s) { return String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").trim(); }
export async function onRequest({ request }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
  const lang = new URL(request.url).searchParams.get("lang") === "en" ? "en" : "ar";
  const query = lang === "en" ? "music industry music news" : "أخبار الموسيقى والفنانين وصناعة الموسيقى";
  const rss = "https://news.google.com/rss/search?" + new URLSearchParams({ q: query, hl: lang === "en" ? "en-US" : "ar", gl: "EG", ceid: lang === "en" ? "US:en" : "EG:ar" });
  try {
    const response = await fetch(rss, { headers: { Accept: "application/rss+xml, application/xml, text/xml" } });
    if (!response.ok) return json({ items: [] });
    const xml = await response.text();
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 8).map(m => {
      const block = m[1];
      const get = tag => { const hit = block.match(new RegExp("<" + tag + ">([\\\\s\\\\S]*?)<\\/" + tag + ">")); return hit ? decode(hit[1]) : ""; };
      const link = get("link");
      return { title: get("title").slice(0, 220), link: /^https:\/\//.test(link) ? link : "", date: get("pubDate").slice(0, 80), source: get("source").slice(0, 100) };
    }).filter(x => x.title && x.link);
    return json({ items, updatedAt: new Date().toISOString() });
  } catch { return json({ items: [] }); }
}