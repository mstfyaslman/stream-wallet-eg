const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
async function rateLimit(env, request) {
  if (!env.SOCIAL_KV) return false;
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip)));
  const key = "mymusic:ai:" + [...digest].map(b => b.toString(16).padStart(2, "0")).join("");
  const count = Number(await env.SOCIAL_KV.get(key) || 0);
  if (count >= 12) return false;
  await env.SOCIAL_KV.put(key, String(count + 1), { expirationTtl: 300 });
  return true;
}
export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!env.GEMINI_API_KEY) return json({ error: "مساعد الذكاء الاصطناعي غير متاح حتى إعداد مفتاح Gemini على الخادم." }, 503);
  if (!(await rateLimit(env, request))) return json({ error: "مساعد الذكاء الاصطناعي غير متاح مؤقتًا أو بلغ حد الاستخدام. تحقق من إعدادات الحماية ثم أعد المحاولة." }, 429);
  let body; try { body = await request.json(); } catch { return json({ error: "صيغة الطلب غير صحيحة." }, 400); }
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim().slice(0, 1800) : "";
  if (!prompt) return json({ error: "اكتب سؤالك أولًا." }, 400);
  const system = "أنت مساعد MyMusic لاكتشاف الموسيقى. أجب بالعربية أو الإنجليزية حسب لغة السؤال. ساعد في اقتراح طرق البحث، شرح بيانات الفنانين والألبومات، وترجمة عناوين ووصف قصير يقدمه المستخدم. لا تخترع نتائج تعرف صوتي أو روابط أو أسماء أغنيات. لا تنقل كلمات أغنيات محمية كاملة أو مقاطع طويلة؛ يمكن تلخيص المعنى أو ترجمة مقتطف قصير يقدمه المستخدم ضمن الحدود المسموح بها. وجّه المستخدم إلى مصادر الاستماع الرسمية، ولا توحِ بتنزيل غير مصرح به.";
  const models = ["gemini-3.8-flash", "gemini-4-hydrogen", "gemini-3.5-flash-lite"];
  let last = "";
  for (const model of models) {
    try {
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0.35, maxOutputTokens: 700 } })
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        const answer = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").trim();
        if (answer) return json({ answer });
      }
      last = data?.error?.message || "تعذر الوصول إلى Gemini.";
      if (![400,403,404,429,500,502,503,504].includes(response.status)) break;
    } catch { last = "تعذر الاتصال بخدمة الذكاء الاصطناعي."; }
  }
  return json({ error: /403|permission|access denied/i.test(last) ? "Google رفضت صلاحية Gemini لهذا المشروع (403). يلزم تفعيل صلاحية Generative Language API للمفتاح على Google AI Studio." : "مساعد الذكاء الاصطناعي غير متاح الآن. " + last.slice(0,180) }, 503);
}