// Local development server: serves the site and proxies /api/track.
// Usage: node proxy/server.js   (Node 18+, no dependencies)

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT) || 8787;
const HOST = "127.0.0.1";
const SITE_ROOT = path.resolve(__dirname, "..");
const ALLOWED_HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
const PUBLIC_FILES = new Set(["index.html", "style.css", "script.js"]);
const PUBLIC_DIRS = ["js/", "assets/"];
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};
const UPSTREAM_URL = "https://dlv-api.delhivery.com/v3/unified-tracking-new";
const UPSTREAM_HEADERS = {
  Origin: "https://www.delhivery.com",
  Referer: "https://www.delhivery.com/",
  Accept: "application/json, text/plain, */*",
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36",
};
const AWB_PATTERN = /^\d{8,20}$/;

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...SECURITY_HEADERS });
  res.end(JSON.stringify(body));
}

async function handleTrack(wbn, res) {
  if (!AWB_PATTERN.test(wbn)) {
    return sendJson(res, 400, { message: "Waybill numbers are 8 to 20 digits." });
  }
  try {
    const upstream = await fetch(`${UPSTREAM_URL}?wbn=${encodeURIComponent(wbn)}`, {
      headers: UPSTREAM_HEADERS,
      signal: AbortSignal.timeout(15000),
    });
    const body = await upstream.text();
    console.log(`[track] ${wbn} -> ${upstream.status}`);
    res.writeHead(upstream.status, {
      "Content-Type": upstream.headers.get("content-type") || "application/json",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
    });
    res.end(body);
  } catch (err) {
    console.error(`[track] ${wbn} failed: ${err.message}`);
    sendJson(res, 502, { message: "Could not reach the tracking service." });
  }
}

function notFound(res) {
  res.writeHead(404, { "Content-Type": "text/plain", ...SECURITY_HEADERS });
  res.end("Not found");
}

function isPublic(relative) {
  return PUBLIC_FILES.has(relative) || PUBLIC_DIRS.some((dir) => relative.startsWith(dir));
}

function serveStatic(pathname, res) {
  let relative;
  try {
    relative = pathname === "/" ? "index.html" : decodeURIComponent(pathname).replace(/^\/+/, "");
  } catch {
    return notFound(res);
  }
  const filePath = path.resolve(SITE_ROOT, relative);
  const isHidden = relative.split("/").some((part) => part.startsWith("."));

  if (!filePath.startsWith(SITE_ROOT + path.sep) || isHidden || !isPublic(relative)) {
    return notFound(res);
  }

  fs.readFile(filePath, (err, data) => {
    if (err) return notFound(res);
    res.writeHead(200, {
      "Content-Type": CONTENT_TYPES[path.extname(filePath)] || "application/octet-stream",
      ...SECURITY_HEADERS,
    });
    res.end(data);
  });
}

http
  .createServer((req, res) => {
    // Blocks DNS-rebinding: a page on another domain pointed at 127.0.0.1 still sends its own Host.
    if (!ALLOWED_HOSTS.has(req.headers.host)) return sendJson(res, 421, { message: "Unknown host." });
    const { pathname, searchParams } = new URL(req.url, `http://${req.headers.host}`);
    if (req.method !== "GET") return sendJson(res, 405, { message: "Method not allowed." });
    if (pathname === "/api/track") return handleTrack((searchParams.get("wbn") || "").trim(), res);
    serveStatic(pathname, res);
  })
  .listen(PORT, HOST, () => console.log(`Parcel tracker running at http://localhost:${PORT}`));
