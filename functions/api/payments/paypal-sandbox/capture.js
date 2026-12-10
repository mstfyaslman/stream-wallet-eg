const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function accessToken(env) {
  const credentials = btoa(env.PAYPAL_CLIENT_ID + ":" + env.PAYPAL_CLIENT_SECRET);
  const response = await fetch("https://api-m.sandbox.paypal.com/v1/oauth2/token", {
    method: "POST",
    headers: { authorization: "Basic " + credentials, "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: "grant_type=client_credentials"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) throw new Error("PAYPAL_OAUTH_FAILED");
  return data.access_token;
}

function findTestUnit(order) {
  const units = Array.isArray(order.purchase_units) ? order.purchase_units : [];
  return units.find(unit =>
    unit.reference_id === "STREAM-WALLET-SANDBOX-TEST" &&
    unit.amount && unit.amount.currency_code === "USD" && unit.amount.value === "1.00"
  );
}

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (env.PAYPAL_ENVIRONMENT !== "sandbox" || env.PAYPAL_SANDBOX_TEST_ENABLED !== "true") {
    return json({ enabled: false, error: "sandbox_test_disabled" }, 403);
  }
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET || !env.PAYPAL_SANDBOX_TEST_TOKEN) {
    return json({ enabled: false, error: "sandbox_configuration_missing" }, 503);
  }
  const supplied = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!safeEqual(supplied, env.PAYPAL_SANDBOX_TEST_TOKEN)) return json({ error: "unauthorized" }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const orderId = body && typeof body.orderId === "string" ? body.orderId.trim() : "";
  if (!/^[A-Z0-9-]{10,80}$/i.test(orderId)) return json({ error: "invalid_order_id" }, 400);

  try {
    const token = await accessToken(env);
    const base = "https://api-m.sandbox.paypal.com";
    const orderResponse = await fetch(base + "/v2/checkout/orders/" + encodeURIComponent(orderId), {
      headers: { authorization: "Bearer " + token, accept: "application/json" }
    });
    const order = await orderResponse.json().catch(() => ({}));
    if (!orderResponse.ok || !findTestUnit(order)) {
      return json({ error: "order_not_found_or_not_our_fixed_test_order", paypalStatus: orderResponse.status }, 409);
    }
    if (order.status === "COMPLETED") {
      const priorCapture = (order.purchase_units || []).flatMap(unit => unit.payments && unit.payments.captures || [])
        .find(capture => capture.status === "COMPLETED" && capture.amount && capture.amount.currency_code === "USD" && capture.amount.value === "1.00");
      return json({
        enabled: true,
        environment: "sandbox",
        status: priorCapture ? "COMPLETED" : "COMPLETED_UNVERIFIED",
        orderId,
        captureId: priorCapture ? priorCapture.id : null,
        amount: { currency: "USD", value: "1.00" },
        walletCredit: false,
        note: "تم التحقق من طلب الاختبار فقط؛ لم يتم إضافة رصيد إلى المحفظة."
      });
    }
    if (order.status !== "APPROVED") return json({ error: "order_not_approved", status: order.status || "UNKNOWN" }, 409);

    const captureResponse = await fetch(base + "/v2/checkout/orders/" + encodeURIComponent(orderId) + "/capture", {
      method: "POST",
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
        accept: "application/json",
        "paypal-request-id": "sw-sandbox-capture-" + orderId
      },
      body: "{}"
    });
    const captured = await captureResponse.json().catch(() => ({}));
    const captures = (captured.purchase_units || []).flatMap(unit => unit.payments && unit.payments.captures || []);
    const completed = captures.find(item =>
      item.status === "COMPLETED" &&
      item.amount &&
      item.amount.currency_code === "USD" &&
      item.amount.value === "1.00"
    );
    if (!captureResponse.ok || captured.status !== "COMPLETED" || !completed) {
      return json({ error: "paypal_capture_not_confirmed", paypalStatus: captureResponse.status, status: captured.status || "UNKNOWN" }, 502);
    }
    return json({
      enabled: true,
      environment: "sandbox",
      status: "COMPLETED",
      orderId,
      captureId: completed.id,
      amount: { currency: "USD", value: "1.00" },
      walletCredit: false,
      note: "نجح اختبار PayPal Sandbox. لم يتم إضافة رصيد أو إنشاء مستحقات أو تحصيل أموال حقيقية."
    });
  } catch (error) {
    return json({ error: "sandbox_capture_error", code: error.message === "PAYPAL_OAUTH_FAILED" ? error.message : "PAYPAL_REQUEST_FAILED" }, 502);
  }
}
