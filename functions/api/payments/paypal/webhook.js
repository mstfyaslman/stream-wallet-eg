const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff"
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: HEADERS });

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/*
 * PayPal webhook receiver.
 * Verifies the complete original webhook payload with PayPal's official
 * verify-webhook-signature API, then durably records the event in D1.
 * It never marks an order paid, changes a balance, or fulfills a service.
 */
export async function onRequest({ request, env }) {
  if (request.method !== "POST") {
    return json({ provider: "paypal", status: "method_not_allowed" }, 405);
  }

  const clientId = env.PAYPAL_CLIENT_ID;
  const clientSecret = env.PAYPAL_CLIENT_SECRET;
  const webhookId = env.PAYPAL_WEBHOOK_ID;
  if (!clientId || !clientSecret || !webhookId) {
    return json({ provider: "paypal", status: "webhook_configuration_missing" }, 503);
  }

  if (!env.DB || typeof env.DB.prepare !== "function") {
    return json({ provider: "paypal", status: "event_storage_unavailable" }, 503);
  }

  const headers = {
    auth_algo: request.headers.get("paypal-auth-algo") || "",
    cert_url: request.headers.get("paypal-cert-url") || "",
    transmission_id: request.headers.get("paypal-transmission-id") || "",
    transmission_sig: request.headers.get("paypal-transmission-sig") || "",
    transmission_time: request.headers.get("paypal-transmission-time") || ""
  };
  if (Object.values(headers).some((value) => !value)) {
    return json({ provider: "paypal", status: "signature_headers_missing" }, 400);
  }

  const rawBody = await request.text();
  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return json({ provider: "paypal", status: "invalid_json" }, 400);
  }
  if (!event || typeof event.id !== "string" || !event.id.trim() ||
      typeof event.event_type !== "string" || !event.event_type.trim()) {
    return json({ provider: "paypal", status: "invalid_event" }, 400);
  }

  const environment = env.PAYPAL_ENVIRONMENT === "live" ? "live" : "sandbox";
  const apiBase = environment === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";

  try {
    const credentials = btoa(clientId + ":" + clientSecret);
    const tokenResponse = await fetch(apiBase + "/v1/oauth2/token", {
      method: "POST",
      headers: {
        authorization: "Basic " + credentials,
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json"
      },
      body: "grant_type=client_credentials"
    });
    if (!tokenResponse.ok) {
      return json({ provider: "paypal", status: "provider_authentication_failed" }, 502);
    }
    const tokenData = await tokenResponse.json();
    if (!tokenData || typeof tokenData.access_token !== "string" || !tokenData.access_token) {
      return json({ provider: "paypal", status: "invalid_provider_auth_response" }, 502);
    }

    const verifyResponse = await fetch(apiBase + "/v1/notifications/verify-webhook-signature", {
      method: "POST",
      headers: {
        authorization: "Bearer " + tokenData.access_token,
        "content-type": "application/json",
        accept: "application/json"
      },
      body: JSON.stringify({
        ...headers,
        webhook_id: webhookId,
        webhook_event: event
      })
    });
    if (!verifyResponse.ok) {
      return json({ provider: "paypal", status: "signature_verification_unavailable" }, 502);
    }
    const verification = await verifyResponse.json();
    if (verification?.verification_status !== "SUCCESS") {
      return json({ provider: "paypal", status: "signature_verification_failed" }, 400);
    }

    const payloadHash = await sha256Hex(rawBody);
    const receivedAt = new Date().toISOString();
    const resource = event.resource && typeof event.resource === "object" ? event.resource : {};
    const captureId = event.resource_type === "capture" && typeof resource.id === "string"
      ? resource.id
      : null;

    const result = await env.DB.prepare(
      `INSERT OR IGNORE INTO payment_webhook_events
        (id, provider, provider_event_id, event_type, provider_capture_id,
         signature_verified, payload_sha256, processing_status, received_at)
       VALUES (?, 'paypal', ?, ?, ?, 1, ?, 'received', ?)`
    ).bind(
      "paypal_" + event.id,
      event.id,
      event.event_type,
      captureId,
      payloadHash,
      receivedAt
    ).run();

    const inserted = Number(result?.meta?.changes ?? result?.changes ?? 0) > 0;
    if (!inserted) {
      return json({
        provider: "paypal",
        signatureVerified: true,
        eventId: event.id,
        duplicate: true,
        status: "duplicate_event_ignored",
        paymentUpdated: false
      }, 200);
    }

    return json({
      provider: "paypal",
      signatureVerified: true,
      eventId: event.id,
      duplicate: false,
      status: "event_received",
      paymentUpdated: false,
      message: "تم التحقق من إشعار PayPal وحفظه. لم يتم اعتماد الدفع أو تعديل رصيد المحفظة."
    }, 202);
  } catch {
    return json({
      provider: "paypal",
      status: "webhook_processing_unavailable",
      paymentUpdated: false
    }, 503);
  }
}
