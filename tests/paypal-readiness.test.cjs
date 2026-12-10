const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("functions/api/payments/paypal.js", "utf8")
  .replace("export async function onRequest", "async function onRequest")
  + "\nglobalThis.__paypalOnRequest = onRequest;";

function loadHandler() {
  const context = vm.createContext({ Response, URL, JSON, Boolean });
  vm.runInContext(source, context, { filename: "functions/api/payments/paypal.js" });
  return context.__paypalOnRequest;
}

test("GET readiness remains disabled when no PayPal credentials exist", async () => {
  const handler = loadHandler();
  const response = await handler({
    request: new Request("https://streamwallet-eg.com/api/payments/paypal", { method: "GET" }),
    env: {}
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.provider, "paypal");
  assert.equal(body.enabled, false);
  assert.equal(body.capabilities.createOrder, false);
  assert.equal(body.capabilities.captureOrder, false);
  assert.equal(body.capabilities.verifyWebhook, false);
  assert.equal(body.capabilities.acceptCustomerFunds, false);
  assert.equal(body.status, "awaiting_business_account_and_merchant_onboarding");
});

test("configured credentials never activate PayPal without technical acceptance", async () => {
  const handler = loadHandler();
  const response = await handler({
    request: new Request("https://streamwallet-eg.com/api/payments/paypal", { method: "GET" }),
    env: {
      PAYPAL_CLIENT_ID: "test-client-id",
      PAYPAL_CLIENT_SECRET: "must-not-be-returned",
      PAYPAL_WEBHOOK_ID: "test-webhook-id",
      PAYPAL_MERCHANT_APPROVED: "true",
      PAYPAL_ENVIRONMENT: "sandbox"
    }
  });
  const raw = await response.text();
  const body = JSON.parse(raw);

  assert.equal(response.status, 200);
  assert.equal(body.enabled, false);
  assert.equal(body.status, "technical_acceptance_required");
  assert.equal(body.environment, "sandbox");
  assert.equal(body.capabilities.acceptCustomerFunds, false);
  assert.equal(raw.includes("must-not-be-returned"), false);
  assert.equal(raw.includes("test-client-id"), false);
});

test("non-GET requests are rejected without changing payment state", async () => {
  const handler = loadHandler();
  const response = await handler({
    request: new Request("https://streamwallet-eg.com/api/payments/paypal", { method: "POST" }),
    env: {}
  });
  const body = await response.json();

  assert.equal(response.status, 405);
  assert.equal(body.enabled, false);
  assert.equal(body.status, "not_enabled");
});
