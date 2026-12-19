const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

function clean(value, max = 160) {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max)
    : "";
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: HEADERS });
}

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const origin = request.headers.get("Origin");
  const requestUrl = new URL(request.url);
  if (origin) {
    try {
      if (new URL(origin).origin !== requestUrl.origin) return json({ error: "Cross-origin requests are not accepted." }, 403);
    } catch { return json({ error: "Invalid request origin." }, 403); }
  }

  if (env.MYMUSIC_NEWS_ENABLED !== "true") {
    return json({ error: "بحث الأخبار غير مفعّل بعد على الخادم." }, 503);
  }
  if (!env.GEMINI_API_KEY) {
    return json({ error: "خدمة أخبار MyMusic غير مهيأة بعد." }, 503);
  }

  if (!env.MYMUSIC_NEWS_RATE_LIMITER || typeof env.MYMUSIC_NEWS_RATE_LIMITER.limit !== "function") {
    return json({ error: "حماية معدل الطلبات غير مهيأة؛ تم إيقاف البحث لحماية الخدمة." }, 503);
  }
  const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(clientIp));
  const rateKey = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  try {
    const limit = await env.MYMUSIC_NEWS_RATE_LIMITER.limit({ key: rateKey });
    if (!limit.success) return json({ error: "طلبات البحث كثيرة من هذا الاتصال. انتظر قليلًا ثم حاول." }, 429);
  } catch {
    return json({ error: "تعذر التحقق من حد الطلبات؛ تم إيقاف البحث مؤقتًا." }, 503);
  }

  let rawBody;
  try { rawBody = await request.text(); } catch { return json({ error: "تعذر قراءة الطلب." }, 400); }
  if (rawBody.length > 8000) return json({ error: "الطلب أكبر من الحد المسموح." }, 413);
  let body;
  try { body = JSON.parse(rawBody); } catch { return json({ error: "صيغة الطلب غير صحيحة." }, 400); }

  const artist = clean(body.artist, 120);
  const title = clean(body.title, 160);
  const album = clean(body.album, 120);
  // Only search a production/publishing company if that exact value was read from the
  // user's selected MP3 tags. Never infer or add unrelated labels.
  const publisher = clean(body.publisher, 120);
  if (!artist && !title) return json({ error: "لم نعثر على اسم فنان أو عنوان أغنية في بيانات الملف." }, 422);
  if (body.sourceType !== "selected-mp3-id3") {
    return json({ error: "يجب أن تأتي بيانات البحث من ملف MP3 اختاره المستخدم." }, 400);
  }

  const identity = [
    artist ? `Artist: "${artist}"` : "",
    title ? `Track: "${title}"` : "",
    album ? `Album: "${album}"` : "",
    publisher ? `Publisher/label tag from this MP3 only: "${publisher}"` : ""
  ].filter(Boolean).join("\n");

  const prompt = `Research current, verifiable music news for this exact music-library item.\n${identity}\n\nRules:\n- Search for the exact artist and/or exact track above. Prioritize the artist's latest credible news, this track's release/performance/news, official artist announcements, and reputable music journalism.\n- If a publisher/label tag is supplied, you may search news about that exact named company only when clearly tied to this artist, album, or track. Do not introduce, guess, or list any other production company, label, distributor, or publisher. If no company tag was supplied, do not discuss production companies. In all artist/track sections, avoid naming any production company or label unless it is exactly the supplied publisher tag.\n- Distinguish confirmed reporting from rumours. If no reliable current report is found, say so plainly. Never invent dates, quotes, releases, partnerships, or links.\n- Return a concise Arabic digest with publication dates and clearly named source links. Do not reproduce article text; summarize briefly. Include separate headings: latest news about the artist, news specifically about this track, and (only if supplied) the tagged company.\n- This response is for the individual user request. Do not ask for or reveal device details, file paths, personal metadata, or the original filename.`;

  const model = clean(env.MYMUSIC_NEWS_MODEL || "gemini-3.8-flash", 80);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  let upstream;
  try {
    upstream = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 1300 }
      })
    });
  } catch {
    return json({ error: "تعذر الاتصال بخدمة البحث الآن. حاول لاحقًا." }, 502);
  }

  const result = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const status = upstream.status === 429 ? 429 : 502;
    return json({
      error: upstream.status === 429
        ? "وصلت خدمة البحث إلى حد الاستخدام المتاح. حاول لاحقًا."
        : "تعذر جلب الأخبار من Gemini. راجع تفعيل Gemini API وإعدادات النموذج في الخادم."
    }, status);
  }

  const candidate = result?.candidates?.[0];
  const summary = (candidate?.content?.parts || []).map(part => part.text || "").join("").trim();
  const grounding = candidate?.groundingMetadata || {};
  const chunks = Array.isArray(grounding.groundingChunks) ? grounding.groundingChunks : [];
  const sources = chunks.map(chunk => chunk?.web).filter(web => web?.uri && web?.title && /^https?:\/\//i.test(web.uri))
    .map(web => ({ title: clean(web.title, 220), url: web.uri }))
    .filter((item, index, all) => all.findIndex(other => other.url === item.url) === index)
    .slice(0, 8);

  if (!summary || sources.length === 0) {
    return json({ error: "لم يرجع البحث مصادر ويب قابلة للتحقق. لم نعرض ملخصًا غير موثق؛ أعد المحاولة لاحقًا." }, 502);
  }

  // Do not cache grounded search results. Return only to this request.
  return json({
    artist, title, album,
    publisherTag: publisher || null,
    summary,
    sources,
    searchSuggestions: grounding.searchEntryPoint?.renderedContent || null,
    grounded: true
  });
}
