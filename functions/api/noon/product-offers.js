const BASE_URL = "https://noon-api-gateway.noon.partners";
const USER_AGENT = "StreamWallet/1.0.0";
const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: HEADERS });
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

function sessionCookie(headers) {
  const cookies = typeof headers.getSetCookie === "function"
    ? headers.getSetCookie()
    : [headers.get("set-cookie") || ""];
  return cookies.map(value => value.split(";")[0].trim()).filter(Boolean).join("; ");
}

async function responseError(response) {
  const body = await response.text();
  let message = "Noon API request failed";
  try {
    const data = JSON.parse(body);
    message = data.message || data.error || data.rpcStatus?.message || message;
  } catch {}
  return { status: response.status, message: message.slice(0, 300) };
}

async function authenticate(credentials) {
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
    const error = await responseError(response);
    throw new Error("Noon authentication failed (" + error.status + "): " + error.message);
  }
  const cookie = sessionCookie(response.headers);
  if (!cookie) throw new Error("Noon login did not return a session cookie");
  return cookie;
}

function isAllowedOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try {
    return new Set([
      "streamwallet-eg.com",
      "www.streamwallet-eg.com",
      "mymusic-3k6.pages.dev"
    ]).has(new URL(origin).hostname);
  } catch {
    return false;
  }
}

function normalizeOffer(offer) {
  const price = offer && offer.price && typeof offer.price.amount === "number"
    ? { amount: offer.price.amount, currency: offer.price.currency || null }
    : null;
  const stock = Number.isFinite(offer?.active_net_stock) ? offer.active_net_stock : null;
  const issues = Array.isArray(offer?.offer_issues) ? offer.offer_issues : [];
  return {
    offer_code: offer?.offer_code || null,
    country_code: offer?.country_code || null,
    business_model: offer?.business_model || null,
    price,
    is_active: offer?.is_active === true,
    active_net_stock: stock,
    live_status: offer?.live_status === true,
    offer_issues: issues,
    availability: offer?.is_active === true &&
      offer?.live_status === true &&
      price !== null &&
      stock !== null &&
      stock > 0
  };
}

export async function onRequest({ request, env }) {
  if (request.method !== "GET") {
    return json({ ok: false, error: "Method not allowed" }, 405);
  }
  if (!isAllowedOrigin(request)) {
    return json({ ok: false, error: "Origin not allowed" }, 403);
  }

  const url = new URL(request.url);
  const partnerSku = (url.searchParams.get("partner_sku") || "").trim();
  const country = (url.searchParams.get("country_code") || "").trim().toLowerCase();

  if (!partnerSku || partnerSku.length > 120 || !/^[A-Za-z0-9._-]+$/.test(partnerSku)) {
    return json({
      ok: false,
      error: "A valid partner_sku query parameter is required."
    }, 400);
  }
  if (country && !/^[a-z]{2}$/.test(country)) {
    return json({ ok: false, error: "country_code must be a two-letter country code." }, 400);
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
    const cookie = await authenticate(credentials);
    const endpoint = BASE_URL + "/offer/v1/product/" + encodeURIComponent(partnerSku);
    const upstream = await fetch(endpoint, {
      method: "GET",
      headers: {
        "accept": "application/json",
        "user-agent": USER_AGENT,
        "cookie": cookie
      }
    });

    if (!upstream.ok) {
      const error = await responseError(upstream);
      return json({
        ok: false,
        configured: true,
        source: "noon",
        error: "Noon product-offers request failed.",
        upstreamStatus: error.status,
        details: error.message
      }, 502);
    }

    const data = await upstream.json();
    const rawOffers = Array.isArray(data.offers) ? data.offers : [];
    const offers = rawOffers.map(normalizeOffer);
    const filteredOffers = country
      ? offers.filter(offer => String(offer.country_code || "").toLowerCase() === country)
      : offers;

    return json({
      ok: true,
      configured: true,
      source: "noon",
      fetchedAt: new Date().toISOString(),
      product: {
        partner_sku: data.partner_sku || partnerSku,
        sku: data.sku || null,
        title: data.title || null,
        brand: data.brand || null
      },
      filters: { country_code: country || null },
      offer_count: filteredOffers.length,
      offers: filteredOffers
    });
  } catch (error) {
    return json({
      ok: false,
      configured: true,
      error: "Unable to complete the Noon product-offers request.",
      details: String(error?.message || "Unknown error").slice(0, 300)
    }, 502);
  }
}
