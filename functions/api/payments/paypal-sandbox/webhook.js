const HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: HEADERS });

async function getAccessToken(env) {
  const credentials = btoa(env.PAYPAL_CLIENT_ID + ":" + env.PAYPAL_CLIENT_SECRET);
  const response = await fetch("https://api-m.sandbox.paypal.com/v1/oauth2/token", {
    method: "POST",
    headers: {
      authorization: "Basic " + credentials,
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json"
    },
    body: "grant_type=client_credentials"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) throw new Error("PAYPAL_OAUTH_FAILED");
  return data.access_token;
}

function header(request, name) {
  return request.headers.get(name) || request.headers.get(name.toLowerCase()) || "";
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (env.PAYPAL_ENVIRONMENT !== "sandbox") {
    return json({ error: "sandbox_webhook_only" }, 403);
  }
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET || !env.PAYPAL_WEBHOOK_ID) {
    return json({ error: "paypal_webhook_configuration_missing" }, 503);
  }
  if (!env.DB) return json({ error: "database_binding_missing" }, 503);

  const transmission = {
    auth_algo: header(request, "paypal-auth-algo"),
    cert_url: header(request, "paypal-cert-url"),
    transmission_id: header(request, "paypal-transmission-id"),
    transmission_sig: header(request, "paypal-transmission-sig"),
    transmission_time: header(request, "paypal-transmission-time")
  };
  if (Object.values(transmission).some(value => !value)) {
    return json({ error: "paypal_signature_headers_missing" }, 400);
  }

  const rawBody = await request.text();
  if (!rawBody || rawBody.length > 1024 * 1024) return json({ error: "invalid_webhook_body" }, 400);

  let event;
  try { event = JSON.parse(rawBody); } catch { return json({ error: "invalid_json" }, 400); }
  if (!event || typeof event.id !== "string" || typeof event.event_type !== "string") {
    return json({ error: "invalid_paypal_event" }, 400);
  }

  try {
    const accessToken = await getAccessToken(env);
    const verificationResponse = await fetch("https://api-m.sandbox.paypal.com/v1/notifications/verify-webhook-signature", {
      method: "POST",
      headers: {
        authorization: "Bearer " + accessToken,
        "content-type": "application/json",
        accept: "application/json"
      },
      body: JSON.stringify({
        ...transmission,
        webhook_id: env.PAYPAL_WEBHOOK_ID,
        webhook_event: event
      })
    });
    const verification = await verificationResponse.json().catch(() => ({}));
    if (!verificationResponse.ok || verification.verification_status !== "SUCCESS") {
      return json({ error: "paypal_webhook_signature_invalid" }, 400);
    }

    const resource = event.resource && typeof event.resource === "object" ? event.resource : {};
    const related = resource.supplementary_data && resource.supplementary_data.related_ids
      ? resource.supplementary_data.related_ids
      : {};
    const orderId = typeof related.order_id === "string" ? related.order_id : null;
    const captureId = typeof resource.id === "string" && /CAPTURE/.test(event.event_type) ? resource.id : null;
    const payloadHash = await sha256Hex(rawBody);
    const now = new Date().toISOString();

    await env.DB.prepare(
      `INSERT OR IGNORE INTO payment_webhook_events
       (id, provider, provider_event_id, event_type, provider_order_id, provider_capture_id,
        signature_verified, payload_sha256, processing_status, received_at)
       VALUES (?, 'paypal', ?, ?, ?, ?, 1, ?, 'verified', ?)`
    ).bind(crypto.randomUUID(), event.id, event.event_type, orderId, captureId, payloadHash, now).run();

    return json({
      received: true,
      verified: true,
      duplicateSafe: true,
      eventType: event.event_type,
      note: "تم التحقق من توقيع PayPal وحفظ الحدث فقط. لا يتم شحن رصيد أو اعتماد طلب من Webhook هذا."
    }, 200);
  } catch (error) {
    return json({
      error: "paypal_webhook_processing_failed",
      code: error && error.message === "PAYPAL_OAUTH_FAILED" ? "PAYPAL_OAUTH_FAILED" : "PAYPAL_REQUEST_FAILED"
    }, 502);
  }
}
