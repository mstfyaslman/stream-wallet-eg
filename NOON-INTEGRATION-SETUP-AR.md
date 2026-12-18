# ربط Noon Partners مع Stream Wallet / Stream Sales

## الحالة
هذه إضافة تحضيرية على فرع مستقل. لا تُفعّل عمليات بيع أو تعديل منتجات أو مخزون، ولا تنفذ أي معاملة مالية.

## أسرار Cloudflare المطلوبة للمصادقة
- `NOON_KEY_ID`
- `NOON_PRIVATE_KEY` — مفتاح PEM خاص بصيغة PKCS#8 ويبدأ بـ `-----BEGIN PRIVATE KEY-----`
- `NOON_PROJECT_CODE`

يجب أن تكون القيم من ملف حساب الخدمة الذي نزّلته من بوابة Noon. لا تضع ملف JSON أو المفتاح الخاص في GitHub أو ملفات الواجهة.

`NOON_CHANNEL_IDENTIFIER` ليس مطلوبًا لخطوة تسجيل الدخول الأولى وفق دليل Noon؛ يمكن الاحتفاظ به كبيان تعريفي دون استخدامه في JWT.

## ما يفعله المساعد البرمجي
الملف `functions/_lib/noon-auth.js`:
1. ينشئ JWT بخوارزمية RS256، مع `sub=key_id` ووقت Unix بالثواني و`jti` فريد.
2. يرسل JWT إلى `/identity/public/v1/api/login` مع `default_project_code`.
3. يحتفظ بكعكة الجلسة داخل تنفيذ الخادم فقط.
4. يستدعي `/identity/v1/whoami` للتحقق من الهوية.
5. لا يرسل المفتاح أو كعكة الجلسة إلى المتصفح، ولا يسجلها.

## تنبيه حول تنسيق المفتاح
يستورد Cloudflare Web Crypto مفتاح PKCS#8. إذا كان الملف يبدأ بـ `-----BEGIN RSA PRIVATE KEY-----` فهذا تنسيق PKCS#1 ويحتاج تحويلًا آمنًا إلى PKCS#8 قبل الاختبار؛ لا تلصق المفتاح في GitHub أو المحادثة.

## الاختبار والنشر
هذه الإضافة لا تنشئ مسار HTTP عامًا للاختبار عمدًا؛ يجب إضافة نقطة اختبار محمية بصلاحيات إدارية/Cloudflare Access قبل استدعاء Noon من بيئة الإنتاج. بعد الدمج والنشر، اختبر تسجيل الدخول و`whoami` أولًا. لا تُفعّل عمليات الكتالوج أو الطلبات قبل التحقق من أدوار حساب الخدمة ونطاقات API المعتمدة في Noon.

## مرجع Noon
- Quick Start: https://noon-docs.noonpartners.dev/docs/getting-started/quick-start
- Authentication: https://noon-docs.noonpartners.dev/docs/authentication/authenticating-requests
