/**
 * 3STEP 라이브 목업 묶기.
 *   node tests/browser/three-step-live/build.mjs --root <코드 뿌리> --out <출력 폴더> [--label 지금|바뀐 뒤] [--weekly-in-shell]
 *   --with-guide: 새소식 게이트(AnnouncementsGate)를 진짜로 묶어 영업 3단계 첫 안내까지 띄운다(2026-12-07).
 * 코드 뿌리의 실제 컴포넌트·CSS 를 App.tsx(이 폴더)로 묶고, mock.js(가상 /api)는 이 폴더 것을 공유한다.
 * 출력: index.html · app.js · app.css · style.css · mock.js · assets/*
 * 폰트는 Google Fonts 의 Noto Sans KR(앱 next/font 와 같은 글꼴·굵기 400~900).
 */
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, copyFileSync, existsSync, rmSync, readdirSync, statSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const argv = process.argv.slice(2);
const arg = (k, d) => {
  const i = argv.indexOf(k);
  return i >= 0 ? argv[i + 1] : d;
};
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(arg("--root", "."));
const OUT = resolve(arg("--out", "dist/three-step-mockup/after"));
const LABEL = arg("--label", "바뀐 뒤");
const WEEKLY_IN_SHELL = argv.includes("--weekly-in-shell");
const WITH_GUIDE = argv.includes("--with-guide");
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, "assets"), { recursive: true });

// tsconfig paths — 코드 뿌리 기준으로 푼다(지금/바뀐 뒤를 같은 App.tsx 로 묶기 위해).
const tsconfig = JSON.parse(readFileSync(join(ROOT, "tsconfig.json"), "utf8"));
const paths = Object.entries(tsconfig.compilerOptions.paths);
const tryFile = (p) => {
  for (const ext of ["", ".ts", ".tsx", "/index.ts", "/index.tsx", ".js", ".mjs", ".css"]) {
    const f = p + ext;
    if (existsSync(f) && statSync(f).isFile()) return f;
  }
  return null;
};
function aliasResolve(spec) {
  for (const [k, [v]] of paths) {
    if (k.endsWith("/*")) {
      const pre = k.slice(0, -1);
      if (spec.startsWith(pre)) return tryFile(join(ROOT, v.slice(0, -1) + spec.slice(pre.length)));
    } else if (spec === k) return tryFile(join(ROOT, v));
  }
  return null;
}

const stubs = {
  "next-auth/react": `export const signOut=()=>{};export const signIn=()=>{};export const useSession=()=>({data:null,status:'unauthenticated'});export const SessionProvider=({children})=>children;`,
  "posthog-js": `export default {capture(){},identify(){},reset(){},init(){},register(){}};`,
  "posthog-js/react": `export const PostHogProvider=({children})=>children;export const usePostHog=()=>null;`,
  "@sentry/nextjs": `export const captureException=()=>{};export const captureMessage=()=>{};export const withScope=(f)=>f({setTag(){},setExtra(){}});`,
  "next/script": `export default function Script(){return null}`,
  "next/image": `import React from 'react';export default function Image({src,alt,width,height,fill,priority,...p}){return React.createElement('img',{src:typeof src==='string'?src:src?.src,alt,width,height,...p})}`,
  "next/dynamic": `import React from 'react';export default function dynamic(loader){const L=React.lazy(async()=>{const m=await loader();return {default:m.default??m}});return function D(p){return React.createElement(React.Suspense,{fallback:null},React.createElement(L,p))}}`,
  "next/headers": `export const cookies=()=>({get(){return undefined}});export const headers=()=>new Map();`,
  "next/server": `export const NextResponse={json:(b)=>b};`,
  "tesseract.js": `export default {};export const createWorker=async()=>({});`,
};
const RE_STUB = new RegExp("^(" + Object.keys(stubs).map((s) => s.replace(/[/.]/g, "\\$&")).join("|") + ")$");

