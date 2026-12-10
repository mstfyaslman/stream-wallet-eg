# تشغيل فحص PayPal Sandbox — Stream Wallet

## ما يفعله الفحص

المسار `POST /api/payments/paypal/sandbox-check` ينفذ اختبار OAuth فقط على مضيف PayPal Sandbox. يتطلب رمزًا إداريًا سريًا. لا ينشئ Order، ولا ينفذ Capture، ولا يغير أرصدة، ولا يتصل ببيئة Live. تبقى خاصية الدفع معطلة دائمًا.

## إعداد أسرار Cloudflare

من لوحة Cloudflare Pages للمشروع المرتبط بهذا المستودع:

1. افتح **Settings → Variables and Secrets**.
2. أضف الأسرار التالية ضمن بيئة **Preview** أولًا:
   - `PAYPAL_CLIENT_ID`: Client ID من تطبيق PayPal Sandbox.
   - `PAYPAL_CLIENT_SECRET`: Secret من تطبيق PayPal Sandbox.
   - `PAYPAL_DIAGNOSTICS_TOKEN`: رمز عشوائي طويل وفريد لا يقل عن 32 بايت. احتفظ به كسرّ ولا ترسله في المحادثات أو تضعه في JavaScript.
3. أعد نشر Preview بعد حفظ الأسرار.
4. نفّذ طلب POST إلى `/api/payments/paypal/sandbox-check` مع ترويسة `Authorization: Bearer <PAYPAL_DIAGNOSTICS_TOKEN>`.
5. النتيجة `sandbox_oauth_verified` تثبت نجاح OAuth فقط؛ لا تعني أن إنشاء الطلب أو التحصيل أو Webhook أو اعتماد التاجر جاهز.

لا تضف أسرار Live في هذه المرحلة. لا تضع أي مفتاح في GitHub أو ملفات الواجهة أو سجلات الطلبات.

## اختبارات محلية

```bash
node --test tests/paypal-readiness.test.cjs tests/paypal-sandbox-check.test.cjs
```

تغطي الاختبارات رفض غير المصرح لهم، وغياب الأسرار، ونجاح OAuth الوهمي دون اتصال خارجي، وعدم كشف الرموز، ورفض طرق HTTP الأخرى.
