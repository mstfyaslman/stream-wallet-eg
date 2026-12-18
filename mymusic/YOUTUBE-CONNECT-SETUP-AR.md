# إعداد ربط YouTube داخل MyMusic AI

هذه الميزة تعمل عبر YouTube Data API v3 وGoogle OAuth 2.0. لا تضع أي كلمة مرور Google أو YouTube في MyMusic أو Jotform أو GitHub.

## 1) إعداد Google Cloud
1. افتح Google Cloud Console وأنشئ/اختر مشروع MyMusic AI.
2. فعّل YouTube Data API v3.
3. أنشئ OAuth Client ID من نوع Web application.
4. أضف Authorized redirect URI كما هو حرفيًا:
   `https://mymusic-egypt.pages.dev/api/mymusic-youtube?action=callback`
5. اضبط OAuth consent screen على External أثناء الاختبار، وأضف حسابات المختبرين ضمن Test users. قبل فتحه للعامة، راجع متطلبات Google للتحقق من نطاق `youtube.readonly`.
6. أنشئ API key منفصلًا للبحث العام. قيّده باستخدام YouTube Data API v3 وحدها. لأن الطلبات تخرج من خادم Cloudflare وليس من متصفح المستخدم، لا تعتمد على HTTP referrer؛ لا تضع المفتاح في JavaScript أو HTML.

## 2) Cloudflare Pages — Secrets
أضف القيم التالية إلى مشروع Pages الذي يستضيف MyMusic، في Production وPreview عند الحاجة:
- `YOUTUBE_CLIENT_ID`: OAuth Client ID من Google Cloud.
- `YOUTUBE_CLIENT_SECRET`: OAuth Client Secret؛ Secret وليس متغيرًا عامًا.
- `YOUTUBE_API_KEY`: مفتاح YouTube Data API للبحث العام فقط.
- `GEMINI_API_KEY`: مفتاح Google AI Studio لمسودات Gemini في `/api/mymusic-assistant`؛ مستقل تمامًا عن مفتاح YouTube.
- `AUTH_SESSION_SECRET`: سر عشوائي قوي بطول 32 حرفًا على الأقل، يستخدم لتوقيع جلسة MyMusic واشتقاق مفتاح تشفير رموز OAuth. إذا كان موجودًا بالفعل فلا تستبدله عشوائيًا حتى لا تُبطل الجلسات الحالية أو يتعذر فك تشفير رموز الربط.

## 3) ربط KV
تتطلب الوظيفة Binding باسم `SOCIAL_KV` على Cloudflare Pages Functions. هذا الربط موجود في وظائف MyMusic الحالية بحسب الكود، لكن يجب التأكد من ربطه في إعدادات المشروع نفسه وفي بيئتي Production/Preview.

تخزن KV رموز OAuth اللازمة للربط فقط، ولا تخزن ملفات فيديو أو صوت. فصل الحساب يحذف سجل الربط المحفوظ.

## 4) ما الذي يفعله التفويض؟
تطلب شاشة Google:
- `openid email profile` للتحقق من الحساب وعرض اسم الحساب.
- `https://www.googleapis.com/auth/youtube.readonly` لقراءة القنوات وقوائم الفيديو التابعة للحساب.

لا نطلب `youtube.upload` أو صلاحيات النشر أو إدارة التعليقات في هذه النسخة. يمكن طلبها لاحقًا فقط عند بناء ميزة نشر محددة والحصول على موافقة صريحة من المستخدم ومراجعة Google.

## 5) حدود المحتوى والحقوق
- تعرض MyMusic بيانات القناة والقوائم ومعرّفات الفيديو وروابطها العامة.
- التشغيل داخل MyMusic يتم عبر مشغل YouTube الرسمي الظاهر للمستخدم.
- لا يتم تنزيل أو نسخ الفيديو أو الصوت، ولا فصل المسار الصوتي، ولا التشغيل المخفي/في الخلفية.
- لا تُعرض إحصاءات خاصة أو أرباح إلا بصلاحيات API المناسبة ومراجعة أهلية الوصول.

## 6) اختبار قبل الإطلاق
1. استخدم حسابًا أضفته إلى Test users.
2. افتح صفحة MyMusic على النطاق الرسمي، ثم اضغط «تسجيل الدخول واختيار قناتي على YouTube».
3. وافق على الصلاحيات، واختر الحساب الصحيح.
4. تأكد من ظهور اسم القناة، ثم اضغط «دمج هذه القناة».
5. اختبر فيديو واحدًا داخل المشغل الرسمي، ثم اختبر قناة عامة.
6. اختبر فصل الحساب، ورفض الصلاحية، وانتهاء الجلسة.
7. لا تعلن أن الربط متاح للعامة قبل اجتياز مراجعة OAuth ونشر هذه النسخة على النطاق الرسمي.

**مهم:** معاينات فروع Cloudflare ليست نطاق OAuth المعتمد في هذا الإعداد. يجب نشر الكود على `mymusic-egypt.pages.dev` بعد مراجعة ودمج التغييرات، أو تسجيل Redirect URI آخر ثابت ومصرّح به في Google Cloud.
