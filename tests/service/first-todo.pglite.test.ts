/**
 * 계약과 함께 잡는 첫 할 일과 자주 쓰는 단추 — 실제 저장 경로를 일회성 PGlite 위에서(2027-01-02). 가상 값만.
 * 두 번 눌러도 하나, 되돌렸다 다시 계약해도 하나, 끝낸 것은 남는다.
 */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ContractPresetsPut } from "@/types";

const h = vi.hoisted(() => ({ db: null as unknown as PGlite, cohort: "15", failClear: false }));
vi.mock("pg", () => ({
  Pool: class {
    async query(text: string, params?: unknown[]) {
      const r = await h.db.query(text, (params ?? []) as never[]);
      return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
    }
    async connect() { return { query: this.query.bind(this), release() {} }; }
    on() { return this; }
  },
}));
const me = "student@example.test";
vi.mock("@/repo/users", () => ({
  findUserByEmail: async () => ({ email: me, spreadsheetId: "s1", cohort: h.cohort, cohortLabel: h.cohort, role: "trainee", status: "active" }),
  findOwnerBySpreadsheetId: async () => ({ email: me, cohort: h.cohort }),
}));
vi.mock("@/repo/sheet-detach", () => ({ isSheetDetached: async () => true, whenSheetAttached: async () => {} }));
vi.mock("@/repo/contract-payment", async (real) => ({ ...(await real<object>()), clearRowByLink: async () => { if (h.failClear) throw new Error("연결 끊김"); return 4; }, updateLinkFields: vi.fn() }));
vi.mock("@/repo/meetings", async (real) => ({ ...(await real<object>()), findById: async () => null })); // DB 에 없으면 시트를 본다
vi.mock("@/service/gcal-sync", () => ({
  onTodoChanged() {}, onTodoCreated() {}, reconcileTodoEvent: async () => {}, syncTodoRemoved: async () => {},
  onMeetingChanged() {}, onMeetingCreated() {}, reconcileMeetingEvent: async () => {}, syncMeetingRemoved: async () => {},
}));

const DB_URL = process.env.DATABASE_URL;
let first: typeof import("@/service/first-todo");
let presets: typeof import("@/service/contract-presets");
let cascade: typeof import("@/service/contact-cascade");
let todos: typeof import("@/service/todos");
let upsert: typeof import("@/repo/db/client").upsertSheetRow;

const put = (tab: "contracts" | "meetings", rowKey: string, payload: Record<string, unknown>) => upsert({ cohort: "15", email: me, spreadsheetId: "s1", tab, rowKey, payload });
const all = async () => (await h.db.query<{ payload: Record<string, unknown> }>("select payload from sheet_rows where tab = 'todos'")).rows.map((r) => r.payload);
const live = async () => (await all()).filter((t) => t._cleared !== true);
const contractMeeting = (over = {}) => put("meetings", "m1", { id: "m1", 예약일: "2026-12-28", 예약시각: "10:00", 미팅날짜: "2027-01-02", 미팅시간: "14:00", channel: "매입DB", 업체명: "(변경) 가나상사", 장소: "카페", 예약비고: "", 상태: "계약", 계약여부: true, 수임비: 0, ...over });

