const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

function clean(value, max = 4000) {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim().slice(0, max)
    : "";
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: HEADERS });
}
async function rateLimit(request, env) {
  if (!env.MYMUSIC_NEWS_RATE_LIMITER || typeof env.MYMUSIC_NEWS_RATE_LIMITER.limit !== "function") return false;
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
  const key = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  try { return (await env.MYMUSIC_NEWS_RATE_LIMITER.limit({ key })).success === true; }
  catch { return false; }
}
function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (!sameOrigin(request)) return json({ error: "Cross-origin requests are not accepted." }, 403);
  if (env.MYMUSIC_ASSISTANT_ENABLED !== "true") return json({ error: "مساعد MyMusic AI غير مفعّل بعد على الخادم." }, 503);
  if (!await rateLimit(request, env)) return json({ error: "خدمة المساعد غير جاهزة أو وصلت إلى حد الطلبات. حاول لاحقًا." }, 503);

  let raw;
  try { raw = await request.text(); } catch { return json({ error: "تعذر قراءة الطلب." }, 400); }
  if (raw.length > 10000) return json({ error: "الطلب أكبر من الحد المسموح." }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: "صيغة الطلب غير صحيحة." }, 400); }

  const prompt = clean(body.prompt, 4000);
  const provider = body.provider === "openai" ? "openai" : body.provider === "gemini" ? "gemini" : "";
  if (!provider || !prompt) return json({ error: "اختر ChatGPT أو Gemini واكتب سؤالك." }, 400);

  const instructions = "You are MyMusic AI's helpful in-site assistant. Help visitors understand the global music magazine, organize their own selected music metadata, create social post ideas, troubleshoot site features, and explain rights and privacy clearly. Do not claim to upload files, access a phone, publish to social accounts, inspect followers, or perform background tasks unless the site explicitly reports that capability as active. Never ask for API keys, passwords, private file paths, or device identifiers. Do not invent artist news, record labels, lyrics, licences, or citations. If asked for current facts, direct the user to the magazine's source-linked news search. Respect copyright: do not provide non-user-supplied copyrighted lyrics or unauthorized downloads. Respond in the language used by the visitor, preferably clear Arabic when the question is Arabic.";

  if (provider === "gemini") {
    if (!env.GEMINI_API_KEY) return json({ error: "مفتاح Gemini غير مضبوط في أسرار الخادم." }, 503);
    const model = clean(env.MYMUSIC_GEMINI_MODEL || "gemini-3.8-flash", 80);
    let response;
    try {
      response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: instructions }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 1200, temperature: 0.3 }
        })
      });
    } catch { return json({ error: "تعذر الاتصال بـ Gemini الآن." }, 502); }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return json({ error: response.status === 429 ? "حصة Gemini وصلت إلى الحد الحالي؛ حاول لاحقًا." : "تعذر إكمال طلب Gemini. تحقق من صلاحية المفتاح والنموذج." }, response.status === 429 ? 429 : 502);
    const answer = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").trim();
    return answer ? json({ provider, answer }) : json({ error: "لم يُرجع Gemini إجابة نصية." }, 502);
  }

  const openAiKey = env.MYMUSIC_OPENAI_API_KEY || env.OPENAI_API_KEY;
  if (!openAiKey) return json({ error: "مفتاح OpenAI الخاص بـ MyMusic غير مضبوط في أسرار الخادم." }, 503);
  const model = clean(env.MYMUSIC_OPENAI_MODEL || env.OPENAI_MODEL || "gpt-6.3-astra", 80);
  let response;
  try {
    response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + openAiKey },
      body: JSON.stringify({ model, instructions, input: prompt, max_output_tokens: 1200, store: false })
    });
  } catch { return json({ error: "تعذر الاتصال بمساعد OpenAI الآن." }, 502); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) return json({ error: response.status === 429 ? "حصة OpenAI وصلت إلى الحد الحالي؛ حاول لاحقًا." : "تعذر إكمال طلب ChatGPT. تحقق من صلاحية مفتاح API والنموذج." }, response.status === 429 ? 429 : 502);
  const answer = (data.output || []).flatMap(item => item.content || []).filter(part => part.type === "output_text").map(part => part.text || "").join("\n").trim();
  return answer ? json({ provider, answer }) : json({ error: "لم يُرجع ChatGPT إجابة نصية." }, 502);
}
