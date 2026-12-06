const HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: HEADERS });

/*
 * Bank Misr merchant acquiring readiness endpoint.
 * No checkout or collection is implemented until Bank Misr issues an approved
 * merchant agreement, integration specification, and credentials.
 * Never expose credentials through this endpoint.
 */
export async function onRequest({ request, env }) {
  if (request.method !== "GET") {
    return json({
      enabled: false,
      provider: "bank-misr",
      status: "not_enabled",
      message: "التحصيل غير مفعّل. يلزم اعتماد التاجر ومواصفات الربط الرسمية."
    }, 503);
  }
  const configured = Boolean(
    env.BANK_MISR_MERCHANT_ID &&
    env.BANK_MISR_API_BASE_URL &&
    env.BANK_MISR_SIGNING_SECRET &&
    env.BANK_MISR_WEBHOOK_SECRET
  );
  return json({
    enabled: false,
    provider: "bank-misr",
    status: configured ? "credentials_present_activation_pending" : "awaiting_merchant_onboarding",
    message: configured
      ? "بيانات التهيئة موجودة؛ لا يزال يلزم تنفيذ واختبار التكامل وفق مواصفات البنك قبل قبول المدفوعات."
      : "بانتظار موافقة بنك مصر وبيانات التاجر ومواصفات التكامل الرسمية."
  });
}
