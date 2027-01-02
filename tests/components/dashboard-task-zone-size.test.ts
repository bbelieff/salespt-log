/** 「오늘 챙길 일」을 펼친 창의 크기는 32px 하나(belie 2026-12-28 「작은 것 기준으로 전부 맞춰」) — 다른 높이가 다시 섞이면 실패한다. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("components/dashboard/dashboard-task-zone.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector = "", body = ""]) => ({ selector: selector.trim(), body }));
const inline = rules.filter(({ selector }) => /\.tz-(inline|lead-picks)/.test(selector));
const heights = (body: string) => [...body.matchAll(/(?:^|[;\s])(?:min-)?height:\s*([\d.]+)px/g)].map((m) => Number(m[1]));

describe("할 일 구역 — 펼친 창의 크기", () => {
  it("보이는 높이는 32px 뿐이다(여러 줄 메모 56 · 테두리 안쪽 분 단추 30 · 보이지 않는 누름 영역 44 는 예외)", () => {
    const off = inline.flatMap(({ selector, body }) => {
      const allowed = selector.endsWith("::after") ? 44 : /textarea/.test(selector) ? 56 : /hit-44-y/.test(selector) ? 30 : 32;
      // 「익일·1주일·1개월」의 기본값(28)은 아래 32px 규칙이 덮는다
      return selector === ".tz-lead-picks button" ? [] : heights(body).filter((h) => h !== allowed).map((h) => `${selector} ${h}`);
    });
    expect(off).toEqual([]);
  });
  it("폰의 .follow-ups-card button(44px)보다 앞서도록 카드부터 적고, 칸·단추를 빠짐없이 담는다", () => {
    const main = inline.find(({ body }) => /(?:^|[;\s])height:32px/.test(body) && /min-height:32px/.test(body));
    expect(main?.selector.startsWith(".follow-ups-card .tz-inline")).toBe(true);
    for (const part of [".wb-act", ".wb-save", ".wb-date", ".wb-in", ".wb-qa button", ".wb-presets button", ".wb-more > button", ".tz-lead-picks button", ".time-select-wrapper"]) expect(main?.selector).toContain(part);
  });
});
