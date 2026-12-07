/** 로컬 확인용 정적 서버 — dist/three-step-mockup 를 127.0.0.1 에서만. 쓰기 없음. */
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, extname, resolve } from "node:path";
const ROOT = resolve(process.argv[2] || "dist/three-step-mockup");
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".webp": "image/webp" };
createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = join(ROOT, p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
  if (!existsSync(f)) { res.writeHead(404); return res.end("404"); }
  res.writeHead(200, { "Content-Type": T[extname(f)] || "application/octet-stream", "Cache-Control": "no-store" });
  res.end(readFileSync(f));
}).listen(Number(process.env.PORT || 61130), "127.0.0.1", function () { console.log("MOCKUP http://127.0.0.1:" + this.address().port + "/"); });
