const HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: HEADERS });
}
function clean(value, max = 140) {
  return typeof value === "string" ? value.replace(/[\\u0000-\\u001f\\u007f]/g, " ").replace(/\\s+/g, " ").trim().slice(0, max) : "";
}

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "Method not allowed." }, 405);
  const configured = env.MYMUSIC_RADIO_LICENSE_CONFIRMED === "true" && typeof env.MYMUSIC_RADIO_URL === "string";
  let stream;
  try {
    stream = new URL(env.MYMUSIC_RADIO_URL || "");
    if (stream.protocol !== "https:" || stream.username || stream.password) throw new Error("invalid");
  } catch {
    return json({ enabled: false, message: "الراديو غير متصل بعد. يلزم مصدر بث HTTPS مرخص وإقرار تفعيل الترخيص." });
  }
  if (!configured) return json({ enabled: false, message: "الراديو ينتظر اعتماد مصدر البث وحقوق الإذاعة." });

  let nowPlaying = null;
  if (env.MYMUSIC_RADIO_METADATA_URL) {
    try {
      const metadataUrl = new URL(env.MYMUSIC_RADIO_METADATA_URL);
      if (metadataUrl.protocol === "https:") {
        const response = await fetch(metadataUrl.toString(), { headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(2500) });
        if (response.ok) {
          const data = await response.json();
          nowPlaying = {
            artist: clean(data.artist),
            title: clean(data.title),
            album: clean(data.album),
            lyrics: env.MYMUSIC_RADIO_LYRICS_LICENSE_CONFIRMED === "true" ? clean(data.lyrics, 1800) : "",
            translation: env.MYMUSIC_RADIO_LYRICS_LICENSE_CONFIRMED === "true" ? clean(data.translation, 1800) : ""
          };
          if (!nowPlaying.artist && !nowPlaying.title) nowPlaying = null;
        }
      }
    } catch { nowPlaying = null; }
  }
  return json({ enabled: true, streamPath: "/api/mymusic/radio", nowPlaying });
}