const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
const MAX_BYTES = 18 * 1024 * 1024;
const AUDIO_TYPES = /^audio\/(mpeg|mp3|wav|x-wav|ogg|webm|mp4|aac|flac|3gpp|x-m4a)$/i;
async function rateLimit(env, request) {
  if (!env.SOCIAL_KV) return { ok: false, status: 503, message: "يلزم ربط مخزن حدود الاستخدام SOCIAL_KV في Cloudflare قبل تشغيل التعرف الصوتي بأمان." };
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip)));
  const key = "mymusic:audd:" + [...digest].map(b => b.toString(16).padStart(2, "0")).join("");
  const count = Number(await env.SOCIAL_KV.get(key) || 0);
  if (count >= 6) return { ok: false, status: 429, message: "وصلت إلى حد محاولات التعرف المؤقت. انتظر خمس دقائق ثم حاول مرة أخرى." };
  await env.SOCIAL_KV.put(key, String(count + 1), { expirationTtl: 300 });
  return { ok: true };
}
export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const token = env.AUDD_API_TOKEN;
  if (!token) return json({ error: "التعرّف الصوتي يحتاج إضافة AUDD_API_TOKEN كسر في Cloudflare Pages. البحث النصي والمعاينات ما زالا متاحين." }, 503);
  const limit = await rateLimit(env, request);
  if (!limit.ok) return json({ error: limit.message }, limit.status);
  let form;
  try { form = await request.formData(); } catch { return json({ error: "تعذر قراءة الملف الصوتي." }, 400); }
  const file = form.get("audio");
  if (!(file instanceof File) || !file.size) return json({ error: "اختر ملفًا صوتيًا أو سجّل مقطعًا أولًا." }, 400);
  if (file.size > MAX_BYTES) return json({ error: "الحد الأقصى للمقطع 18 ميجابايت." }, 413);
  const mediaType = String(file.type || "").split(";")[0].trim();
  if (!AUDIO_TYPES.test(mediaType)) return json({ error: "صيغة الصوت غير مدعومة. جرّب MP3 أو WAV أو M4A أو WebM." }, 415);
  try {
    const payload = new FormData();
    payload.set("api_token", token);
    payload.set("return", "spotify,apple_music,deezer");
    payload.set("file", file, "song-sample");
    const response = await fetch("https://api.audd.io/", { method: "POST", body: payload });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.status !== "success") return json({ error: "تعذر على مزود التعرف معالجة المقطع حاليًا. حاول بمقطع أوضح وأقصر." }, 502);
    const r = data.result;
    if (!r) return json({ matched: false, message: "لم نعثر على تطابق واضح. جرّب مقطعًا أنقى أو استخدم البحث بالاسم أو الكلمات." });
    const links = r.song_link || r.apple_music?.url || r.spotify?.external_urls?.spotify || r.deezer?.link || "";
    return json({ matched: true, song: {
      title: String(r.title || "").slice(0, 180),
      artist: String(r.artist || "").slice(0, 120),
      album: String(r.album || "").slice(0, 160),
      releaseDate: String(r.release_date || "").slice(0, 32),
      officialUrl: /^https:\/\//.test(links) ? links : "",
      label: String(r.label || "").slice(0, 100)
    }});
  } catch {
    return json({ error: "حدث خطأ أثناء الاتصال بخدمة التعرف الصوتي. أعد المحاولة." }, 502);
  }
}