/**
 * 조직 관리 「현황」 탭(lib/service/org-dashboard.ts) — 실제 SQL(PGlite)로 범위·기간·숫자 규칙을 확인한다.
 * 조직 관리자는 자기 조직만, 숫자에는 관리만 하는 관리자·보관한 사람이 빠지고, 연결 전 사람은 0으로 든다.
 * 계약·할 일·마지막 기록은 sheet_rows·DB 목록 실제 행, 영업 기록·미팅은 고정값(profile-stats 대역). 합성 이름·이메일만.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Meeting } from "@/types";
import type { DbSalesRow } from "@/repo/db/client";

const fx = vi.hoisted(() => ({
  db: null as unknown as import("@electric-sql/pglite").PGlite,
  stats: new Map<string, { salesRows: unknown[]; meetings: unknown[] }>(),
}));
vi.mock("pg", () => {
  class Pool {
    query = query;
    async connect() { return { query, release() {} }; }
    on() { return this; }
    async end() {}
  }
  return { Pool, default: { Pool } };
});
vi.mock("next/cache", () => ({ unstable_cache: <T,>(fn: T) => fn, revalidateTag: () => {}, revalidatePath: () => {} }));
vi.mock("@/repo/db/trainer-recruitment", () => ({ listTrainerQualifications: async () => [] }));
vi.mock("@/repo/db/profile-stats", () => ({
  readProfileStatsRowsFromDbBatch: async (keys: string[]) =>
    new Map(keys.map((k) => [k, fx.stats.get(k) ?? { salesRows: [], meetings: [] }])),
}));
vi.mock("@/config", async (orig) => ({
  ...(await orig<object>()),
  registry: () => ({ spreadsheetId: "reg-sheet", tab: "users" }),
  adminEmails: () => [],
  adminNames: () => ({}),
  appBaseUrl: () => "https://app.example.test",
}));
vi.mock("@/repo/sheets-client", () => {
  const write = async () => ({ data: {} });
  return {
    readRange: async () => [],
    appendRows: write,
    ensureGridColumns: async () => {},
    sheetsClient: () => ({
      spreadsheets: { values: { update: write, batchUpdate: write, append: write, get: async () => ({ data: { values: [] } }) }, batchUpdate: write, get: async () => ({ data: { sheets: [] } }) },
    }),
  };
});
vi.mock("@/repo/drive-ops-folders", () => ({ findOpsRootFolder: async () => "root", findChildFolder: async () => null }));
vi.mock("@/repo/drive-client", () => ({
  createOpsRootFolder: async () => "root",
  createFolder: async (name: string, parent: string) => `${parent}>${name}`,
}));
vi.mock("@/repo/drive-ops-move", () => ({ parentFolderOf: async () => null, moveFolder: async () => {}, renameFolder: async () => {} }));
async function query(sql: string | { text: string; values?: unknown[] }, params: unknown[] = []) {
  if (typeof sql !== "string") { params = sql.values ?? []; sql = sql.text; }
  const r = params.length ? await fx.db.query(sql, params) : await fx.db.exec(sql).then((rs) => rs[rs.length - 1] ?? { rows: [], affectedRows: 0 });
  return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
}

import { ensureSchema } from "@/repo/db/client";
import { addDbSheetAbsence, importDbSheetLeads, saveDbSheetContact } from "@/repo/db/db-sheet";
import { createOrgMembers } from "@/service/org-create";
import { applyOrgAction, connectOrgInvite, OrgManageError } from "@/service/org-manage";
import { loadOrgDashboard, loadOrgViewPeople, orgDashNumbers } from "@/service/org-dashboard";
import { careList } from "@/util/org-dashboard";

const A = "한빛영업(조직)";
const B = "다른회사(조직)";
const C = "새봄영업(조직)";
const TODAY = "2026-12-21"; // 월요일 — 이번 주 = 12/18(금) ~ 12/24(목)
const MASTER = { email: "master@example.test", isAdmin: true };
const MGR = { email: "sky@example.test", isAdmin: false };
const SEO = { email: "seo@example.test", isAdmin: false };
const BOSS = { email: "boss@example.test", isAdmin: false };
const OTHER = { email: "nobody@example.test", isAdmin: false };

const keyOf = async (name: string, label = A) =>
  (await fx.db.query<{ spreadsheet_id: string }>("select spreadsheet_id from users where cohort = $1 and name = $2", [label, name])).rows[0]!.spreadsheet_id;
const act = (viewer: { email: string; isAdmin: boolean }, body: unknown, label?: string) => applyOrgAction(viewer, label, body, { quarter: 0 }, TODAY);
const tokenOf = (url: string | undefined) => (url ?? "").split("#")[1] ?? "";
async function connect(name: string, email: string, label = A) {
  const r = await act(MASTER, { action: "invite", key: await keyOf(name, label) }, label);
  expect(await connectOrgInvite(tokenOf(r.inviteUrl), email, false)).toBe("ok");
}
async function rejects(p: Promise<unknown>, code: string) {
  const e = await p.then(() => null, (err: unknown) => err);
  expect(e).toBeInstanceOf(OrgManageError);
  expect((e as OrgManageError).code).toBe(code);
}
const sales = (date: string, channel: string, inflow: number, contactProgress: number, meetingReservation: number): DbSalesRow =>
  ({ date, channel, production: 0, inflow, contactProgress, meetingReservation });
let mid = 0;
const meeting = (미팅날짜: string, 상태: Meeting["상태"], channel: Meeting["channel"] = "매입DB", 구분?: string) =>
  ({ id: `m${++mid}`, 예약일: 미팅날짜, 예약시각: "10:00", 미팅날짜, 미팅시간: "14:00", channel, 업체명: `업체${mid}`, 장소: "사무실", 예약비고: "", 상태, 계약여부: 상태 === "계약", 수임비: 0, 미팅사유: "", 계약조건: "", ...(구분 ? { 구분 } : {}) }) as unknown as Meeting;
async function putRow(key: string, tab: string, rowKey: string, payload: Record<string, unknown>, updatedAt: string) {
  await fx.db.query(
    "insert into sheet_rows (cohort, spreadsheet_id, tab, row_key, payload, updated_at) values ($1, $2, $3, $4, $5, $6)",
    [A, key, tab, rowKey, JSON.stringify(payload), updatedAt],
  );
}
const todo = (id: string, 예정일자: string, extra: Record<string, unknown> = {}) =>
  ({ id, contractRef: "", 제목: `할 일 ${id}`, 예정일자, type: "기타", 완료여부: false, 기록종류: "todo", ...extra });

beforeAll(async () => {
  process.env.REGISTRY_DB_READ = "1";
  process.env.DATABASE_URL = "postgres://synthetic.invalid/sandbox";
  fx.db = new PGlite();
  for (const f of ["0001_users_cohorts", "0002_users_natural_key", "0008_db_sheet", "0024_org_manage"]) {
    await fx.db.exec(readFileSync(`lib/repo/db/migrations/${f}.sql`, "utf8"));
  }
  await createOrgMembers({
    orgName: "한빛영업",
    members: [
      { name: "김하늘", department: "영업1부" },
      { name: "박서준", department: "영업1부" },
      { name: "최가온", department: "영업2부" },
      { name: "정대표", department: "" },
      { name: "윤보관", department: "영업2부" },
    ],
    todayISO: "2026-12-10", // 조직 시작 = 12/04(금) → 1분기 12/04 ~ 2027-02-25
  });
  await createOrgMembers({ orgName: "다른회사", members: [{ name: "이도윤", department: "" }], todayISO: TODAY });
  await act(MASTER, { action: "setManager", key: await keyOf("김하늘"), on: true }, A);
  await act(MASTER, { action: "setManager", key: await keyOf("정대표"), on: true, manageOnly: true }, A);
  await connect("김하늘", MGR.email);
  await connect("박서준", SEO.email);
  await connect("정대표", BOSS.email);
  await act(MASTER, { action: "assign", key: await keyOf("박서준"), managerKey: await keyOf("김하늘") }, A);
  await act(MASTER, { action: "archive", key: await keyOf("윤보관") }, A);

  await ensureSchema(); // sheet_rows 표
  const seo = await keyOf("박서준");
  fx.stats.set(seo, {
    salesRows: [
      sales("2026-12-05", "매입DB", 30, 12, 3),
      sales("2026-12-15", "현수막", 10, 4, 2),
      sales("2026-11-28", "매입DB", 99, 99, 99), // 기간 전 — 안 센다
    ],
    meetings: [
      meeting("2026-12-08", "완료"),
      meeting("2026-12-09", "계약", "현수막"),
      meeting("2026-12-16", "계약", "매입DB"),
      meeting("2026-12-17", "계약", "매입DB", "이월"), // 이월 — 숫자·추이에서 뺀다
      meeting("2026-12-14", "예약"), // 결과 안 적음(지난 30일·어제까지)
      meeting("2026-12-19", "예약", "직접생산"), // 이번 주 토 — 결과 안 적음 + 이번 주
      meeting("2026-12-22", "예약"), // 이번 주 화(앞으로) — 결과 안 적음 아님
      meeting("2026-12-23", "변경"), // 바꾼 미팅 — 이번 주에 안 센다
    ],
  });
  // 계약 = 수임비(계약일) + 수납(수납일) − 반환(해지일)
  await putRow(seo, "contracts", "r5", { 계약일: "2026-12-09", 업체명: "가나상사", 수임비: 3_000_000, 수납1: { 수납액: 1_000_000, 수납일: "2026-12-20" } }, "2026-12-20T09:00:00+09:00");
  await putRow(seo, "contracts", "r6", { 계약일: "2026-11-20", 업체명: "기간전", 수임비: 5_000_000, 수납1: { 수납액: 500_000, 수납일: "2026-12-10" } }, "2026-12-10T09:00:00+09:00");
  await putRow(seo, "contracts", "r7", { 계약일: "2026-12-16", 업체명: "지운계약", 수임비: 9_000_000, _cleared: true }, "2026-12-16T09:00:00+09:00");
  await putRow(seo, "todos", "t1", todo("t1", "2026-12-12"), "2026-12-12T09:00:00+09:00"); // 기한 지남
  await putRow(seo, "todos", "t2", todo("t2", "2026-12-13", { 완료여부: true }), "2026-12-13T09:00:00+09:00");
  await putRow(seo, "todos", "t3", todo("t3", "2026-12-14", { type: "일반" }), "2026-12-14T09:00:00+09:00"); // 일반 일정 — 뺀다
  await putRow(seo, "todos", "t4", todo("t4", "2026-11-01"), "2026-11-01T09:00:00+09:00"); // 30일보다 전 — 뺀다
  await putRow(seo, "todos", "t5", todo("t5", "2026-12-21"), "2026-12-21T00:30:00+09:00"); // 오늘 — 아직 기한 안 지남
  // 김하늘 마지막 기록 = 12/11 → 10일째 없음
  await putRow(await keyOf("김하늘"), "sales", "w1", { a: 1 }, "2026-12-11T20:00:00+09:00");
  // 관리만 하는 관리자의 기록은 숫자에 안 든다
  await putRow(await keyOf("정대표"), "contracts", "r5", { 계약일: "2026-12-09", 업체명: "대표계약", 수임비: 7_000_000 }, "2026-12-09T09:00:00+09:00");
}, 60000);
afterAll(async () => {
  delete process.env.REGISTRY_DB_READ;
  delete process.env.DATABASE_URL;
  await fx.db?.close();
});

describe("누가 어느 조직을 보나", () => {
  it("조직 관리자는 자기 조직만, 관리자가 아니면 못 본다, 마스터는 조직을 골라야 한다", async () => {
    const v = await loadOrgDashboard(MGR, undefined, { quarter: 0 }, TODAY);
    expect(v.label).toBe(A);
    expect(v.orgName).toBe("한빛영업");
    expect(v.meKey).toBe(await keyOf("김하늘"));
    await rejects(loadOrgDashboard(MGR, B, { quarter: 0 }, TODAY), "forbidden");
    await rejects(loadOrgDashboard(OTHER, undefined, { quarter: 0 }, TODAY), "forbidden");
    await rejects(loadOrgDashboard(SEO, undefined, { quarter: 0 }, TODAY), "forbidden");
    await rejects(loadOrgDashboard(MASTER, undefined, { quarter: 0 }, TODAY), "bad_request");
    const m = await loadOrgDashboard(MASTER, B, { quarter: 0 }, TODAY);
    expect(m.meKey).toBe("");
    expect(m.people.map((p) => p.name)).toEqual(["이도윤"]);
  });
  it("숫자에 드는 사람 — 관리만 하는 관리자·보관한 사람은 빠지고, 연결 전 사람은 0으로", async () => {
    const v = await loadOrgDashboard(MGR, undefined, { quarter: 0 }, TODAY);
    expect(v.people.map((p) => p.name)).toEqual(["김하늘", "박서준", "최가온"]);
    expect(v.counts).toEqual({ players: 3, connected: 2, manageOnly: 1, archived: 1 });
    const choi = v.people.find((p) => p.name === "최가온")!;
    expect(choi).toMatchObject({ connected: false, revenue: 0, lastISO: "", funnel: { db: 0, contact: 0, planned: 0, done: 0, contract: 0 } });
    expect(v.people.find((p) => p.name === "김하늘")).toMatchObject({ isManager: true, managerKey: "", lastISO: "2026-12-11" });
    expect(v.people.find((p) => p.name === "박서준")!.managerKey).toBe(v.meKey);
  });
});

describe("기간과 숫자", () => {
  it("이번 분기 — 기간·주차·이번 주", async () => {
    const v = await loadOrgDashboard(MGR, undefined, { quarter: 0 }, TODAY);
    expect(v).toMatchObject({
      orgStartISO: "2026-12-04", periodFrom: "2026-12-04", periodTo: "2027-02-25", quarterNo: 1, currentQuarterNo: 1,
      todayISO: TODAY, weekFrom: "2026-12-18", weekTo: "2026-12-24", currentWeekNo: 3,
    });
  });
  it("박서준 — 퍼널·채널·주별·이번 주·챙길 일·매출(지운 행·기간 밖 제외)", async () => {
    const v = await loadOrgDashboard(MGR, undefined, { quarter: 0 }, TODAY);
    const p = v.people.find((x) => x.name === "박서준")!;
    expect(p.funnel).toEqual({ db: 40, contact: 16, planned: 5, done: 3, contract: 2 });
    expect(p.channels.매입DB).toEqual({ db: 30, contract: 1 });
    expect(p.channels.현수막).toEqual({ db: 10, contract: 1 });
    expect(p.weeks).toHaveLength(12);
    expect(p.weeks.slice(0, 3)).toEqual([{ done: 2, contract: 1 }, { done: 1, contract: 1 }, { done: 0, contract: 0 }]);
    expect(p.thisWeek).toEqual([0, 1, 0, 0, 1, 0, 0]);
    expect(p.openMeetings).toEqual(["2026-12-14", "2026-12-19"]);
    expect(p.overdueTodos).toEqual(["2026-12-12"]);
    expect(p.revenue).toBe(3_000_000 + 1_000_000 + 500_000);
    expect(p.lastISO).toBe(TODAY);
  });
  it("지난 분기를 고르면 그 기간만, 오늘이 기간 밖이면 이번 주차는 0", async () => {
    const v = await loadOrgDashboard(MGR, undefined, { from: "2026-12-04", to: "2026-12-10" }, TODAY);
    const p = v.people.find((x) => x.name === "박서준")!;
    expect(v.currentWeekNo).toBe(0);
    expect(p.weeks).toHaveLength(1);
    expect(p.funnel).toEqual({ db: 30, contact: 12, planned: 3, done: 2, contract: 1 });
    expect(p.revenue).toBe(3_000_000 + 500_000);
    await rejects(loadOrgDashboard(MGR, undefined, { from: "2026-12-20", to: "2026-12-01" }, TODAY), "bad_request");
  });
});

describe("기록 보기 띠의 사람 목록", () => {
  it("연결한 조직원만(본인·관리만·보관 제외), 내 담당 먼저 — 지금 보는 사람 번호", async () => {
    const r = await loadOrgViewPeople(MGR, undefined, SEO.email);
    expect(r.people.map((p) => p.name)).toEqual(["박서준"]);
    expect(r.people[0]).toMatchObject({ mine: true, department: "영업1부", lastISO: TODAY });
    expect(r.currentKey).toBe(await keyOf("박서준"));
    expect((await loadOrgViewPeople(MGR, undefined, "")).currentKey).toBe("");
    await rejects(loadOrgViewPeople(OTHER, undefined, ""), "forbidden");
  });
});

describe("마지막 기록 — DB 목록에 통화만 적은 날", () => {
  type Ctx = Parameters<typeof importDbSheetLeads>[0];
  /** 저장 함수는 진짜 시계(now())를 쓴다 — 적은 때를 시험 날짜로 맞춘다. */
  const writtenAt = (ctx: Ctx, id: string, at: string) =>
    fx.db.query("update db_sheet_leads set updated_at = $3 where spreadsheet_id = $1 and id = $2", [ctx.spreadsheetId, id, at]);
  /** DB 한 건 — 구글시트 자동 연결이 넣는 모양(유입 숫자에 안 넣어 sheet_rows 는 그대로). */
  async function feedLead(ctx: Ctx, at: string) {
    const id = randomUUID();
    const [added] = await importDbSheetLeads(ctx, randomUUID(), [{ id, date: "2026-12-08", channel: "매입DB", company: `합성 ${id}`, recording: { inflow: false, activities: true } }]);
    await writtenAt(ctx, id, at);
    return added!.lead;
  }
  /** 화면이 부르는 저장 함수 그대로 통화 결과를 적는다. */
  async function call(ctx: Ctx, result: string, date: string, at: string) {
    const lead = await feedLead(ctx, at);
    const saved = await saveDbSheetContact(ctx, lead.id, { date, result, note: "" }, lead.revision);
    await writtenAt(ctx, lead.id, at);
    return saved.lead;
  }
  async function absence(ctx: Ctx, lead: { id: string; revision: number }, date: string, at: string) {
    await addDbSheetAbsence(ctx, lead.id, { date, hour: 14 }, lead.revision);
    await writtenAt(ctx, lead.id, at);
  }
  // 「처음부터」 말고는 모두 12/08 에 실적 한 줄을 남긴 뒤(13일 전) 아래 일만 했다.
  const did: Record<string, (ctx: Ctx) => Promise<unknown>> = {
    부재: (ctx) => call(ctx, "부재", TODAY, "2026-12-21T10:00:00+09:00"),
    재통화: (ctx) => call(ctx, "재통화", TODAY, "2026-12-21T00:10:00+09:00"), // 자정 직후
    단순거절: (ctx) => call(ctx, "단순거절", TODAY, "2026-12-21T23:50:00+09:00"),
    // 이미 「부재」인 업체에 오늘 또 걸었다 — 결과는 그대로라 「부재 기록 + 추가」만 남는다
    또부재: async (ctx) => absence(ctx, await call(ctx, "부재", "2026-12-08", "2026-12-08T10:00:00+09:00"), TODAY, "2026-12-21T14:00:00+09:00"),
    처음부터: (ctx) => call(ctx, "부재", TODAY, "2026-12-21T10:00:00+09:00"), // 실적 한 줄 없이 전화만 한 새 사람
    어제통화: (ctx) => call(ctx, "부재", "2026-12-20", "2026-12-21T10:00:00+09:00"), // 어제 건 전화를 오늘 적음 — 건 날로 센다
    자동유입: (ctx) => feedLead(ctx, "2026-12-21T09:00:00+09:00"),
    미래날짜: async (ctx) => absence(ctx, await call(ctx, "부재", "2027-01-10", "2026-12-09T10:00:00+09:00"), "2027-01-11", "2026-12-09T10:00:00+09:00"),
    옛통화: (ctx) => call(ctx, "부재", "2026-09-01", "2026-12-21T10:00:00+09:00"), // 오늘 한꺼번에 넣은 9월 통화
    // 앱은 받지만 DB 는 못 읽는 0000년 — 한 사람 때문에 조직 화면 전체가 멈추면 안 된다
    없는연도: async (ctx) => absence(ctx, await call(ctx, "부재", "2026-12-20", "2026-12-20T10:00:00+09:00"), "0000-01-01", "2026-12-21T10:00:00+09:00"),
  };
  beforeAll(async () => {
    await createOrgMembers({ orgName: "새봄영업", members: Object.keys(did).map((name) => ({ name, department: "" })), todayISO: "2026-12-10" });
    for (const [i, name] of Object.keys(did).entries()) {
      const ctx = { spreadsheetId: await keyOf(name, C), cohort: C, email: `spring${i}@example.test` };
      await connect(name, ctx.email, C);
      if (name !== "처음부터") await putRow(ctx.spreadsheetId, "sales", "w1", { a: 1 }, "2026-12-08T10:00:00+09:00");
      await did[name]!(ctx);
    }
  }, 60000);
  const load = async () => {
    const { people } = await loadOrgDashboard(MASTER, C, { quarter: 0 }, TODAY);
    return {
      last: Object.fromEntries(people.map((p) => [p.name, p.lastISO])),
      care: Object.fromEntries(careList(people, TODAY).map((c) => [c.person.name, c.reasons])),
    };
  };

  it.each(["부재", "재통화", "단순거절", "또부재", "처음부터"])("오늘 「%s」만 적은 사람 — 마지막 기록은 오늘, 챙길 사람에 안 뜬다", async (name) => {
    const { last, care } = await load();
    expect(last[name]).toBe(TODAY);
    expect(care).not.toHaveProperty(name);
  });
  it("저절로 들어온 DB·미래 날짜·늦게 적은 통화는 오늘 기록이 아니다", async () => {
    const { last, care } = await load();
    expect(last).toMatchObject({ 어제통화: "2026-12-20", 없는연도: "2026-12-20", 자동유입: "2026-12-08", 미래날짜: "2026-12-09", 옛통화: "2026-12-08" });
    expect(care).toEqual({
      자동유입: [{ kind: "noRecord", days: 13 }],
      미래날짜: [{ kind: "noRecord", days: 12 }],
      옛통화: [{ kind: "noRecord", days: 13 }],
    });
  });
  it("기록 보기 띠의 사람 목록도 현황과 같은 날", async () => {
    const { people } = await loadOrgViewPeople(MASTER, C, "");
    expect(Object.fromEntries(people.map((p) => [p.name, p.lastISO]))).toEqual((await load()).last);
  });
});

describe("orgDashNumbers — 날짜 경계", () => {
  it("이번 주는 금요일부터 7칸, 기간 끝날·첫날 포함", () => {
    const r = orgDashNumbers(
      {
        salesRows: [sales("2026-12-04", "직접생산", 1, 1, 1), sales("2026-12-10", "콜·지·기·소", 2, 0, 0), sales("2026-12-11", "직접생산", 50, 0, 0)],
        meetings: [meeting("2026-12-04", "완료"), meeting("2026-12-10", "계약", "콜·지·기·소"), meeting("2026-12-11", "계약")],
        contracts: [],
        todos: [],
        lastAt: undefined,
      },
      { from: "2026-12-04", to: "2026-12-10", weeks: 1, today: "2026-12-07", weekFrom: "2026-12-04" },
    );
    expect(r.funnel).toEqual({ db: 3, contact: 1, planned: 1, done: 2, contract: 1 });
    expect(r.channels["콜·지·기·소"]).toEqual({ db: 2, contract: 1 });
    expect(r.weeks).toEqual([{ done: 2, contract: 1 }]);
    expect(r.thisWeek).toEqual([1, 0, 0, 0, 0, 0, 1]);
    expect(r.lastISO).toBe("");
  });
});
