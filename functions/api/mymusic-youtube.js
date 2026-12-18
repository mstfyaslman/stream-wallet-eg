const ORIGIN = "https://mymusic-egypt.pages.dev";
const REDIRECT_URI = ORIGIN + "/api/mymusic-youtube?action=callback";
const SESSION_COOKIE = "mm_youtube_session";
const STATE_COOKIE = "mm_youtube_state";
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer"
};

const json = (data, status = 200, extraHeaders = {}) => {
  const headers = new Headers(JSON_HEADERS);
  for (const [name, value] of Object.entries(extraHeaders || {})) {
    if (Array.isArray(value)) value.forEach(item => headers.append(name, item));
    else if (value !== undefined && value !== null) headers.set(name, String(value));
  }
  return new Response(JSON.stringify(data), { status, headers });
};

function b64url(bytes) {
  let raw = "";
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function decodeB64url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}
async function hmac(value, secret) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))));
}
async function tokenStorageKey(secret) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({
    name: "HKDF", hash: "SHA-256",
    salt: new TextEncoder().encode("mymusic-youtube-token-storage-v1"),
    info: new TextEncoder().encode("oauth-account-record")
  }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function sealAccount(account, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await tokenStorageKey(secret);
  const plaintext = new TextEncoder().encode(JSON.stringify(account));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
  return JSON.stringify({ version: 1, iv: b64url(iv), ciphertext: b64url(new Uint8Array(encrypted)) });
}
async function openAccount(raw, secret) {
  const record = JSON.parse(raw);
  if (record?.version !== 1 || !record.iv || !record.ciphertext) return record;
  const key = await tokenStorageKey(secret);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: decodeB64url(record.iv) }, key, decodeB64url(record.ciphertext)
  );
  return JSON.parse(new TextDecoder().decode(plaintext));
}
async function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function cookieValue(request, name) {
  const prefix = name + "=";
  const item = (request.headers.get("Cookie") || "").split(";").map(x => x.trim()).find(x => x.startsWith(prefix));
  if (!item) return "";
  try { return decodeURIComponent(item.slice(prefix.length)); } catch { return ""; }
}
function cookie(name, value, maxAge) {
  return name + "=" + encodeURIComponent(value) +
    "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" + maxAge;
}
function redirect(url, cookies = []) {
  const headers = new Headers({ Location: url, "Cache-Control": "no-store" });
  for (const item of cookies) headers.append("Set-Cookie", item);
  return new Response(null, { status: 302, headers });
}
function randomToken(size = 32) {
  return b64url(crypto.getRandomValues(new Uint8Array(size)));
}
function safeNext(value) {
  return typeof value === "string" && value.startsWith("/mymusic/") &&
    !value.startsWith("//") && !value.includes("\\") ? value : "/mymusic/youtube-studio.html";
}
function ready(env, includeApiKey = false) {
  if (!env.SOCIAL_KV || !env.AUTH_SESSION_SECRET || !env.YOUTUBE_CLIENT_ID || !env.YOUTUBE_CLIENT_SECRET) {
    return "يلزم إعداد SOCIAL_KV وAUTH_SESSION_SECRET وYOUTUBE_CLIENT_ID وYOUTUBE_CLIENT_SECRET في Cloudflare.";
  }
  if (String(env.AUTH_SESSION_SECRET).length < 32) return "يجب أن يكون AUTH_SESSION_SECRET بطول 32 حرفًا على الأقل.";
  if (includeApiKey && !env.YOUTUBE_API_KEY) return "يلزم إعداد YOUTUBE_API_KEY للبحث عن القنوات العامة.";
  return "";
}
async function createSession(sub, secret) {
  const payload = b64url(new TextEncoder().encode(JSON.stringify({ sub, exp: Date.now() + SESSION_SECONDS * 1000 })));
  return payload + "." + await hmac(payload, secret);
}
async function readSession(request, secret) {
  const raw = cookieValue(request, SESSION_COOKIE);
  const parts = raw.split(".");
  if (parts.length !== 2 || !(await safeEqual(await hmac(parts[0], secret), parts[1]))) return null;
  try {
    const session = JSON.parse(new TextDecoder().decode(decodeB64url(parts[0])));
    return session.sub && session.exp > Date.now() ? session : null;
  } catch { return null; }
}
async function googleToken(body) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || "تعذر إكمال تفويض Google.");
  }
  return data;
}
async function googleUser(accessToken) {
  const response = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: "Bearer " + accessToken, Accept: "application/json" }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.sub) throw new Error("تعذر التحقق من حساب Google.");
  return { sub: String(data.sub), email: data.email || "", name: data.name || "", picture: data.picture || "" };
}
async function youtubeRequest(path, accessToken) {
  const url = new URL("https://youtube.googleapis.com/youtube/v3/" + path);
  const response = await fetch(url, { headers: { Authorization: "Bearer " + accessToken, Accept: "application/json" } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || "تعذر جلب بيانات YouTube.");
  return data;
}
async function publicRequest(path, apiKey) {
  const url = new URL("https://youtube.googleapis.com/youtube/v3/" + path);
  url.searchParams.set("key", apiKey);
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || "تعذر جلب القناة العامة.");
  return data;
}
async function publicRateLimit(request, env, limit = 12) {
  if (!env.SOCIAL_KV) return true;
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip)));
  const key = "mymusic:youtube:public:" + [...digest].map(b => b.toString(16).padStart(2, "0")).join("");
  const count = Number(await env.SOCIAL_KV.get(key) || 0);
  if (count >= limit) return false;
  await env.SOCIAL_KV.put(key, String(count + 1), { expirationTtl: 600 });
  return true;
}
async function accessFor(sub, env) {
  const key = "mymusic:youtube:account:" + sub;
  const raw = await env.SOCIAL_KV.get(key);
  if (!raw) throw new Error("حساب YouTube غير مربوط. أعد تسجيل الدخول واختر القناة.");
  const account = await openAccount(raw, env.AUTH_SESSION_SECRET);
  if (account.expires_at > Date.now() + 90000 && account.access_token) return { account, accessToken: account.access_token };
  if (!account.refresh_token) throw new Error("انتهت جلسة Google. أعد ربط قناة YouTube.");
  const refreshed = await googleToken({
    client_id: env.YOUTUBE_CLIENT_ID,
    client_secret: env.YOUTUBE_CLIENT_SECRET,
    refresh_token: account.refresh_token,
    grant_type: "refresh_token"
  });
  account.access_token = refreshed.access_token;
  account.expires_at = Date.now() + Math.max(60, Number(refreshed.expires_in || 3600) - 60) * 1000;
  await env.SOCIAL_KV.put(key, await sealAccount(account, env.AUTH_SESSION_SECRET));
  return { account, accessToken: account.access_token };
}
function channelShape(item) {
  const id = item.id;
  const snippet = item.snippet || {};
  const details = item.contentDetails || {};
  const stats = item.statistics || {};
  return {
    channelId: id,
    title: snippet.title || "قناة YouTube",
    description: (snippet.description || "").slice(0, 500),
    customUrl: snippet.customUrl || "",
    thumbnail: snippet.thumbnails?.high?.url || snippet.thumbnails?.medium?.url || snippet.thumbnails?.default?.url || "",
    uploadsPlaylistId: details.relatedPlaylists?.uploads || "",
    subscribers: stats.subscriberCount || null,
    videoCount: stats.videoCount || null,
    viewCount: stats.viewCount || null,
    channelUrl: "https://www.youtube.com/channel/" + encodeURIComponent(id)
  };
}
function videoShape(item) {
  const snippet = item.snippet || {};
  const videoId = item.contentDetails?.videoId || snippet.resourceId?.videoId;
  if (!videoId) return null;
  return {
    videoId,
    title: snippet.title || "فيديو YouTube",
    description: (snippet.description || "").slice(0, 500),
    publishedAt: snippet.publishedAt || "",
    thumbnail: snippet.thumbnails?.high?.url || snippet.thumbnails?.medium?.url || snippet.thumbnails?.default?.url || "",
    videoUrl: "https://www.youtube.com/watch?v=" + encodeURIComponent(videoId),
    embedUrl: "https://www.youtube.com/embed/" + encodeURIComponent(videoId)
  };
}
async function ownedChannels(accessToken) {
  const data = await youtubeRequest("channels?part=snippet%2CcontentDetails%2Cstatistics&mine=true&maxResults=50", accessToken);
  return (data.items || []).map(channelShape);
}
async function ownedPlaylists(accessToken) {
  const data = await youtubeRequest("playlists?part=snippet%2CcontentDetails&mine=true&maxResults=50", accessToken);
  return (data.items || []).map(item => ({
    playlistId: item.id,
    title: item.snippet?.title || "قائمة تشغيل",
    itemCount: item.contentDetails?.itemCount || 0,
    thumbnail: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || ""
  }));
}
async function uploads(accessToken, playlistId, pageToken = "") {
  const params = new URLSearchParams({ part: "snippet,contentDetails", playlistId, maxResults: "50" });
  if (pageToken) params.set("pageToken", pageToken);
  const data = await youtubeRequest("playlistItems?" + params.toString(), accessToken);
  return {
    items: (data.items || []).map(videoShape).filter(Boolean),
    nextPageToken: data.nextPageToken || null,
    totalResults: data.pageInfo?.totalResults || null
  };
}
async function publicChannel(channelId, apiKey, pageToken = "") {
  const data = await publicRequest("channels?part=snippet%2CcontentDetails%2Cstatistics&id=" + encodeURIComponent(channelId), apiKey);
  const item = (data.items || [])[0];
  if (!item) throw new Error("لم نعثر على القناة أو أنها غير عامة.");
  const channel = channelShape(item);
  const [list, videos] = await Promise.all([
    publicRequest("playlists?part=snippet%2CcontentDetails&channelId=" + encodeURIComponent(channelId) + "&maxResults=20", apiKey),
    channel.uploadsPlaylistId ? publicRequest("playlistItems?part=snippet%2CcontentDetails&playlistId=" + encodeURIComponent(channel.uploadsPlaylistId) + "&maxResults=50" + (pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : ""), apiKey) : Promise.resolve({ items: [] })
  ]);
  return {
    channel,
    playlists: (list.items || []).map(p => ({
      playlistId: p.id, title: p.snippet?.title || "قائمة تشغيل",
      itemCount: p.contentDetails?.itemCount || 0,
      thumbnail: p.snippet?.thumbnails?.medium?.url || p.snippet?.thumbnails?.default?.url || ""
    })),
    library: {
      items: (videos.items || []).map(videoShape).filter(Boolean),
      nextPageToken: videos.nextPageToken || null,
      totalResults: videos.pageInfo?.totalResults || null
    }
  };
}
async function publicPlaylist(playlistId, apiKey, pageToken = "") {
  const params = new URLSearchParams({ part: "snippet,contentDetails", playlistId, maxResults: "50" });
  if (pageToken) params.set("pageToken", pageToken);
  const data = await publicRequest("playlistItems?" + params.toString(), apiKey);
  return {
    items: (data.items || []).map(videoShape).filter(Boolean),
    nextPageToken: data.nextPageToken || null,
    totalResults: data.pageInfo?.totalResults || null
  };
}

