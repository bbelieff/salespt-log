/** ADR-0042(2026-12-13) — 전용 캘린더 만들기 + 연결 때 받은 권한 기록. 합성 값만. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const getGcalConnection = vi.fn();
const saveGcalSettings = vi.fn();
const saveGcalToken = vi.fn();
const createAppCalendar = vi.fn();
const exchangeCodeForToken = vi.fn();
const moveAllEvents = vi.fn();
const findUserByEmail = vi.fn();

vi.mock("@/repo/gcal-token", () => ({
  getGcalConnection: (...a: unknown[]) => getGcalConnection(...(a as [])),
  saveGcalSettings: (...a: unknown[]) => saveGcalSettings(...(a as [])),
  saveGcalToken: (...a: unknown[]) => saveGcalToken(...(a as [])),
  clearGcalToken: vi.fn(),
}));
vi.mock("@/repo/gcal-oauth", async (orig) => ({
  ...(await orig<typeof import("@/repo/gcal-oauth")>()),
  createAppCalendar: (...a: unknown[]) => createAppCalendar(...(a as [])),
  exchangeCodeForToken: (...a: unknown[]) => exchangeCodeForToken(...(a as [])),
  listWritableCalendars: vi.fn(),
  revokeToken: vi.fn(),
  buildConsentUrl: vi.fn(),
}));
vi.mock("@/repo/users", () => ({ findUserByEmail: (...a: unknown[]) => findUserByEmail(...(a as [])) }));
vi.mock("@/service/gcal-sync", () => ({
  moveAllEvents: (...a: unknown[]) => moveAllEvents(...(a as [])),
  resyncAll: vi.fn().mockResolvedValue({ connected: true, pushed: 0 }),
  toggleSchedule: vi.fn(),
}));
vi.mock("@/service/gcal-health", () => ({ noteGcalFailure: vi.fn() }));
vi.mock("@/repo/gcal-event-ids", () => ({ readGcalStates: vi.fn() }));

import { completeGcalConnect, createDedicatedCalendar, normalizeCalendarName } from "@/service/gcal-connect";
import { APP_CALENDAR_SCOPE, grantsAppCalendar } from "@/repo/gcal-oauth";

const ME = "me@example.test";

beforeEach(() => {
  for (const m of [getGcalConnection, saveGcalSettings, saveGcalToken, createAppCalendar, exchangeCodeForToken, moveAllEvents, findUserByEmail]) m.mockReset();
  findUserByEmail.mockResolvedValue({ spreadsheetId: "sheet-1" });
  saveGcalSettings.mockImplementation(async (_e: string, patch: object) => ({ calendarId: "primary", ...patch }));
  moveAllEvents.mockResolvedValue({ moved: 4, recreate: 0 });
  createAppCalendar.mockResolvedValue("new-cal@group.calendar.google.com");
});

describe("grantsAppCalendar", () => {
  it("구글이 돌려준 권한 목록에 보조 캘린더 권한이 있을 때만 true", () => {
    expect(grantsAppCalendar(`https://www.googleapis.com/auth/calendar.events ${APP_CALENDAR_SCOPE}`)).toBe(true);
    expect(grantsAppCalendar("https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly")).toBe(false);
    expect(grantsAppCalendar(undefined)).toBe(false);
  });
});

describe("normalizeCalendarName", () => {
  it("공백 정리, 빈 이름·50자 초과는 거절", () => {
    expect(normalizeCalendarName("  한빛   상사 ")).toBe("한빛 상사");
    expect(normalizeCalendarName("   ")).toBeNull();
    expect(normalizeCalendarName("가".repeat(51))).toBeNull();
  });
});

describe("completeGcalConnect", () => {
  it("이번 연결에서 받은 권한을 설정에 남긴다", async () => {
    exchangeCodeForToken.mockResolvedValue({ refreshToken: "rt", canCreateCalendar: true });
    await completeGcalConnect(ME, "code");
    expect(saveGcalToken).toHaveBeenCalledWith(ME, "rt");
    expect(saveGcalSettings).toHaveBeenCalledWith(ME, { brokenAt: undefined, canCreateCalendar: true });
  });
});

describe("createDedicatedCalendar", () => {
  it("권한이 있으면 만들고, 대상 캘린더로 바꾸고, 일정을 옮긴다", async () => {
    getGcalConnection.mockResolvedValue({ connected: true, refreshToken: "rt", settings: { calendarId: "primary", canCreateCalendar: true } });
    const r = await createDedicatedCalendar(ME, " 한빛상사 ");
    expect(createAppCalendar).toHaveBeenCalledWith("rt", "한빛상사");
    expect(saveGcalSettings).toHaveBeenCalledWith(ME, { calendarId: "new-cal@group.calendar.google.com", appCalendarId: "new-cal@group.calendar.google.com" });
    expect(moveAllEvents).toHaveBeenCalledWith(ME, "sheet-1", "primary", "new-cal@group.calendar.google.com");
    expect(r).toEqual({ ok: true, calendarId: "new-cal@group.calendar.google.com", moved: 4 });
  });

  it("예전 연결(권한 없음)은 만들지 않고 다시 연결을 요구한다", async () => {
    getGcalConnection.mockResolvedValue({ connected: true, refreshToken: "rt", settings: { calendarId: "primary" } });
    expect(await createDedicatedCalendar(ME, "한빛상사")).toEqual({ ok: false, reason: "need_reconnect" });
    expect(createAppCalendar).not.toHaveBeenCalled();
  });

  it("미연결·빈 이름은 거절", async () => {
    getGcalConnection.mockResolvedValue({ connected: false, refreshToken: null, settings: { calendarId: "primary" } });
    expect(await createDedicatedCalendar(ME, "한빛상사")).toEqual({ ok: false, reason: "not_connected" });
    expect(await createDedicatedCalendar(ME, "  ")).toEqual({ ok: false, reason: "invalid_name" });
    expect(createAppCalendar).not.toHaveBeenCalled();
  });
});
