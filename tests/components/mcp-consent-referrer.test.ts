import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// 동의 화면 폼 POST 는 같은 사이트 Origin 검사를 받는다. no-referrer 면 브라우저가 Origin: null 을
// 보내 [연결 허용]이 늘 403 이 된다(2026-12-14 운영 첫 연결 사고) — same-origin 을 지킨다.
describe("AI 앱 연결 동의 화면 referrer", () => {
  it("same-origin 이라 폼 POST 에 Origin 이 실린다", () => {
    const src = readFileSync("app/oauth/authorize/page.tsx", "utf8");
    expect(src).toMatch(/referrer:\s*"same-origin"/);
    expect(src).not.toMatch(/referrer:\s*"no-referrer"/);
  });
});
