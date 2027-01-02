/**
 * 계약을 지운 뒤 새 계약을 넣으면 지운 계약의 진행건·수납액이 새 계약에 붙던 문제(2027-01-02)와,
 * 시트 없는 계정에서 계약해지·삭제가 저장되지 않던 문제. 실제 저장 경로를 일회성 PGlite 위에서. 가상 값만.
 *
 * 시트 사본은 h.jobs 에 모아 두고 mirrored() 가 부를 때만 보낸다 — 「지웠지만 시트는 아직」 상태를 만들려고.
 */
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ContractPayment } from "@/types";

const h = vi.hoisted(() => ({
  db: null as unknown as PGlite, sheet: "", google: 0, dbDown: false,
  grid: new Map<number, Map<number, unknown>>(), jobs: [] as (() => Promise<void>)[],
}));
vi.mock("pg", () => ({
  Pool: class {
    async query(text: string, params?: unknown[]) {
      if (h.dbDown && /select row_key/i.test(text)) throw new Error("연결 끊김");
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
    const m = /^'02 계약수납관리'!([A-Z]+)(\d+)(?::([A-Z]+)(\d*))?$/.exec(range);
    if (!m) return null; // 02 밖의 탭은 이 시험이 보지 않는다
    return { c0: col(m[1]!), r0: Number(m[2]), c1: col(m[3] ?? m[1]!), r1: m[3] ? (m[4] ? Number(m[4]) : Infinity) : Number(m[2]) };
  };
  const put = (range: string, rows: unknown[][]) => {
    const a = at(range);
    if (!a) return;
    rows.forEach((row, i) => row.forEach((v, j) => {
      const cells = h.grid.get(a.r0 + i) ?? new Map<number, unknown>();
      cells.set(a.c0 + j, typeof v === "string" ? v.replace(/^'/, "") : v);
      h.grid.set(a.r0 + i, cells);
    }));
  };
  const values = {
    get: async ({ range }: { range: string }) => {
      h.google++;
      const a = at(range);
      if (!a) return { data: { values: [] } };
      const last = Math.min(a.r1, Math.max(0, ...h.grid.keys()));
      const out: unknown[][] = [];
      for (let r = a.r0; r <= last; r++) out.push(Array.from({ length: a.c1 - a.c0 + 1 }, (_, i) => h.grid.get(r)?.get(a.c0 + i) ?? ""));
      return { data: { values: out } };
    },
    clear: async ({ range }: { range: string }) => { h.google++; const a = at(range); if (a) h.grid.delete(a.r0); },
    update: async ({ range, requestBody }: { range: string; requestBody: { values: unknown[][] } }) => { h.google++; put(range, requestBody.values); },
    append: async () => { h.google++; },
    batchUpdate: async ({ requestBody }: { requestBody: { data: { range: string; values: unknown[][] }[] } }) => {
      h.google++;
      requestBody.data.forEach((d) => put(d.range, d.values));
    },
  };
  const get = async () => { h.google++; return { data: { sheets: [{ properties: { title: "02 계약수납관리" } }] } }; };
  return { ensureGridColumns: async () => {}, sheetsClient: () => ({ spreadsheets: { get, values } }) };
});
vi.mock("@/repo/sheet-detach", () => ({
  isSheetDetached: async (id: string) => id.startsWith("local:"),
  whenSheetAttached: (_id: string, job: () => Promise<void>) => new Promise<void>((done) => h.jobs.push(() => job().then(done))),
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
let svc: typeof import("@/service/contract-payment");
let upsertSheetRow: typeof import("@/repo/db/client").upsertSheetRow;

const payloads = async () => Object.fromEntries((await h.db.query<{ row_key: string; payload: Record<string, unknown> }>(
  "select row_key, payload from sheet_rows where spreadsheet_id = $1 and tab = 'contracts'", [h.sheet])).rows.map((r) => [r.row_key, r.payload]));
const settle = () => new Promise((r) => setTimeout(r, 20)); // 응답 뒤에 DB 로 보내는 새 계약 사본
const mirrored = async () => { for (await settle(); h.jobs.length; await settle()) await h.jobs.shift()!(); };
const list = async () => { await settle(); const { readContractsFromDb } = await import("@/repo/db/read-daily"); return readContractsFromDb(h.sheet); };
const meeting = (id: string, 업체명: string) => upsertSheetRow({
  cohort: "15", email: me, spreadsheetId: h.sheet, tab: "meetings", rowKey: id,
  payload: { id, 예약일: "2026-11-28", 예약시각: "10:00", 미팅날짜: "2026-12-01", 미팅시간: "14:00", channel: "매입DB", 업체명, 장소: "카페", 예약비고: "", 상태: "계약", 계약여부: true, 수임비: 1_000_000 },
});
const slot = (수납액: number) => ({ 진행기관: "가상기관", 진행상품: "", 진행률: "" as const, 현황: "지난 내용", 승인금액: 수납액 * 10, 수납액, 수납일: "2026-12-10", 메모: "지난 메모" });
/** 진행 1~4번·메모까지 채운 계약을 만든다. */
const filled = async (업체명: string) => {
  const { row } = await svc.addFromContract(me, { 계약일: "2026-12-01", 업체명, 수임비: 1_000_000 });
  await settle();
  await svc.patchContractPayment(me, ContractPayment.parse({
    ...(await list()).find((c) => c.row === row)!, 수납1: slot(100_000), 수납2: slot(200_000), 수납3: slot(300_000), 추가진행: [slot(400_000)], 로드맵메모: "지난 로드맵", 계약비고: "지난 특약",
  }));
  return row;
};
const received = (c: ContractPayment) => [c.수납1, c.수납2, c.수납3, ...(c.추가진행 ?? [])].reduce((n, s) => n + s.수납액, 0);

beforeAll(async () => {
  h.db = new PGlite();
  process.env.DATABASE_URL = "postgres://isolated.invalid/unused";
  vi.resetModules();
  const client = await import("@/repo/db/client");
  await client.ensureSchema();
  upsertSheetRow = client.upsertSheetRow;
  svc = await import("@/service/contract-payment");
}, 60_000);
afterAll(async () => {
  await h.db.close();
  if (DB_URL === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = DB_URL;
});

describe.each([["시트가 붙은 계정", "sheet-1"], ["시트 없는 계정", "local:33333333-3333-4333-8333-333333333333"]])("%s", (_name, sheet) => {
  beforeEach(async () => {
    Object.assign(h, { sheet, google: 0, dbDown: false, jobs: [] });
    h.grid.clear();
    await h.db.query("delete from sheet_rows");
    await meeting("m1", "가나상사");
    await meeting("m2", "새봄상사");
  });

  it.each([["시트까지 지워진 뒤", true], ["시트는 아직 안 지워졌을 때", false]])("지운 계약의 돈·메모가 새 계약에 붙지 않는다 — %s", async (_w, flush) => {
    const old = await filled("가나상사");
    await mirrored();
    await svc.removeContractPaymentWithCascade(me, old);
    if (flush) await mirrored();
    const { row } = await svc.addFromContract(me, { 계약일: "2026-12-01", 업체명: "새봄상사", 수임비: 500_000 });
    expect(row).not.toBe(old);
    await mirrored();
    const live = await list();
    expect(live.map((c) => [c.업체명, c.수임비, received(c), c.로드맵메모, c.계약비고, c.linkedMeetingId])).toEqual([["새봄상사", 500_000, 0, "", "", "m2"]]);
    if (sheet === "sheet-1") expect([...h.grid].filter(([, c]) => c.get(3)).map(([r, c]) => [r, c.get(3)])).toEqual([[row, "새봄상사"]]);
  });

  it("지운 계약을 같은 미팅으로 다시 계약해도 지난 돈이 돌아오지 않는다(시트는 아직 안 지워짐)", async () => {
    const old = await filled("가나상사");
    await mirrored();
    await svc.terminateContract(me, { row: old, 사유: "가상 사유", 반환액: 50_000, 숨김: true });
    await svc.removeContractPaymentWithCascade(me, old);
    const { row } = await svc.addFromContract(me, { 계약일: "2026-12-01", 업체명: "가나상사", 수임비: 700_000 });
    await mirrored();
    const [c, ...rest] = await list();
    expect(rest).toEqual([]);
    expect(row).not.toBe(old);
    expect([c!.수임비, received(c!), c!.해지일 ?? "", c!.반환액 ?? 0]).toEqual([700_000, 0, "", 0]);
  });

  it("살아 있는 계약을 다시 저장하면 같은 줄이고 적어 둔 돈은 그대로다", async () => {
    const row = await filled("가나상사");
    await mirrored();
    expect(await svc.addFromContract(me, { 계약일: "2026-12-01", 업체명: "가나상사", 수임비: 900_000 })).toEqual({ row });
    await mirrored();
    const live = await list();
    expect(live.map((c) => [c.수임비, received(c)])).toEqual([[900_000, 1_000_000]]);
  });

  it("해지·숨김이 저장되고, 삭제하면 그 미팅이 예약으로 돌아간다", async () => {
    const row = await filled("가나상사");
    await svc.terminateContract(me, { row, 사유: "가상 사유", 반환액: 50_000, 숨김: false });
    expect((await list())[0]).toMatchObject({ 해지사유: "가상 사유", 반환액: 50_000, 해지숨김: false, 수임비: 1_000_000 });
    await svc.terminateContract(me, { row, 사유: "가상 사유", 반환액: 50_000, 숨김: true });
    expect((await list())[0]).toMatchObject({ 해지숨김: true });
    expect(await svc.removeContractPaymentWithCascade(me, row)).toMatchObject({ meetingId: "m1" });
    expect(await list()).toEqual([]);
    const m = await h.db.query<{ payload: Record<string, unknown> }>("select payload from sheet_rows where tab = 'meetings' and row_key = 'm1'");
    expect(m.rows[0]!.payload).toMatchObject({ 상태: "예약", 계약여부: false, 수임비: 0 });
    if (sheet !== "sheet-1") expect(h.google).toBe(0);
  });

  it("머리글 줄은 해지도 삭제도 거절한다", async () => {
    await expect(svc.terminateContract(me, { row: 2, 사유: "가상", 반환액: 0, 숨김: false })).rejects.toThrow("헤더 행 보호");
    await expect(svc.removeContractPayment(me, 2)).rejects.toThrow("헤더 행 보호");
    expect(await payloads()).toEqual({});
  });
});

describe("시트가 붙은 계정 — 줄 고르기", () => {
  beforeEach(async () => {
    Object.assign(h, { sheet: "sheet-1", google: 0, dbDown: false, jobs: [] });
    h.grid.clear();
    await h.db.query("delete from sheet_rows");
  });

  it("지난 계약(이월)도 지운 줄에 저장되지 않는다", async () => {
    const cp = ContractPayment.parse({ 계약일: "2026-05-01", 업체명: "옛날상사", 수임비: 300_000, 수납1: slot(100_000) });
    const first = await svc.addPriorContract(me, cp);
    await mirrored();
    await svc.removeContractPayment(me, first.row);
    const again = await svc.addPriorContract(me, { ...cp, 수납1: slot(0) });
    await mirrored();
    expect(again.row).not.toBe(first.row);
    expect((await list()).map((c) => [c.row, c.구분, received(c)])).toEqual([[again.row, "이월", 0]]);
  });

  it("쓴 줄 번호를 DB 에서 못 읽으면 시트에도 아무것도 쓰지 않고 실패한다", async () => {
    h.dbDown = true;
    await expect(svc.addStandaloneContract(me, { 계약일: "2026-12-01", 업체명: "가나상사", 수임비: 1, requestKey: "11111111-1111-4111-8111-111111111111" })).rejects.toThrow();
    expect(h.grid.size).toBe(0);
  });
});
