const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store"
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: HEADERS });

/*
 * PayPal readiness endpoint for Stream Wallet.
 *
 * This endpoint is intentionally status-only. It does not create orders,
 * capture funds, accept webhooks, or mark transactions as paid.
 * Keep PayPal disabled until merchant onboarding, legal/compliance review,
 * server-side order persistence, webhook verification, and sandbox acceptance
 * tests have all been completed.
 */
export async function onRequest({ request, env }) {
  if (request.method !== "GET") {
    return json({
      enabled: false,
      provider: "paypal",
      status: "not_enabled",
      message: "تكامل PayPal غير مفعّل؛ هذا المسار للاستعلام عن الجاهزية فقط."
    }, 405);
  }

  const credentialsConfigured = Boolean(
    env.PAYPAL_CLIENT_ID &&
    env.PAYPAL_CLIENT_SECRET
  );

  const webhookConfigured = Boolean(env.PAYPAL_WEBHOOK_ID);
  const environment = env.PAYPAL_ENVIRONMENT === "live" ? "live" : "sandbox";
  const merchantApproved = env.PAYPAL_MERCHANT_APPROVED === "true";

  let status = "awaiting_business_account_and_merchant_onboarding";
  let message = "يلزم حساب PayPal Business مؤهل وموافقة التاجر قبل بدء تكامل المدفوعات.";

  if (credentialsConfigured && !merchantApproved) {
    status = "credentials_present_approval_pending";
    message = "بيانات التطبيق موجودة، لكن اعتماد التاجر والمراجعة القانونية والتقنية لم يكتملوا.";
  } else if (credentialsConfigured && merchantApproved && !webhookConfigured) {
    status = "webhook_setup_pending";
    message = "تم إعداد بيانات التطبيق وإشارة اعتماد التاجر؛ يلزم تسجيل Webhook واختباره قبل أي تفعيل.";
  } else if (credentialsConfigured && merchantApproved && webhookConfigured) {
    status = "technical_acceptance_required";
    message = "الإعدادات الأساسية موجودة؛ يلزم تنفيذ واختبار إنشاء الطلب والتحصيل والتحقق من Webhook ومراجعة الإطلاق. الدفع ما زال معطلاً.";
  }

  return json({
    enabled: false,
    provider: "paypal",
    status,
    environment,
    credentialsConfigured,
    webhookConfigured,
    merchantApproved,
    capabilities: {
      createOrder: false,
      captureOrder: false,
      verifyWebhook: false,
      acceptCustomerFunds: false
    },
    message
  });
}
