const COOKIE = "mm_auth";
const STATE_MAX_AGE = 600;
const SESSION_MAX_AGE = 60 * 60 * 24 * 7;
const ALLOWED_HOSTS = new Set([
  "mymusic-3k6.pages.dev",
  "mymusic-egypt.pages.dev",
  "streamwallet-eg.com",
  "www.streamwallet-eg.com"
]);

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
}
function b64url(bytes) {
  let s = ""; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function decode64(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}
async function sign(value, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))));
}
async function verify(value, signature, secret) {
  const expected = await sign(value, secret);
  if (expected.length !== signature.length) return false;
  let diff = 0; for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}
function cookie(request, name) {
  const raw = request.headers.get("Cookie") || "";
  const item = raw.split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : "";
}
function cookieHeader(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
function redirect(url, headers = {}) {
  const out = new Headers({ Location: url, "Cache-Control": "no-store" });
  for (const [key, value] of Object.entries(headers)) {
    if (Array.isArray(value)) value.forEach(item => out.append(key, item));
    else out.set(key, value);
  }
  return new Response(null, { status: 302, headers: out });
}
function callbackUrl(url, provider) {
  // Use one canonical callback URL because GitHub OAuth Apps accept only one callback URL.
  return `https://mymusic-3k6.pages.dev/api/auth?provider=${provider}&action=callback`;
}
async function tokenRequest(url, body, headers = {}) {
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json", ...headers }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok || data.error || !data.access_token) throw new Error(data.error_description || data.error || "تعذر إكمال تسجيل الدخول");
  return data.access_token;
}
export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const provider = (url.searchParams.get("provider") || "").toLowerCase();
  const action = (url.searchParams.get("action") || "me").toLowerCase();
  const secret = env.AUTH_SESSION_SECRET;
  if (action === "me") {
    const raw = cookie(request, COOKIE);
    if (!raw || !secret) return json({ authenticated: false });
    const parts = raw.split(".");
    if (parts.length !== 2 || !(await verify(parts[0], parts[1], secret))) return json({ authenticated: false });
    try {
      const session = JSON.parse(new TextDecoder().decode(decode64(parts[0])));
      if (!session.exp || session.exp < Date.now()) return json({ authenticated: false });
      return json({ authenticated: true, user: session.user });
    } catch { return json({ authenticated: false }); }
  }
  if (action === "logout") return json({ success: true }, 200, { "set-cookie": cookieHeader(COOKIE, "", 0) });
  if (!["github", "gitlab"].includes(provider)) return json({ error: "مزود تسجيل الدخول غير معروف" }, 400);
  const clientId = provider === "github" ? env.GITHUB_CLIENT_ID : env.GITLAB_CLIENT_ID;
  const clientSecret = provider === "github" ? env.GITHUB_CLIENT_SECRET : env.GITLAB_CLIENT_SECRET;
  if (!secret) return json({ error: "إعداد AUTH_SESSION_SECRET غير موجود في Cloudflare." }, 503);
  if (!clientId || !clientSecret) return json({ error: `إعدادات ${provider} OAuth غير مكتملة في Cloudflare.` }, 503);
  if (!ALLOWED_HOSTS.has(url.hostname)) return json({ error: "هذا النطاق غير مسموح لتسجيل الدخول." }, 400);

  if (action === "start") {
    if (url.hostname !== "mymusic-3k6.pages.dev") return redirect("https://mymusic-3k6.pages.dev/api/auth?provider=" + provider + "&action=start");
    const state = b64url(crypto.getRandomValues(new Uint8Array(32)));
    const callback = callbackUrl(url, provider);
    const destination = provider === "github"
      ? new URL("https://github.com/login/oauth/authorize")
      : new URL("https://gitlab.com/oauth/authorize");
    destination.searchParams.set("client_id", clientId);
    destination.searchParams.set("redirect_uri", callback);
    destination.searchParams.set("response_type", "code");
    destination.searchParams.set("state", state);
    destination.searchParams.set("scope", provider === "github" ? "read:user user:email" : "read_user");
    return redirect(destination.toString(), { "set-cookie": cookieHeader("mm_oauth_state_" + provider, state, STATE_MAX_AGE) });
  }

  if (action === "callback") {
    const state = url.searchParams.get("state") || "";
    const savedState = cookie(request, "mm_oauth_state_" + provider);
    const code = url.searchParams.get("code");
    const origin = url.origin;
    const clearState = cookieHeader("mm_oauth_state_" + provider, "", 0);
    if (!state || !savedState || state !== savedState || !code) return redirect(origin + "/?auth_error=state", { "set-cookie": clearState });
    try {
      const callback = callbackUrl(url, provider);
      const tokenUrl = provider === "github" ? "https://github.com/login/oauth/access_token" : "https://gitlab.com/oauth/token";
      const accessToken = await tokenRequest(tokenUrl, { client_id: clientId, client_secret: clientSecret, code, redirect_uri: callback, ...(provider === "gitlab" ? { grant_type: "authorization_code" } : {}) });
      const profileUrl = provider === "github" ? "https://api.github.com/user" : "https://gitlab.com/api/v4/user";
      const profileResponse = await fetch(profileUrl, { headers: { Authorization: "Bearer " + accessToken, Accept: "application/vnd.github+json", "User-Agent": "MyMusic-AI" } });
      if (!profileResponse.ok) throw new Error("تعذر قراءة بيانات الحساب");
      const profile = await profileResponse.json();
      const user = provider === "github"
        ? { id: String(profile.id), username: profile.login, name: profile.name || profile.login, avatar: profile.avatar_url || "", provider }
        : { id: String(profile.id), username: profile.username, name: profile.name || profile.username, avatar: profile.avatar_url || "", provider };
      const payload = b64url(new TextEncoder().encode(JSON.stringify({ user, exp: Date.now() + SESSION_MAX_AGE * 1000 })));
      const signature = await sign(payload, secret);
      return redirect(origin + "/?auth=success", { "set-cookie": [cookieHeader(COOKIE, payload + "." + signature, SESSION_MAX_AGE), clearState] });
    } catch (error) {
      return redirect(origin + "/?auth_error=oauth", { "set-cookie": clearState });
    }
  }
  return json({ error: "إجراء غير مدعوم" }, 400);
}
