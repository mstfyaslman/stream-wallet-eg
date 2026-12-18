const BASE_URL = "https://noon-api-gateway.noon.partners";
const USER_AGENT = "StreamWalletNoonConnector/1.0";

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function pemToDer(pem) {
  const normalized = String(pem || "").replace(/\\n/g, "\n").trim();
  if (!normalized.includes("-----BEGIN PRIVATE KEY-----")) {
    throw new Error("NOON_PRIVATE_KEY must be a PKCS#8 PEM private key (BEGIN PRIVATE KEY).");
  }
  const body = normalized
    .replace("-----BEGIN PRIVATE KEY-----", "")
    .replace("-----END PRIVATE KEY-----", "")
    .replace(/\s/g, "");
  const binary = atob(body);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function createJwt(keyId, privateKeyPem) {
  const header = base64Url(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claims = base64Url(new TextEncoder().encode(JSON.stringify({
    sub: keyId,
    iat: Math.floor(Date.now() / 1000),
    jti: crypto.randomUUID(),
  })));
  const signingInput = header + "." + claims;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToDer(privateKeyPem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(signingInput),
  );
  return signingInput + "." + base64Url(new Uint8Array(signature));
}

function sessionCookie(response) {
  const values = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [response.headers.get("set-cookie")].filter(Boolean);
  const cookies = values
    .map((value) => value.split(";")[0].trim())
    .filter(Boolean);
  if (!cookies.length) throw new Error("Noon login returned no session cookie.");
  return cookies.join("; ");
}

/**
 * Authenticate with Noon and return the service-account identity.
 * Keep this helper server-side; never return the session cookie to a browser.
 */
export async function getNoonIdentity(env) {
  const keyId = env.NOON_KEY_ID;
  const privateKey = env.NOON_PRIVATE_KEY;
  const projectCode = env.NOON_PROJECT_CODE;

  if (!keyId || !privateKey || !projectCode) {
    throw new Error("Missing one or more required Noon secrets: NOON_KEY_ID, NOON_PRIVATE_KEY, NOON_PROJECT_CODE.");
  }

  const token = await createJwt(keyId, privateKey);
  const login = await fetch(BASE_URL + "/identity/public/v1/api/login", {
    method: "POST",
    headers: {
      "User-Agent": USER_AGENT,
      "Content-Type": "application/json",
      "Accept": "application/json",
    },
    body: JSON.stringify({
      token,
      default_project_code: projectCode,
    }),
  });

  if (login.status !== 200) {
    // Do not forward provider response bodies because they may contain sensitive diagnostics.
    throw new Error("Noon authentication failed (HTTP " + login.status + "). Check the service-account key, project code, account permissions, and server clock.");
  }

  const cookie = sessionCookie(login);
  const whoami = await fetch(BASE_URL + "/identity/v1/whoami", {
    method: "GET",
    headers: {
      "User-Agent": USER_AGENT,
      "Accept": "application/json",
      "Cookie": cookie,
    },
  });

  if (!whoami.ok) {
    throw new Error("Noon identity check failed (HTTP " + whoami.status + ").");
  }

  return await whoami.json();
}