export async function onRequest({ request, env }) {
  if (request.method !== "GET" && request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const url = new URL(request.url);
  const action = (url.searchParams.get("action") || "me").toLowerCase();
  if (action !== "logout" && request.method !== "GET") return json({ error: "Method not allowed." }, 405);
  const clearState = cookie(STATE_COOKIE, "", 0);
  const clearSession = cookie(SESSION_COOKIE, "", 0);

  if (action === "start") {
    const issue = ready(env);
    if (issue) return json({ error: issue }, 503);
    if (!env.SOCIAL_KV) return json({ error: "يلزم ربط SOCIAL_KV لتفعيل حماية حصص البحث العام." }, 503);
    if (url.hostname !== "mymusic-egypt.pages.dev") {
      const target = new URL(ORIGIN + "/api/mymusic-youtube");
      target.searchParams.set("action", "start");
      target.searchParams.set("next", safeNext(url.searchParams.get("next")));
      return redirect(target.toString());
    }
    const state = randomToken(32);
    const verifier = randomToken(48);
    const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
    await env.SOCIAL_KV.put("mymusic:youtube:oauth-state:" + state, await sealAccount({
      verifier, next: safeNext(url.searchParams.get("next")), createdAt: Date.now()
    }, env.AUTH_SESSION_SECRET), { expirationTtl: 600 });
    const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    auth.searchParams.set("client_id", env.YOUTUBE_CLIENT_ID);
    auth.searchParams.set("redirect_uri", REDIRECT_URI);
    auth.searchParams.set("response_type", "code");
    auth.searchParams.set("scope", "openid email profile https://www.googleapis.com/auth/youtube.readonly");
    auth.searchParams.set("access_type", "offline");
    auth.searchParams.set("include_granted_scopes", "true");
    auth.searchParams.set("prompt", "select_account consent");
    auth.searchParams.set("state", state);
    auth.searchParams.set("code_challenge", challenge);
    auth.searchParams.set("code_challenge_method", "S256");
    return redirect(auth.toString(), [cookie(STATE_COOKIE, state, 600)]);
  }

  if (action === "callback") {
    if (url.hostname !== "mymusic-egypt.pages.dev") return json({ error: "يجب إكمال التفويض على النطاق الرسمي لـ MyMusic." }, 400);
    const state = url.searchParams.get("state") || "";
    const savedState = cookieValue(request, STATE_COOKIE);
    const stored = state ? await env.SOCIAL_KV?.get("mymusic:youtube:oauth-state:" + state) : null;
    const clear = [clearState];
    if (!state || !savedState || !(await safeEqual(state, savedState)) || !stored) {
      return redirect(ORIGIN + "/mymusic/youtube-studio.html?youtube_error=state", clear);
    }
    await env.SOCIAL_KV.delete("mymusic:youtube:oauth-state:" + state);
    let pending;
    try { pending = await openAccount(stored, env.AUTH_SESSION_SECRET); }
    catch { return redirect(ORIGIN + "/mymusic/youtube-studio.html?youtube_error=state", clear); }
    if (url.searchParams.get("error")) {
      return redirect(ORIGIN + safeNext(pending.next) + "?youtube_error=consent", clear);
    }
    const code = url.searchParams.get("code") || "";
    if (!code) return redirect(ORIGIN + safeNext(pending.next) + "?youtube_error=code", clear);
    try {
      const tokens = await googleToken({
        code,
        client_id: env.YOUTUBE_CLIENT_ID,
        client_secret: env.YOUTUBE_CLIENT_SECRET,
        redirect_uri: REDIRECT_URI,
        grant_type: "authorization_code",
        code_verifier: pending.verifier
      });
      const user = await googleUser(tokens.access_token);
      const key = "mymusic:youtube:account:" + user.sub;
      const previous = await env.SOCIAL_KV.get(key);
      const old = previous ? await openAccount(previous, env.AUTH_SESSION_SECRET) : {};
      const account = {
        user,
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token || old.refresh_token || "",
        expires_at: Date.now() + Math.max(60, Number(tokens.expires_in || 3600) - 60) * 1000,
        connected_at: old.connected_at || new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      await env.SOCIAL_KV.put(key, await sealAccount(account, env.AUTH_SESSION_SECRET));
      const session = await createSession(user.sub, env.AUTH_SESSION_SECRET);
      return redirect(ORIGIN + safeNext(pending.next) + "?youtube=connected", [
        cookie(SESSION_COOKIE, session, SESSION_SECONDS), ...clear
      ]);
    } catch {
      return redirect(ORIGIN + "/mymusic/youtube-studio.html?youtube_error=oauth", clear);
    }
  }

  if (action === "public-search") {
    const issue = env.YOUTUBE_API_KEY ? "" : "يلزم إعداد YOUTUBE_API_KEY للبحث عن القنوات العامة.";
    if (issue) return json({ error: issue }, 503);
    if (!env.SOCIAL_KV) return json({ error: "يلزم ربط SOCIAL_KV لتفعيل حماية حصص البحث العام." }, 503);
    if (!(await publicRateLimit(request, env, 10))) return json({ error: "وصلت إلى حد البحث المؤقت. انتظر قليلًا ثم أعد المحاولة." }, 429);
    const q = (url.searchParams.get("q") || "").trim().slice(0, 160);
    if (!q) return json({ error: "اكتب اسم القناة أو رابطها." }, 400);
    try {
      const handle = q.match(/youtube\.com\/@([A-Za-z0-9._-]+)/i)?.[1] || (q.startsWith("@") ? q.slice(1) : "");
      const channelId = q.match(/youtube\.com\/channel\/(UC[\w-]+)/i)?.[1] || "";
      let items = [];
      if (channelId) {
        const d = await publicRequest("channels?part=snippet%2CcontentDetails%2Cstatistics&id=" + encodeURIComponent(channelId), env.YOUTUBE_API_KEY);
        items = (d.items || []).map(channelShape);
      } else if (handle) {
        const d = await publicRequest("channels?part=snippet%2CcontentDetails%2Cstatistics&forHandle=" + encodeURIComponent(handle), env.YOUTUBE_API_KEY);
        items = (d.items || []).map(channelShape);
      } else {
        const d = await publicRequest("search?part=snippet&type=channel&maxResults=10&q=" + encodeURIComponent(q), env.YOUTUBE_API_KEY);
        items = (d.items || []).map(x => ({
          channelId: x.id?.channelId || "",
          title: x.snippet?.title || "قناة YouTube",
          description: (x.snippet?.description || "").slice(0, 250),
          thumbnail: x.snippet?.thumbnails?.medium?.url || x.snippet?.thumbnails?.default?.url || "",
          channelUrl: "https://www.youtube.com/channel/" + encodeURIComponent(x.id?.channelId || "")
        })).filter(x => x.channelId);
      }
      return json({ items });
    } catch (error) { return json({ error: String(error.message || "تعذر البحث عن القناة.").slice(0, 240) }, 502); }
  }

  if (action === "public-channel") {
    const issue = env.YOUTUBE_API_KEY ? "" : "يلزم إعداد YOUTUBE_API_KEY للبحث عن القنوات العامة.";
    if (issue) return json({ error: issue }, 503);
    if (!env.SOCIAL_KV) return json({ error: "يلزم ربط SOCIAL_KV لتفعيل حماية حصص البحث العام." }, 503);
    if (!(await publicRateLimit(request, env, 30))) return json({ error: "وصلت إلى حد استعراض القنوات المؤقت. انتظر قليلًا ثم أعد المحاولة." }, 429);
    const channelId = url.searchParams.get("channelId") || "";
    if (!/^UC[\w-]{15,}$/.test(channelId)) return json({ error: "معرّف القناة غير صحيح." }, 400);
    try { return json(await publicChannel(channelId, env.YOUTUBE_API_KEY, url.searchParams.get("pageToken") || "")); }
    catch (error) { return json({ error: String(error.message || "تعذر تحميل القناة.").slice(0, 240) }, 502); }
  }

  if (action === "public-playlist") {
    const issue = env.YOUTUBE_API_KEY ? "" : "يلزم إعداد YOUTUBE_API_KEY للبحث عن القنوات العامة.";
    if (issue) return json({ error: issue }, 503);
    if (!env.SOCIAL_KV) return json({ error: "يلزم ربط SOCIAL_KV لتفعيل حماية حصص البحث العام." }, 503);
    if (!(await publicRateLimit(request, env, 30))) return json({ error: "وصلت إلى حد استعراض القوائم المؤقت. انتظر قليلًا ثم أعد المحاولة." }, 429);
    const playlistId = url.searchParams.get("playlistId") || "";
    if (!/^[\w-]{8,}$/.test(playlistId)) return json({ error: "معرّف قائمة التشغيل غير صحيح." }, 400);
    try {
      return json(await publicPlaylist(playlistId, env.YOUTUBE_API_KEY, url.searchParams.get("pageToken") || ""));
    } catch (error) { return json({ error: String(error.message || "تعذر تحميل قائمة التشغيل.").slice(0, 240) }, 502); }
  }

  if (action === "logout") {
    if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
    const session = await readSession(request, env.AUTH_SESSION_SECRET || "");
    if (session && env.SOCIAL_KV) {
      const key = "mymusic:youtube:account:" + session.sub;
      try {
        const raw = await env.SOCIAL_KV.get(key);
        const account = raw ? await openAccount(raw, env.AUTH_SESSION_SECRET || "") : null;
        const token = account?.refresh_token || account?.access_token || "";
        if (token) {
          await fetch("https://oauth2.googleapis.com/revoke", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ token })
          });
        }
      } catch {}
      await env.SOCIAL_KV.delete(key);
    }
    return json({ success: true }, 200, { "Set-Cookie": [clearSession, clearState] });
  }

  const session = await readSession(request, env.AUTH_SESSION_SECRET || "");
  if (!session) return json({ connected: false }, 200);
  if (action === "me" || action === "channels") {
    try {
      const { account, accessToken } = await accessFor(session.sub, env);
      const channels = await ownedChannels(accessToken);
      return json({ connected: true, user: { name: account.user?.name || "", email: account.user?.email || "", picture: account.user?.picture || "" }, channels });
    } catch (error) { return json({ connected: false, error: String(error.message || "تعذر قراءة الحساب.").slice(0, 240) }, 200); }
  }

  if (action === "library") {
    const channelId = url.searchParams.get("channelId") || "";
    try {
      const { accessToken } = await accessFor(session.sub, env);
      const channels = await ownedChannels(accessToken);
      const channel = channels.find(item => item.channelId === channelId);
      if (!channel || !channel.uploadsPlaylistId) return json({ error: "القناة المختارة غير موجودة في حسابك أو لا تحتوي قائمة رفع متاحة." }, 404);
      const [library, playlists] = await Promise.all([
        uploads(accessToken, channel.uploadsPlaylistId, url.searchParams.get("pageToken") || ""),
        ownedPlaylists(accessToken)
      ]);
      return json({ channel, library, playlists });
    } catch (error) { return json({ error: String(error.message || "تعذر تحميل مكتبة القناة.").slice(0, 240) }, 502); }
  }

  if (action === "owned-playlist") {
    const playlistId = url.searchParams.get("playlistId") || "";
    if (!/^[\w-]{8,}$/.test(playlistId)) return json({ error: "معرّف قائمة التشغيل غير صحيح." }, 400);
    try {
      const { accessToken } = await accessFor(session.sub, env);
      const playlists = await ownedPlaylists(accessToken);
      if (!playlists.some(item => item.playlistId === playlistId)) return json({ error: "قائمة التشغيل لا تخص القناة المرتبطة بهذا الحساب." }, 403);
      return json(await uploads(accessToken, playlistId, url.searchParams.get("pageToken") || ""));
    } catch (error) { return json({ error: String(error.message || "تعذر تحميل قائمة التشغيل.").slice(0, 240) }, 502); }
  }

  return json({ error: "إجراء غير مدعوم." }, 400);
}
