const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store, max-age=0",
  "x-content-type-options": "nosniff"
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: HEADERS });
}

export async function onRequest({ request, env }) {
  if (request.method !== "GET") {
    return json({ ok: false, error: "method_not_allowed" }, 405);
  }

  if (!env.JOTFORM_API_KEY) {
    return json({
      ok: false,
      status: "not_configured",
      message: "لم يتم العثور على JOTFORM_API_KEY في إعدادات الخادم."
    }, 503);
  }

  try {
    const response = await fetch("https://api.jotform.com/user", {
      method: "GET",
      headers: {
        "APIKEY": env.JOTFORM_API_KEY,
        "Accept": "application/json"
      },
      signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
      return json({
        ok: false,
        status: response.status === 401 || response.status === 403 ? "invalid_key" : "upstream_error",
        message: response.status === 401 || response.status === 403
          ? "رفض Jotform مفتاح API. راجع المفتاح وصلاحياته."
          : "تعذر إكمال اختبار Jotform الآن.",
        upstreamStatus: response.status
      }, response.status === 429 ? 503 : 502);
    }

    const payload = await response.json();
    if (payload?.responseCode !== 200 || !payload?.content) {
      return json({
        ok: false,
        status: "unexpected_response",
        message: "استجاب Jotform لكن صيغة الرد لم تكن المتوقعة."
      }, 502);
    }

    return json({
      ok: true,
      status: "connected",
      provider: "Jotform",
      checkedAt: new Date().toISOString(),
      message: "اتصال Jotform API ناجح. لم يتم جلب أو عرض بيانات النماذج أو العملاء."
    });
  } catch {
    return json({
      ok: false,
      status: "network_error",
      message: "تعذر الاتصال بخدمة Jotform. حاول مرة أخرى لاحقًا."
    }, 502);
  }
}
