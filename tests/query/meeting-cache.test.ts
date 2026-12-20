/** 미팅 저장을 화면에 바로 — 캐시 속 그 미팅만 고치고, 날짜가 바뀌면 손대지 않는다(2026-12-18). */
import { describe, expect, it } from "vitest";
import { patchInPlace, patchMeetingView, touchesContracts } from "@/lib/query/meeting-cache";
import type { Meeting } from "@/types";

const m = (id: string, extra: Partial<Meeting> = {}) => ({ id, 업체명: "가상" + id, 장소: "", 상태: "예약", ...extra }) as unknown as Meeting;
const week = {
  weekStart: "2026-12-14",
  daysByMeetingDate: [{ date: "2026-12-14", meetings: [m("a"), m("b")] }, { date: "2026-12-15", meetings: [m("c")] }],
  daysByReservationDate: [{ date: "2026-12-10", meetings: [m("a")] }],
};

describe("meeting-cache", () => {
  it("주·하루 화면 속 그 미팅만 고치고 나머지는 같은 객체로 둔다", () => {
    const next = patchMeetingView(week, "a", { 장소: "가상로 1" });
    expect(next.daysByMeetingDate[0]!.meetings[0]!.장소).toBe("가상로 1");
    expect(next.daysByReservationDate[0]!.meetings[0]!.장소).toBe("가상로 1");
    expect(next.daysByMeetingDate[1]).toBe(week.daysByMeetingDate[1]);
    expect(week.daysByMeetingDate[0]!.meetings[0]!.장소).toBe("");
    const day = { date: "2026-12-14", meetings: [m("a")] };
    expect(patchMeetingView(day, "a", { 상태: "완료" }).meetings[0]!.상태).toBe("완료");
  });
  it("없는 미팅이면 같은 값", () => {
    expect(patchMeetingView(week, "zz", { 장소: "x" })).toBe(week);
    expect(patchMeetingView(undefined, "a", { 장소: "x" })).toBeUndefined();
  });
  it("날짜를 옮기는 저장은 그 자리에서 고치지 않는다", () => {
    expect(patchInPlace({ 장소: "x" })).toBe(true);
    expect(patchInPlace({ 미팅날짜: "2026-12-20" })).toBe(false);
    expect(patchInPlace({ 예약일: "2026-12-20" })).toBe(false);
  });
  it("계약 목록은 계약 관련 칸이 바뀔 때만 다시 읽는다", () => {
    expect(touchesContracts({ 장소: "x", 미팅사유: "y" })).toBe(false);
    for (const k of ["상태", "업체명", "미팅날짜", "수임비", "계약조건", "업체정보"]) expect(touchesContracts({ [k]: "v" } as never)).toBe(true);
  });
});
