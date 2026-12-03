/**
 * 업무도구 안내 라이브 셸 목업 서버(localhost 전용). node tests/browser/work-tools-live/server.mjs
 * 실제 사이드바·헤더 + 실제 WorkToolsDirectory. /api/me 만 합성 값, 외부 호출 없음. NO_DRIVE=1 이면 드라이브 연결 전.
 * 글꼴은 이 작업 폴더나 메인 체크아웃의 .next 빌드 산출물에서 읽는다(없으면 시스템 글꼴).
 */
import { context } from "esbuild";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:http";
import { spawnSync } from "node:child_process";

const dir = mkdtempSync(join(tmpdir(), "work-tools-live-"));
const nav = `import React,{useSyncExternalStore} from 'react';const subscribe=f=>{window.addEventListener('popstate',f);return()=>window.removeEventListener('popstate',f)};export const usePathname=()=>useSyncExternalStore(subscribe,()=>location.pathname);export const go=p=>{history.pushState({},'',p);window.dispatchEvent(new PopStateEvent('popstate'))};export const useRouter=()=>({push:go,replace:go,refresh:()=>{},prefetch:()=>{}});export const useSearchParams=()=>new URLSearchParams(location.search);export default function Link({href,children,...p}){return <a {...p} href={href}>{children}</a>}`;
const mocks = { "next-auth/react": `export const signOut=()=>{};export const useSession=()=>({data:null});` };
const ctx = await context({
  entryPoints: ["tests/browser/work-tools-live/App.tsx"], bundle: true, outfile: join(dir, "app.js"), platform: "browser", jsx: "automatic", logLevel: "warning",
  define: { "process.env": "{}", "process.env.NODE_ENV": '"development"' },
  plugins: [{ name: "mock", setup(b) {
    b.onResolve({ filter: /.*/ }, a => {
      if (mocks[a.path]) return { path: a.path, namespace: "mock" };
      if (/^next\/(link|navigation)$/.test(a.path)) return { path: "navigation", namespace: "mock" };
      if (a.path.endsWith("auth/RoleViewSwitch")) return { path: "role", namespace: "mock" };
      if (a.path.endsWith("announcements/AnnouncementsGate")) return { path: "ann", namespace: "mock" };
    });
    b.onLoad({ filter: /.*/, namespace: "mock" }, a => ({
      contents: a.path === "navigation" ? nav
        : a.path === "role" ? `export default function RoleViewSwitch(){return null};export const useTrainerState=()=>({data:{canStudent:true,canTrainer:false}});`
        : a.path === "ann" ? `export const ANNOUNCEMENTS_SEEN_EVENT='mock-ann';export const hasUnseenUpdates=()=>false;export default function AnnouncementsGate(){return null};`
        : mocks[a.path],
      loader: "tsx", resolveDir: process.cwd(),
    }));
  } }],
});
await ctx.rebuild();
await ctx.watch();

const css = spawnSync(process.execPath, ["node_modules/tailwindcss/lib/cli.js", "-i", "app/globals.css", "-o", join(dir, "style.css"), "--content", "app/**/*.{ts,tsx},components/**/*.{ts,tsx},lib/**/*.{ts,tsx},tests/browser/work-tools-live/**/*.{ts,tsx}"], { encoding: "utf8" });
if (css.status !== 0) throw new Error(css.stderr);

const nextDir = [".next", "../../../.next"].map(p => resolve(p)).find(p => existsSync(join(p, "static/css")) && existsSync(join(p, "static/media")));
let fontCss = "";
const media = new Map();
if (nextDir) {
  const built = readdirSync(join(nextDir, "static/css")).filter(f => f.endsWith(".css")).map(f => readFileSync(join(nextDir, "static/css", f), "utf8")).join("\n");
  const faces = (built.match(/@font-face\{[^}]+\}/g) || []).filter(s => s.includes("Noto")).join("\n");
  const family = faces.match(/font-family:([^;]+);/)?.[1];
  if (family) fontCss = faces.replaceAll("../media/", "/media/").replaceAll("/_next/static/media/", "/media/") + `:root{--font-noto-sans-kr:${family}}`;
  for (const f of readdirSync(join(nextDir, "static/media"))) media.set("/media/" + f, join(nextDir, "static/media", f));
}

const me = { name: "연습사용자", cohort: "12", email: "mock@example.invalid", sessionRole: "student", courseStartISO: "2026-09-01", feedbackFolderId: process.env.NO_DRIVE ? "" : "mock-folder", driveLinkStatus: "ok" };
const html = '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>업무도구 — 라이브 셸 목업</title><link rel="stylesheet" href="/font.css"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/app.css"><body class="bg-slate-100 font-sans antialiased"><div id="root"></div><script src="/app.js"></script></body></html>';
createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (path.startsWith("/api/")) {
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify(path === "/api/me" ? me : {}));
  }
  const file = media.get(path) ?? { "/app.js": join(dir, "app.js"), "/app.css": join(dir, "app.css"), "/style.css": join(dir, "style.css") }[path];
  res.setHeader("Content-Type", path.endsWith(".js") ? "text/javascript;charset=utf-8" : path.endsWith(".css") ? "text/css;charset=utf-8" : path.endsWith(".woff2") ? "font/woff2" : "text/html;charset=utf-8");
  if (path === "/font.css") return res.end(fontCss);
  if (file) return res.end(existsSync(file) ? readFileSync(file) : "");
  const pub = resolve("public" + decodeURIComponent(path));
  if (pub.startsWith(resolve("public")) && /\.(png|svg|webp|jpg|ico)$/.test(pub) && existsSync(pub)) {
    res.setHeader("Content-Type", { png: "image/png", svg: "image/svg+xml", webp: "image/webp", jpg: "image/jpeg", ico: "image/x-icon" }[pub.split(".").pop()]);
    return res.end(readFileSync(pub));
  }
  res.end(html);
}).listen(Number(process.env.PORT || 0), "127.0.0.1", function () { console.log(`WORK_TOOLS_LIVE http://127.0.0.1:${this.address().port}/work-tools${nextDir ? "" : " (글꼴 없음: npm run build 필요)"}`); });
