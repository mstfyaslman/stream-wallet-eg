const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
function json(data, status = 200) { return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS }); }
async function digest(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}
function getToken(request) {
  const header = request.headers.get("Authorization") || "";
  const match = header.match(/^Bearer (SWST_[A-Za-z0-9_-]{40,80})$/);
  return match ? match[1] : "";
}
function cleanSite(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const limits = { company: 70, tagline: 120, intro: 500, logoText: 30, p1: 80, d1: 160, p2: 80, d2: 160, p3: 80, d3: 160, contact: 120, cta: 35 };
  const out = {};
  for (const [key, max] of Object.entries(limits)) out[key] = String(input[key] ?? "").slice(0, max);
  out.accent = /^#[0-9a-fA-F]{6}$/.test(String(input.accent || "")) ? input.accent : "#9b2947";
  out.showProducts = input.showProducts !== false;
  out.showContact = input.showContact !== false;
  return out;
}
export async function onRequest({ request, env }) {
  if (!["GET", "PUT"].includes(request.method)) return json({ error: "Method not allowed" }, 405);
  if (!env.DB) return json({ error: "قاعدة البيانات غير مهيأة. يلزم تشغيل migration 0006_site_builder.sql على D1." }, 503);
  const token = getToken(request);
  if (!token) return json({ error: "أدخل مفتاح دخول التاجر الصحيح." }, 401);
  const row = await env.DB.prepare("SELECT k.id FROM site_builder_keys k JOIN stream_partner_consents c ON c.jotform_submission_id = k.consent_submission_id AND c.status = 'approved' WHERE k.token_hash = ? AND k.revoked_at IS NULL").bind(await digest(token)).first();
  if (!row?.id) return json({ error: "مفتاح الدخول غير صحيح أو تم إلغاؤه." }, 401);
  if (request.method === "GET") {
    const saved = await env.DB.prepare("SELECT site_json AS site, updated_at AS updatedAt FROM site_builder_sites WHERE key_id = ?").bind(row.id).first();
    let site = null;
    try { site = saved?.site ? JSON.parse(saved.site) : null; } catch { site = null; }
    return json({ authenticated: true, site, updatedAt: saved?.updatedAt || null });
  }
  let body;
  try { body = await request.json(); } catch { return json({ error: "بيانات التصميم غير صالحة." }, 400); }
  const site = cleanSite(body?.site);
  if (!site) return json({ error: "بيانات التصميم غير صالحة." }, 400);
  const serialized = JSON.stringify(site);
  if (serialized.length > 12000) return json({ error: "حجم التصميم أكبر من الحد المسموح." }, 413);
  await env.DB.prepare("INSERT INTO site_builder_sites (key_id, site_json, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(key_id) DO UPDATE SET site_json=excluded.site_json, updated_at=datetime('now')").bind(row.id, serialized).run();
  return json({ success: true, updatedAt: new Date().toISOString() });
}