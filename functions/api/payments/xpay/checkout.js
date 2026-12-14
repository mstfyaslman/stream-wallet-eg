const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff"
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: HEADERS });

/*
 * XPay hosted checkout — sandbox only.
 * A live secret is rejected deliberately. This route does not mark orders paid.
 */
export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const secret = env.XPAY_SECRET_KEY || env.XPAY_PRIVATE_KEY || "";
  if (!/^sk_test_/.test(secret)) {
    return json({
      provider: "xpay",
      status: "sandbox_key_required",
      message: "يلزم مفتاح اختبار XPay صالح لبدء تجربة الدفع."
    }, 503);
  }

  let input;
  try { input = await request.json(); } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const name = typeof input?.name === "string" ? input.name.trim().slice(0, 120) : "";
  const amount = Number(input?.amount);
  if (!name || !Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
    return json({ error: "invalid_checkout_details" }, 400);
  }

  const idempotencyKey = request.headers.get("Idempotency-Key") || "";
  if (!/^[A-Za-z0-9._:-]{16,180}$/.test(idempotencyKey)) {
    return json({ error: "valid_idempotency_key_required" }, 400);
  }

  const origin = new URL(request.url).origin;
  try {
    const upstream = await fetch("https://api.xpay.app/checkout/sessions", {
      method: "POST",
      headers: {
        authorization: "Bearer " + secret,
        "content-type": "application/json",
        accept: "application/json",
        "Idempotency-Key": idempotencyKey
      },
      body: JSON.stringify({
        afterCompletion: {
          type: "redirect",
          redirect: { url: origin + "/stream-sales.html?xpay_return=1" }
        },
        lineItems: [{
          priceData: {
            currency: "EGP",
            unitAmount: Math.round(amount * 100),
            productData: { name }
          },
          quantity: 1
        }]
      })
    });

    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      return json({
        provider: "xpay",
        status: "checkout_creation_failed",
        providerStatus: upstream.status,
        message: "تعذر إنشاء جلسة الاختبار. راجع إعدادات حساب XPay."
      }, 502);
    }
    if (typeof data.url !== "string" || !/^https:\/\/checkout\.xpay\.app\//.test(data.url)) {
      return json({ provider: "xpay", status: "invalid_checkout_response" }, 502);
    }

    return json({
      provider: "xpay",
      status: "sandbox_session_created",
      checkoutUrl: data.url,
      sessionId: typeof data.id === "string" ? data.id : null,
      currency: data.currency || "EGP",
      amountTotal: Number.isFinite(data.amountTotal) ? data.amountTotal : Math.round(amount * 100)
    }, 201);
  } catch {
    return json({ provider: "xpay", status: "provider_connection_failed" }, 502);
  }
}
