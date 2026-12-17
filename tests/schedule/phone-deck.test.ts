import { describe, expect, it } from "vitest";
import { DECK_GAP, deckLayout, mondayOf, weekName } from "@/app/(app)/schedule/_lib/phone-deck";

/** 띠·카드가 서로 겹치지 않는지 — 각 칸의 아래 끝 ≤ 다음 칸의 위. */
function noOverlap(ys: number[], bar: number, sel: number, cardH: number) {
  for (let j = 1; j < ys.length; j++) {
    const prevH = j - 1 === sel ? cardH : bar;
    expect(ys[j]).toBeGreaterThanOrEqual(ys[j - 1]! + prevH);
  }
}

describe("deckLayout — 폰 날짜 카드 덱 배치", () => {
  it("여유가 있으면 띠 32px, 펼친 카드는 앞 요일 띠 바로 밑", () => {
    const L = deckLayout({ sel: 2, cardH: 200, room: 600 });
    expect(L.bar).toBe(32);
    expect(L.ys[2]).toBe(2 * (32 + DECK_GAP));
    noOverlap(L.ys, L.bar, 2, 200);
    expect(L.height).toBe(600);
    expect(L.fits).toBe(true);
  });

  it("월요일은 위에 「지난주」 한 칸, 일요일은 아래에 「다음 주」 한 칸", () => {
    const mon = deckLayout({ sel: 0, cardH: 150, room: 600 });
    expect(mon.ys[0]).toBe(35);
    expect(mon.prevY).toBe(0);
    const sun = deckLayout({ sel: 6, cardH: 150, room: 600 });
    expect(sun.nextY).toBe(sun.ys[6]! + 150 + DECK_GAP);
  });

  it("일정이 많은 날은 띠가 얇아져(최소 24px) 7일이 다 들어간다", () => {
    const L = deckLayout({ sel: 2, cardH: 300, room: 476 });
    expect(L.bar).toBeLessThan(32);
    expect(L.bar).toBeGreaterThanOrEqual(24);
    noOverlap(L.ys, L.bar, 2, 300);
    const last = L.ys[6]! + L.bar;
    expect(last).toBeLessThanOrEqual(476);
  });

  it("그래도 넘치면 덱 높이를 늘린다(띠는 24px 아래로 안 줄인다)", () => {
    const L = deckLayout({ sel: 3, cardH: 700, room: 400 });
    expect(L.bar).toBe(24);
    expect(L.height).toBe(L.ys[6]! + 24 + DECK_GAP);
    expect(L.height).toBeGreaterThan(400);
    expect(L.fits).toBe(false);
    noOverlap(L.ys, L.bar, 3, 700);
  });
});

describe("mondayOf / weekName", () => {
  it("그 날이 속한 주의 월요일", () => {
    expect(mondayOf("2026-12-17")).toBe("2026-12-14"); // 목
    expect(mondayOf("2026-12-20")).toBe("2026-12-14"); // 일요일은 앞 주
    expect(mondayOf("2026-12-14")).toBe("2026-12-14");
  });
  it("오늘과 견준 주 이름", () => {
    expect(weekName("2026-12-14", "2026-12-17")).toBe("이번 주");
    expect(weekName("2026-12-07", "2026-12-17")).toBe("지난주");
    expect(weekName("2026-12-21", "2026-12-17")).toBe("다음 주");
    expect(weekName("2026-11-30", "2026-12-17")).toBe("2주 전");
    expect(weekName("2027-01-04", "2026-12-20")).toBe("3주 뒤"); // 오늘이 일요일이어도 그 주 월요일 기준
  });
});
