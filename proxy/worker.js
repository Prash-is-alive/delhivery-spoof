// Cloudflare Worker: proxies /api/track for the GitHub Pages site.
// Set ALLOWED_ORIGINS to the origins allowed to call this worker.
// The Origin check only stops browsers; the per-IP rate limit stops scripts.

import { RateLimiter } from "./rate-limiter.js";

export { RateLimiter };

const ALLOWED_ORIGINS = [
  "https://prash-is-alive.github.io",
  "http://localhost:8787",
];

const UPSTREAM_URL = "https://dlv-api.delhivery.com/v3/unified-tracking-new";
const UPSTREAM_HEADERS = {
  Origin: "https://www.delhivery.com",
  Referer: "https://www.delhivery.com/",
  Accept: "application/json, text/plain, */*",
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36",
};
const AWB_PATTERN = /^\d{8,20}$/;
const RATE_LIMIT = 30;
const RATE_PERIOD_MS = 60_000;

const BASE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

function corsHeaders(origin) {
  return ALLOWED_ORIGINS.includes(origin)
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET, OPTIONS", Vary: "Origin" }
    : { Vary: "Origin" };
}

function json(status, body, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...BASE_HEADERS, ...corsHeaders(origin) },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const url = new URL(request.url);

    if (url.protocol === "http:") {
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...corsHeaders(origin), "Access-Control-Allow-Headers": "Accept" } });
    }
    if (request.method !== "GET" || url.pathname !== "/api/track") {
      return json(404, { message: "Not found." }, origin);
    }
    if (!ALLOWED_ORIGINS.includes(origin)) {
      return json(403, { message: "Origin not allowed." }, origin);
    }

    const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
    const limiter = env.RATE_LIMITER.get(env.RATE_LIMITER.idFromName(clientIp));
    if (!(await limiter.check(RATE_LIMIT, RATE_PERIOD_MS))) {
      return json(429, { message: "Too many lookups. Try again in a minute." }, origin);
    }

    const wbn = (url.searchParams.get("wbn") || "").trim();
    if (!AWB_PATTERN.test(wbn)) {
      return json(400, { message: "Waybill numbers are 8 to 20 digits." }, origin);
    }

    try {
      const upstream = await fetch(`${UPSTREAM_URL}?wbn=${encodeURIComponent(wbn)}`, { headers: UPSTREAM_HEADERS });
      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          "Content-Type": upstream.headers.get("content-type") || "application/json",
          ...BASE_HEADERS,
          ...corsHeaders(origin),
        },
      });
    } catch {
      return json(502, { message: "Could not reach the tracking service." }, origin);
    }
  },
};
