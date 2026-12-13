/** gcal 개선 1c(2026-12-13) — 실패가 조용히 묻히지 않게: 토큰 거절 표식·계수·재시도. 합성 값만. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const saveGcalSettings = vi.fn();
const getGcalConnection = vi.fn();
const captureServerEvent = vi.fn();
const findTodoById = vi.fn();
const readGcalMap = vi.fn();
const patchEvent = vi.fn();

vi.mock("@/repo/gcal-token", () => ({
  saveGcalSettings: (...a: unknown[]) => saveGcalSettings(...(a as [])),
  getGcalConnection: (...a: unknown[]) => getGcalConnection(...(a as [])),
}));
vi.mock("@/lib/analytics/api-timing", () => ({ captureServerEvent: (...a: unknown[]) => captureServerEvent(...(a as [])) }));
vi.mock("@/repo/todos", () => ({ findById: (...a: unknown[]) => findTodoById(...(a as [])) }));
vi.mock("@/repo/gcal-client", () => ({
  patchEvent: (...a: unknown[]) => patchEvent(...(a as [])),
  insertEvent: vi.fn(),
  deleteEvent: vi.fn(),
  moveEvent: vi.fn(),
  findEventBySalesptId: vi.fn(),
}));
vi.mock("@/repo/gcal-event-ids", () => ({
  readGcalMap: (...a: unknown[]) => readGcalMap(...(a as [])),
  setGcalEventId: vi.fn(),
  clearGcalCell: vi.fn(),
  keepOnlyMarkers: vi.fn(),
  readGcalStates: vi.fn(),
  listUserEventIds: vi.fn(),
  EXCLUDE_MARKER: "-",
}));
vi.mock("@/repo/sheet-detach", () => ({ isSheetDetached: async () => false }));

import { isGcalAuthError, noteGcalFailure, noteGcalSuccess } from "@/service/gcal-health";
import { GUARD_DELAYS, reconcileMeetingEvent, reconcileTodoEvent } from "@/service/gcal-sync";
import type { Todo } from "@/types";

const ME = "me@example.test";
const todo = { id: "t1", 제목: "가상 약속", 예정일자: "2026-12-20", 예정시각: "", 장소: "", 상세: "", showOnCalendar: true } as unknown as Todo;

beforeEach(() => {
  for (const m of [saveGcalSettings, getGcalConnection, captureServerEvent, findTodoById, readGcalMap, patchEvent]) m.mockReset();
  saveGcalSettings.mockResolvedValue({ calendarId: "primary" });
  getGcalConnection.mockResolvedValue({ connected: true, refreshToken: "rt", settings: { calendarId: "primary" } });
  readGcalMap.mockResolvedValue({ [ME]: "ev-1" });
  GUARD_DELAYS.splice(0, GUARD_DELAYS.length, 0, 0, 0); // 시험에선 기다리지 않는다
});

describe("isGcalAuthError", () => {
  it("invalid_grant·401 은 토큰 거절, 그 밖(500·네트워크)은 아님", () => {
    expect(isGcalAuthError(new Error("invalid_grant"))).toBe(true);
    expect(isGcalAuthError(Object.assign(new Error("x"), { code: 401 }))).toBe(true);
    expect(isGcalAuthError(Object.assign(new Error("backend"), { code: 500 }))).toBe(false);
    expect(isGcalAuthError(new Error("ECONNRESET"))).toBe(false);
  });
});

describe("noteGcalFailure / noteGcalSuccess", () => {
  it("토큰 거절 → brokenAt 기록 + 계수(auth)", async () => {
    await noteGcalFailure(ME, { calendarId: "primary" }, new Error("invalid_grant"), "todo-change");
    expect(captureServerEvent).toHaveBeenCalledWith("gcal_sync_error", { reason: "auth", where: "todo-change" });
    expect(saveGcalSettings).toHaveBeenCalledWith(ME, { brokenAt: expect.any(String) });
  });

  it("일반 실패는 계수만, 이미 표식이 있으면 다시 안 쓴다, email 모르면 안 쓴다", async () => {
    await noteGcalFailure(ME, { calendarId: "primary" }, new Error("boom"), "x");
    await noteGcalFailure(ME, { calendarId: "primary", brokenAt: "2026-12-13T00:00:00Z" }, new Error("invalid_grant"), "x");
    await noteGcalFailure("", null, new Error("invalid_grant"), "x");
    expect(captureServerEvent).toHaveBeenCalledTimes(3);
    expect(saveGcalSettings).not.toHaveBeenCalled();
  });

  it("성공 → 표식 있을 때만 지운다", async () => {
    await noteGcalSuccess(ME, { calendarId: "primary" });
    expect(saveGcalSettings).not.toHaveBeenCalled();
    await noteGcalSuccess(ME, { calendarId: "primary", brokenAt: "2026-12-13T00:00:00Z" });
    expect(saveGcalSettings).toHaveBeenCalledWith(ME, { brokenAt: undefined });
  });
});

describe("guard 재시도", () => {
  it("일시 오류는 3번까지 다시 해서 성공하면 끝", async () => {
    patchEvent.mockRejectedValueOnce(new Error("backend")).mockRejectedValueOnce(new Error("backend")).mockResolvedValue(true);
    await reconcileTodoEvent(ME, "sheet-1", "t1", todo);
    expect(patchEvent).toHaveBeenCalledTimes(3);
    expect(captureServerEvent).not.toHaveBeenCalled();
  });

  it("토큰 거절은 바로 멈추고 「연결이 풀렸어요」 표식", async () => {
    patchEvent.mockRejectedValue(new Error("invalid_grant"));
    await reconcileTodoEvent(ME, "sheet-1", "t1", todo);
    expect(patchEvent).toHaveBeenCalledTimes(1);
    expect(saveGcalSettings).toHaveBeenCalledWith(ME, { brokenAt: expect.any(String) });
  });
});

describe("미팅 알림 설정 (gcal 개선 2a)", () => {
  const meeting = { id: "m1", 업체명: "가상상사", 미팅날짜: "2026-12-20", 미팅시간: "14:00", 장소: "가상 장소", 상태: "예약" } as never;
  it("기본은 30분 전 알림, meetingReminder=false 면 뺀다", async () => {
    patchEvent.mockResolvedValue(true);
    await reconcileMeetingEvent(ME, "sheet-1", "m1", meeting);
    expect(patchEvent.mock.calls[0]![3]).toMatchObject({ remindMinutes: 30 });
    getGcalConnection.mockResolvedValue({ connected: true, refreshToken: "rt", settings: { calendarId: "primary", meetingReminder: false } });
    await reconcileMeetingEvent(ME, "sheet-1", "m1", meeting);
    expect(patchEvent.mock.calls[1]![3].remindMinutes).toBeUndefined();
  });
});
