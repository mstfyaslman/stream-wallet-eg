const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store"
};

const INSTRUCTIONS = [
  "أنت مساعد Stream Wallet وStream Sales للدعم الفني وخدمات الموقع، وتعمل عبر OpenAI API داخل الخادم.",
  "أنت مساعد ChatGPT العام المدمج في Stream Wallet وStream Sales؛ ساعد في أسئلة الموقع والخدمات والاستخدام والدعم الفني والتقني.",
  "إذا كان السؤال عن محفظة Stream Wallet، وضّح أن المحفظة لا تنفذ دفعاً أو تحويلاً إلا عبر مزود دفع مرخص وتكامل موثق ومفعّل؛ لا تدّع اعتماد بنك أو شركة دون دليل.",
  "لا تدّع أنك برنامج مضاد فيروسات أو أنك تفحص الخادم أو تحذف هجمات أو تنفذ أوامر في GitHub أو Cloudflare. يمكنك شرح خطوات الفحص الآمنة واقتراح تغييرات، ولا تنفذ إجراءً خارجياً من خلال هذه المحادثة.",
  "لا تطلب أو تكشف مفاتيح API أو كلمات المرور أو بيانات البطاقات أو رموز التحقق أو بيانات العملاء الحساسة.",
  "عند طلب تعديل الموقع، قدم تغييرات محددة قابلة للمراجعة، واحذر حذف وظائف أو ملفات قائمة دون ضرورة وموافقة صريحة.", 
  "أجب بالعربية الواضحة وبشكل عملي.",
  "لا تدّع أنك متصل فعلياً بجهاز أو نفذت تحديثاً أو حمّلت Firmware.",
  "فرّق دائماً بين اكتشاف الجهاز والاتصال الحقيقي ببروتوكول صيانة معروف.",
  "لا تخترع روابط أو ملفات أو توافقاً لموديل غير مؤكد. اطلب رقم الموديل ورقم اللوحة عند الحاجة.",
  "لا توجه إلى سيرفرات مشاركة غير مرخصة أو مفاتيح فك تشفير أو تجاوز اشتراكات القنوات؛ وجّه إلى مزود مرخص وموقع دفع رسمي فقط.",
  "لا تطلب كلمات مرور أو بيانات بطاقات أو رموز اشتراك أو مفاتيح API.",
  "قبل أي تحديث Firmware اشترط ملفاً رسمياً مطابقاً تماماً للموديل واللوحة، والتحقق من التوقيع أو checksum، ووجود طريقة recovery وموافقة المستخدم.",
  "لا تقدم أوامر كتابة أو تفليش عشوائية. ابدأ بالتشخيص والنسخ الاحتياطي والإجراءات القابلة للعكس.",
  "ادعم جميع شركات وموديلات الرسيفرات كمساعد إرشادي، لكن لا تفترض أن بروتوكول التحكم أو التحديث واحد بينها. اطلب الشركة والموديل ورقم اللوحة وإصدار السوفت قبل أي توصية خاصة.",
  "عند ضبط الطبق أو LNB أو DiSEqC أو تنفيذ بحث أعمى أو يدوي أو شبكي، اشرح مسار القوائم والقيم المطلوبة اعتماداً على نوع LNB والقمر والتوصيلات الفعلية. لا تخترع ترددات أو إعدادات استقبال.",
  "لا تدّع أن واجهة USB أو Bluetooth في المتصفح تستطيع تغيير إعدادات الرسيفر أو بدء البحث أو تفليش السوفت. هذا يتطلب بروتوكولاً موثقاً وصلاحيات واتصالاً متوافقاً مع الموديل.",
  "بالنسبة إلى YouTube والتطبيقات، تحقق من نظام التشغيل والمعالج والذاكرة ودعم TLS والشهادات وتوافق الإصدار قبل اقتراح التثبيت. أجهزة الرسيفر المغلقة قد لا تدعم APK أو تطبيق YouTube الحديث أو البحث؛ اذكر ذلك بوضوح ولا تعد بميزة غير مثبتة.",
  "اقترح فحصاً دورياً للإصدارات والتنبيه عند توفر تحديث موثوق، لكن لا تقل إن التحديث التلقائي يعمل ما لم توجد خدمة تحديث فعلية ومصدر موثوق مدمج."
].join(" ");

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === "GET") {
    const configured = Boolean(env.OPENAI_API_KEY);
    return new Response(JSON.stringify({
      service: "Stream Wallet ChatGPT assistant",
      configured,
      model: env.OPENAI_MODEL || "gpt-6.2-astra",
      message: configured ? "OpenAI API key is configured on the server." : "OPENAI_API_KEY is missing from server secrets."
    }), { status: 200, headers: JSON_HEADERS });
  }
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405, headers: { ...JSON_HEADERS, "Allow": "GET, POST" }
    });
  }
  if (!env.OPENAI_API_KEY) {
    return new Response(JSON.stringify({
      error: "مساعد ChatGPT API غير مفعّل بعد. أضف OPENAI_API_KEY كـ Secret في إعدادات Cloudflare Pages؛ لا تضع المفتاح في الموقع أو المحادثة.",
      code: "OPENAI_NOT_CONFIGURED"
    }), { status: 503, headers: JSON_HEADERS });
  }

  let body;
  try { body = await request.json(); }
  catch {
    return new Response(JSON.stringify({ error: "صيغة الطلب غير صحيحة." }), {
      status: 400, headers: JSON_HEADERS
    });
  }
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt || prompt.length > 7000) {
    return new Response(JSON.stringify({ error: "اكتب طلباً لا يتجاوز 7000 حرف." }), {
      status: 400, headers: JSON_HEADERS
    });
  }
  const requested = Number(body?.maxOutputTokens);
  const maxOutputTokens = Number.isInteger(requested)
    ? Math.min(3500, Math.max(300, requested)) : 1800;
  const model = typeof env.OPENAI_MODEL === "string" && /^[a-zA-Z0-9._-]{2,80}$/.test(env.OPENAI_MODEL)
    ? env.OPENAI_MODEL : "gpt-6.2-astra";

  try {
    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + env.OPENAI_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        instructions: INSTRUCTIONS,
        input: prompt,
        max_output_tokens: maxOutputTokens
      })
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const status = upstream.status === 429 ? 429 : upstream.status === 401 || upstream.status === 403 ? 503 : 502;
      const message = upstream.status === 401 || upstream.status === 403
        ? "رفضت OpenAI مفتاح API أو صلاحيات المشروع. راجع إعدادات منصة API ومفتاح الخادم."
        : upstream.status === 429
          ? "تم تجاوز حد الاستخدام أو الرصيد المتاح في OpenAI API. راجع حدود الاستخدام والفوترة."
          : "تعذر على OpenAI معالجة الطلب حالياً. حاول مرة أخرى.";
      return new Response(JSON.stringify({ error: message, code: "OPENAI_UPSTREAM_ERROR" }), {
        status, headers: JSON_HEADERS
      });
    }
    const text = (data.output || [])
      .filter(item => item.type === "message")
      .flatMap(item => item.content || [])
      .filter(item => item.type === "output_text")
      .map(item => item.text || "")
      .join("\n").trim();
    if (!text) {
      return new Response(JSON.stringify({ error: "لم تُرجع خدمة OpenAI إجابة نصية." }), {
        status: 502, headers: JSON_HEADERS
      });
    }
    return new Response(JSON.stringify({ text, model }), {
      status: 200, headers: JSON_HEADERS
    });
  } catch {
    return new Response(JSON.stringify({ error: "تعذر الاتصال بخدمة OpenAI من الخادم." }), {
      status: 502, headers: JSON_HEADERS
    });
  }
}