const plugin = {
  name: "three-step-mock",
  setup(b) {
    b.onResolve({ filter: /^next\/(link|navigation)$/ }, () => ({ path: join(HERE, "stub-navigation.tsx") }));
    b.onResolve({ filter: RE_STUB }, (a) => ({ path: a.path, namespace: "stub" }));
    b.onResolve({ filter: /^pdfjs-dist/ }, (a) => ({ path: a.path, namespace: "stub" }));
    b.onResolve({ filter: /auth\/RoleViewSwitch$/ }, () => ({ path: "role", namespace: "stub" }));
    if (!WITH_GUIDE) b.onResolve({ filter: /announcements\/AnnouncementsGate$/ }, () => ({ path: "ann", namespace: "stub" }));
    b.onResolve({ filter: /^@\// }, (a) => {
      const p = aliasResolve(a.path);
      if (!p) return { errors: [{ text: "alias not found: " + a.path }] };
      return { path: p };
    });
    // react 등은 이 작업 폴더 node_modules 하나로(두 벌 React 방지)
    b.onResolve({ filter: /^(react|react-dom|@tanstack\/react-query)(\/.*)?$/ }, (a) => ({ path: requireResolve(a.path) }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({
      contents:
        a.path === "role"
          ? `export default function RoleViewSwitch(){return null};export const useTrainerState=()=>({data:{canStudent:true,canTrainer:false}});`
          : a.path === "ann"
            ? `export const ANNOUNCEMENTS_SEEN_EVENT='mock-ann';export const hasUnseenUpdates=()=>false;export default function AnnouncementsGate(){return null};`
            : stubs[a.path] ?? `export default {};export const getDocument=()=>({promise:Promise.reject(new Error('mock'))});export const GlobalWorkerOptions={};`,
      loader: "tsx",
      resolveDir: process.cwd(),
    }));
  },
};
import { createRequire } from "node:module";
const require = createRequire(join(process.cwd(), "package.json"));
const requireResolve = (s) => require.resolve(s);

const common = { bundle: true, platform: "browser", jsx: "automatic", minify: true, charset: "utf8", legalComments: "none", logLevel: "warning", target: "es2020" };
await build({
  ...common,
  entryPoints: [join(HERE, "App.tsx")],
  outfile: join(OUT, "app.js"),
  absWorkingDir: ROOT,
  define: { "process.env.NODE_ENV": '"production"', "process.env": "{}", "globalThis.__WEEKLY_IN_SHELL": WEEKLY_IN_SHELL ? "true" : "false" },
  loader: { ".png": "file", ".svg": "file", ".jpg": "file", ".webp": "file", ".woff2": "file" },
  assetNames: "assets/[name]-[hash]",
  plugins: [plugin],
});
await build({ ...common, entryPoints: [join(HERE, "mock", "index.ts")], outfile: join(OUT, "mock.js") });

// Tailwind — 코드 뿌리의 설정·글로벌 CSS 로.
const tw = spawnSync(process.execPath, [join(process.cwd(), "node_modules/tailwindcss/lib/cli.js"), "-i", "app/globals.css", "-o", join(OUT, "style.css"), "--minify", "--content", `app/**/*.{ts,tsx},components/**/*.{ts,tsx},lib/**/*.{ts,tsx},${HERE.replaceAll("\\", "/")}/**/*.{ts,tsx}`], { cwd: ROOT, encoding: "utf8" });
if (tw.status !== 0) throw new Error(tw.stderr);

// public/ 의 절대 경로(/salespt-logo.png 등)를 상대 경로로 — 아티팩트 안에서도 열리게.
let js = readFileSync(join(OUT, "app.js"), "utf8");
let css = readFileSync(join(OUT, "style.css"), "utf8") + (existsSync(join(OUT, "app.css")) ? "\n" + readFileSync(join(OUT, "app.css"), "utf8") : "");
const pub = join(ROOT, "public");
for (const f of readdirSync(pub)) {
  if (!/\.(png|svg|jpg|jpeg|webp|ico)$/i.test(f)) continue;
  const needle = "/" + f;
  if (js.includes(`"${needle}"`) || js.includes(`'${needle}'`) || js.includes("`" + needle) || css.includes(`(${needle})`) || css.includes(`("${needle}")`)) {
    copyFileSync(join(pub, f), join(OUT, "assets", f));
    js = js.replaceAll(`"${needle}"`, `"assets/${f}"`).replaceAll(`'${needle}'`, `'assets/${f}'`).replaceAll("`" + needle, "`assets/" + f);
    css = css.replaceAll(`(${needle})`, `(assets/${f})`).replaceAll(`("${needle}")`, `("assets/${f}")`);
  }
}
// 3단계 안내 그림(public/guide/three-step/*) — 같은 상대 경로로 옮긴다.
const guideDir = join(pub, "guide", "three-step");
if (existsSync(guideDir)) {
  for (const f of readdirSync(guideDir)) {
    const needle = `/guide/three-step/${f}`;
    if (!js.includes(needle)) continue;
    mkdirSync(join(OUT, "guide", "three-step"), { recursive: true });
    copyFileSync(join(guideDir, f), join(OUT, "guide", "three-step", f));
    js = js.replaceAll(`"${needle}"`, `"guide/three-step/${f}"`);
  }
}
writeFileSync(join(OUT, "app.js"), js);
writeFileSync(join(OUT, "style.css"), css + `\n:root{--font-noto-sans-kr:'Noto Sans KR'}`);
if (existsSync(join(OUT, "app.css"))) rmSync(join(OUT, "app.css"));

writeFileSync(
  join(OUT, "index.html"),
  `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>경영일지 목업 · ${LABEL}</title>` +
    `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>` +
    `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;600;700;800;900&display=swap">` +
    `<link rel="stylesheet" href="style.css"></head><body class="min-h-dvh bg-slate-50 font-sans text-slate-900 antialiased"><div id="root"></div>` +
    `<script src="mock.js"></script><script src="app.js"></script></body></html>`,
);
console.log("BUILT", LABEL, OUT, Math.round(js.length / 1024) + "KB js", Math.round(css.length / 1024) + "KB css");
