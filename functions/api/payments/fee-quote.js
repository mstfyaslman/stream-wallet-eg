const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }
});

/*
 * POST /api/payments/fee-quote
 * Preview only. Does not create an order, save a ledger entry, or charge a fee.
 * Input: { itemAmountMinor: integer } where 100 minor units = EGP 1.00.
 */
export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (request.headers.get("Origin") !== new URL(request.url).origin) return json({ error: "origin_not_allowed" }, 403);
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const amount = body?.itemAmountMinor;
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000000) {
    return json({ error: "invalid_item_amount" }, 400);
  }
  const feeMinor = Math.min(2000, Math.max(50, Math.round(amount * 0.01)));
  return json({
    currency: "EGP",
    itemAmountMinor: amount,
    streamFeeMinor: feeMinor,
    totalPreviewMinor: amount + feeMinor,
    feeRule: { ratePercent: 1, minimumMinor: 50, maximumMinor: 2000 },
    collectionEnabled: env.STREAM_TRANSACTION_FEES_ENABLED === "true",
    chargeable: false,
    note: "عرض تقديري فقط. لا يتم تحصيل العمولة قبل موافقة مزود الدفع والاتفاق معه."
  });
}
