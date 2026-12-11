const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");

const source = fs.readFileSync("functions/api/payments/xpay/webhook.js", "utf8")
  .replace("export async function onRequest", "async function onRequest")
  + "\nglobalThis.__xpayWebhook = onRequest;";

function loadHandler() {
  const context = vm.createContext({
    Response, Request, URL, JSON, Boolean, Number, Math, Object, String, Date,
    TextEncoder, crypto: webcrypto
  });
  vm.runInContext(source, context, { filename: "functions/api/payments/xpay/webhook.js" });
  return context.__xpayWebhook;
}

async function signature(secret, body, timestamp = Math.floor(Date.now() / 1000)) {
  const key = await webcrypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const bytes = await webcrypto.subtle.sign(
    "HMAC", key, new TextEncoder().encode(timestamp + "." + body)
  );
  const hex = [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return { timestamp, header: "t=" + timestamp + ",v1=" + hex };
}

function fakeDb() {
  const ids = new Set();
  return {
    ids,
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async run() {
              const id = values[0];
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

const secret = "test-only-xpay-webhook-secret";
const payload = JSON.stringify({ id: "evt_test_001", type: "payment.succeeded" });

test("XPay webhook rejects invalid signatures", async () => {
  const handler = loadHandler();
  const response = await handler({
    request: new Request("https://wallet.test/api/payments/xpay/webhook", {
      method: "POST", headers: { "XPay-Signature": "t=1,v1=" + "0".repeat(64) }, body: payload
    }),
    env: { XPAY_WEBHOOK_SECRET: secret, DB: fakeDb() }
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).status, "stale_signature");
});

test("XPay webhook persists a verified event and does not mark payment paid", async () => {
  const handler = loadHandler();
  const signed = await signature(secret, payload);
  const response = await handler({
    request: new Request("https://wallet.test/api/payments/xpay/webhook", {
      method: "POST", headers: { "XPay-Signature": signed.header }, body: payload
    }),
    env: { XPAY_WEBHOOK_SECRET: secret, DB: fakeDb() }
  });
  const body = await response.json();
  assert.equal(response.status, 202);
  assert.equal(body.status, "event_received");
  assert.equal(body.signatureVerified, true);
  assert.equal(body.paymentUpdated, false);
  assert.equal(body.notificationStatus, "pending");
});

test("XPay webhook deduplicates a repeated provider event id", async () => {
  const handler = loadHandler();
  const db = fakeDb();
  const signed = await signature(secret, payload);
  const makeRequest = () => new Request("https://wallet.test/api/payments/xpay/webhook", {
    method: "POST", headers: { "XPay-Signature": signed.header }, body: payload
  });
  const first = await handler({ request: makeRequest(), env: { XPAY_WEBHOOK_SECRET: secret, DB: db } });
  const second = await handler({ request: makeRequest(), env: { XPAY_WEBHOOK_SECRET: secret, DB: db } });
  assert.equal(first.status, 202);
  assert.equal(second.status, 200);
  assert.equal((await second.json()).status, "duplicate_event_ignored");
  assert.equal(db.ids.size, 1);
});

test("XPay webhook fails closed if durable storage is unavailable", async () => {
  const handler = loadHandler();
  const signed = await signature(secret, payload);
  const response = await handler({
    request: new Request("https://wallet.test/api/payments/xpay/webhook", {
      method: "POST", headers: { "XPay-Signature": signed.header }, body: payload
    }),
    env: { XPAY_WEBHOOK_SECRET: secret }
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).status, "event_storage_unavailable");
});
