/**
 * 「오늘 챙길 일」 유형 전수 집계 — **읽기 전용** (2026-12-03 belie 요청: 줄에서 바로 끝내는 입력부 설계용).
 *
 *   node scripts/ops/followups-typology.mjs              # 등록된 수강생 전체
 *   node scripts/ops/followups-typology.mjs --cohort 12,11
 *
 * 앱이 대시보드·매일 알림에 쓰는 계산(lib/service/push.ts loadFollowUpSources → summarizeFollowUps)을
 * 그대로 쓰려고 본체(followups-typology.entry.ts)를 esbuild 로 /tmp 에 묶어 실행한다.
 * Next 전용 모듈(next/cache·server-only)은 이 스크립트 안에서만 빈 껍데기로 바꾼다(캐시 없이 직접 읽음).
 * ★쓰기 없음 — 알림 발송 경로와 같은 읽기만. ★출력은 건수만: 이름·이메일·업체명·시트 ID 없음(공개 로그).
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire, isBuiltin } from "node:module";
import { build } from "esbuild";

for (const f of [".env", ".env.local"]) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, "utf8").replace(/\r/g, "").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m || process.env[m[1]]) continue;
    let v = m[2].trim();
    if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
    process.env[m[1]] = v;
  }
}
const i = process.argv.indexOf("--cohort");
const cohorts = i >= 0 && process.argv[i + 1] ? process.argv[i + 1].split(",").map(s => s.trim()).filter(Boolean) : [];

const STUBS = {
  "server-only": "export {};",
  "next/cache": "export const unstable_cache=(fn)=>fn;export const revalidateTag=()=>{};export const revalidatePath=()=>{};export const unstable_noStore=()=>{};",
  "next/headers": "export const cookies=async()=>({get:()=>undefined,getAll:()=>[]});export const headers=async()=>new Headers();",
};
const req = createRequire(join(process.cwd(), "package.json"));
const outDir = mkdtempSync(join(tmpdir(), "followups-typology-"));
process.once("exit", () => rmSync(outDir, { recursive: true, force: true }));
const out = join(outDir, "entry.cjs");
await build({
  entryPoints: ["scripts/ops/followups-typology.entry.ts"], bundle: true, platform: "node", format: "cjs",
  target: "node20", outfile: out, logLevel: "warning", tsconfig: "tsconfig.json",
  plugins: [{ name: "stubs", setup(b) {
    b.onResolve({ filter: /^(server-only|next\/cache|next\/headers)$/ }, a => ({ path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, a => ({ contents: STUBS[a.path], loader: "js" }));
    // 패키지는 묶지 않고 이 저장소의 node_modules 절대 경로로 남긴다(묶음 파일이 /tmp 에 있어도 찾도록).
    b.onResolve({ filter: /^[^./]/ }, a => a.path.startsWith("@/") ? undefined
      : isBuiltin(a.path) ? { path: a.path, external: true }
      : { path: req.resolve(a.path), external: true });
  } }],
});
const { run } = createRequire(import.meta.url)(out);
await run({ cohorts });
process.exit(0);
