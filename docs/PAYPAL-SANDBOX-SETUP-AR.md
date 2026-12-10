# إعداد واختبار PayPal Sandbox — Stream Wallet

## الحالة والنطاق

هذه إضافة ربط واختبار **Sandbox فقط**. لا تستبدل مسار الجاهزية الحالي `/api/payments/paypal` ولا تحذف أو تعدّل واجهة المحفظة أو جداولها الحالية.

- إنشاء طلب تجريبي ثابت بقيمة **1.00 USD**، ولا يقبل مبلغًا يرسله المتصفح.
- التقاط الطلب بعد موافقة مشتري Sandbox فقط.
- استقبال Webhooks والتحقق من توقيعها من PayPal قبل حفظها في D1.
- تسجيل Webhook المكرر مرة واحدة باستخدام `provider_event_id` الفريد.
- لا توجد أي نقطة اتصال ببيئة Live.
- لا يتم شحن رصيد أو تفعيل خدمة أو اعتبار طلب عميل مدفوعًا من هذه المسارات.

## ملفات الإضافة

- `functions/api/payments/paypal-sandbox/order.js` — إنشاء طلب Sandbox ثابت وإرجاع رابط الموافقة.
- `functions/api/payments/paypal-sandbox/capture.js` — التحقق من الطلب وموافقته ثم التقاطه والتحقق من مبلغ 1.00 USD.
- `functions/api/payments/paypal-sandbox/webhook.js` — التحقق من توقيع PayPal عبر Verify Webhook Signature وحفظ الحدث الموثق في D1 دون شحن رصيد.
- `migrations/0002_payment_foundation.sql` — جداول الطلبات وأحداث Webhook والسجل المالي؛ يجب التأكد من تطبيقها على قاعدة D1 المستخدمة في Preview.
- `docs/PAYPAL-SANDBOX-SETUP-AR.md` — هذا الدليل.

## إعداد Cloudflare Preview

من Cloudflare Pages > المشروع > Settings > Variables and Secrets، أضف في **Preview**:

| الاسم | النوع | القيمة |
|---|---|---|
| `PAYPAL_ENVIRONMENT` | Variable | `sandbox` |
| `PAYPAL_SANDBOX_TEST_ENABLED` | Variable | `true` |
| `PAYPAL_CLIENT_ID` | Variable | Sandbox Client ID من PayPal Developer |
| `PAYPAL_CLIENT_SECRET` | Secret | Sandbox Secret من PayPal Developer |
| `PAYPAL_SANDBOX_TEST_TOKEN` | Secret | رمز عشوائي طويل مخصص للاختبار |
| `PAYPAL_WEBHOOK_ID` | Variable | Webhook ID الذي تنشئه في تطبيق Sandbox |
| `DB` | D1 binding | قاعدة Stream Wallet نفسها التي تحتوي على migration `0002_payment_foundation.sql` |

أنشئ رمز الاختبار محليًا بأداة موثوقة، مثل:
```bash
openssl rand -hex 32
```
لا ترسل Client Secret أو Test Token في المحادثة ولا تضعهما في GitHub.

**لا تضف بيانات Live ولا تضبط البيئة إلى live.**

## إعداد Webhook في PayPal Developer

1. افتح تطبيق REST الخاص بـ Sandbox في لوحة PayPal Developer.
2. أنشئ Webhook بعنوان:
   `https://YOUR_PREVIEW_HOST/api/payments/paypal-sandbox/webhook`
3. اختر أحداث Orders وPayments ذات الصلة بالاختبار، مثل:
   - `CHECKOUT.ORDER.APPROVED`
   - `PAYMENT.CAPTURE.COMPLETED`
   - `PAYMENT.CAPTURE.DENIED`
   - `PAYMENT.CAPTURE.REFUNDED`
4. انسخ Webhook ID إلى متغير Cloudflare Preview باسم `PAYPAL_WEBHOOK_ID`.
5. لا تضع Webhook ID أو أي سر في كود الواجهة. بعد تغيير المتغيرات، أعد نشر Preview.

