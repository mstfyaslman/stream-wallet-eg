# إعداد اختبار PayPal Sandbox — Stream Wallet

## الحالة والنطاق

هذه إضافة اختبار مستقلة ومغلقة افتراضيًا. لا تستبدل مسار الجاهزية الحالي `/api/payments/paypal` ولا تغيّر واجهة المحفظة أو قاعدة البيانات أو الرصيد.

- بيئة Sandbox فقط؛ يرفض الكود أي إعداد غير `PAYPAL_ENVIRONMENT=sandbox`.
- طلب الاختبار ثابت بقيمة **1.00 USD**، ولا يقبل مبلغًا من العميل.
- لا توجد أي نقطة اتصال ببيئة Live.
- لا يتم تسجيل الدفعة في دفتر المحفظة أو شحن رصيد أو تفعيل خدمة.
- لا يوجد Webhook في هذه الإضافة؛ لذلك لا تعتبر هذه تجربة قبول إنتاج أو نظام دفع جاهزًا.
- الوصول إلى المسارين محمي برمز اختبار سري منفصل، ولا يوضع هذا الرمز في HTML أو JavaScript أو GitHub.

## ملفات الإضافة

- `functions/api/payments/paypal-sandbox/order.js` — إنشاء طلب Sandbox ثابت وإرجاع رابط موافقة PayPal.
- `functions/api/payments/paypal-sandbox/capture.js` — قراءة الطلب والتحقق من أنه طلب الاختبار المحدد وموافق عليه، ثم تنفيذ Capture والتحقق من مبلغ ونتيجة PayPal.
- `docs/PAYPAL-SANDBOX-SETUP-AR.md` — هذا الدليل.

## أسرار ومتغيرات Cloudflare المطلوبة

من Cloudflare Pages > المشروع > Settings > Variables and Secrets، أضف في **Preview أولاً** أو بيئة الاختبار:

| الاسم | النوع | القيمة |
|---|---|---|
| `PAYPAL_ENVIRONMENT` | Variable | `sandbox` |
| `PAYPAL_SANDBOX_TEST_ENABLED` | Variable | `true` |
| `PAYPAL_CLIENT_ID` | Variable | Sandbox Client ID من PayPal Developer |
| `PAYPAL_CLIENT_SECRET` | Secret | Sandbox Secret من PayPal Developer |
| `PAYPAL_SANDBOX_TEST_TOKEN` | Secret | رمز عشوائي طويل مخصص للاختبار |

أنشئ رمز الاختبار محليًا بأداة موثوقة، مثل:
```bash
openssl rand -hex 32
```
لا ترسله في المحادثة ولا تضعه في GitHub. احتفظ به في مدير كلمات مرور موثوق.

**لا تضف بيانات Live.** لا تضبط `PAYPAL_ENVIRONMENT=live` ولا تفعّل أي مسار إنتاج.

## خطوات الاختبار

بعد نشر فرع الاختبار على Preview وضبط الأسرار، نفّذ الطلب من جهاز موثوق. استبدل `PREVIEW_URL` بعنوان Cloudflare Preview و`TEST_TOKEN` بالرمز المحفوظ محليًا:

### 1. إنشاء طلب ثابت

```bash
curl -X POST "PREVIEW_URL/api/payments/paypal-sandbox/order" \
  -H "Authorization: Bearer TEST_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'
```

يجب أن يعيد الخادم `orderId` ورابط `approvalUrl` بمبلغ 1.00 USD وبيئة sandbox. افتح رابط الموافقة وسجّل الدخول بحساب PayPal Sandbox Buyer، وليس حسابًا حقيقيًا.

### 2. موافقة المشتري

أكمل الموافقة داخل نطاق PayPal Sandbox. لا تدخل بيانات حساب Live.

### 3. تنفيذ Capture بعد الموافقة

```bash
curl -X POST "PREVIEW_URL/api/payments/paypal-sandbox/capture" \
  -H "Authorization: Bearer TEST_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"orderId":"ORDER_ID_FROM_STEP_1"}'
```

يجب أن تكون النتيجة `status: COMPLETED` مع رقم Capture ومبلغ 1.00 USD. يعيد المسار أيضًا `walletCredit: false` عمدًا.

## اختبارات الرفض المطلوبة

- بدون رمز الاختبار: يجب أن تكون النتيجة 401.
- مع رمز غير صحيح: يجب أن تكون النتيجة 401.
- عندما يكون `PAYPAL_SANDBOX_TEST_ENABLED` غير `true`: يجب أن تكون النتيجة 403.
- عندما تكون البيئة غير `sandbox`: يجب أن تكون النتيجة 403.
- إرسال مبلغ أو عملة في جسم إنشاء الطلب: يجب أن تكون النتيجة 400.
- تمرير Order ID غير صالح أو طلب لا يحمل مرجع الاختبار ومبلغ 1.00 USD: يجب رفضه.
- Capture قبل موافقة المشتري: يجب رفضه.
- تكرار Capture لطلب مكتمل: يجب ألا ينشئ تحصيلاً ثانيًا؛ يعيد المسار حالة الطلب المكتمل إن أمكن قراءتها من PayPal.

## ما يزال مطلوبًا قبل Checkout للعملاء

هذه الإضافة ليست دمجًا نهائيًا لمدفوعات العملاء. قبل فتح الدفع داخل المحفظة، يلزم على الأقل:

1. هوية عميل موثقة في Stream Wallet وربطها بجلسة آمنة وصلاحيات شراء.
2. كتالوج أسعار خادمي موثوق لكل خدمة؛ لا يقبل الخادم مبلغًا يحدده المتصفح.
3. حفظ طلبات العملاء في D1 وربطها بمعرّف العميل والعملة والمبلغ ومفتاح idempotency.
4. تنفيذ Webhook رسمي والتحقق من توقيع PayPal باستخدام Webhook ID، وتسجيل الأحداث الفريدة ومعالجة التكرار.
5. مطابقة المبلغ والعملة ومعرّفات الطلب والتحصيل قبل تحديث حالة الطلب.
6. سجل مالي متوازن وآمن وسياسة الاسترداد والنزاعات والتسوية.
7. اعتماد PayPal Business/المنتج التجاري المناسب، ومراجعة المتطلبات القانونية والتنظيمية في مصر.
8. اختبارات أمنية واختبارات Sandbox شاملة قبل أي موافقة منفصلة على Live.

## الرسوم وتقسيم المستحقات

Orders API العادي يخصم المبلغ إلى حساب التاجر الذي نفذ التحصيل؛ لا يوزع تلقائيًا حصة Stream Wallet وحصة مقدم الخدمة. أي عمولة أو توزيع مستحقات يحتاج نموذجًا معتمدًا وموافقة PayPal/المنتج المناسب وعقودًا واضحة. لا تعتبر هذه الإضافة قد أنشأت تقسيم أموال أو حوالة إلى حساب بنكي.

## إيقاف الاختبار

لإيقاف المسارات فورًا، اضبط `PAYPAL_SANDBOX_TEST_ENABLED=false` أو احذف السر `PAYPAL_SANDBOX_TEST_TOKEN` من إعدادات Cloudflare. لا تحذف الملفات أو جداول الدفع الحالية.
