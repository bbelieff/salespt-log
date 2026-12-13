/** gcal 개선 2a — 구글로 보내는 이벤트 본문: 색·알림. 알림을 끈 경우도 useDefault 를 보내야 patch 가 예전 알림을 지운다. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/config", () => ({ authConfig: () => ({ googleId: "x", googleSecret: "y" }) }));
import { toEvent } from "@/repo/gcal-client";

const base = { summary: "가상", start: "2026-12-20T14:00:00", end: "2026-12-20T15:00:00", allDay: false, salesptId: "m1" };

describe("toEvent", () => {
  it("색·N분 전 팝업 알림", () => {
    const e = toEvent({ ...base, colorId: "6", remindMinutes: 30 });
    expect(e.colorId).toBe("6");
    expect(e.reminders).toEqual({ useDefault: false, overrides: [{ method: "popup", minutes: 30 }] });
  });
  it("알림 없으면 캘린더 기본 알림으로 되돌린다", () => {
    expect(toEvent(base).reminders).toEqual({ useDefault: true });
  });
});
