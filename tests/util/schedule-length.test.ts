/** gcal 개선 2b — 일정 길이: 미팅 길이·일반 일정 끝 시각 → 주간 판·결과 대기·구글 끝 시각. 가상 데이터만. */
import { describe, expect, it } from "vitest";
import { addMinutes, eventMinutes, lengthLabel, meetingMinutes } from "@/util/schedule-length";
import { meetingToInput, todoToInput } from "@/service/gcal-sync";
import { remoteToFields } from "@/service/gcal-import-plan";
import { needsResult } from "@/app/(app)/schedule/_lib/board";
import type { Meeting, Todo } from "@/types";
import type { GcalRemoteEvent } from "@/repo/gcal-client";

const meeting = (o: Partial<Meeting> = {}) =>
  ({ id: "m1", 업체명: "가상상사", 미팅날짜: "2026-12-20", 미팅시간: "14:00", 장소: "가상 장소", 상태: "예약", 미팅사유: "", 예약비고: "", ...o }) as unknown as Meeting;
const todo = (o: Partial<Todo> = {}) =>
  ({ id: "t1", 제목: "가상 약속", 예정일자: "2026-12-20", 예정시각: "10:00", 장소: "", 상세: "", type: "일반", showOnCalendar: true, ...o }) as unknown as Todo;

describe("길이 계산", () => {
  it("미팅 길이 없으면 60분", () => {
    expect(meetingMinutes({})).toBe(60);
    expect(meetingMinutes({ 미팅길이: 90 })).toBe(90);
  });
  it("일반 일정: 끝이 없거나 시작보다 이르면 60분", () => {
    expect(eventMinutes("10:00", "11:30")).toBe(90);
    expect(eventMinutes("10:00", "")).toBe(60);
    expect(eventMinutes("10:00", "09:00")).toBe(60);
    expect(eventMinutes("10:00", undefined)).toBe(60);
  });
  it("시각 더하기·이름", () => {
    expect(addMinutes("23:30", 60)).toBe("00:30");
    expect(lengthLabel(90)).toBe("1시간 30분");
    expect(lengthLabel(30)).toBe("30분");
    expect(lengthLabel(120)).toBe("2시간");
  });
});

describe("구글 끝 시각", () => {
  it("미팅 길이 90분 → 끝 15:30", () => {
    expect(meetingToInput(meeting({ 미팅길이: 90 }))!.end).toBe("2026-12-20T15:30:00");
    expect(meetingToInput(meeting())!.end).toBe("2026-12-20T15:00:00");
  });
  it("일반 일정 끝 시각 → 그대로", () => {
    expect(todoToInput(todo({ 종료시각: "12:30" }))!.end).toBe("2026-12-20T12:30:00");
    expect(todoToInput(todo())!.end).toBe("2026-12-20T11:00:00");
  });
});

describe("가져올 때 끝 시각", () => {
  const ev = (o: Partial<GcalRemoteEvent>): GcalRemoteEvent => ({
    id: "e1", status: "confirmed", updated: "x", summary: "가상", location: "", description: "", salesptId: "",
    start: { dateTime: "2026-12-20T14:30:00+09:00" }, ...o,
  });
  it("같은 날 끝 → 종료시각, 없거나 다음 날로 넘어가면 빈값", () => {
    expect(remoteToFields(ev({ end: { dateTime: "2026-12-20T16:00:00+09:00" } }))!.종료시각).toBe("16:00");
    expect(remoteToFields(ev({}))!.종료시각).toBe("");
    expect(remoteToFields(ev({ end: { dateTime: "2026-12-21T01:00:00+09:00" } }))!.종료시각).toBe("");
  });
});

describe("결과 입력 대기 — 미팅 길이만큼 지난 뒤", () => {
  it("90분 미팅은 15:00 엔 아직, 15:31 엔 대기", () => {
    const m = meeting({ 미팅길이: 90 });
    expect(needsResult(m, new Date(2026, 11, 20, 15, 0))).toBe(false);
    expect(needsResult(m, new Date(2026, 11, 20, 15, 31))).toBe(true);
  });
});
