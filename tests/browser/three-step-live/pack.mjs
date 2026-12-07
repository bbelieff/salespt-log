/**
 * 목업 전체 묶기 — 지금(코드 뿌리 --before) · 바뀐 뒤(이 작업 폴더) 두 벌 + 보기 틀(frame.html·items.js).
 *   node tests/browser/three-step-live/pack.mjs --before ../three-step-before [--only after|before]
 * 출력: dist/three-step-mockup/{index.html, items.js, before/*, after/*}
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const argv = process.argv.slice(2);
const arg = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = "dist/three-step-mockup";
const only = arg("--only", "");
const run = (args) => {
  const r = spawnSync(process.execPath, [join(HERE, "build.mjs"), ...args], { stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
if (only !== "after") run(["--root", arg("--before", "../three-step-before"), "--out", join(OUT, "before"), "--label", "지금"]);
if (only !== "before") run(["--root", ".", "--out", join(OUT, "after"), "--label", "바뀐 뒤", "--weekly-in-shell"]);
mkdirSync(OUT, { recursive: true });
copyFileSync(join(HERE, "frame.html"), join(OUT, "index.html"));
copyFileSync(join(HERE, "items.js"), join(OUT, "items.js"));
console.log("PACKED", OUT);
