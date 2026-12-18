const BASE_URL = "https://noon-api-gateway.noon.partners";
const USER_AGENT = "StreamWallet/1.0.0";
const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function base64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function pemToArrayBuffer(pem) {
  const normalized = String(pem || "").replace(/\\n/g, "\n");
  const body = normalized
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");
  if (!body) throw new Error("Invalid private key");
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function createJwt(credentials) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const payload = base64url(new TextEncoder().encode(JSON.stringify({
    sub: credentials.key_id,
    iat: now,
    jti: crypto.randomUUID()
  })));
  const signingInput = header + "." + payload;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(credentials.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(signingInput)
  );
  return signingInput + "." + base64url(new Uint8Array(signature));
}

function getCookieHeader(headers) {
  const values = typeof headers.getSetCookie === "function"
    ? headers.getSetCookie()
    : [headers.get("set-cookie") || ""];
  return values
    .map(value => value.split(";")[0].trim())
    .filter(Boolean)
    .join("; ");
}

async function readNoonError(response) {
  const body = await response.text();
  let message = "Noon API request failed";
  try {
    const parsed = JSON.parse(body);
    message = parsed.message || parsed.error || parsed.rpcStatus?.message || message;
  } catch {}
  return { status: response.status, message: message.slice(0, 300) };
}

async function getNoonSession(credentials) {
  const response = await fetch(BASE_URL + "/identity/public/v1/api/login", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "accept": "application/json",
      "user-agent": USER_AGENT
    },
    body: JSON.stringify({
      token: await createJwt(credentials),
      default_project_code: credentials.project_code
    })
  });

  if (!response.ok) {
    const error = await readNoonError(response);
    throw new Error("Noon authentication failed (" + error.status + "): " + error.message);
  }

  const cookie = getCookieHeader(response.headers);
  if (!cookie) throw new Error("Noon authentication succeeded without a session cookie");
  return cookie;
}

export async function onRequest({ request, env }) {
  if (request.method !== "GET") {
    return json({ ok: false, error: "Method not allowed" }, 405);
  }

  const origin = request.headers.get("Origin");
  if (origin) {
    try {
      const originUrl = new URL(origin);
      const allowed = new Set(["streamwallet-eg.com", "www.streamwallet-eg.com", "mymusic-3k6.pages.dev"]);
      if (!allowed.has(originUrl.hostname)) return json({ ok: false, error: "Origin not allowed" }, 403);
    } catch {
      return json({ ok: false, error: "Invalid origin" }, 403);
    }
  }

  if (!env.NOON_SERVICE_ACCOUNT_JSON) {
    return json({
      ok: false,
      configured: false,
      error: "Noon credentials are not configured on the server."
    }, 503);
  }

  let credentials;
  try {
    credentials = JSON.parse(env.NOON_SERVICE_ACCOUNT_JSON);
  } catch {
    return json({ ok: false, configured: false, error: "NOON_SERVICE_ACCOUNT_JSON is not valid JSON." }, 503);
  }

  if (!credentials.key_id || !credentials.private_key || !credentials.project_code) {
    return json({
      ok: false,
      configured: false,
      error: "Noon service account JSON must contain key_id, private_key, and project_code."
    }, 503);
  }

  try {
    const cookie = await getNoonSession(credentials);
    const response = await fetch(BASE_URL + "/content/v1/categories/list", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "accept": "application/json",
        "user-agent": USER_AGENT,
        "cookie": cookie
      },
      body: JSON.stringify({})
    });

    if (!response.ok) {
      const error = await readNoonError(response);
      return json({
        ok: false,
        configured: true,
        upstream: "noon",
        error: "Noon categories request failed.",
        upstreamStatus: error.status,
        details: error.message
      }, 502);
    }

    const data = await response.json();
    return json({
      ok: true,
      configured: true,
      source: "noon",
      fetchedAt: new Date().toISOString(),
      categories: Array.isArray(data.categories) ? data.categories : data
    });
  } catch (error) {
    return json({
      ok: false,
      configured: true,
      error: "Unable to complete the Noon API request.",
      details: String(error?.message || "Unknown error").slice(0, 300)
    }, 502);
  }
}
