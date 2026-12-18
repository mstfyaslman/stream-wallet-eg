const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff"
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: HEADERS });

function authorized(request, env) {
  const expected = env.STREAM_ADMIN_TOKEN;
  const supplied = request.headers.get("Authorization") || "";
  if (!expected || !supplied.startsWith("Bearer ")) return false;
  const actual = supplied.slice(7);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  return diff === 0;
}

/*
 * GET /api/revenue/summary
 * Owner/admin-only read model. Customer wallet balances are never queried.
 * Only live, settled entries count as realized revenue.
 */
export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  if (!authorized(request, env)) return json({ error: "admin_authentication_required" }, 401);
  if (!env.DB || typeof env.DB.prepare !== "function") return json({ error: "database_unavailable" }, 503);
  try {
    const row = await env.DB.prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN environment = 'live' AND status = 'settled' AND direction = 'credit' THEN revenue_amount_minor ELSE 0 END), 0) AS settled_revenue_minor,
        COALESCE(SUM(CASE WHEN environment = 'live' AND status = 'settled' AND direction = 'debit' THEN net_amount_minor ELSE 0 END), 0) AS settled_expenses_minor,
        COALESCE(SUM(CASE WHEN environment = 'live' AND status = 'settled' THEN CASE WHEN direction = 'credit' THEN net_amount_minor ELSE -net_amount_minor END ELSE 0 END), 0) AS settled_net_minor,
        COALESCE(SUM(CASE WHEN environment = 'live' AND status = 'pending' THEN net_amount_minor ELSE 0 END), 0) AS pending_minor,
        COALESCE(SUM(CASE WHEN environment = 'live' AND status = 'confirmed' THEN net_amount_minor ELSE 0 END), 0) AS confirmed_unsettled_minor,
        COALESCE(SUM(CASE WHEN environment = 'live' AND status = 'refunded' THEN net_amount_minor ELSE 0 END), 0) AS refunded_minor,
        COALESCE(SUM(CASE WHEN environment = 'sandbox' THEN net_amount_minor ELSE 0 END), 0) AS sandbox_minor,
        COUNT(CASE WHEN environment = 'live' AND status = 'settled' THEN 1 END) AS settled_entries
      FROM business_revenue_entries
    `).first();
    const plans = await env.DB.prepare(
      "SELECT COUNT(*) AS active_approved_plans FROM stream_sales_plans WHERE active = 1 AND provider_approved = 1"
    ).first();
    return json({
      currency: "EGP",
      basis: "live_settled_only",
      totalsMinor: {
        settledRevenue: Number(row?.settled_revenue_minor || 0),
        settledExpenses: Number(row?.settled_expenses_minor || 0),
        settledNetProfit: Number(row?.settled_net_minor || 0),
        pending: Number(row?.pending_minor || 0),
        confirmedUnsettled: Number(row?.confirmed_unsettled_minor || 0),
        refunded: Number(row?.refunded_minor || 0),
        sandboxExcluded: Number(row?.sandbox_minor || 0)
      },
      settledEntries: Number(row?.settled_entries || 0),
      activeApprovedSalesPlans: Number(plans?.active_approved_plans || 0),
      note: "الأرقام الفعلية تشمل قيود live المسوّاة فقط؛ لا يتم احتساب sandbox أو الطلبات المعلقة كأرباح."
    });
  } catch {
    return json({ error: "revenue_summary_unavailable" }, 503);
  }
}
