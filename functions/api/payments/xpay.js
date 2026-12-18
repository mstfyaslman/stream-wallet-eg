const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff"
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: HEADERS });

/*
 * Read-only XPay account readiness probe.
 * Uses the server-side secret key against GET /account only.
 * It never creates a checkout, captures funds, or exposes credentials.
 */
export async function onRequest({ request, env }) {
  if (request.method !== "GET") {
    return json({ provider: "xpay", status: "method_not_allowed" }, 405);
  }

  const statusToken = env.XPAY_STATUS_CHECK_TOKEN || "";
  const presentedToken = request.headers.get("X-Stream-Admin-Check") || "";
  if (!statusToken || !presentedToken || statusToken.length !== presentedToken.length) {
    return json({ provider: "xpay", status: "admin_check_authorization_required" }, 401);
  }
  let tokenMismatch = 0;
  for (let i = 0; i < statusToken.length; i += 1) {
    tokenMismatch |= statusToken.charCodeAt(i) ^ presentedToken.charCodeAt(i);
  }
  if (tokenMismatch !== 0) {
    return json({ provider: "xpay", status: "admin_check_authorization_required" }, 401);
  }

  const secretKey = env.XPAY_SECRET_KEY || env.XPAY_PRIVATE_KEY || "";
  const publicKeyConfigured = Boolean(env.XPAY_PUBLIC_KEY || env.XPAY_PUBLISHABLE_KEY);
  const webhookConfigured = Boolean(env.XPAY_WEBHOOK_SECRET);

  if (!secretKey) {
    return json({
      provider: "xpay",
      status: "secret_key_missing",
      accountVerified: false,
      publicKeyConfigured,
      webhookConfigured,
      checkoutEnabled: false,
      fundsAccepted: false,
      message: "مفتاح XPay السري غير مضبوط في إعدادات الخادم."
    }, 503);
  }

  try {
    const response = await fetch("https://api.xpay.app/account", {
      method: "GET",
      headers: {
        authorization: "Bearer " + secretKey,
        accept: "application/json"
      }
    });

    if (response.status === 401 || response.status === 403) {
      return json({
        provider: "xpay",
        status: "secret_key_rejected_or_permission_denied",
        accountVerified: false,
        publicKeyConfigured,
        webhookConfigured,
        checkoutEnabled: false,
        fundsAccepted: false,
        message: "رفض XPay المفتاح أو صلاحياته. راجع نوع المفتاح وبيئته وصلاحياته من لوحة XPay."
      }, 502);
    }

    if (!response.ok) {
      return json({
        provider: "xpay",
        status: "provider_api_unavailable",
        accountVerified: false,
        publicKeyConfigured,
        webhookConfigured,
        checkoutEnabled: false,
        fundsAccepted: false
      }, 502);
    }

    const account = await response.json();
    const mode = account?.apiKey?.mode;
    const keyType = account?.apiKey?.type;
    const livePaymentsEnabled = account?.livePaymentsEnabled === true;
    const livemode = account?.livemode === true;

    if (!account || keyType !== "SECRET" || !["test", "live"].includes(mode)) {
      return json({
        provider: "xpay",
        status: "unexpected_account_response",
        accountVerified: false,
        publicKeyConfigured,
        webhookConfigured,
        checkoutEnabled: false,
        fundsAccepted: false
      }, 502);
    }

    const modeConsistent = (mode === "live") === livemode;
    if (!modeConsistent) {
      return json({
        provider: "xpay",
        status: "account_mode_mismatch",
        accountVerified: true,
        keyMode: mode,
        livemode,
        livePaymentsEnabled,
        publicKeyConfigured,
        webhookConfigured,
        checkoutEnabled: false,
        fundsAccepted: false
      }, 502);
    }

    const egpMethods = Array.isArray(account.supportedCurrencies)
      ? account.supportedCurrencies
          .filter((currency) => currency?.code === "EGP")
          .flatMap((currency) => Array.isArray(currency.paymentMethodTypes) ? currency.paymentMethodTypes : [])
          .filter((method) => typeof method === "string")
      : [];

    let status = "test_mode_account_verified";
    let message = "تم التحقق من مفتاح XPay وبيئة الاختبار. يلزم إكمال اختبارات الدفع التجريبية قبل طلب التفعيل.";
    if (mode === "live" && livePaymentsEnabled) {
      status = "live_account_enabled_provider_side";
      message = "أفاد حساب XPay بأن وضع الإنتاج مفعّل. لا يعني ذلك وحده اكتمال اختبار Stream أو تفعيل التحصيل داخل المنصة.";
    } else if (mode === "live" || livePaymentsEnabled) {
      status = "live_activation_pending";
      message = "تم التحقق من الحساب، لكن حالة وضع الإنتاج وتفعيل المدفوعات تحتاج مراجعة في لوحة XPay.";
    }

    return json({
      provider: "xpay",
      status,
      accountVerified: true,
      keyMode: mode,
      livemode,
      livePaymentsEnabled,
      defaultCurrency: account.defaultCurrency === "EGP" ? "EGP" : account.defaultCurrency || null,
      egpPaymentMethods: [...new Set(egpMethods)],
      publicKeyConfigured,
      webhookConfigured,
      checkoutEnabled: false,
      fundsAccepted: false,
      message
    });
  } catch {
    return json({
      provider: "xpay",
      status: "provider_connection_failed",
      accountVerified: false,
      publicKeyConfigured,
      webhookConfigured,
      checkoutEnabled: false,
      fundsAccepted: false
    }, 502);
  }
}
