/** gcal-import 실행부 — 연결·저장 방식 게이트, 같은 행 id, 1분 제한. 저장·구글 호출은 가짜로 바꿔 끼운다. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  conn: { connected: true, refreshToken: "rt", settings: { calendarId: "primary" } },
  events: [] as unknown[],
  todos: [] as unknown[],
  db: true,
  created: [] as { input: Record<string, unknown>; opts: Record<string, unknown> }[],
  conflict: false,
  meetings: [] as unknown[],
  savedAt: {} as Record<string, string>,
  patchedMeetings: [] as unknown[][],
  emails: [] as string[],
}));

vi.mock("@/repo/gcal-token", () => ({ getGcalConnection: async () => h.conn }));
vi.mock("@/repo/gcal-client", () => ({ listEventsInRange: async () => h.events }));
vi.mock("@/repo/users", () => ({
  findUserByEmail: async (email: string) => (email.startsWith("left@") ? { cohort: "한길컨설팅(조직)", status: "archived" } : { cohort: "10", cohortLabel: "10" }),
}));
vi.mock("@/service/daily-source", () => ({ usesDbStorage: () => h.db, sourceCohort: () => "10" }));
vi.mock("@/service/todos", () => {
  class TodoOperationConflict extends Error {}
  return {
    TodoOperationConflict,
    listAllTodos: async () => h.todos,
    patchTodo: vi.fn(async () => {}),
    removeTodo: vi.fn(async () => {}),
    createTodo: vi.fn(async (_e: string, input: Record<string, unknown>, opts: Record<string, unknown>) => {
      if (h.conflict) throw new TodoOperationConflict("dup");
      h.created.push({ input, opts });
      return input;
    }),
  };
});

vi.mock("@/service/contact", () => ({
  resolveCtx: async () => ({ spreadsheetId: "s1" }),
  patchMeeting: async (...a: unknown[]) => { h.patchedMeetings.push(a); },
}));
vi.mock("@/service/meetings-write", () => ({ listAllMeetingsRecord: async () => h.meetings }));
vi.mock("@/repo/db/row-updated-at", () => ({ readRowsUpdatedAt: async () => h.savedAt }));
vi.mock("@/repo/db/gcal-tokens", () => ({ listConnectedGcalEmails: async () => [...h.emails] }));

import { dispatchGcalImports, importGcalEvents, resetGcalImportThrottle } from "@/service/gcal-import";

const ev = { id: "e1", status: "confirmed", updated: "u1", summary: "가족 모임", location: "", description: "", start: { date: "2026-11-30" }, salesptId: "" };

beforeEach(() => {
  resetGcalImportThrottle();
  h.conn = { connected: true, refreshToken: "rt", settings: { calendarId: "primary" } };
  h.events = [ev];
  h.todos = [];
  h.db = true;
  h.created = [];
  h.conflict = false;
  h.meetings = [];
  h.savedAt = {};
  h.patchedMeetings = [];
  h.emails = [];
});

describe("importGcalEvents", () => {
  it("구글 일정을 일반 일정(분류 기타)으로 만들고 원본 표시를 남긴다", async () => {
    const r = await importGcalEvents("a@test.invalid", new Date("2026-11-21T00:00:00Z"));
    expect(r).toMatchObject({ ran: true, created: 1 });
    expect(h.created[0]?.input).toMatchObject({ type: "일반", 분류: "기타", 제목: "가족 모임", 예정일자: "2026-11-30", gcalSource: { eventId: "e1", updated: "u1" } });
    expect(String(h.created[0]?.opts.operationId)).toMatch(/^[0-9a-f-]{36}$/);
  });
  it("같은 사용자·같은 일정은 늘 같은 행 id", async () => {
    await importGcalEvents("a@test.invalid", new Date("2026-11-21T00:00:00Z"));
    resetGcalImportThrottle();
    await importGcalEvents("a@test.invalid", new Date("2026-11-21T00:05:00Z"));
    expect(h.created).toHaveLength(2);
    expect(h.created[0]?.opts.operationId).toBe(h.created[1]?.opts.operationId);
  });
  it("이미 가져왔거나 앱에서 지운 일정(같은 행 id 충돌)은 조용히 건너뜀", async () => {
    h.conflict = true;
    const r = await importGcalEvents("a@test.invalid");
    expect(r).toMatchObject({ ran: true, created: 0 });
  });
  it("연결 안 됨·시트 저장 기수는 아무것도 안 함", async () => {
    h.conn = { connected: false, refreshToken: "", settings: { calendarId: "primary" } };
    expect(await importGcalEvents("a@test.invalid")).toMatchObject({ ran: false, reason: "not_connected" });
    resetGcalImportThrottle();
    h.conn = { connected: true, refreshToken: "rt", settings: { calendarId: "primary" } };
    h.db = false;
    expect(await importGcalEvents("a@test.invalid")).toMatchObject({ ran: false, reason: "sheet_storage" });
    expect(h.created).toHaveLength(0);
  });
  it("1분 안에 다시 부르면 건너뜀", async () => {
    const t0 = new Date("2026-11-21T00:00:00Z");
    await importGcalEvents("a@test.invalid", t0);
    const r = await importGcalEvents("a@test.invalid", new Date(t0.getTime() + 30_000));
    expect(r).toMatchObject({ ran: false, reason: "throttled" });
  });
  it("구글에서 옮긴 앱 미팅은 앱 미팅 날짜·시각도 맞춘다(gcal 개선 3)", async () => {
    h.events = [{ ...ev, id: "g9", salesptId: "m1", updated: "2026-11-21T03:00:00Z", start: { dateTime: "2026-11-25T15:00:00+09:00" }, end: { dateTime: "2026-11-25T16:30:00+09:00" } }];
    h.meetings = [{ id: "m1", 상태: "예약", 미팅날짜: "2026-11-24", 미팅시간: "10:00" }];
    h.savedAt = { "meetings:m1": "2026-11-21T01:00:00Z" };
    const r = await importGcalEvents("a@test.invalid", new Date("2026-11-21T04:00:00Z"));
    expect(r.pulled).toBe(1);
    expect(h.patchedMeetings[0]).toEqual(["a@test.invalid", "m1", { 미팅날짜: "2026-11-25", 미팅시간: "15:00", 미팅길이: 90 }]);
    expect(h.created).toHaveLength(0); // 앱 일정은 일반 일정으로 다시 가져오지 않는다
  });
});

describe("dispatchGcalImports", () => {
  it("연결한 사람 모두를 돌리고, 시간이 모자라면 남은 수를 센다", async () => {
    h.emails = ["a@test.invalid", "b@test.invalid"];
    expect(await dispatchGcalImports(new Date("2026-11-21T00:00:00Z"))).toEqual({ users: 2, ran: 2, failed: 0, left: 0 });
    resetGcalImportThrottle();
    expect(await dispatchGcalImports(new Date("2026-11-21T00:00:00Z"), -1)).toMatchObject({ users: 2, ran: 0, left: 2 });
  });
  it("보관한 조직원(ADR-0046)은 건너뛴다", async () => {
    h.emails = ["left@test.invalid", "b@test.invalid"];
    expect(await dispatchGcalImports(new Date("2026-11-21T00:00:00Z"))).toEqual({ users: 2, ran: 1, failed: 0, left: 0 });
  });
  it("GCAL_AUTO_IMPORT=0 이면 끈다", async () => {
    h.emails = ["a@test.invalid"];
    process.env.GCAL_AUTO_IMPORT = "0";
    try {
      expect(await dispatchGcalImports()).toEqual({ users: 0, ran: 0, failed: 0, left: 0 });
    } finally {
      delete process.env.GCAL_AUTO_IMPORT;
    }
  });
});
