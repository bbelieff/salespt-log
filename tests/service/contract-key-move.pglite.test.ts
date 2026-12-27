/**
 * 업체명·계약일을 고치면 그 계약(계약일|업체명)에 묶인 할 일·지난 기록이 함께 옮겨진다(2026-12-26).
 * 안 옮기면 지워지지 않았는데도 업체 카드에서 사라진 것처럼 보였다. 실제 저장 경로를 일회성 PGlite 위에서. 가상 값만.
 *
 * 같은 시험을 두 계정에서 돌린다 — 시트 없는 계정과 시트가 붙은 계정(DB 기수). 시트가 붙은 계정은 키를 옮길 때 DB 줄에
 * 키만 남겨 두어, 그 줄을 「빈 업체정보」로 읽고 덮으면 카드와 시트가 함께 빈칸이 됐다(검토 2026-12-27).
 */
import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CompanyInfo } from "@/types";
import { CONTRACT_KEY_TAKEN } from "@/util/contract-ref";

/**
 * broken = 이 줄에 쓰려 하면 연결이 끊긴 것처럼 실패한다. sheet = 지금 계정의 시트 번호, grid = 가짜 06 탭(첫 줄은 머리글),
 * down = 그 탭을 부르면 실패한다, reads = 그 탭을 읽은 수, jobs = 저장 뒤에 그 탭으로 보낼 사본.
 */
