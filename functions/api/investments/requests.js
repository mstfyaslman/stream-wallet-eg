function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
function clean(value, max) {
  return String(value || "").trim().replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, max);
}
function validWebsite(value) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}
export async function onRequest({ request, env }) {
  if (request.method === "GET") {
    if (!env.STREAM_DB) return json({ error: "قاعدة بيانات الطلبات غير مهيأة." }, 503);
    try {
      const { results = [] } = await env.STREAM_DB.prepare(
        "SELECT id, kind, organization, country, website, reviewed_at FROM investment_partner_requests WHERE status = 'approved' AND license_verified = 1 AND kind IN ('bank_partner','broker_partner') ORDER BY organization COLLATE NOCASE"
      ).all();
      return json({ partners: results });
    } catch {
      return json({ error: "تعذر تحميل الجهات المعتمدة. تحقق من تطبيق ترحيل قاعدة البيانات." }, 503);
    }
  }
  if (request.method !== "POST") return json({ error: "الطريقة غير مدعومة." }, 405);
  if (!env.STREAM_DB) return json({ error: "قاعدة البيانات STREAM_DB غير مربوطة." }, 503);
  const origin = request.headers.get("Origin");
  if (origin) {
    try { if (new URL(origin).origin !== new URL(request.url).origin) return json({ error: "مصدر الطلب غير مسموح." }, 403); }
    catch { return json({ error: "مصدر الطلب غير صالح." }, 403); }
  }
  let body;
  try { body = await request.json(); } catch { return json({ error: "بيانات الطلب غير صالحة." }, 400); }
  if (clean(body.website_confirm, 120)) return json({ error: "تعذر قبول الطلب." }, 400);
  const kind = clean(body.kind, 30);
  const organization = clean(body.organization, 120);
  const contact = clean(body.contact, 140);
  const country = clean(body.country, 80);
  const website = clean(body.website, 240);
  const summary = clean(body.summary, 700);
  if (!["bank_partner","broker_partner","investor_interest"].includes(kind)) return json({ error: "نوع الطلب غير مدعوم." }, 400);
  if (!organization || !contact || !country) return json({ error: "أكمل اسم الجهة ووسيلة التواصل والدولة." }, 400);
  if (website && (!validWebsite(website) || !/^https:\/\//i.test(website))) return json({ error: "أدخل رابطاً رسمياً يبدأ بـ https://." }, 400);
  const id = "SWI-" + crypto.randomUUID();
  try {
    await env.STREAM_DB.prepare(
      "INSERT INTO investment_partner_requests (id, kind, organization, contact, country, website, summary) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).bind(id, kind, organization, contact, country, website, summary).run();
    return json({ ok: true, id, status: "pending", message: "تم استلام طلب الاهتمام وإرساله إلى قائمة مراجعة المالك. لم يتم قبول شراكة أو تنفيذ استثمار." }, 201);
  } catch {
    return json({ error: "تعذر حفظ الطلب. تحقق من تطبيق ترحيل قاعدة البيانات ثم أعد المحاولة." }, 503);
  }
}
