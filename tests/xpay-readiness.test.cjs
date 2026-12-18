const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("functions/api/payments/xpay.js", "utf8")
  .replace("export async function onRequest", "async function onRequest")
  + "\nglobalThis.__xpayReadiness = onRequest;";

function loadHandler(fetchImpl) {
  const context = vm.createContext({ Response, Request, JSON, Boolean, Array, Set, fetch: fetchImpl });
  vm.runInContext(source, context, { filename: "functions/api/payments/xpay.js" });
  return context.__xpayReadiness;
}

test("XPay readiness fails closed when secret key is missing", async () => {
  const handler = loadHandler(async () => { throw new Error("must not call provider"); });
  const response = await handler({
    request: new Request("https://wallet.test/api/payments/xpay", { headers: { "X-Stream-Admin-Check": "admin-check-test" } }),
    env: { XPAY_STATUS_CHECK_TOKEN: "admin-check-test", XPAY_PUBLIC_KEY: "pk_test_example", XPAY_WEBHOOK_SECRET: "whsec_example" }
  });
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.equal(body.status, "secret_key_missing");
  assert.equal(body.publicKeyConfigured, true);
  assert.equal(body.webhookConfigured, true);
  assert.equal(body.checkoutEnabled, false);
});

test("XPay readiness checks account using server-side bearer key and returns test mode", async () => {
  let request;
  const handler = loadHandler(async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({
      id: "acct_private_test",
      defaultCurrency: "EGP",
      supportedCurrencies: [{ code: "EGP", paymentMethodTypes: ["card", "fawry"] }],
      livemode: false,
      livePaymentsEnabled: false,
      apiKey: { type: "SECRET", mode: "test", permissions: ["CHECKOUT_CREATE"] }
    }), { status: 200, headers: { "content-type": "application/json" } });
  });
  const response = await handler({
    request: new Request("https://wallet.test/api/payments/xpay", { headers: { "X-Stream-Admin-Check": "admin-check-test" } }),
    env: { XPAY_STATUS_CHECK_TOKEN: "admin-check-test", XPAY_SECRET_KEY: "sk_test_private", XPAY_PUBLIC_KEY: "pk_test_public", XPAY_WEBHOOK_SECRET: "whsec_test" }
  });
  const body = await response.json();
  assert.equal(request.url, "https://api.xpay.app/account");
  assert.equal(request.options.headers.authorization, "Bearer sk_test_private");
  assert.equal(body.status, "test_mode_account_verified");
  assert.equal(body.keyMode, "test");
  assert.deepEqual(body.egpPaymentMethods, ["card", "fawry"]);
  assert.equal(body.checkoutEnabled, false);
  assert.equal(body.fundsAccepted, false);
  assert.equal(JSON.stringify(body).includes("sk_test_private"), false);
});

test("XPay readiness does not report live enabled unless provider confirms it", async () => {
  const handler = loadHandler(async () => new Response(JSON.stringify({
    defaultCurrency: "EGP",
    supportedCurrencies: [{ code: "EGP", paymentMethodTypes: ["card"] }],
    livemode: true,
    livePaymentsEnabled: false,
    apiKey: { type: "SECRET", mode: "live", permissions: [] }
  }), { status: 200 }));
  const response = await handler({
    request: new Request("https://wallet.test/api/payments/xpay", { headers: { "X-Stream-Admin-Check": "admin-check-test" } }),
    env: { XPAY_STATUS_CHECK_TOKEN: "admin-check-test", XPAY_SECRET_KEY: "sk_live_private" }
  });
  const body = await response.json();
  assert.equal(body.status, "live_activation_pending");
  assert.equal(body.livePaymentsEnabled, false);
  assert.equal(body.fundsAccepted, false);
});

test("XPay readiness rejects invalid credentials without exposing provider response", async () => {
  const handler = loadHandler(async () => new Response(JSON.stringify({
    error: { message: "private provider diagnostic" }
  }), { status: 401 }));
  const response = await handler({
    request: new Request("https://wallet.test/api/payments/xpay", { headers: { "X-Stream-Admin-Check": "admin-check-test" } }),
    env: { XPAY_STATUS_CHECK_TOKEN: "admin-check-test", XPAY_SECRET_KEY: "sk_bad" }
  });
  const body = await response.json();
  assert.equal(response.status, 502);
  assert.equal(body.status, "secret_key_rejected_or_permission_denied");
  assert.equal(JSON.stringify(body).includes("private provider diagnostic"), false);
});

test("XPay readiness rejects public requests without the admin check token", async () => {
  const handler = loadHandler(async () => { throw new Error("must not call provider"); });
  const response = await handler({
    request: new Request("https://wallet.test/api/payments/xpay"),
    env: { XPAY_STATUS_CHECK_TOKEN: "admin-check-test", XPAY_SECRET_KEY: "sk_test_private" }
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).status, "admin_check_authorization_required");
});

test("XPay readiness only allows GET", async () => {
  const handler = loadHandler(async () => { throw new Error("must not call provider"); });
  const response = await handler({
    request: new Request("https://wallet.test/api/payments/xpay", { method: "POST" }),
    env: { XPAY_SECRET_KEY: "sk_test_private" }
  });
  assert.equal(response.status, 405);
});
