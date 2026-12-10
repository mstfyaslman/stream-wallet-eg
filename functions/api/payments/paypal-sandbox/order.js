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

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (env.PAYPAL_ENVIRONMENT !== "sandbox" || env.PAYPAL_SANDBOX_TEST_ENABLED !== "true") {
    return json({ enabled: false, error: "sandbox_test_disabled", message: "اختبار PayPal غير مفعّل. لا توجد مدفوعات حقيقية." }, 403);
  }
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET || !env.PAYPAL_SANDBOX_TEST_TOKEN) {
    return json({ enabled: false, error: "sandbox_configuration_missing" }, 503);
  }
  const supplied = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!safeEqual(supplied, env.PAYPAL_SANDBOX_TEST_TOKEN)) return json({ error: "unauthorized" }, 401);

  let body = {};
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== 0) {
    return json({ error: "fixed_test_order_only", message: "هذا المسار ينشئ طلب اختبار ثابتًا بقيمة 1.00 USD فقط ولا يقبل مبلغًا من المتصفح." }, 400);
  }

  try {
    const token = await accessToken(env);
    const origin = new URL(request.url).origin;
    const response = await fetch("https://api-m.sandbox.paypal.com/v2/checkout/orders", {
      method: "POST",
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
        accept: "application/json",
        "paypal-request-id": crypto.randomUUID()
      },
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [{
          reference_id: "STREAM-WALLET-SANDBOX-TEST",
          description: "Stream Wallet PayPal Sandbox integration test - no real funds",
          amount: { currency_code: "USD", value: "1.00" }
        }],
        application_context: {
          brand_name: "Stream Wallet Sandbox",
          user_action: "PAY_NOW",
          return_url: origin + "/payment-center.html?paypal_sandbox=return",
          cancel_url: origin + "/payment-center.html?paypal_sandbox=cancel"
        }
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.id) {
      return json({ error: "paypal_order_create_failed", paypalStatus: response.status, details: data.details || data.message || "PayPal Sandbox did not create the test order." }, 502);
    }
    const approval = Array.isArray(data.links) ? data.links.find(link => link.rel === "approve" || link.rel === "payer-action") : null;
    if (!approval || !approval.href) return json({ error: "approval_link_missing", orderId: data.id }, 502);
    return json({
      enabled: true,
      environment: "sandbox",
      orderId: data.id,
      status: data.status || "CREATED",
      amount: { currency: "USD", value: "1.00" },
      approvalUrl: approval.href,
      warning: "اختبار Sandbox فقط. لا يتم شحن رصيد Stream Wallet أو تسجيل إيراد أو تفعيل خدمة."
    }, 201);
  } catch (error) {
    return json({ error: "sandbox_order_error", code: error.message === "PAYPAL_OAUTH_FAILED" ? error.message : "PAYPAL_REQUEST_FAILED" }, 502);
  }
}
