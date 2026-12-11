const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff"
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: HEADERS });

function constantTimeHexEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
  let mismatch = 0;
  for (let i = 0; i < left.length; i += 1) mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return mismatch === 0;
}

async function sign(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/*
 * XPay Pages Function: POST /api/payments/xpay/webhook
 * Verifies the raw-body HMAC signature and 5-minute replay window.
 * It deliberately does NOT fulfill orders or change wallet balances:
 * durable event deduplication and the approved payment ledger must be
 * connected before this endpoint can acknowledge events with 2xx.
 */
export async function onRequest({ request, env }) {
  if (request.method !== "POST") {
    return json({ provider: "xpay", status: "method_not_allowed" }, 405);
  }

  const secret = env.XPAY_WEBHOOK_SECRET;
  if (!secret) {
    return json({ provider: "xpay", status: "webhook_secret_missing" }, 503);
  }

  const rawBody = await request.text();
  const header = request.headers.get("XPay-Signature") || "";
  const parts = Object.fromEntries(header.split(",").map((part) => {
    const separator = part.indexOf("=");
    return separator < 0
      ? [part.trim(), ""]
      : [part.slice(0, separator).trim(), part.slice(separator + 1).trim()];
  }));

  const timestamp = Number(parts.t);
  const received = parts.v1 || "";
  if (!Number.isSafeInteger(timestamp) || !/^[a-f0-9]{64}$/i.test(received)) {
    return json({ provider: "xpay", status: "invalid_signature_header" }, 400);
  }

  if (Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300) {
    return json({ provider: "xpay", status: "stale_signature" }, 400);
  }

  const expected = await sign(secret, `${timestamp}.${rawBody}`);
  if (!constantTimeHexEqual(expected, received.toLowerCase())) {
    return json({ provider: "xpay", status: "signature_mismatch" }, 400);
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return json({ provider: "xpay", status: "invalid_json" }, 400);
  }

  if (!event || typeof event.id !== "string" || typeof event.type !== "string") {
    return json({ provider: "xpay", status: "invalid_event" }, 400);
  }

  // Fail closed until durable event deduplication and payment fulfillment exist.
  return json({
    provider: "xpay",
    signatureVerified: true,
    eventId: event.id,
    status: "verified_but_processing_not_enabled",
    message: "Webhook signature is valid; no wallet balance or order was changed."
  }, 503);
}
