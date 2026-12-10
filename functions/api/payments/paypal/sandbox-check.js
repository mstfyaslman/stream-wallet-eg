const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff"
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: HEADERS });

function safeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) {
    return false;
  }
  let mismatch = 0;
  for (let i = 0; i < left.length; i += 1) {
    mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return mismatch === 0;
}

/*
 * Admin-only PayPal SANDBOX OAuth smoke test.
 * This endpoint never creates orders, captures funds, or calls Live.
 * Configure PAYPAL_DIAGNOSTICS_TOKEN as a Cloudflare secret and send it
 * as Authorization: Bearer <token>. Never expose it to browser code.
 */
export async function onRequest({ request, env }) {
  if (request.method !== "POST") {
    return json({ enabled: false, provider: "paypal", status: "method_not_allowed" }, 405);
  }

  const expectedToken = env.PAYPAL_DIAGNOSTICS_TOKEN;
  const authorization = request.headers.get("authorization") || "";
  const suppliedToken = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!expectedToken || !safeEqual(suppliedToken, expectedToken)) {
    return json({ enabled: false, provider: "paypal", status: "unauthorized" }, 401);
  }

  const clientId = env.PAYPAL_CLIENT_ID;
  const clientSecret = env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return json({
      enabled: false,
      provider: "paypal",
      environment: "sandbox",
      status: "credentials_missing",
      message: "أضف بيانات تطبيق Sandbox كأسرار خادمية في Cloudflare."
    }, 503);
  }

  try {
    const credentials = btoa(clientId + ":" + clientSecret);
    const response = await fetch("https://api-m.sandbox.paypal.com/v1/oauth2/token", {
      method: "POST",
      headers: {
        "authorization": "Basic " + credentials,
        "content-type": "application/x-www-form-urlencoded",
        "accept": "application/json"
      },
      body: "grant_type=client_credentials"
    });

    if (!response.ok) {
      return json({
        enabled: false,
        provider: "paypal",
        environment: "sandbox",
        status: "oauth_rejected",
        httpStatus: response.status,
        message: "رفض PayPal بيانات Sandbox. راجع Client ID وSecret من تطبيق Sandbox."
      }, 502);
    }

    const tokenData = await response.json();
    if (!tokenData || typeof tokenData.access_token !== "string" || !tokenData.access_token) {
      return json({
        enabled: false,
        provider: "paypal",
        environment: "sandbox",
        status: "invalid_oauth_response",
        message: "استجابة OAuth من PayPal غير مكتملة."
      }, 502);
    }

    return json({
      enabled: false,
      provider: "paypal",
      environment: "sandbox",
      status: "sandbox_oauth_verified",
      oauthVerified: true,
      message: "نجح اتصال OAuth مع PayPal Sandbox. لم يتم إنشاء طلب أو تحصيل أي مبلغ."
    });
  } catch {
    return json({
      enabled: false,
      provider: "paypal",
      environment: "sandbox",
      status: "sandbox_unreachable",
      message: "تعذر الاتصال بـ PayPal Sandbox. لم يتم تنفيذ أي عملية مالية."
    }, 502);
  }
}
