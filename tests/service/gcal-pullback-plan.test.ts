/** gcal 개선 3 — 구글에서 고친 앱 일정을 앱으로 되돌려 받는 규칙(나중에 고친 쪽 우선). */
import { describe, expect, it } from "vitest";
import type { Meeting, Todo } from "@/types";
import type { GcalRemoteEvent } from "@/repo/gcal-client";
import { planPullback } from "@/service/gcal-pullback-plan";

const ev = (o: Partial<GcalRemoteEvent>): GcalRemoteEvent => ({
  id: "g1", status: "confirmed", updated: "2026-12-13T03:00:00Z", summary: "(앱 제목)", location: "", description: "",
  start: { dateTime: "2026-12-15T14:00:00+09:00" }, end: { dateTime: "2026-12-15T15:00:00+09:00" }, salesptId: "m1", ...o,
});
const meeting = (o: Partial<Meeting> = {}) => ({ id: "m1", 상태: "예약", 미팅날짜: "2026-12-14", 미팅시간: "10:00", ...o }) as Meeting;
const todo = (o: Partial<Todo> = {}) => ({ id: "t1", 제목: "점심", 예정일자: "2026-12-15", 예정시각: "12:00", 종료시각: "", ...o }) as Todo;
const OLD = "2026-12-13T01:00:00Z";
const NEW = "2026-12-13T05:00:00Z";

describe("planPullback", () => {
  it("구글에서 나중에 옮긴 미팅 → 날짜·시각을 앱에 맞춘다(길이 1시간 그대로면 안 보냄)", () => {
    expect(planPullback([ev({})], [meeting()], [], { "meetings:m1": OLD })).toEqual([
      { kind: "meeting", id: "m1", partial: { 미팅날짜: "2026-12-15", 미팅시간: "14:00" } },
    ]);
  });
  it("앱에서 더 나중에 고쳤으면(구글이 아직 옛 값) 앱 쪽을 둔다", () => {
    expect(planPullback([ev({})], [meeting()], [], { "meetings:m1": NEW })).toEqual([]);
  });
  it("값이 같으면 아무것도 안 한다(앱이 올린 직후)", () => {
    expect(planPullback([ev({})], [meeting({ 미팅날짜: "2026-12-15", 미팅시간: "14:00" })], [], { "meetings:m1": OLD })).toEqual([]);
  });
  it("구글에서 늘린 길이 → 미팅길이", () => {
    const e = ev({ start: { dateTime: "2026-12-14T10:00:00+09:00" }, end: { dateTime: "2026-12-14T12:00:00+09:00" } });
    expect(planPullback([e], [meeting()], [], { "meetings:m1": OLD })).toEqual([{ kind: "meeting", id: "m1", partial: { 미팅길이: 120 } }]);
  });
  it("결과가 난 미팅·하루 종일로 바꾼 미팅·구글에서 지운 일정·저장 시각 모름은 건너뛴다", () => {
    expect(planPullback([ev({})], [meeting({ 상태: "완료" })], [], { "meetings:m1": OLD })).toEqual([]);
    expect(planPullback([ev({ start: { date: "2026-12-15" }, end: { date: "2026-12-16" } })], [meeting()], [], { "meetings:m1": OLD })).toEqual([]);
    expect(planPullback([ev({ status: "cancelled" })], [meeting()], [], { "meetings:m1": OLD })).toEqual([]);
    expect(planPullback([ev({})], [meeting()], [], {})).toEqual([]);
  });
  it("일반 일정: 시각·끝 시각을 맞추고, 같은 1시간이면 끝 시각을 새로 적지 않는다", () => {
    const moved = ev({ salesptId: "t1", start: { dateTime: "2026-12-15T13:00:00+09:00" }, end: { dateTime: "2026-12-15T14:30:00+09:00" } });
    expect(planPullback([moved], [], [todo()], { "todos:t1": OLD })).toEqual([
      { kind: "todo", id: "t1", partial: { 예정시각: "13:00", 종료시각: "14:30" } },
    ]);
    const same = ev({ salesptId: "t1", start: { dateTime: "2026-12-15T12:00:00+09:00" }, end: { dateTime: "2026-12-15T13:00:00+09:00" } });
    expect(planPullback([same], [], [todo()], { "todos:t1": OLD })).toEqual([]);
  });
  it("구글에서 가져온 일정(gcalSource)은 여기서 안 다룬다", () => {
    const e = ev({ salesptId: "t1" });
    expect(planPullback([e], [], [todo({ gcalSource: { eventId: "g1", updated: "x" } })], { "todos:t1": OLD })).toEqual([]);
  });
});