المسار يرسل بيانات التوقيع والحدث إلى PayPal للتحقق الرسمي. لا يثق في بيانات Webhook الواردة وحدها، ولا ينفذ شحن رصيد أو تسجيل تحصيل في دفتر العميل.

## اختبار طلب Sandbox

بعد ضبط الأسرار ونشر Preview، نفّذ من جهاز موثوق. استبدل `PREVIEW_URL` و`TEST_TOKEN` محليًا:

### 1. إنشاء طلب ثابت

```bash
curl -X POST "PREVIEW_URL/api/payments/paypal-sandbox/order" \
  -H "Authorization: Bearer TEST_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'
```

يجب أن يعيد الخادم `orderId` ورابط `approvalUrl` بمبلغ 1.00 USD وبيئة sandbox. افتح الرابط واستخدم حساب PayPal Sandbox Buyer، وليس حسابًا حقيقيًا.

### 2. موافقة المشتري

أكمل الموافقة في PayPal Sandbox فقط.

### 3. التقاط الطلب بعد الموافقة

```bash
curl -X POST "PREVIEW_URL/api/payments/paypal-sandbox/capture" \
  -H "Authorization: Bearer TEST_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"orderId":"ORDER_ID_FROM_STEP_1"}'
```

يجب أن تكون النتيجة `status: COMPLETED` مع رقم Capture ومبلغ 1.00 USD. يعيد المسار `walletCredit: false` عمدًا.

### 4. التحقق من Webhook

أكمل الطلب التجريبي وانتظر إرسال PayPal للحدث. راجع سجل Cloudflare Function وD1. يجب أن يكون الحدث الموثق محفوظًا بحالة `verified`، وألا يتكرر عند إعادة إرسال نفس Event ID.

## اختبارات الرفض

- بدون رمز الاختبار أو برمز غير صحيح: 401.
- عند إيقاف `PAYPAL_SANDBOX_TEST_ENABLED`: 403.
- عند غياب مفاتيح Sandbox أو Webhook ID أو D1: 503.
- عند إرسال مبلغ من المتصفح: 400.
- عند طلب غير صالح أو غير موافق عليه: رفض دون Capture.
- عند توقيع Webhook غير صحيح: رفض وعدم حفظ الحدث كموثق.
- عند تكرار Event ID: لا ينشأ سجل حدث ثانٍ.

## ما لم يتم تفعيله بعد

هذه ليست بعدُ بوابة Checkout للعملاء. قبل فتح الدفع داخل المحفظة يلزم:
1. مصادقة عميل Stream Wallet فعلية وربط الطلب بهوية موثوقة وصلاحيات شراء.
2. كتالوج أسعار خادمي موثوق؛ لا يقبل الخادم مبلغًا يحدده المتصفح.
3. حفظ طلبات العملاء في D1 مع مفتاح idempotency وربطها بالخدمة والعميل.
4. مطابقة Order وCapture والمبلغ والعملة قبل تغيير حالة الطلب.
5. معالجة Webhook موثّق مع مطابقة الحدث بالطلب المخزن، ومنع التكرار والاسترداد والنزاعات.
6. دفتر مالي متوازن وسياسة استرداد وتسوية ومراجعة المتطلبات القانونية والتجارية في مصر.
7. اجتياز اختبارات Sandbox وموافقة منفصلة قبل تفعيل Live.

## الرسوم وتقسيم المستحقات

Orders API العادي يوجّه التحصيل إلى حساب التاجر الذي ينفذ الطلب؛ لا يقسم تلقائيًا المبلغ بين Stream Wallet ومقدم الخدمة. أي عمولة أو توزيع مستحقات يتطلب منتج PayPal مناسبًا وموافقة وأهلية وعقودًا واضحة. لم يتم إعداد Payouts أو تقسيم أموال أو تحويل إلى حساب بنكي.

## إيقاف الاختبار

اضبط `PAYPAL_SANDBOX_TEST_ENABLED=false` أو احذف `PAYPAL_SANDBOX_TEST_TOKEN` من Cloudflare Preview. لا تحذف الملفات أو جداول الدفع.
