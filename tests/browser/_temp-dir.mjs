// 화면 테스트용 임시 폴더 — 끝날 때 스스로 지운다.
//
// 이름은 salespt-qa-<pid>-<이름>-XXXXXX. 정상 종료·오류·Ctrl+C 는 exit 훅이 지우고,
// 강제 종료(taskkill /F, Stop-Process)는 훅이 돌지 않으므로 다음 실행이 주인(pid) 없는 폴더를 치운다.
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const OWNED = /^salespt-qa-(\d+)-[A-Za-z0-9-]+-[A-Za-z0-9]{6}$/;
const created = new Set();

function remove(path) {
  try {
    rmSync(path, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch {
    // 아직 잡고 있는 파일이 있으면 다음 실행의 sweepOrphans 가 치운다.
  }
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== "ESRCH"; // 권한 오류 등 애매하면 살아 있다고 본다.
  }
}

/** 주인 프로세스가 사라진 임시 폴더만 지운다. 이름 규칙이 다른 폴더는 건드리지 않는다. */
export function sweepOrphans(base = tmpdir()) {
  for (const entry of readdirSync(base, { withFileTypes: true })) {
    const owner = entry.isDirectory() && OWNED.exec(entry.name);
    if (owner && !isAlive(Number(owner[1]))) remove(join(base, entry.name));
  }
}

/** 이 프로세스가 끝나면 사라지는 임시 폴더를 만든다. */
export function makeTempDir(name) {
  if (created.size === 0) {
    sweepOrphans();
    process.once("exit", () => created.forEach(remove));
    // 신호로 끝나면 exit 훅이 돌지 않으므로 process.exit 로 바꿔 준다.
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) {
      if (signal !== "SIGBREAK" || process.platform === "win32") process.once(signal, () => process.exit(1));
    }
  }
  const dir = mkdtempSync(join(tmpdir(), `salespt-qa-${process.pid}-${name}-`));
  created.add(dir);
  return dir;
}
