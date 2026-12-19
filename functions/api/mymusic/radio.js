const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export async function onRequest({ request, env }) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { ...HEADERS, "Allow": "GET, HEAD" } });
  }
  if (env.MYMUSIC_RADIO_LICENSE_CONFIRMED !== "true") {
    return new Response("Radio stream is not enabled until broadcasting rights are confirmed.", { status: 503, headers: HEADERS });
  }
  let stream;
  try {
    stream = new URL(env.MYMUSIC_RADIO_URL || "");
    if (stream.protocol !== "https:" || stream.username || stream.password) throw new Error("invalid stream URL");
  } catch {
    return new Response("Licensed radio stream is not configured.", { status: 503, headers: HEADERS });
  }
  return Response.redirect(stream.toString(), 302);
}