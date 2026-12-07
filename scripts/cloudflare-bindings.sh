#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ -e wrangler.toml ]]; then
  echo "تم إيقاف السكربت: wrangler.toml موجود بالفعل ولن يتم استبداله."
  exit 1
fi

: "${D1_DATABASE_ID:?ضع معرف D1 في D1_DATABASE_ID بعد إنشاء stream-wallet-db من Cloudflare}"
: "${SOCIAL_KV_ID:?ضع معرف KV في SOCIAL_KV_ID بعد إنشاء namespace باسم SOCIAL_KV من Cloudflare}"

if [[ "$D1_DATABASE_ID" == "REPLACE_WITH_"* || "$SOCIAL_KV_ID" == "REPLACE_WITH_"* ]]; then
  echo "المعرفات لا تزال قيمًا تجريبية. لم يتم إنشاء أي ملف."
  exit 1
fi

cat > wrangler.toml <<EOF
name = "stream-wallet-eg"
compatibility_date = "2026-12-08"
pages_build_output_dir = "./"

[[d1_databases]]
binding = "DB"
database_name = "stream-wallet-db"
database_id = "$D1_DATABASE_ID"
migrations_dir = "migrations"

[[d1_databases]]
binding = "STREAM_DB"
database_name = "stream-wallet-db"
database_id = "$D1_DATABASE_ID"

[[kv_namespaces]]
binding = "SOCIAL_KV"
id = "$SOCIAL_KV_ID"
EOF

echo "تم إنشاء wrangler.toml محليًا دون تعديل ملفات المشروع الأخرى."
echo "راجع الملف ثم اربط إعدادات D1 وKV في Production وPreview داخل Cloudflare Pages."
