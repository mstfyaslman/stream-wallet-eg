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
 * POST /api/payments/paypal/capture
 * Body: { orderId: string }
 * Captures only an order belonging to the signed-in user and validates the
 * PayPal order amount/currency before accepting a sandbox capture record.
 */
export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ status: "method_not_allowed" }, 405);
  if (request.headers.get("Origin") !== new URL(request.url).origin) return json({ status: "origin_not_allowed" }, 403);
  if (env.PAYPAL_CHECKOUT_ENABLED !== "true" || env.PAYPAL_ENVIRONMENT !== "sandbox") {
    return json({ enabled: false, status: "checkout_disabled", environment: "sandbox" }, 503);
  }
  const user = await verifySession(request, env);
  if (!user) return json({ status: "authentication_required" }, 401);
  if (!env.DB || typeof env.DB.prepare !== "function") return json({ status: "database_unavailable" }, 503);

  let input;
  try { input = await request.json(); } catch { return json({ status: "invalid_json" }, 400); }
  const orderId = typeof input?.orderId === "string" ? input.orderId.trim() : "";
  if (!/^[A-Z0-9-]{8,64}$/.test(orderId)) return json({ status: "invalid_order_id" }, 400);

  try {
    const row = await env.DB.prepare(
      `SELECT id, provider_order_id, amount_minor, currency, status
       FROM payment_orders WHERE provider = 'paypal' AND provider_order_id = ? AND customer_ref = ?`
    ).bind(orderId, String(user.id)).first();
    if (!row) return json({ status: "order_not_found" }, 404);
    if (row.status === "captured") return json({ status: "already_captured", paid: false }, 409);
    if (row.status !== "pending" || row.currency !== "EGP") return json({ status: "order_not_capturable" }, 409);

    const token = await paypalToken(env);
    const details = await paypalRequest(env, token, "/v2/checkout/orders/" + encodeURIComponent(orderId), "GET");
    if (details.status !== "APPROVED") return json({ status: "buyer_approval_required" }, 409);
    const unit = details.purchase_units?.find(value => value.custom_id === row.id || value.reference_id === row.id);
    const amount = unit?.amount;
    if (!amount || amount.currency_code !== row.currency || amount.value !== money(Number(row.amount_minor))) {
      return json({ status: "order_amount_mismatch" }, 409);
    }

    const captured = await paypalRequest(env, token, "/v2/checkout/orders/" + encodeURIComponent(orderId) + "/capture", "POST", {}, "cap_" + row.id);
    const captureUnit = captured.purchase_units?.find(value => value.custom_id === row.id || value.reference_id === row.id);
    const capture = captureUnit?.payments?.captures?.find(value => value.status === "COMPLETED");
    if (captured.status !== "COMPLETED" || !capture ||
        capture.amount?.currency_code !== row.currency ||
        capture.amount?.value !== money(Number(row.amount_minor))) {
      return json({ status: "capture_not_confirmed", paid: false }, 409);
    }

    const now = new Date().toISOString();
    const update = await env.DB.prepare(
      `UPDATE payment_orders SET provider_capture_id = ?, status = 'captured',
       captured_at = ?, updated_at = ? WHERE id = ? AND customer_ref = ? AND status = 'pending'`
    ).bind(capture.id, now, now, row.id, String(user.id)).run();
    const changed = Number(update?.meta?.changes ?? update?.changes ?? 0);
    if (changed !== 1) return json({ status: "capture_record_conflict", paid: false }, 409);

    return json({
      status: "sandbox_payment_captured",
      paid: false,
      environment: "sandbox",
      orderId,
      captureId: capture.id,
      amount: capture.amount.value,
      currency: capture.amount.currency_code,
      message: "تم تسجيل تحصيل تجريبي فقط؛ لا يُضاف رصيد ولا تُفعّل خدمة."
    }, 200);
  } catch (error) {
    return json({ status: "capture_failed", paid: false }, 502);
  }
}
