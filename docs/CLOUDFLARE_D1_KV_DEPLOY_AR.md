# إعداد Cloudflare D1 وKV لمحفظة Stream Wallet

هذا الدليل يضيف التخزين إلى المستودع الحالي دون حذف صفحات أو وظائف. الإعدادات هنا لا تفعّل استقبال الأموال ولا تنشئ تكاملًا بنكيًا.

## ما الذي أصبح موجودًا في المستودع؟

- `DB`: قاعدة D1 لحسابات التسوق، وتستخدمها `functions/api/shopping-accounts.js`.
- `STREAM_DB`: الاسم الثاني لنفس قاعدة D1؛ تستخدمه واجهة `/api/stream-services/catalog`.
- `SOCIAL_KV`: مساحة KV التي تتطلبها بعض تكاملات Meta.
- `migrations/0005_stream_services_catalog.sql`: إنشاء جدول كتالوج الخدمات عند عدم وجوده. كل خدمة تبدأ بحالة `pending` ولا تصبح متاحة للدفع تلقائيًا.
- `/api/storage-health`: فحص آمن للـ bindings واتصال D1 وKV دون عرض أسرار.

## 1. إنشاء الموارد من Cloudflare

من لوحة Cloudflare افتح **Workers & Pages → D1 SQL Database → Create database**، وأنشئ قاعدة باسم:

`stream-wallet-db`

انسخ **Database ID** الظاهر في تفاصيل القاعدة.

ثم افتح **Workers & Pages → KV → Create namespace** وأنشئ مساحة باسم:

`SOCIAL_KV`

انسخ **Namespace ID**.

لا تنشئ قاعدة ثانية باسم مختلف لـ STREAM_DB؛ الاسمان DB وSTREAM_DB يجب أن يشيرا إلى قاعدة D1 نفسها.

## 2. إعداد bindings في Pages

افتح مشروع Pages المرتبط بالمستودع `mstfyaslman/stream-wallet-eg`، ثم **Settings → Functions → D1 database bindings** وأضف:

| Variable name | Database |
| --- | --- |
| DB | stream-wallet-db |
| STREAM_DB | stream-wallet-db |

ثم من **Settings → Functions → KV namespace bindings** أضف:

| Variable name | Namespace |
| --- | --- |
| SOCIAL_KV | SOCIAL_KV |

كرر الإعدادات في **Production** و**Preview** إن كنت تستخدم بيئة Preview. تأكد أن الاسمين DB وSTREAM_DB مربوطان بنفس Database ID.

## 3. إعداد ملف Wrangler محليًا (اختياري)

انسخ `wrangler.toml.example` إلى `wrangler.toml` بعد استبدال المعرفات التجريبية، أو شغّل السكربت من الطرفية بعد تعيين المتغيرين:

```bash
export D1_DATABASE_ID="ضع-Database-ID-الحقيقي"
export SOCIAL_KV_ID="ضع-Namespace-ID-الحقيقي"
bash scripts/cloudflare-bindings.sh
```

السكربت يرفض استبدال ملف `wrangler.toml` الموجود. لا ترفع أي مفاتيح سرية إلى GitHub.

## 4. تطبيق migrations

بعد التأكد من اسم قاعدة البيانات ومعرفها، ومن وجود ملفات migrations في المستودع، نفّذ من الطرفية الموثقة مع Cloudflare:

```bash
npx wrangler d1 migrations list stream-wallet-db --remote
npx wrangler d1 migrations apply stream-wallet-db --remote
```

راجع قائمة migrations قبل الموافقة على التطبيق. لا تحذف جداول أو تعدّل بيانات قائمة يدويًا. إذا ظهرت migration قديمة غير متوقعة، أوقف العملية وراجعها أولًا.

## 5. الاختبار بعد النشر

افتح:

- `https://streamwallet-eg.com/api/storage-health`
- `https://streamwallet-eg.com/api/health`
- `https://streamwallet-eg.com/api/stream-services/catalog`

في فحص التخزين يجب أن تكون قيم DB وSTREAM_DB وSOCIAL_KV هي `ok`. إذا ظهرت `not_configured` فراجع bindings في بيئة Pages الصحيحة. إذا ظهرت `error` فراجع صلاحيات الموارد ووجود migrations.

## تنبيه مهم حول الدفع

وجود D1 أو KV لا يعني أن الدفع يعمل. تبقى المدفوعات والبطاقات وفوري والتحويلات معطلة حتى توقيع اتفاقية مع مزود مرخص، واستلام بيانات التكامل الرسمية، وإعداد Webhooks والتحقق من التوقيع، ثم تنفيذ اختبارات ناجحة. لا تضع بيانات بطاقات أو أسرار بنكية في الواجهة أو مستودع GitHub.
