function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
function authorized(request, env) {
  const expected = env.STREAM_ADMIN_TOKEN;
  const supplied = request.headers.get("Authorization") || "";
  return Boolean(expected && supplied === "Bearer " + expected);
}
function clean(value, max) {
  return String(value || "").trim().replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, max);
}
export async function onRequest({ request, env }) {
  if (!env.STREAM_DB) return json({ error: "قاعدة البيانات STREAM_DB غير مربوطة." }, 503);
  if (!authorized(request, env)) return json({ error: "غير مصرح. استخدم رمز إدارة Stream Wallet." }, 401);
  if (request.method === "GET") {
    try {
      const { results = [] } = await env.STREAM_DB.prepare(
        "SELECT id, kind, organization, contact, country, website, summary, status, license_verified, verification_reference, decision_note, created_at, reviewed_at, reviewed_by FROM investment_partner_requests ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 300"
      ).all();
      return json({ requests: results });
    } catch {
      return json({ error: "جدول الطلبات غير موجود. طبّق migration 0004 أولاً." }, 503);
    }
  }
  if (request.method !== "POST") return json({ error: "الطريقة غير مدعومة." }, 405);
  let body;
  try { body = await request.json(); } catch { return json({ error: "بيانات القرار غير صالحة." }, 400); }
  const id = clean(body.id, 80);
  const status = clean(body.status, 20);
  const note = clean(body.decision_note, 500);
  const reference = clean(body.verification_reference, 300);
  const verified = body.license_verified === true ? 1 : 0;
  if (!/^SWI-[0-9a-f-]{36}$/i.test(id) || !["approved","rejected"].includes(status)) {
    return json({ error: "معرّف الطلب أو القرار غير صالح." }, 400);
  }
  try {
    const row = await env.STREAM_DB.prepare(
      "SELECT id, kind, status FROM investment_partner_requests WHERE id = ?"
    ).bind(id).first();
    if (!row) return json({ error: "الطلب غير موجود." }, 404);
    if (row.status !== "pending") return json({ error: "تمت مراجعة هذا الطلب مسبقاً؛ لا يمكن تغيير القرار من هذه الواجهة." }, 409);
    if (status === "approved" && ["bank_partner","broker_partner"].includes(row.kind) && (!verified || !reference)) {
      return json({ error: "لا يمكن اعتماد بنك أو وسيط قبل تحديد التحقق وإدخال مرجع رسمي للتحقق من الهوية والترخيص." }, 400);
    }
    const update = await env.STREAM_DB.prepare(
      "UPDATE investment_partner_requests SET status = ?, license_verified = ?, verification_reference = ?, decision_note = ?, reviewed_at = datetime('now'), reviewed_by = 'مالك Stream Wallet' WHERE id = ? AND status = 'pending'"
    ).bind(status, verified, reference, note, id).run();
    if (!update.meta || update.meta.changes !== 1) return json({ error: "تغيرت حالة الطلب قبل حفظ قرارك. أعد تحميل القائمة." }, 409);
    await env.STREAM_DB.prepare(
      "INSERT INTO investment_partner_audit (id, request_id, action, actor, note, verification_reference) VALUES (?, ?, ?, 'مالك Stream Wallet', ?, ?)"
    ).bind(crypto.randomUUID(), id, status, note, reference).run();
    return json({ ok: true, id, status, message: status === "approved" ? "تم اعتماد الطلب بعد تسجيل التحقق." : "تم رفض الطلب وتسجيل القرار." });
  } catch {
    return json({ error: "تعذر حفظ القرار أو سجل المراجعة. تحقق من ترحيل قاعدة البيانات." }, 503);
  }
}
