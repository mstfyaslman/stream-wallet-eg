const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store"
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: HEADERS });
}

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);

  const result = {
    checkedAt: new Date().toISOString(),
    bindings: {
      DB: Boolean(env.DB),
      STREAM_DB: Boolean(env.STREAM_DB),
      SOCIAL_KV: Boolean(env.SOCIAL_KV)
    },
    checks: {
      DB: "not_configured",
      STREAM_DB: "not_configured",
      SOCIAL_KV: "not_configured"
    }
  };

  for (const name of ["DB", "STREAM_DB"]) {
    const binding = env[name];
    if (!binding) continue;
    try {
      await binding.prepare("SELECT 1 AS ok").first();
      result.checks[name] = "ok";
    } catch {
      result.checks[name] = "error";
    }
  }

  if (env.SOCIAL_KV) {
    try {
      await env.SOCIAL_KV.get("__stream_wallet_healthcheck__");
      result.checks.SOCIAL_KV = "ok";
    } catch {
      result.checks.SOCIAL_KV = "error";
    }
  }

  const healthy = Object.values(result.checks).every((value) => value === "ok");
  return json(result, healthy ? 200 : 503);
}
