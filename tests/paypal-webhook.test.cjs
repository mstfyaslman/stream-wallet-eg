const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");

const source = fs.readFileSync("functions/api/payments/paypal/webhook.js", "utf8")
  .replace("export async function onRequest", "async function onRequest")
  + "\nglobalThis.__paypalWebhook = onRequest;";

function loadHandler(fetchImpl) {
  const context = vm.createContext({
    Response, Request, URL, JSON, Boolean, Number, Math, Object, String, Date,
    TextEncoder, crypto: webcrypto, btoa, fetch: fetchImpl
  });
  vm.runInContext(source, context, { filename: "functions/api/payments/paypal/webhook.js" });
  return context.__paypalWebhook;
}

function fakeDb() {
  const ids = new Set();
  return {
    ids,
    prepare() {
      return {
        bind(...values) {
          return {
            async run() {
              const id = values[1];
              const before = ids.size;
              ids.add(id);
              return { meta: { changes: ids.size - before } };
            }
          };
        }
      };
    }
  };
}

const env = {
  PAYPAL_CLIENT_ID: "sandbox-client-id",
  PAYPAL_CLIENT_SECRET: "sandbox-client-secret",
  PAYPAL_WEBHOOK_ID: "test-webhook-id",
  PAYPAL_ENVIRONMENT: "sandbox"
};
const event = { id: "WH-EVENT-001", event_type: "PAYMENT.CAPTURE.COMPLETED", resource_type: "capture", resource: { id: "CAPTURE-001" } };
const body = JSON.stringify(event);
const incomingHeaders = {
  "paypal-auth-algo": "SHA256withRSA",
  "paypal-cert-url": "https://api-m.sandbox.paypal.com/v1/notifications/certs/test",
  "paypal-transmission-id": "transmission-001",
  "paypal-transmission-sig": "test-signature",
  "paypal-transmission-time": "2026-12-11T04:00:00Z"
};

function successfulFetch(calls) {
  return async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/v1/oauth2/token")) {
      return new Response(JSON.stringify({ access_token: "test-access-token" }), { status: 200 });
    }
    return new Response(JSON.stringify({ verification_status: "SUCCESS" }), { status: 200 });
  };
}

test("PayPal webhook rejects missing credentials and webhook id", async () => {
  const handler = loadHandler(async () => { throw new Error("should not call network"); });
  const response = await handler({
    request: new Request("https://wallet.test/api/payments/paypal/webhook", { method: "POST", body }),
    env: { DB: fakeDb() }
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).status, "webhook_configuration_missing");
});

test("PayPal webhook verifies with PayPal and stores the event without fulfilling payment", async () => {
  const calls = [];
  const db = fakeDb();
  const handler = loadHandler(successfulFetch(calls));
  const response = await handler({
    request: new Request("https://wallet.test/api/payments/paypal/webhook", {
      method: "POST", headers: incomingHeaders, body
    }),
    env: { ...env, DB: db }
  });
  const result = await response.json();
  assert.equal(response.status, 202);
  assert.equal(result.signatureVerified, true);
  assert.equal(result.status, "event_received");
  assert.equal(result.paymentUpdated, false);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, "https://api-m.sandbox.paypal.com/v1/notifications/verify-webhook-signature");
  assert.equal(JSON.parse(calls[1].options.body).webhook_id, env.PAYPAL_WEBHOOK_ID);
  assert.equal(db.ids.has(event.id), true);
});

test("PayPal webhook rejects an event when PayPal signature verification fails", async () => {
  const handler = loadHandler(async (url) => {
    if (url.endsWith("/v1/oauth2/token")) {
      return new Response(JSON.stringify({ access_token: "test-access-token" }), { status: 200 });
    }
    return new Response(JSON.stringify({ verification_status: "FAILURE" }), { status: 200 });
  });
  const response = await handler({
    request: new Request("https://wallet.test/api/payments/paypal/webhook", {
      method: "POST", headers: incomingHeaders, body
    }),
    env: { ...env, DB: fakeDb() }
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).status, "signature_verification_failed");
});

test("PayPal webhook deduplicates a verified provider event", async () => {
  const db = fakeDb();
  const handler = loadHandler(successfulFetch([]));
  const makeRequest = () => new Request("https://wallet.test/api/payments/paypal/webhook", {
    method: "POST", headers: incomingHeaders, body
  });
  const first = await handler({ request: makeRequest(), env: { ...env, DB: db } });
  const second = await handler({ request: makeRequest(), env: { ...env, DB: db } });
  assert.equal(first.status, 202);
  assert.equal(second.status, 200);
  assert.equal((await second.json()).status, "duplicate_event_ignored");
  assert.equal(db.ids.size, 1);
});
