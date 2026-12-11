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

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/*
 * POST /api/payments/xpay/webhook
 * Verifies the provider signature, enforces a short replay window, and
 * persists each verified event in D1 with event-id deduplication.
 * Persisting a webhook is NOT proof of payment: no order is marked paid,
 * no wallet balance is changed, and no service is fulfilled here.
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

  if (!event || typeof event.id !== "string" || !event.id.trim() ||
      typeof event.type !== "string" || !event.type.trim()) {
    return json({ provider: "xpay", status: "invalid_event" }, 400);
  }

  if (event.id.length > 255 || event.type.length > 160) {
    return json({ provider: "xpay", status: "event_fields_too_long" }, 400);
  }

  if (!env.DB || typeof env.DB.prepare !== "function") {
    return json({ provider: "xpay", status: "event_storage_unavailable" }, 503);
  }

  try {
    const payloadHash = await sha256Hex(rawBody);
    const receivedAt = new Date().toISOString();
    const result = await env.DB.prepare(
      `INSERT OR IGNORE INTO xpay_webhook_events
        (event_id, event_type, payload_sha256, processing_status, notification_status, received_at)
       VALUES (?, ?, ?, 'received', 'pending', ?)`
    ).bind(event.id, event.type, payloadHash, receivedAt).run();

    const inserted = Number(result?.meta?.changes ?? result?.changes ?? 0) > 0;
    if (!inserted) {
      return json({
        provider: "xpay",
        signatureVerified: true,
        eventId: event.id,
        duplicate: true,
        status: "duplicate_event_ignored",
        paymentUpdated: false
      }, 200);
    }

    return json({
      provider: "xpay",
      signatureVerified: true,
      eventId: event.id,
      duplicate: false,
      status: "event_received",
      notificationStatus: "pending",
      paymentUpdated: false,
      message: "تم حفظ إشعار المزود بأمان. لم يتم اعتماد الدفع أو تعديل رصيد المحفظة."
    }, 202);
  } catch {
    return json({
      provider: "xpay",
      signatureVerified: true,
      eventId: event.id,
      status: "event_storage_failed",
      paymentUpdated: false
    }, 503);
  }
}