const h = vi.hoisted(() => ({
  db: null as unknown as PGlite, broken: "", sheet: "", grid: [] as string[][], down: false, reads: 0, jobs: [] as (() => Promise<void>)[],
}));
vi.mock("pg", () => ({
  Pool: class {
    async query(text: string, params?: unknown[]) {
      if (h.broken && /insert/i.test(text) && params?.includes(h.broken)) throw new Error("연결 끊김");
      const r = await h.db.query(text, (params ?? []) as never[]);
      return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
    }
    async connect() { return { query: this.query.bind(this), release() {} }; }
    on() { return this; }
  },
}));
vi.mock("@/repo/sheets-client", () => {
  const col = (s: string) => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const at = (range: string) => {
    const [, c0, r0, c1, r1] = /!([A-Z]+)(\d+):([A-Z]+)(\d*)$/.exec(range)!;
    return { c0: col(c0!), r0: Number(r0) - 1, c1: col(c1!) + 1, r1: r1 ? Number(r1) : undefined };
  };
  const values = {
    get: async ({ range }: { range: string }) => {
      const a = at(range);
      if (h.down) throw new Error("시트 안 됨");
      h.reads++;
      return { data: { values: h.grid.slice(a.r0, a.r1).map((r) => r.slice(a.c0, a.c1)) } };
    },
    update: async ({ range, requestBody }: { range: string; requestBody: { values: string[][] } }) => {
      const a = at(range);
      requestBody.values.forEach((row, i) => (h.grid[a.r0 + i] ??= []).splice(a.c0, row.length, ...row.map((v) => v.replace(/^'/, ""))));
    },
    batchUpdate: async () => {}, // 머리글 채우기
  };
  const get = async () => ({ data: { sheets: [{ properties: { title: "06 업체정보" } }] } });
  return { ensureGridColumns: async () => {}, sheetsClient: () => ({ spreadsheets: { get, values } }) };
});
// 저장 뒤에 시트로 보내는 사본은 06 업체정보만 시험한다 — mirrored() 가 부를 때 돈다. 나머지 탭의 사본·보충 읽기는 이 시험 밖이다.
vi.mock("@/repo/contract-sheet-sync", () => ({ queueContractRowSync() {} }));
vi.mock("@/repo/sheet-detach", () => ({
  isSheetDetached: async () => true,
  whenSheetAttached: (_id: string, job: () => Promise<void>) =>
    new Promise<void>((done) => h.jobs.push(() => job().then(done))),
}));
const me = "student@example.test";
vi.mock("@/repo/users", () => ({
  findUserByEmail: async () => ({ email: me, spreadsheetId: h.sheet, cohort: "15", cohortLabel: "15", role: "trainee", status: "active" }),
  findOwnerBySpreadsheetId: async () => ({ email: me, cohort: "15" }),
}));
vi.mock("@/service/gcal-sync", () => ({
  onTodoChanged() {}, onTodoCreated() {}, reconcileTodoEvent: async () => {}, syncTodoRemoved: async () => {},
  onMeetingChanged() {}, onMeetingCreated() {}, reconcileMeetingEvent: async () => {}, syncMeetingRemoved: async () => {},
}));

const DB_URL = process.env.DATABASE_URL;
let edit: typeof import("@/service/contract-payment").editContractLinkedFields;
let loadInfo: typeof import("@/service/contract-payment").loadCompanyInfoByContract;
let saveInfo: typeof import("@/service/contract-payment").saveCompanyInfoByContract;
let toSheetRow: typeof import("@/repo/company-info-archive").companyInfoToArchiveRow;
let patchMeeting: typeof import("@/service/contact").patchMeeting;
let upsertSheetRow: typeof import("@/repo/db/client").upsertSheetRow;

const put = (tab: "contracts" | "todos" | "meetings" | "company_archive", rowKey: string, payload: Record<string, unknown>) =>
  upsertSheetRow({ cohort: "15", email: me, spreadsheetId: h.sheet, tab, rowKey, payload });
const rows = async (tab: string) =>
  (await h.db.query<{ row_key: string; payload: Record<string, unknown> }>(
    "select row_key, payload from sheet_rows where spreadsheet_id = $1 and tab = $2 order by row_key", [h.sheet, tab])).rows;
/** 할 일 id → 지금 달린 계약 키. */
const refs = async () => Object.fromEntries((await rows("todos")).map((r) => [r.row_key, r.payload.contractRef]));
const contract = async (row = "r4") => (await rows("contracts")).find((r) => r.row_key === row)!.payload;
/** 시트로 보낼 06 사본을 모두 보낸다 — 하나가 끝나야 다음 것이 줄을 선다. */
const mirrored = async () => {
  const turn = () => new Promise((r) => setTimeout(r));
  for (await turn(); h.jobs.length; await turn()) await h.jobs.shift()!();
};
/** 실무/수납 카드가 보여 주는 업체정보 — 이것도 계약 키로 찾는다. */
const card = async (row = "r4") => {
  await mirrored();
  const c = await contract(row);
  return loadInfo(me, { 계약일: String(c.계약일), 업체명: String(c.업체명) });
};
/** 가짜 시트의 06 줄(계약 키로) — 시트가 붙은 계정의 백업 사본. */
const copy = (ref: string) => h.grid.find((r) => r[2] === ref);
/** 보관된 업체정보(06) — DB 줄과, 시트가 붙은 계정이면 시트 줄에도. */
const info = async (값: Partial<CompanyInfo>, 업체명 = "가나상사", 계약일 = "2026-12-01") => {
  const full = CompanyInfo.parse(값);
  await put("company_archive", `${계약일}|${업체명}`, { 업체명, 계약일, ...full });
  h.grid.push(toSheetRow(업체명, 계약일, full, "").map((v) => v.replace(/^'/, "")));
};

const todo = (id: string, ref: string, 기록종류: "todo" | "history" = "todo") =>
  put("todos", id, { id, contractRef: ref, institutionRef: "", 업체명: ref.split("|")[1], 기록종류, type: "기타", 분류: "", 제목: `제목 ${id}`, 예정일자: "2026-12-20", 예정시각: "", 완료여부: 기록종류 === "history", 생성시각: "2026-12-01T00:00:00.000Z" });

beforeAll(async () => {
  h.db = new PGlite();
  process.env.DATABASE_URL = "postgres://isolated.invalid/unused";
  vi.resetModules();
  const client = await import("@/repo/db/client");
  await client.ensureSchema();
  upsertSheetRow = client.upsertSheetRow;
  ({ editContractLinkedFields: edit, loadCompanyInfoByContract: loadInfo, saveCompanyInfoByContract: saveInfo } = await import("@/service/contract-payment"));
  toSheetRow = (await import("@/repo/company-info-archive")).companyInfoToArchiveRow;
  patchMeeting = (await import("@/service/contact")).patchMeeting;
}, 60_000);
afterAll(async () => {
  await h.db.close();
  if (DB_URL === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = DB_URL;
});
afterEach(mirrored);
beforeEach(async () => {
  h.broken = "";
  h.down = false;
  h.grid = [["업체명"]];
  await h.db.query("delete from sheet_rows");
  await put("meetings", "m1", { id: "m1", 예약일: "2026-11-28", 예약시각: "10:00", 미팅날짜: "2026-12-01", 미팅시간: "14:00", channel: "매입DB", 업체명: "가나상사", 장소: "카페", 예약비고: "", 상태: "계약", 계약여부: true, 수임비: 1000000 });
  await put("contracts", "r4", { 계약일: "2026-12-01", 업체명: "가나상사", 수임비: 1000000, linkedMeetingId: "m1" });
  await put("contracts", "r5", { 계약일: "2026-12-01", 업체명: "다른상사", 수임비: 500000, linkedMeetingId: "m2" });
  await todo("t1", "2026-12-01|가나상사");
  await todo("t2", "2026-12-01|가나상사", "history");
  await todo("other", "2026-12-01|다른상사");
});

describe.each([["시트 없는 계정", "local:key-move"], ["시트가 붙은 계정", "sheet-key-move"]])("%s", (_name, sheet) => {
  beforeAll(() => { h.sheet = sheet; });

  describe("실무/수납에서 고치기", () => {
    it("업체명·계약일을 고치면 할 일과 지난 기록이 새 키로 옮겨지고, 다른 업체 것은 그대로다", async () => {
      expect(await edit(me, { meetingId: "m1", old: { 계약일: "2026-12-01", 업체명: "가나상사" }, next: { 업체명: "(주)가나상사" } })).toEqual({ failures: [] });
      expect(await refs()).toEqual({ t1: "2026-12-01|(주)가나상사", t2: "2026-12-01|(주)가나상사", other: "2026-12-01|다른상사" });
      expect((await rows("todos")).find((r) => r.row_key === "t1")!.payload).toMatchObject({ 업체명: "(주)가나상사", 제목: "제목 t1", 완료여부: false });
      await edit(me, { meetingId: "m1", old: { 계약일: "2026-12-01", 업체명: "(주)가나상사" }, next: { 계약일: "2026-12-05" } });
      expect((await refs()).t1).toBe("2026-12-05|(주)가나상사");
    });
    it("수임비만 고치면 할 일은 건드리지 않는다", async () => {
      await edit(me, { meetingId: "m1", old: { 계약일: "2026-12-01", 업체명: "가나상사" }, next: { 수임비: 2000000 } });
      expect((await refs()).t1).toBe("2026-12-01|가나상사");
    });
    it("다른 기기에서 먼저 고친 이름은 옛 화면에서 계약일만 고쳐도 되돌아가지 않고, 할 일·업체정보가 따라온다", async () => {
      await info({ 소재지: "가상 주소" });
      await edit(me, { meetingId: "m1", old: { 계약일: "2026-12-01", 업체명: "가나상사" }, next: { 업체명: "새상사" } });
      await edit(me, { meetingId: "m1", old: { 계약일: "2026-12-01", 업체명: "가나상사" }, next: { 계약일: "2026-12-05" } });
      expect(await contract()).toMatchObject({ 계약일: "2026-12-05", 업체명: "새상사" });
      expect((await refs()).t1).toBe("2026-12-05|새상사");
      expect((await card())?.소재지).toBe("가상 주소");
    });
    it.each([
      ["이름", { 업체명: "다른상사" }, { 업체명: "다른상사 2호점" }, "2026-12-01|다른상사 2호점"],
      ["계약일", { 계약일: "2026-12-05" }, { 계약일: "2026-12-06" }, "2026-12-06|가나상사"],
    ])("고친 %s이 다른 계약과 겹치면 거절하고 아무것도 바꾸지 않는다 — 다르게 적으면 할 일이 따라온다", async (_n, taken, free, key) => {
      await put("contracts", "r6", { 계약일: "2026-12-05", 업체명: "가나상사", 수임비: 300000, linkedMeetingId: "m3" });
      await todo("second", "2026-12-05|가나상사");
      const old = { 계약일: "2026-12-01", 업체명: "가나상사" };
      const before = await refs();
      await expect(edit(me, { meetingId: "m1", old, next: taken })).rejects.toThrow(CONTRACT_KEY_TAKEN);
      expect(await contract()).toMatchObject(old);
      expect(await refs()).toEqual(before);
      expect(await edit(me, { meetingId: "m1", old, next: free })).toEqual({ failures: [] });
      expect(await refs()).toEqual({ ...before, t1: key, t2: key });
    });
    it("같은 이름·날짜의 계약이 이미 둘이면 어느 쪽 할 일인지 몰라 옮기지 않는다", async () => {
      await put("contracts", "r6", { 계약일: "2026-12-01", 업체명: "가나상사", 수임비: 300000, linkedMeetingId: "m3" });
      const before = await refs();
      await edit(me, { meetingId: "m1", old: { 계약일: "2026-12-01", 업체명: "가나상사" }, next: { 업체명: "새상사" } });
      expect((await contract()).업체명).toBe("새상사");
      expect(await refs()).toEqual(before);
    });
    it("옮길 할 일이 없어도 다른 계약과 겹치면 거절한다 — 두 계약의 업체정보가 그대로다", async () => {
      await h.db.query("delete from sheet_rows where row_key in ('t1', 't2')");
      await info({ 소재지: "내 주소" });
      await info({ 소재지: "다른 계약 주소" }, "다른상사");
      await expect(edit(me, { meetingId: "m1", old: { 계약일: "2026-12-01", 업체명: "가나상사" }, next: { 업체명: "다른상사" } })).rejects.toThrow(CONTRACT_KEY_TAKEN);
      expect([(await card())?.소재지, (await card("r5"))?.소재지]).toEqual(["내 주소", "다른 계약 주소"]);
    });
    it("미팅 연결이 없는 계약 — 고친 뒤 같은 저장이 또 와도 자기 이름과 겹쳤다고 거절하지 않는다", async () => {
      await put("contracts", "r4", { linkedMeetingId: "" });
      const save = () => edit(me, { old: { 계약일: "2026-12-01", 업체명: "가나상사" }, next: { 업체명: "새상사" } });
      expect(await save()).toEqual({ failures: [] });
      await expect(save()).resolves.toBeDefined();
      expect((await contract()).업체명).toBe("새상사");
      expect((await refs()).t1).toBe("2026-12-01|새상사");
    });
    // 저장이 실패해도 화면은 처음 알던 값을 옛 값으로 다시 보낸다
    const move = (next: { 계약일?: string; 업체명?: string }) => edit(me, { meetingId: "m1", old: { 계약일: "2026-12-01", 업체명: "가나상사" }, next });
    describe.each([
      ["같은 이름", { 업체명: "새상사" }, { 업체명: "새상사" }],
      ["또 다른 이름", { 업체명: "새상사" }, { 업체명: "새상사 2호점" }],
      ["또 다른 계약일", { 계약일: "2026-12-05" }, { 계약일: "2026-12-06" }],
    ])("한 번 고친 뒤 이어서 %s 저장", (_n, first, second) => {
      beforeEach(() => info({ 소재지: "가상 주소" }));
      it("업체정보만 옮기지 못했으면 실패로 알리고, 이어서 저장하면 따라온다", async () => {
        h.broken = Object.values({ 계약일: "2026-12-01", 업체명: "가나상사", ...first }).join("|");
        expect(await move(first)).toEqual({ failures: ["06 업체정보"] });
        h.broken = "";
        expect(await move(second)).toEqual({ failures: [] });
        expect((await card())?.소재지).toBe("가상 주소");
      });
      it("그동안 시트가 안 돼도 업체정보가 따라온다", async () => {
        h.down = true;
        expect([await move(first), await move(second)]).toEqual([{ failures: [] }, { failures: [] }]);
        h.down = false;
        expect((await card())?.소재지).toBe("가상 주소");
        if (!sheet.startsWith("local:")) expect(copy(Object.values({ 계약일: "2026-12-01", 업체명: "가나상사", ...second }).join("|"))).toContain("가상 주소");
      });
      if (!sheet.startsWith("local:")) it("내용이 시트에만 있는데 시트가 안 되면 실패로 알리고, 이어서 저장하면 따라온다", async () => {
        await put("company_archive", "2026-12-01|가나상사", { ...CompanyInfo.parse({}), 커스텀: {} });
        h.down = true;
        expect(await move(first)).toEqual({ failures: ["06 업체정보"] });
        h.down = false;
        expect(await move(second)).toEqual({ failures: [] });
        expect((await card())?.소재지).toBe("가상 주소");
      });
    });
    it("업체정보를 못 옮긴 뒤 이름을 되돌려 적고 계약일만 고쳐도 카드에 따라온다", async () => {
      await info({ 소재지: "가상 주소" });
      h.broken = "2026-12-01|새상사";
      expect(await move({ 업체명: "새상사" })).toEqual({ failures: ["06 업체정보"] });
      h.broken = "";
      expect(await move({ 계약일: "2026-12-05" })).toEqual({ failures: [] });
      expect((await card())?.소재지).toBe("가상 주소");
    });
    if (!sheet.startsWith("local:")) it("사본이 아직 시트에 안 간 업체정보도, 이름을 고치면 새 이름 줄로 간다", async () => {
      await info({ 소재지: "가상 주소" });
      h.grid.length = 1;
      expect(await move({ 업체명: "새상사" })).toEqual({ failures: [] });
      expect((await card())?.소재지).toBe("가상 주소");
      expect(copy("2026-12-01|새상사")).toContain("가상 주소");
    });
    it("옛 이름을 그 사이 다른 계약이 쓰면, 같은 저장이 늦게 또 와도 그 계약의 업체정보를 가져가지 않는다", async () => {
      await move({ 업체명: "새상사" });
      await put("contracts", "r6", { 계약일: "2026-12-01", 업체명: "가나상사", 수임비: 300000, linkedMeetingId: "m3" });
      await info({ 소재지: "다른 계약 주소" });
      expect(await move({ 업체명: "새상사" })).toEqual({ failures: [] });
      expect([(await card())?.소재지, (await card("r6"))?.소재지]).toEqual([undefined, "다른 계약 주소"]);
    });
    it("할 일을 옮기다 끊기면 이름은 그대로 두고 실패로 알린다 — 다시 저장하면 남은 것까지 옮겨진다", async () => {
      const save = () => edit(me, { meetingId: "m1", old: { 계약일: "2026-12-01", 업체명: "가나상사" }, next: { 업체명: "새상사" } });
      h.broken = "t2";
      await expect(save()).rejects.toThrow("연결 끊김");
      expect((await contract()).업체명).toBe("가나상사");
      h.broken = "";
      expect(await save()).toEqual({ failures: [] });
      expect(await refs()).toEqual({ t1: "2026-12-01|새상사", t2: "2026-12-01|새상사", other: "2026-12-01|다른상사" });
    });
  });

  describe("미팅에서 고치기(컨택관리 — 바뀌지 않은 날짜·업체명도 함께 보낸다)", () => {
    const same = { 미팅날짜: "2026-12-01", 미팅시간: "14:00", 업체명: "가나상사", 장소: "카페" };
    it("업체명·날짜를 고치면 할 일도 따라온다", async () => {
      await patchMeeting(me, "m1", { ...same, 업체명: "새상사" });
      expect((await refs()).t1).toBe("2026-12-01|새상사");
      await patchMeeting(me, "m1", { ...same, 업체명: "새상사", 미팅날짜: "2026-12-03" });
      expect((await refs()).t1).toBe("2026-12-03|새상사");
      expect(await contract()).toMatchObject({ 계약일: "2026-12-03", 업체명: "새상사" });
    });
    it("계약 이름만 「(변경)」을 뗀 계약은 장소만 바꿔도 이름이 되돌아가지 않는다", async () => {
      await put("meetings", "m1", { 업체명: "(변경) 가나상사" });
      await patchMeeting(me, "m1", { ...same, 업체명: "(변경) 가나상사", 장소: "사무실" });
      expect((await contract()).업체명).toBe("가나상사");
      expect((await refs()).t1).toBe("2026-12-01|가나상사");
    });
    it("계약일을 따로 고친 계약은 장소만 바꿔도 계약일이 미팅 날짜로 돌아가지 않고, 이름을 바꾸면 할 일이 따라온다", async () => {
      await edit(me, { meetingId: "m1", old: { 계약일: "2026-12-01", 업체명: "가나상사" }, next: { 계약일: "2026-12-10" } });
      await patchMeeting(me, "m1", { ...same, 장소: "사무실" });
      expect((await contract()).계약일).toBe("2026-12-10");
      expect((await refs()).t1).toBe("2026-12-10|가나상사");
      await patchMeeting(me, "m1", { ...same, 업체명: "새상사" });
      expect(await contract()).toMatchObject({ 계약일: "2026-12-10", 업체명: "새상사" });
      expect((await refs()).t1).toBe("2026-12-10|새상사");
    });
    describe("계약일을 따로 고친 계약의 업체정보", () => {
      // 이메일은 시트에 칸이 없어 DB 에만 있다
      const sent = { 소재지: "옛 주소", 업태: "도매", 이메일: "sample@example.test", 커스텀: { 업체: { 소개처: "가상 지인" }, 대표자: {} } };
      const none = { 커스텀: { 업체: {}, 대표자: {} } };
      const save = (값: Partial<CompanyInfo>, 바꾼칸 = {}) =>
        patchMeeting(me, "m1", { ...same, 장소: "사무실", ...바꾼칸, 업체정보: CompanyInfo.parse(값) });
      const saveOnCard = (값: Partial<CompanyInfo>) =>
        saveInfo(me, { 계약일: "2026-12-10", 업체명: "가나상사", 업체정보: CompanyInfo.parse(값) });
      beforeEach(async () => {
        await put("meetings", "m1", { 업체정보: CompanyInfo.parse(sent) });
        await info(sent);
        await edit(me, { meetingId: "m1", old: { 계약일: "2026-12-01", 업체명: "가나상사" }, next: { 계약일: "2026-12-10" } });
        h.reads = 0;
      });
      it("장소만 고치면 카드가 그대로다(컨택관리는 장소만 고쳐도 업체정보를 통째로 보낸다)", async () => {
        await save(sent);
        expect((await rows("meetings"))[0]!.payload.장소).toBe("사무실");
        expect(await card()).toMatchObject(sent);
      });
      it("한 칸을 고치면 카드에서도 그 칸만 바뀐다 — 저장하는 동안 시트를 읽지 않는다", async () => {
        await save({ ...sent, 소재지: "새 주소" });
        expect(h.reads).toBe(0);
        expect(await card()).toMatchObject({ ...sent, 소재지: "새 주소" });
        expect((await contract()).계약일).toBe("2026-12-10");
        if (!sheet.startsWith("local:")) expect(h.grid.find((r) => r[2] === "2026-12-10|가나상사")).toEqual(expect.arrayContaining(["새 주소", "도매"]));
      });
      it("실무/수납에서만 고친 칸·추가 항목은 덮지 않는다 — 이름을 함께 고쳐도 같다", async () => {
        await saveOnCard({ ...sent, 업태: "제조", 커스텀: { 업체: { 소개처: "가상 지인", 메모: "실무에서 적음" }, 대표자: {} } });
        const next = { ...sent, 소재지: "새 주소", 커스텀: { 업체: { 소개처: "다른 지인" }, 대표자: {} } };
        const want = { 소재지: "새 주소", 업태: "제조", 커스텀: { 업체: { 소개처: "다른 지인", 메모: "실무에서 적음" } } };
        await save(next);
        expect(await card()).toMatchObject(want);
        await save({ ...next, 소재지: "또 새 주소" }, { 업체명: "새상사" });
        expect((await contract()).업체명).toBe("새상사");
        expect(await card()).toMatchObject({ ...want, 소재지: "또 새 주소" });
      });
      it("이름을 고칠 때 시트가 안 돼도 카드에 따라온다", async () => {
        h.down = true;
        await save(sent, { 업체명: "새상사" });
        h.down = false;
        expect(await card()).toMatchObject(sent);
      });
      it("업체정보 없이 계약한 것도 컨택관리에서 처음 적으면 카드에 보인다", async () => {
        await put("meetings", "m1", { 업체정보: none });
        h.grid.length = 1;
        await info(none, "가나상사", "2026-12-10");
        await save({ 소재지: "첫 주소" });
        expect((await card())?.소재지).toBe("첫 주소");
      });
      it("업체정보를 옮기다 끊기면 미팅도 저장하지 않는다 — 다시 저장하면 카드에 보인다", async () => {
        h.broken = "2026-12-10|가나상사";
        await expect(save({ ...sent, 소재지: "새 주소" })).rejects.toThrow();
        expect((await rows("meetings"))[0]!.payload).toMatchObject({ 장소: "카페", 업체정보: { 소재지: "옛 주소" } });
        h.broken = "";
        await save({ ...sent, 소재지: "새 주소" });
        expect((await card())?.소재지).toBe("새 주소");
      });
      if (!sheet.startsWith("local:")) it.each([
        ["예전에 키만 옮긴 줄", () => put("company_archive", "2026-12-10|가나상사", CompanyInfo.parse(none))],
        ["DB 에 줄이 없음", () => h.db.query("delete from sheet_rows where tab = 'company_archive'")],
      ])("내용이 시트에만 있으면 덮지 않는다(%s) — 카드에서 한 번 저장하면 다시 이어진다", async (_n, only) => {
        await only();
        await save({ ...sent, 소재지: "새 주소" });
        expect(h.reads).toBe(0);
        expect(await card()).toMatchObject({ 소재지: "옛 주소", 업태: "도매" });
        await saveOnCard(sent);
        await save({ ...sent, 소재지: "또 새 주소" });
        expect(await card()).toMatchObject({ ...sent, 소재지: "또 새 주소" });
      });
    });
    it("고친 이름이 다른 계약과 겹치면 미팅도 저장하지 않고 거절한다", async () => {
      await expect(patchMeeting(me, "m1", { ...same, 업체명: "다른상사" })).rejects.toThrow(CONTRACT_KEY_TAKEN);
      expect((await rows("meetings"))[0]!.payload.업체명).toBe("가나상사");
      expect((await refs()).t1).toBe("2026-12-01|가나상사");
    });
  });
});
