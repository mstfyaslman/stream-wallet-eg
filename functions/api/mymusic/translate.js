const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: HEADERS });
}
function clean(value, max = 4000) {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim().slice(0, max)
    : "";
}
function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}
async function rateLimit(request, env) {
  const limiter = env.MYMUSIC_NEWS_RATE_LIMITER;
  if (!limiter || typeof limiter.limit !== "function") return false;
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
  const key = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  try { return (await limiter.limit({ key })).success === true; }
  catch { return false; }
}

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (!sameOrigin(request)) return json({ error: "Cross-origin requests are not accepted." }, 403);
  if (env.MYMUSIC_TRANSLATION_ENABLED !== "true") {
    return json({ error: "ترجمة MyMusic غير مفعّلة بعد على الخادم." }, 503);
  }
  if (!env.GEMINI_API_KEY) return json({ error: "مفتاح Gemini غير مضبوط في أسرار الخادم." }, 503);
  if (!await rateLimit(request, env)) {
    return json({ error: "خدمة الترجمة غير جاهزة أو وصلت إلى حد الطلبات. حاول لاحقًا." }, 503);
  }

  let raw;
  try { raw = await request.text(); } catch { return json({ error: "تعذر قراءة الطلب." }, 400); }
  if (raw.length > 18000) return json({ error: "النص أكبر من الحد المسموح." }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: "صيغة الطلب غير صحيحة." }, 400); }

  const sourceText = clean(body.sourceText, 12000);
  if (!sourceText) return json({ error: "أدخل النص الذي تملك حق ترجمته." }, 400);
  const lines = sourceText.replace(/\r\n?/g, "\n").split("\n");
  if (lines.length > 100) return json({ error: "عدد الأسطر أكبر من الحد المسموح." }, 413);

  const model = clean(env.MYMUSIC_TRANSLATION_MODEL || env.MYMUSIC_NEWS_MODEL || "gemini-2.5-flash", 80);
  const prompt = [
    "Translate the user-provided text into clear, simple, accurate Arabic.",
    "Return only the Arabic translation, with exactly the same number of lines and the same line order as the source.",
    "Do not merge, split, omit, reorder, label, number, explain, or add blank lines.",
    "Keep each source line's meaning on its corresponding translated line.",
    "Preserve names and punctuation naturally. If a source line is blank, return a blank line for it.",
    "The user supplied this text and requested a translation; do not add lyrics or any text not present in the source.",
    "",
    "SOURCE TEXT:",
    sourceText
  ].join("\n");

  let upstream;
  try {
    upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 3000 }
      })
    });
  } catch {
    return json({ error: "تعذر الاتصال بـ Gemini الآن." }, 502);
  }
  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    return json({ error: upstream.status === 429 ? "حصة Gemini وصلت إلى الحد الحالي؛ حاول لاحقًا." : "تعذر إكمال الترجمة. تحقق من صلاحية مفتاح Gemini والنموذج." }, upstream.status === 429 ? 429 : 502);
  }
  const translation = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").trim();
  if (!translation) return json({ error: "لم تصل ترجمة نصية من Gemini." }, 502);
  const translatedLines = translation.replace(/\r\n?/g, "\n").split("\n");
  if (translatedLines.length !== lines.length) {
    return json({ error: "تعذر مطابقة عدد أسطر الترجمة مع النص الأصلي؛ لم نعرض ترجمة قد تضع سطرًا في موضع خاطئ. جرّب تقسيم النص إلى مقاطع أقصر." }, 502);
  }
  return json({ translation, lineCount: lines.length, language: "ar", model });
}
