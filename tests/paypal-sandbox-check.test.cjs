const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("functions/api/payments/paypal/sandbox-check.js", "utf8")
  .replace("export async function onRequest", "async function onRequest")
  + "\nglobalThis.__paypalSandboxCheck = onRequest;";

function loadHandler(fetchImpl = async () => {
  throw new Error("Unexpected network request in test");
}) {
  const context = vm.createContext({ Response, URL, JSON, btoa, fetch: fetchImpl });
  vm.runInContext(source, context, { filename: "functions/api/payments/paypal/sandbox-check.js" });
  return context.__paypalSandboxCheck;
}

const env = {
  PAYPAL_DIAGNOSTICS_TOKEN: "a-long-test-only-diagnostics-token",
  PAYPAL_CLIENT_ID: "sandbox-client-id",
  PAYPAL_CLIENT_SECRET: "sandbox-client-secret"
};

test("sandbox diagnostics rejects requests without admin token", async () => {
  const handler = loadHandler();
  const response = await handler({
    request: new Request("https://streamwallet-eg.com/api/payments/paypal/sandbox-check", { method: "POST" }),
    env
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).status, "unauthorized");
});

test("sandbox diagnostics refuses to run when credentials are missing", async () => {
  const handler = loadHandler();
  const response = await handler({
    request: new Request("https://streamwallet-eg.com/api/payments/paypal/sandbox-check", {
      method: "POST",
      headers: { authorization: "Bearer " + env.PAYPAL_DIAGNOSTICS_TOKEN }
    }),
    env: { PAYPAL_DIAGNOSTICS_TOKEN: env.PAYPAL_DIAGNOSTICS_TOKEN }
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).status, "credentials_missing");
});

test("sandbox diagnostics verifies OAuth without exposing token or credentials", async () => {
  let calledUrl = "";
  let calledHeaders;
  const handler = loadHandler(async (url, options) => {
    calledUrl = url;
    calledHeaders = options.headers;
    return new Response(JSON.stringify({ access_token: "never-return-this-token", expires_in: 900 }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  });
  const response = await handler({
    request: new Request("https://streamwallet-eg.com/api/payments/paypal/sandbox-check", {
      method: "POST",
      headers: { authorization: "Bearer " + env.PAYPAL_DIAGNOSTICS_TOKEN }
    }),
    env
  });
  const raw = await response.text();
  const body = JSON.parse(raw);

  assert.equal(response.status, 200);
  assert.equal(calledUrl, "https://api-m.sandbox.paypal.com/v1/oauth2/token");
  assert.equal(calledHeaders.authorization.startsWith("Basic "), true);
  assert.equal(body.status, "sandbox_oauth_verified");
  assert.equal(body.enabled, false);
  assert.equal(body.oauthVerified, true);
  assert.equal(raw.includes("never-return-this-token"), false);
  assert.equal(raw.includes(env.PAYPAL_CLIENT_SECRET), false);
  assert.equal(raw.includes(env.PAYPAL_DIAGNOSTICS_TOKEN), false);
});

test("sandbox diagnostics does not call PayPal when method is not POST", async () => {
  const handler = loadHandler();
  const response = await handler({
    request: new Request("https://streamwallet-eg.com/api/payments/paypal/sandbox-check", {
      method: "GET",
      headers: { authorization: "Bearer " + env.PAYPAL_DIAGNOSTICS_TOKEN }
    }),
    env
  });
  assert.equal(response.status, 405);
});
