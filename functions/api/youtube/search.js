const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

export async function onRequest({ request, env }) {
  if (request.method !== "GET") {
    return json({ error: "Method not allowed" }, 405);
  }
  const apiKey = env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return json({
      error: "بحث YouTube غير مفعّل بعد. أضف YOUTUBE_API_KEY كـ Secret في Cloudflare Pages؛ لا تضع المفتاح في المتصفح أو المستودع.",
      code: "YOUTUBE_NOT_CONFIGURED"
    }, 503);
  }

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim();
  const type = url.searchParams.get("type") || "video";
  const allowedTypes = new Set(["video", "channel", "playlist"]);
  const maxResults = Math.min(12, Math.max(1, Number.parseInt(url.searchParams.get("maxResults") || "12", 10) || 12));
  if (q.length < 2 || q.length > 100) {
    return json({ error: "اكتب عبارة بحث بين حرفين و100 حرف." }, 400);
  }
  if (!allowedTypes.has(type)) {
    return json({ error: "نوع البحث غير مدعوم." }, 400);
  }

  const params = new URLSearchParams({
    part: "snippet",
    q,
    type,
    maxResults: String(maxResults),
    safeSearch: "strict",
    regionCode: "EG",
    relevanceLanguage: "ar",
    key: apiKey
  });
  if (type === "video") {
    params.set("videoEmbeddable", "true");
    params.set("videoSyndicated", "true");
  }

  try {
    const upstream = await fetch("https://youtube.googleapis.com/youtube/v3/search?" + params.toString(), {
      headers: { Accept: "application/json" }
    });
    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const reason = payload?.error?.errors?.[0]?.reason || "";
      const message = upstream.status === 403
        ? "رفض YouTube API الطلب. تحقق من تفعيل YouTube Data API v3 والحصة ومفتاح YOUTUBE_API_KEY."
        : upstream.status === 400
          ? "رفض YouTube صيغة البحث. راجع إعدادات مشروع Google Cloud."
          : "تعذر جلب نتائج YouTube حاليًا.";
      return json({ error: message, code: reason || "YOUTUBE_UPSTREAM_ERROR" }, upstream.status === 403 ? 503 : 502);
    }

    const items = (payload.items || []).map(entry => {
      const id = entry.id || {};
      const snippet = entry.snippet || {};
      const videoId = id.videoId || "";
      const channelId = id.channelId || "";
      const playlistId = id.playlistId || "";
      const itemType = videoId ? "video" : channelId ? "channel" : "playlist";
      const resourceId = videoId || channelId || playlistId;
      return {
        type: itemType,
        videoId: videoId || null,
        title: snippet.title || "بدون عنوان",
        description: snippet.description || "",
        channelTitle: snippet.channelTitle || "",
        publishedAt: snippet.publishedAt || null,
        thumbnail: snippet.thumbnails?.high?.url || snippet.thumbnails?.medium?.url || snippet.thumbnails?.default?.url || "",
        url: itemType === "video"
          ? "https://www.youtube.com/watch?v=" + encodeURIComponent(resourceId)
          : itemType === "channel"
            ? "https://www.youtube.com/channel/" + encodeURIComponent(resourceId)
            : "https://www.youtube.com/playlist?list=" + encodeURIComponent(resourceId)
      };
    }).filter(item => item.type === type);

    return json({ items, nextPageToken: payload.nextPageToken || null });
  } catch {
    return json({ error: "تعذر الاتصال بخدمة YouTube من الخادم." }, 502);
  }
}
