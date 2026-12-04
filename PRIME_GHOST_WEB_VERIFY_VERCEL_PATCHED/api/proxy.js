// Signed pass-through from the Vercel page to the verification backend on the bot host.
// Preconfigured deployment values. Keep this Vercel repository PRIVATE.
const crypto = require("crypto");
const BACKEND_URL = "https://adopted-experimental-caribbean-layout.trycloudflare.com";
const FP_PROXY_SECRET = "e25c20139cf0a837030bdf3d39eafec77906a1978b19b1460753aab6c510dd3f";

const ROUTES = new Set(["session", "challenge", "human", "continue", "return", "postback"]);

async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) return req.body.toString("utf8");
    return typeof req.body === "string" ? req.body : JSON.stringify(req.body);
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4096) throw new Error("too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

module.exports = async (req, res) => {
  const reply = (status, body) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(typeof body === "string" ? body : JSON.stringify(body));
  };
  const route = new URL(req.url, "http://x").searchParams.get("route") || (req.query && req.query.route);
  if (!ROUTES.has(route)) return reply(404, { error: "not_found" });
  if (req.method !== "POST") return reply(405, { error: "post_only" });

  const backend = (BACKEND_URL || "").replace(/\/+$/, "");
  const secret = process.env.FP_PROXY_SECRET || FP_PROXY_SECRET;
  if (!backend || secret.length < 32) return reply(500, { error: "proxy_not_configured" });

  let body;
  try {
    body = await readBody(req); // also throws on malformed JSON in Vercel's body helper
  } catch (e) {
    return reply(400, { error: "bad_body" });
  }
  if (!body || Buffer.byteLength(body) > 4096) return reply(413, { error: "bad_length" });

  const path = "/api/" + route;
  const ip = String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  const ts = String(Math.floor(Date.now() / 1000));
  const signature = crypto.createHmac("sha256", secret).update(`${ts}\nPOST\n${path}\n${ip}\n`).update(body).digest("hex");

  try {
    const upstream = await fetch(backend + path, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(25000),
      headers: { "Content-Type": "application/json", "X-FP-Ts": ts, "X-FP-Client-IP": ip, "X-FP-Sig": signature },
      body,
    });
    return reply(upstream.status, await upstream.text());
  } catch (e) {
    console.error("backend unreachable:", e.name);
    return reply(502, { error: "backend_unreachable" });
  }
};
