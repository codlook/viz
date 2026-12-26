// Minimal static file server for local development (plus the mock REST/GraphQL/WebSocket API
// in mock-api.js under /api, /graphql and /ws). ES modules do not load over file://.
// Usage: deno run --allow-net --allow-read scripts/serve.js [port]

import { handleMock } from "./mock-api.js";

const ROOT = new URL("../", import.meta.url);

/** @type {Record<string, string>} */
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".geojson": "application/geo+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json",
};

/** @param {Request} req */
export async function handler(req) {
  const url = new URL(req.url);
  let pathname = decodeURIComponent(url.pathname);
  if (pathname.includes("..")) return new Response("Forbidden", { status: 403 });
  if (pathname.startsWith("/api/") || pathname === "/graphql" || pathname.startsWith("/ws/")) {
    const mock = handleMock(req, url);
    if (mock) return mock;
  }
  if (pathname.endsWith("/")) pathname += "index.html";
  const fileUrl = new URL("." + pathname, ROOT);
  try {
    const stat = await Deno.stat(fileUrl);
    if (stat.isDirectory) {
      return Response.redirect(new URL(pathname + "/", url.origin), 302);
    }
    const file = await Deno.open(fileUrl, { read: true });
    const ext = pathname.slice(pathname.lastIndexOf("."));
    return new Response(file.readable, {
      headers: {
        "content-type": MIME[ext] ?? "application/octet-stream",
        "cache-control": "no-store",
        "cross-origin-opener-policy": "same-origin",
      },
    });
  } catch {
    return new Response("Not found: " + pathname, { status: 404 });
  }
}

/**
 * Starts the server; port 0 picks a free one. Returns the server (read `addr.port`).
 * @param {number} port
 */
export function serve(port) {
  return Deno.serve({ port, hostname: "127.0.0.1", onListen() {} }, handler);
}

if (import.meta.main) {
  const port = Number(Deno.args[0] ?? Deno.env.get("PORT") ?? 4173);
  const server = serve(port);
  console.log(`Codlook Chart dev server: http://127.0.0.1:${server.addr.port}/`);
}
