const HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const COOKIE = "mm_auth";
function json(data, status = 200) { return new Response(JSON.stringify(data), { status, headers: HEADERS }); }
function decode64(value) {
  let s = value.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}
function cookie(request, name) {
  const item = (request.headers.get("Cookie") || "").split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : "";
}
async function sign(value, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
async function currentUser(request, env) {
  if (!env.AUTH_SESSION_SECRET) return null;
  const parts = cookie(request, COOKIE).split(".");
  if (parts.length !== 2 || !(await sign(parts[0], env.AUTH_SESSION_SECRET) === parts[1])) return null;
  try {
    let encoded = parts[0].replace(/-/g, "+").replace(/_/g, "/");
    while (encoded.length % 4) encoded += "=";
    const session = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded), c => c.charCodeAt(0))));
    if (!session.exp || session.exp < Date.now() || !session.user?.id || !["github", "gitlab"].includes(session.user.provider)) return null;
    return session.user;
  } catch { return null; }
}
function userKey(user) { return user.provider + ":" + String(user.id).slice(0, 100); }
function validStore(input) {
  const store = String(input.store || "").trim().slice(0, 80);
  const hint = String(input.hint || "").trim().slice(0, 120);
  const rawUrl = String(input.url || "").trim().slice(0, 400);
  let url = "";
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
      url = parsed.toString();
    } catch { return null; }
  }
  if (!store) return null;
  const storeKey = store.toLocaleLowerCase("en").trim().replace(/\s+/g, "-").slice(0, 80);
  return { store, hint, url, storeKey };
}
export async function onRequest({ request, env }) {
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) return json({ error: "طلب غير مسموح." }, 403);
  if (!env.DB) return json({ error: "قاعدة بيانات حسابات التسوق غير مربوطة بعد. يلزم إعداد D1 باسم DB وتشغيل migration 0004." }, 503);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "سجّل الدخول إلى حساب Stream Wallet أولاً.", authenticated: false }, 401);
  const key = userKey(user);
  if (request.method === "GET") {
    const result = await env.DB.prepare("SELECT store_key AS storeKey, store_name AS store, account_hint AS hint, account_url AS url, updated_at AS updatedAt FROM shopping_accounts WHERE user_key = ? ORDER BY store_name COLLATE NOCASE").bind(key).all();
    return json({ authenticated: true, accounts: result.results || [] });
  }
  if (request.method === "POST") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "بيانات الطلب غير صالحة." }, 400); }
    const item = validStore(body || {});
    if (!item) return json({ error: "تحقق من اسم المتجر ورابط HTTPS." }, 400);
    await env.DB.prepare("INSERT INTO shopping_accounts (user_key, store_key, store_name, account_hint, account_url, updated_at) VALUES (?, ?, ?, ?, ?, datetime('now')) ON CONFLICT(user_key, store_key) DO UPDATE SET store_name=excluded.store_name, account_hint=excluded.account_hint, account_url=excluded.account_url, updated_at=datetime('now')").bind(key, item.storeKey, item.store, item.hint, item.url).run();
    return json({ success: true, account: item });
  }
  if (request.method === "DELETE") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "بيانات الطلب غير صالحة." }, 400); }
    const storeKey = String(body.storeKey || "").slice(0, 80);
    if (!storeKey) return json({ error: "المتجر غير محدد." }, 400);
    await env.DB.prepare("DELETE FROM shopping_accounts WHERE user_key = ? AND store_key = ?").bind(key, storeKey).run();
    return json({ success: true });
  }
  return json({ error: "Method not allowed" }, 405);
}