beforeAll(async () => {
  h.db = new PGlite();
  process.env.DATABASE_URL = "postgres://isolated.invalid/unused";
  vi.resetModules();
  const client = await import("@/repo/db/client");
  await client.ensureSchema();
  upsert = client.upsertSheetRow;
  await h.db.exec(readFileSync("lib/repo/db/migrations/0022_schedule_notes.sql", "utf8"));
  [first, presets, cascade, todos] = await Promise.all([import("@/service/first-todo"), import("@/service/contract-presets"), import("@/service/contact-cascade"), import("@/service/todos")]);
}, 60_000);
afterAll(async () => {
  await h.db.close();
  if (DB_URL === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = DB_URL;
});
beforeEach(async () => {
  h.cohort = "15";
  h.failClear = false;
  await h.db.exec("delete from sheet_rows; delete from schedule_notes");
  await contractMeeting();
});

const input = { 제목: "서류 수집", 예정일자: "2027-01-04" };

describe("첫 할 일", () => {
  it("진행 1번의 「기타」 할 일로, 「(변경)」을 뗀 계약에 달린다", async () => {
    await first.saveFirstTodo(me, "m1", input);
    expect(await live()).toMatchObject([{ contractRef: "2027-01-02|가나상사", 업체명: "가나상사", type: "기타", slot: 1, showOnCalendar: true, 완료여부: false, ...input }]);
  });

  it("장부의 이름·날짜가 미팅과 다르면 장부를 따른다", async () => {
    await put("contracts", "r4", { 계약일: "2027-01-03", 업체명: "가나상사 본점", 수임비: 0, linkedMeetingId: "m1" });
    await first.saveFirstTodo(me, "m1", input);
    expect(await live()).toMatchObject([{ contractRef: "2027-01-03|가나상사 본점" }]);
  });

  it("거의 동시에 두 번 눌러도 하나, 늦게 다시 보낸 것은 그사이 고친 내용을 덮지 않는다", async () => {
    await Promise.all([first.saveFirstTodo(me, "m1", input), first.saveFirstTodo(me, "m1", input)]);
    const mine = { 제목: "기관 접수", 예정일자: "2027-01-08", 예정시각: "15:00", 상세: "원본 지참", slot: 2 };
    await todos.patchTodo(me, String((await live())[0]!.id), mine);
    await first.saveFirstTodo(me, "m1", input);
    expect(await live()).toMatchObject([mine]);
  });

  it("예약으로 되돌리면 지우고, 다시 계약하면 새 내용 하나만 있다", async () => {
    await first.saveFirstTodo(me, "m1", input);
    await cascade.revertMeeting(me, "m1");
    expect(await live()).toEqual([]);
    await contractMeeting();
    await first.saveFirstTodo(me, "m1", { ...input, 제목: "기관 접수" });
    expect(await live()).toMatchObject([{ 제목: "기관 접수" }]);
  });

  it("되돌리기가 중간에 실패하면 다시 눌러 끝낼 수 있다", async () => {
    await first.saveFirstTodo(me, "m1", input);
    h.failClear = true;
    await expect(cascade.revertMeeting(me, "m1")).rejects.toThrow();
    expect(await live()).toEqual([]);
  });

  it("이미 끝낸 할 일은 되돌려도 남고, 다시 계약하면 새로 하나가 생긴다", async () => {
    const { id } = await first.saveFirstTodo(me, "m1", input);
    await todos.patchTodo(me, id, { 완료여부: true });
    await cascade.revertMeeting(me, "m1");
    expect(await live()).toMatchObject([{ id, 완료여부: true }]);
    await contractMeeting();
    await first.saveFirstTodo(me, "m1", input);
    await cascade.revertMeeting(me, "m1");
    expect(await live()).toMatchObject([{ id, 완료여부: true }]);
  });

  it("「일정 변경 되돌리기」·되살리기로 사라진 계약의 첫 할 일도 지운다", async () => {
    for (const [kid, 상태, undo] of [["m2", "변경", cascade.revertMeeting], ["m3", "완료", cascade.reviveCaseClosure]] as const) {
      await contractMeeting({ 상태, 계약여부: false });
      await put("meetings", kid, { id: kid, 장소: "카페", 예약비고: "", 예약일: "2026-12-28", 예약시각: "10:00", 미팅날짜: "2027-01-02", 미팅시간: "16:00", channel: "매입DB", 업체명: "가나상사", 상태: "계약", 계약여부: true, 수임비: 0, previousMeetingId: "m1" });
      await first.saveFirstTodo(me, kid, input);
      await undo(me, "m1");
      expect(await live()).toEqual([]);
    }
  });

  it("다른 계약의 할 일은 되돌릴 때 건드리지 않는다", async () => {
    await todos.createTodo(me, { contractRef: "2027-01-02|가나상사", institutionRef: "", 업체명: "가나상사", type: "기타", 분류: "", 제목: "직접 적은 일", 예정일자: "2027-01-06", 예정시각: "", 장소: "", 상세: "", showOnCalendar: true });
    await first.saveFirstTodo(me, "m1", input);
    await cascade.revertMeeting(me, "m1");
    expect(await live()).toMatchObject([{ 제목: "직접 적은 일" }]);
  });

  it("계약이 아닌 미팅·없는 미팅에는 만들지 않는다", async () => {
    await contractMeeting({ 상태: "예약", 계약여부: false });
    await expect(first.saveFirstTodo(me, "m1", input)).rejects.toMatchObject({ status: 409 });
    await expect(first.saveFirstTodo(me, "없음", input)).rejects.toMatchObject({ status: 404 });
    expect(await all()).toEqual([]);
  });
});

describe("자주 쓰는 단추", () => {
  const base = { fees: [0, 500_000, 1_000_000], firsts: ["서류 수집", "기관 접수"] };
  it("줄이 없으면 처음 값, 다 비운 것은 빈 목록으로 남는다", async () => {
    expect(await presets.getContractPresets(me)).toEqual(base);
    expect(await presets.saveContractPresets(me, { fees: [], firsts: [] })).toEqual({ fees: [], firsts: [] });
  });
  it("두 기기가 서로 다른 쪽을 동시에 고쳐도 둘 다 남는다", async () => {
    await Promise.all([presets.saveContractPresets(me, { fees: [300_000] }), presets.saveContractPresets("STUDENT@example.test", { firsts: ["등기 확인"] })]);
    expect(await presets.getContractPresets(me)).toEqual({ fees: [300_000], firsts: ["등기 확인"] });
    expect(await presets.getContractPresets("other@example.test")).toEqual(base);
  });
  it("저장값이 깨졌으면 그 칸만 처음 값, 고치면 새로 쓴다", async () => {
    await h.db.query("insert into schedule_notes (email, note_key, body) values ($1, 'contract_presets', '[1]')", [me]);
    expect(await presets.getContractPresets(me)).toEqual(base);
    await presets.saveContractPresets(me, { fees: [0] });
    expect(await presets.getContractPresets(me)).toEqual({ ...base, fees: [0] });
  });
  it("서버 검사 — 넷 이상, 1만 원 미만, 13자, 빈 본문, 모르는 칸은 거절. 겹친 것은 한 번만", () => {
    const ok = (b: unknown) => ContractPresetsPut.safeParse(b).success;
    expect([{ fees: [0, 10_000, 20_000, 30_000] }, { fees: [9_999] }, { fees: [-1] }, { firsts: ["가".repeat(13)] }, { firsts: [" "] }, {}, { fees: [0], x: 1 }].map(ok)).toEqual(Array(7).fill(false));
    expect(ContractPresetsPut.parse({ fees: [500_000, 0, 500_000], firsts: [" 접수 ", "접수"] })).toEqual({ fees: [0, 500_000], firsts: ["접수"] });
  });
});
