const COOKIE = "mm_auth";
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
function json(data, status = 200) { return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS }); }
function cookie(request, name) {
  const item = (request.headers.get("Cookie") || "").split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : "";
}
function decode64(value) {
  let s = value.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}
async function sign(value, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function currentUser(request, env) {
  if (!env.AUTH_SESSION_SECRET) return null;
  const parts = cookie(request, COOKIE).split(".");
  if (parts.length !== 2 || !(await sign(parts[0], env.AUTH_SESSION_SECRET) === parts[1])) return null;
  try {
    const session = JSON.parse(new TextDecoder().decode(decode64(parts[0])));
    if (!session.exp || session.exp < Date.now() || !session.user?.id || !["github", "gitlab"].includes(session.user.provider)) return null;
    return session.user;
  } catch { return null; }
}
function ownerKey(user) { return user.provider + ":" + String(user.id).slice(0, 100); }
function isAdmin(user, env) {
  if (!user || !env.STREAM_ADMIN_USERS) return false;
  const identity = (String(user.provider) + ":" + String(user.username || "")).toLowerCase();
  return env.STREAM_ADMIN_USERS.split(",").map(x => x.trim().toLowerCase()).includes(identity);
}
function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  return !origin || new URL(origin).host === new URL(request.url).host;
}
function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return "SWST_" + btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function digest(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}
export async function onRequest({ request, env }) {
  if (!["GET", "POST", "DELETE"].includes(request.method)) return json({ error: "Method not allowed" }, 405);
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
  if (!env.DB) return json({ error: "قاعدة البيانات غير مهيأة. يلزم تشغيل migration 0006_site_builder.sql على D1." }, 503);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "سجّل الدخول بحسابك أولاً.", authenticated: false }, 401);
  const owner = ownerKey(user);
  if (!isAdmin(user, env)) return json({ error: "هذه الوظيفة متاحة لمالك المنصة فقط." }, 403);
  if (request.method === "GET") {
    const rows = await env.DB.prepare("SELECT id, label, token_prefix AS tokenPrefix, consent_submission_id AS consentSubmissionId, created_at AS createdAt, revoked_at AS revokedAt FROM site_builder_keys WHERE owner_key = ? ORDER BY created_at DESC LIMIT 30").bind(owner).all();
    return json({ authenticated: true, keys: rows.results || [] });
  }
  if (request.method === "POST") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "بيانات غير صالحة." }, 400); }
    if (body?.action === "approveConsent") {
      const submissionId = String(body?.consentSubmissionId || "").trim().replace(/[^0-9]/g, "").slice(0, 20);
      if (!submissionId) return json({ error: "أدخل رقم طلب Jotform الصحيح." }, 400);
      const id = crypto.randomUUID();
      await env.DB.prepare("INSERT INTO stream_partner_consents (id, jotform_submission_id, status, reviewed_by, review_note) VALUES (?, ?, 'approved', ?, ?) ON CONFLICT(jotform_submission_id) DO UPDATE SET status='approved', reviewed_by=excluded.reviewed_by, reviewed_at=datetime('now'), review_note=excluded.review_note").bind(id, submissionId, owner, "تمت المراجعة اليدوية من لوحة مالك Stream").run();
      return json({ success: true, consentSubmissionId: submissionId, message: "تم تسجيل اعتماد الموافقة بعد مراجعتها يدويًا في Jotform." }, 201);
    }
    const label = String(body?.label || "").trim().slice(0, 70);
    const consentSubmissionId = String(body?.consentSubmissionId || "").trim().replace(/[^0-9]/g, "").slice(0, 20);
    if (!label) return json({ error: "اكتب اسمًا للتاجر أو المتجر." }, 400);
    if (!consentSubmissionId) return json({ error: "لا يمكن إصدار مفتاح قبل مراجعة موافقة الشركة في Jotform وإدخال رقم الطلب." }, 400);
    const consent = await env.DB.prepare("SELECT id FROM stream_partner_consents WHERE jotform_submission_id = ? AND status = 'approved'").bind(consentSubmissionId).first();
    if (!consent?.id) return json({ error: "لم يتم اعتماد هذا الطلب بعد. راجع موافقة الشركة وسجّل اعتمادها أولاً." }, 409);
    const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM site_builder_keys WHERE owner_key = ? AND revoked_at IS NULL").bind(owner).first();
    if (Number(count?.total || 0) >= 20) return json({ error: "وصلت إلى الحد الأقصى وهو 20 مفتاحًا نشطًا لهذا الحساب." }, 409);
    const token = randomToken();
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO site_builder_keys (id, owner_key, label, token_hash, token_prefix, consent_submission_id) VALUES (?, ?, ?, ?, ?, ?)").bind(id, owner, label, await digest(token), token.slice(0, 10) + "…", consentSubmissionId).run();
    return json({ success: true, key: token, warning: "يظهر المفتاح الكامل مرة واحدة فقط. انسخه واحتفظ به بأمان." }, 201);
  }
  let body;
  try { body = await request.json(); } catch { return json({ error: "بيانات غير صالحة." }, 400); }
  const id = String(body?.id || "").slice(0, 80);
  if (!id) return json({ error: "المفتاح غير محدد." }, 400);
  const result = await env.DB.prepare("UPDATE site_builder_keys SET revoked_at = datetime('now') WHERE id = ? AND owner_key = ? AND revoked_at IS NULL").bind(id, owner).run();
  if (!result.meta?.changes) return json({ error: "المفتاح غير موجود أو تم إلغاؤه بالفعل." }, 404);
  return json({ success: true });
}