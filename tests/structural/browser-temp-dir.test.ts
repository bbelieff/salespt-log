// 화면 테스트가 임시 폴더를 남기지 않게 강제한다.
// 근거: 2026-12-27 — 지우지 않은 임시 폴더·브라우저 프로필이 쌓여 C 드라이브가 고갈됐다.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const HELPER = resolve("tests/browser/_temp-dir.mjs");
const script = (tail: string) =>
  `import { makeTempDir } from ${JSON.stringify(pathToFileURL(HELPER).href)};
   import { writeFileSync } from "node:fs";
   writeFileSync(makeTempDir("probe") + "/app.js", "x"); ${tail}`;

let base: string;
const env = () => ({ ...process.env, TMPDIR: base, TEMP: base, TMP: base });
const run = (tail: string) =>
  spawnSync(process.execPath, ["--input-type=module", "-e", script(tail)], { env: env(), encoding: "utf8" });

beforeEach(() => { base = mkdtempSync(join(tmpdir(), "browser-temp-dir-test-")); });
afterEach(() => { rmSync(base, { recursive: true, force: true, maxRetries: 3 }); });

describe("화면 테스트 임시 폴더", () => {
  it("tests/browser 는 mkdtemp 를 직접 부르지 않는다", () => {
    const offenders = readdirSync("tests/browser", { recursive: true, encoding: "utf8" })
      .filter((file) => /\.(mjs|cjs|js|ts|tsx)$/.test(file) && resolve("tests/browser", file) !== HELPER)
      .filter((file) => readFileSync(join("tests/browser", file), "utf8").includes("mkdtemp"));
    expect(offenders, "❌ makeTempDir(tests/browser/_temp-dir.mjs)를 쓰세요. 직접 만들면 끝나도 지워지지 않습니다.").toEqual([]);
  });

  it("정상 종료와 오류 종료 모두 폴더를 지운다", () => {
    expect(run("").status).toBe(0);
    expect(readdirSync(base)).toEqual([]);
    expect(run('throw new Error("boom")').status).not.toBe(0);
    expect(readdirSync(base)).toEqual([]);
  });

  it("강제 종료로 남은 폴더는 다음 실행이 치우고, 실행 중·남의 폴더는 둔다", async () => {
    const start = async () => {
      const child = spawn(process.execPath, ["--input-type=module", "-e",
        script('console.log("ready"); setInterval(() => {}, 1000);')], { env: env() });
      await new Promise((done, fail) => { child.stdout.once("data", done); child.once("exit", fail); });
      return child;
    };
    const kill = (child: Awaited<ReturnType<typeof start>>) =>
      new Promise((done) => { child.removeAllListeners("exit"); child.once("exit", done); child.kill("SIGKILL"); });
    mkdirSync(join(base, "dashboard-followups-abc123"));
    const alive = await start();
    try {
      const killed = await start();
      await kill(killed);
      expect(readdirSync(base).some((name) => name.startsWith(`salespt-qa-${killed.pid}-`))).toBe(true);
      expect(run("").status).toBe(0);
      const left = readdirSync(base);
      expect(left).toHaveLength(2);
      expect(left).toContain("dashboard-followups-abc123");
      expect(left.some((name) => name.startsWith(`salespt-qa-${alive.pid}-`))).toBe(true);
    } finally { await kill(alive); }
  });
});
