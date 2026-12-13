/** gcal 개선 1b(2026-12-13) — 캘린더를 바꾸면 이미 올린 일정을 새 캘린더로 옮긴다. 합성 값만. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const getGcalConnection = vi.fn();
const listUserEventIds = vi.fn();
const setGcalEventId = vi.fn();
const moveEvent = vi.fn();
const deleteEvent = vi.fn();

vi.mock("@/repo/gcal-token", () => ({ getGcalConnection: (...a: unknown[]) => getGcalConnection(...(a as [])) }));
vi.mock("@/repo/gcal-client", () => ({
  moveEvent: (...a: unknown[]) => moveEvent(...(a as [])),
  deleteEvent: (...a: unknown[]) => deleteEvent(...(a as [])),
  findEventBySalesptId: vi.fn(),
  insertEvent: vi.fn(),
  patchEvent: vi.fn(),
}));
vi.mock("@/repo/gcal-event-ids", () => ({
  listUserEventIds: (...a: unknown[]) => listUserEventIds(...(a as [])),
  setGcalEventId: (...a: unknown[]) => setGcalEventId(...(a as [])),
  clearGcalCell: vi.fn(),
  keepOnlyMarkers: vi.fn(),
  readGcalMap: vi.fn(),
  readGcalStates: vi.fn(),
  EXCLUDE_MARKER: "-",
}));

import { moveAllEvents } from "@/service/gcal-sync";

const SID = "sheet-1";
const ME = "me@example.test";

beforeEach(() => {
  for (const m of [getGcalConnection, listUserEventIds, setGcalEventId, moveEvent, deleteEvent]) m.mockReset();
  getGcalConnection.mockResolvedValue({ connected: true, refreshToken: "rt", settings: { calendarId: "new" } });
  listUserEventIds.mockResolvedValue([
    { kind: "meeting", itemId: "m1", eventId: "e1" },
    { kind: "todo", itemId: "t1", eventId: "e2" },
    { kind: "todo", itemId: "t2", eventId: "e3" },
  ]);
  deleteEvent.mockResolvedValue(undefined);
  setGcalEventId.mockResolvedValue(undefined);
});

describe("moveAllEvents", () => {
  it("전부 옛→새 캘린더로 옮기고, 맵은 그대로 둔다", async () => {
    moveEvent.mockResolvedValue(true);
    expect(await moveAllEvents(ME, SID, "primary", "new")).toEqual({ moved: 3, recreate: 0 });
    expect(moveEvent).toHaveBeenCalledWith("rt", "primary", "e1", "new");
    expect(setGcalEventId).not.toHaveBeenCalled();
    expect(deleteEvent).not.toHaveBeenCalled();
  });

  it("옮기기 실패 → 옛 이벤트 지우고 맵을 비운다(두 벌 방지), 404 는 그냥 건너뜀", async () => {
    moveEvent
      .mockResolvedValueOnce(true)
      .mockRejectedValueOnce(Object.assign(new Error("forbidden"), { code: 403 }))
      .mockResolvedValueOnce(false);
    expect(await moveAllEvents(ME, SID, "primary", "new")).toEqual({ moved: 1, recreate: 1 });
    expect(deleteEvent).toHaveBeenCalledWith("rt", "primary", "e2");
    expect(setGcalEventId).toHaveBeenCalledWith(SID, "todo", "t1", ME, null);
  });

  it("같은 캘린더거나 미연결이면 아무것도 안 한다", async () => {
    expect(await moveAllEvents(ME, SID, "a", "a")).toEqual({ moved: 0, recreate: 0 });
    getGcalConnection.mockResolvedValue({ connected: false, settings: { calendarId: "primary" } });
    expect(await moveAllEvents(ME, SID, "a", "b")).toEqual({ moved: 0, recreate: 0 });
    expect(listUserEventIds).not.toHaveBeenCalled();
  });
});
