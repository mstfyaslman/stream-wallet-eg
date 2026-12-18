const COOKIE = "mm_auth";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

function getCookie(request, name) {
  const raw = request.headers.get("Cookie") || "";
  const item = raw.split(";").map(v => v.trim()).find(v => v.startsWith(name + "="));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : "";
}

function decode64(value) {
  value = value.replace(/-/g, "+").replace(/_/g, "/");
  while (value.length % 4) value += "=";
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}

async function verifySession(request, env) {
  const secret = env.AUTH_SESSION_SECRET;
  const raw = getCookie(request, COOKIE);
  if (!secret || !raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 2) return null;
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["verify"]
  );
  const signature = decode64(parts[1]);
  const valid = await crypto.subtle.verify(
    "HMAC", key, signature, new TextEncoder().encode(parts[0])
  );
  if (!valid) return null;
  try {
    const session = JSON.parse(new TextDecoder().decode(decode64(parts[0])));
    if (!session.exp || session.exp < Date.now() || !session.user?.id) return null;
    return session.user;
  } catch {
    return null;
  }
}

async function paypalToken(env) {
  if (env.PAYPAL_ENVIRONMENT !== "sandbox") throw new Error("sandbox_only");
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET) throw new Error("credentials_missing");
  const response = await fetch("https://api-m.sandbox.paypal.com/v1/oauth2/token", {
    method: "POST",
    headers: {
      authorization: "Basic " + btoa(env.PAYPAL_CLIENT_ID + ":" + env.PAYPAL_CLIENT_SECRET),
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json"
    },
    body: "grant_type=client_credentials"
  });
  if (!response.ok) throw new Error("paypal_oauth_failed");
  const data = await response.json();
  if (!data.access_token) throw new Error("paypal_oauth_invalid");
  return data.access_token;
}

async function paypalRequest(env, token, path, method, body, requestId) {
  const response = await fetch("https://api-m.sandbox.paypal.com" + path, {
    method,
    headers: {
      authorization: "Bearer " + token,
      "content-type": "application/json",
      accept: "application/json",
      ...(requestId ? { "PayPal-Request-Id": requestId } : {})
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error("paypal_api_error");
    error.status = response.status;
    throw error;
  }
  return data;
}

function money(minor) {
  return (minor / 100).toFixed(2);
}

/*
 * POST /api/payments/paypal/orders
 * Body: { serviceRef: string }
 * Requires a valid Stream session, D1 payment_catalog entry, and explicit
 * PAYPAL_CHECKOUT_ENABLED=true. Sandbox only; no browser-supplied prices.
 */
export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ status: "method_not_allowed" }, 405);
  if (request.headers.get("Origin") !== new URL(request.url).origin) return json({ status: "origin_not_allowed" }, 403);
  if (env.PAYPAL_CHECKOUT_ENABLED !== "true" || env.PAYPAL_ENVIRONMENT !== "sandbox") {
    return json({ enabled: false, status: "checkout_disabled", environment: "sandbox" }, 503);
  }
  const user = await verifySession(request, env);
  if (!user) return json({ status: "authentication_required" }, 401);
  if (!env.DB || typeof env.DB.prepare !== "function") {
    return json({ status: "database_unavailable" }, 503);
  }

  let input;
  try { input = await request.json(); } catch { return json({ status: "invalid_json" }, 400); }
  const serviceRef = typeof input?.serviceRef === "string" ? input.serviceRef.trim() : "";
  const idempotencyKey = request.headers.get("Idempotency-Key") || "";
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(serviceRef) ||
      !/^[a-zA-Z0-9_-]{12,100}$/.test(idempotencyKey)) {
    return json({ status: "invalid_request" }, 400);
  }

  let localId = null;
  try {
    const existing = await env.DB.prepare(
      "SELECT id, provider_order_id, status FROM payment_orders WHERE idempotency_key = ? AND customer_ref = ?"
    ).bind(idempotencyKey, String(user.id)).first();
    if (existing?.provider_order_id) {
      return json({ id: existing.provider_order_id, status: existing.status, reused: true });
    }
    if (existing) return json({ status: "order_initialization_incomplete" }, 409);

    const item = await env.DB.prepare(
      "SELECT service_ref, title, amount_minor, currency FROM payment_catalog WHERE service_ref = ? AND active = 1"
    ).bind(serviceRef).first();
    if (!item || item.currency !== "EGP" || !Number.isSafeInteger(Number(item.amount_minor)) || Number(item.amount_minor) <= 0) {
      return json({ status: "service_unavailable_or_unpriced" }, 404);
    }

    localId = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO payment_orders
       (id, provider, environment, customer_ref, service_ref, idempotency_key,
        amount_minor, currency, status, created_at, updated_at)
       VALUES (?, 'paypal', 'sandbox', ?, ?, ?, ?, 'EGP', 'pending', ?, ?)`
    ).bind(localId, String(user.id), serviceRef, idempotencyKey, Number(item.amount_minor), now, now).run();

    const token = await paypalToken(env);
    const order = await paypalRequest(env, token, "/v2/checkout/orders", "POST", {
      intent: "CAPTURE",
      purchase_units: [{
        reference_id: localId,
        custom_id: localId,
        invoice_id: localId,
        description: String(item.title).slice(0, 127),
        amount: { currency_code: "EGP", value: money(Number(item.amount_minor)) }
      }],
      application_context: {
        return_url: new URL("/paypal-checkout.html?paypal=return", request.url).toString(),
        cancel_url: new URL("/paypal-checkout.html?paypal=cancel", request.url).toString()
      }
    }, idempotencyKey);

    if (!order.id) throw new Error("paypal_order_id_missing");
    await env.DB.prepare(
      "UPDATE payment_orders SET provider_order_id = ?, updated_at = ? WHERE id = ? AND status = 'pending'"
    ).bind(order.id, new Date().toISOString(), localId).run();

    const approval = Array.isArray(order.links) ? order.links.find(link => link.rel === "payer-action" || link.rel === "approve") : null;
    return json({ id: order.id, status: order.status, approvalUrl: approval?.href || null, environment: "sandbox" }, 201);
  } catch (error) {
    if (localId) {
      try {
        await env.DB.prepare("UPDATE payment_orders SET status = 'failed', failure_code = ?, updated_at = ? WHERE id = ? AND status = 'pending' AND provider_order_id IS NULL")
          .bind(String(error.message || "order_creation_failed").slice(0, 80), new Date().toISOString(), localId).run();
      } catch { /* Preserve the original failure response; reconciliation may be required. */ }
    }
    return json({ status: error.message === "sandbox_only" ? "sandbox_only" : "order_creation_failed", retry: "استخدم مفتاح Idempotency-Key جديدًا بعد فشل التهيئة، ولا تكرر الدفع قبل مراجعة الطلب." }, 502);
  }
}
