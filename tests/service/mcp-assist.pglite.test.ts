/**
 * MCP 비서 1차(2026-12-15) — 조회 4종 · 고치기·지우기·일정 변경 · 바로가기 메뉴(prompts).
 * 토큰·기록 수는 일회성 PGlite 위 실제 SQL(0023), 저장·조회 service 는 가짜. 가상 값만 쓴다.
 * 본인 기록만 보이는지, 민감 칸이 안 나가는지, 화면과 같은 명령을 부르는지, 지우기는 두 번째에만 지우는지 본다.
 */
import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DbSheetLeadInput, type DbSheetLead } from "@/types/db-sheet";
import { ContractPayment, Meeting, Todo } from "@/types";

const h = vi.hoisted(() => ({
  db: null as PGlite | null,
  leads: [] as DbSheetLead[],
  meetings: [] as Meeting[],
  contracts: [] as ContractPayment[],
  todos: [] as Todo[],
  sales: [] as { date: string; channel: string; production: number; inflow: number; contactProgress: number; meetingReservation: number }[],
}));
vi.mock("pg", () => ({
  Pool: class {
    async query(text: string, params?: unknown[]) {
      const r = await h.db!.query(text, (params ?? []) as never[]);
      return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
    }
    async connect() { return { query: this.query.bind(this), release() {} }; }
    on() { return this; }
  },
}));
vi.mock("@/repo/users", async (orig) => ({
  ...(await orig<typeof import("@/repo/users")>()),
  findUserByEmail: vi.fn(async (email: string) => ({ email, spreadsheetId: `sheet-${email}`, cohort: "15", cohortLabel: "" })),
}));
vi.mock("@/repo/db/client", async (orig) => ({
  ...(await orig<typeof import("@/repo/db/client")>()),
  readSalesRowsFromDb: async (sheet: string) => (sheet === `sheet-${"student@example.test"}` ? h.sales : []),
}));
const svc = vi.hoisted(() => ({ executeDbSheet: vi.fn(), patchMeeting: vi.fn(), appendNewMeeting: vi.fn(), removeTodo: vi.fn() }));
// 가짜들은 주인 이메일을 memo(리드)·예약비고(미팅)·업체명 꼬리표 없이 email 인자로 가른다 — 남의 기록이 안 보이는지 보려고.
vi.mock("@/service/db-sheet", async (orig) => ({
  ...(await orig<typeof import("@/service/db-sheet")>()),
  resolveDbSheetContext: async (email: string) => ({ spreadsheetId: `sheet-${email}`, cohort: "15", email }),
  loadDbSheet: async (ctx: { email: string }) => h.leads.filter((l) => l.supplier === ctx.email),
  executeDbSheet: svc.executeDbSheet,
}));
vi.mock("@/service/contact", async (orig) => ({
  ...(await orig<typeof import("@/service/contact")>()),
  resolveCtx: async (email: string) => ({ spreadsheetId: `sheet-${email}`, cohort: "15", email }),
  patchMeeting: svc.patchMeeting,
  appendNewMeeting: svc.appendNewMeeting,
}));
vi.mock("@/service/meetings-write", async (orig) => ({
  ...(await orig<typeof import("@/service/meetings-write")>()),
  getMeetingRecord: async (ctx: { email: string }, id: string) => h.meetings.find((m) => m.id === id && m.예약비고 === ctx.email) ?? null,
  listAllMeetingsRecord: async (ctx: { email: string }) => h.meetings.filter((m) => m.예약비고 === ctx.email),
}));
vi.mock("@/service/contract-payment", async (orig) => ({
  ...(await orig<typeof import("@/service/contract-payment")>()),
  loadContractPayments: async (email: string) => (email === "student@example.test" ? structuredClone(h.contracts) : []),
}));
vi.mock("@/service/todos", async (orig) => ({
  ...(await orig<typeof import("@/service/todos")>()),
  listAllTodos: async (email: string) => (email === "student@example.test" ? h.todos : []),
  removeTodo: svc.removeTodo,
}));

const ENV = { ...process.env };
const BASE = "https://log.example.test";
const CB = "https://claude.ai/api/mcp/auth_callback";
const me = "student@example.test";
const other = "other@example.test";
let route: typeof import("@/app/api/mcp/route");
let oauth: typeof import("@/service/mcp-oauth");
let assist: typeof import("@/service/mcp-assist");
let myToken = "";
let otherToken = "";

async function tokenFor(email: string, scope = "records:read records:write offline_access"): Promise<string> {
  const reg = await oauth.registerClient({ client_name: "Claude", redirect_uris: [CB] });
  const clientId = (reg.body as { client_id: string }).client_id;
  const verifier = randomBytes(32).toString("base64url");
  const check = await oauth.checkAuthorizeRequest({
    client_id: clientId, redirect_uri: CB, response_type: "code", state: "s",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", scope, resource: `${BASE}/api/mcp`,
  });
  if (check.kind !== "ok") throw new Error(check.kind);
  const code = new URL(await oauth.approveAuthorization(email, check.req)).searchParams.get("code")!;
  const t = await oauth.exchangeToken({ grant_type: "authorization_code", code, code_verifier: verifier, client_id: clientId, redirect_uri: CB, resource: `${BASE}/api/mcp` });
  return (t.body as { access_token: string }).access_token;
}

beforeAll(async () => {
  h.db = new PGlite();
  await h.db.exec(readFileSync("lib/repo/db/migrations/0023_mcp_oauth.sql", "utf8"));
  process.env.DATABASE_URL = "postgres://isolated.invalid/unused";
  process.env.AUTH_URL = BASE;
  process.env.MCP_CONNECTOR_EMAILS = [me, other].join(",");
  vi.resetModules();
  oauth = await import("@/service/mcp-oauth");
  assist = await import("@/service/mcp-assist");
  route = await import("@/app/api/mcp/route");
  myToken = await tokenFor(me);
  otherToken = await tokenFor(other);
}, 60_000);
afterAll(async () => {
  await h.db?.close();
  for (const k of ["DATABASE_URL", "AUTH_URL", "MCP_CONNECTOR_EMAILS"]) {
    if (ENV[k] === undefined) delete process.env[k]; else process.env[k] = ENV[k];
  }
});

const LEAD = "00000000-0000-4000-8000-0000000000b1";
const LATER = "00000000-0000-4000-8000-0000000000b2";
const MEET = "meeting-synthetic-b";
const lead = (id: string, extra: Partial<DbSheetLead>, input: Record<string, unknown>): DbSheetLead =>
  ({ ...DbSheetLeadInput.parse({ id, channel: "매입DB", supplier: me, ...input }), revision: 3, result: "재통화", first: "", stage: "DB컨택중", meetingId: null, ...extra }) as DbSheetLead;

beforeEach(async () => {
  vi.clearAllMocks();
  await h.db!.exec("delete from public.mcp_writes;");
  h.leads = [
    lead(LEAD, { next: "2026-12-14", meetingId: MEET, contractRow: 7, absences: [{ date: "2026-12-10", hour: 10 }] },
      { date: "2026-12-08", company: "합성 한빛식당", owner: "합성대표", phone: "010-1111-2222", biz: "1234567890", credit: "900", sales: "5억", arrears: "있음", funds: "1억", memo: "받은 원본 메모", contact: { note: "점심 뒤 통화 선호", date: "2026-12-10" } }),
    lead(LATER, { next: "2026-12-30" }, { date: "2026-12-15", company: "합성 나중상회" }),
    lead("00000000-0000-4000-8000-0000000000b3", { next: "2026-12-01" }, { date: "2026-12-01", company: "합성 남의업체", supplier: other }),
  ];
  h.meetings = [
    Meeting.parse({ id: MEET, 예약일: "2026-12-10", 예약시각: "10:00", 미팅날짜: "2026-12-15", 미팅시간: "14:00", channel: "매입DB", 업체명: "합성 한빛식당", 장소: "합성 장소", 예약비고: me, 미팅사유: "1차 상담" }),
    Meeting.parse({ id: "meeting-other", 예약일: "2026-12-10", 예약시각: "10:00", 미팅날짜: "2026-12-15", 미팅시간: "09:00", channel: "매입DB", 업체명: "합성 남의미팅", 장소: "x", 예약비고: other }),
  ];
  h.contracts = [
    ContractPayment.parse({ row: 7, 계약일: "2026-12-15", 업체명: "합성 한빛식당", 수임비: 3_000_000, 수납1: { 진행기관: "합성보증", 승인금액: 50_000_000 } }),
    ContractPayment.parse({ row: 8, 계약일: "2026-12-02", 업체명: "합성 다받은곳", 수임비: 1_000_000, 수납1: { 진행기관: "합성재단", 수납액: 2_000_000, 수납일: "2026-12-16" } }),
  ];
  h.todos = [
    Todo.parse({ id: "no-date", contractRef: "2026-10-01|합성", slot: 1, 제목: "기한 미정", 예정일자: "", showOnCalendar: false }),
    Todo.parse({ id: "todo-1", contractRef: "", 제목: "서류 받기", 예정일자: "2026-12-15", 예정시각: "11:00" }),
    Todo.parse({ id: "todo-2", contractRef: "", 제목: "밀린 일", 예정일자: "2026-12-12" }),
    Todo.parse({ id: "todo-3", contractRef: "", 제목: "끝난 일", 예정일자: "2026-12-15", 완료여부: true }),
    Todo.parse({ id: "todo-4", contractRef: "", 제목: "다음 주 일", 예정일자: "2026-12-22" }),
  ];
  h.sales = [
    { date: "2026-12-14", channel: "매입DB", production: 0, inflow: 5, contactProgress: 12, meetingReservation: 2 },
    { date: "2026-12-16", channel: "현수막", production: 0, inflow: 1, contactProgress: 3, meetingReservation: 1 },
    { date: "2026-12-21", channel: "매입DB", production: 0, inflow: 9, contactProgress: 9, meetingReservation: 9 },
  ];
  svc.executeDbSheet.mockImplementation(async (_ctx: unknown, cmd: { action: string; id?: string; lead?: DbSheetLead }) => {
    if (cmd.action === "delete-preview") return { leads: [], impact: { inflow: 1, contacts: 2, meetings: 0, rows: [] } };
    if (cmd.action === "delete") return { leads: [], impact: { inflow: 0, contacts: 0, meetings: 0, rows: [] } };
    const cur = h.leads.find((l) => l.id === (cmd.id ?? cmd.lead!.id))!;
    return { leads: [{ ...cur, ...(cmd.lead ?? {}), revision: cur.revision + 1 }] };
  });
});

let seq = 0;
async function rpc(token: string, method: string, params: unknown = {}) {
  const res = await route.POST(new Request(`${BASE}/api/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++seq, method, params }),
  }));
  return (await res.json()) as { result?: Record<string, unknown> & { isError?: boolean; structuredContent?: Record<string, unknown>; content?: { text: string }[] }; error?: { code: number } };
}
const callTool = async (name: string, args: unknown, token = myToken) => (await rpc(token, "tools/call", { name, arguments: args })).result!;
const text = (r: { content?: { text: string }[] }) => r.content![0]!.text;
const writes = async () => (await h.db!.query<{ tool: string; step: number }>("select tool, step from public.mcp_writes order by id")).rows;

describe("조회", () => {
  it("today_brief: 그날 미팅 · 그날까지 다시 연락할 곳(밀린 것 먼저) · 안 끝낸 할 일 — 남의 것·나중 것·끝낸 것은 빠진다", async () => {
    const r = (await callTool("today_brief", { date: "2026-12-15" })).structuredContent!;
    expect(r.meetings).toEqual([expect.objectContaining({ meetingId: MEET, time: "14:00", status: "예약" })]);
    expect(r.callBack).toEqual([expect.objectContaining({ leadId: LEAD, nextContact: "2026-12-14", overdue: true })]);
    expect((r.todos as { todoId: string }[]).map((t) => t.todoId)).toEqual(["todo-2", "todo-1"]);
    expect(r).toMatchObject({ callBackTotal: 1, todosTotal: 2 });
  });

  it("company_detail: 상담 메모·부재·미팅·계약은 주고 사업자번호·신용·매출·연체·자금·DB 메모는 안 준다 · 남의 업체는 not_found", async () => {
    const r = await callTool("company_detail", { leadId: LEAD });
    const d = r.structuredContent!;
    expect(d).toMatchObject({ company: "합성 한빛식당", consultNote: "점심 뒤 통화 선호", meeting: { meetingId: MEET }, contract: { contractRow: 7, fee: 3_000_000 } });
    for (const secret of ["1234567890", "900", "5억", "있음", "1억", "받은 원본 메모"]) expect(text(r)).not.toContain(secret);
    expect(text(await callTool("company_detail", { leadId: LEAD }, otherToken))).toMatch(/^not_found/);
  });

  it("my_stats custom: 일별 기록·미팅 상태·매출(수임비 + 기간 안 수납)을 기간으로 자른다 · 기간이 틀리면 invalid_input", async () => {
    const d = (await callTool("my_stats", { period: "custom", from: "2026-12-14", to: "2026-12-20" })).structuredContent!;
    expect(d).toMatchObject({ from: "2026-12-14", to: "2026-12-20", newDb: 1, inflow: 6, contacts: 15, meetingsBooked: 3, meetingsHeld: { 예약: 1 }, contracts: 1, fee: 3_000_000, received: 2_000_000, revenue: 5_000_000 });
    expect(text(await callTool("my_stats", { period: "custom", from: "2026-12-20", to: "2026-12-14" }))).toMatch(/^invalid_input/);
    const theirs = (await callTool("my_stats", { period: "custom", from: "2026-12-14", to: "2026-12-20" }, otherToken)).structuredContent!;
    expect(theirs).toMatchObject({ contacts: 0, fee: 0, meetingsHeld: { 예약: 1 } });
  });

  it("list_contracts: 최근 계약 순 · unpaidOnly 면 승인됐는데 수납 안 된 계약만", async () => {
    const all = (await callTool("list_contracts", {})).structuredContent!;
    expect((all.contracts as { contractRow: number }[]).map((c) => c.contractRow)).toEqual([7, 8]);
    const unpaid = (await callTool("list_contracts", { unpaidOnly: true })).structuredContent!;
    expect(unpaid).toMatchObject({ count: 1, contracts: [{ contractRow: 7, received: 0, slots: [{ institution: "합성보증", approved: 50_000_000 }] }] });
    expect(assist.isUnpaid(h.contracts[1]!)).toBe(false);
  });
});

describe("고치기·지우기·일정 변경", () => {
  it("update_company: 준 칸만 save, 유형은 channel 명령으로 따로 · 바꿀 칸 없으면 거절", async () => {
    const r = await callTool("update_company", { leadId: LEAD, phone: "010-3333-4444", channel: "현수막" });
    expect(r.isError).toBe(false);
    const [save, channel] = svc.executeDbSheet.mock.calls.map((c) => c[1]);
    expect(save).toMatchObject({ action: "save", revision: 3, lead: { id: LEAD, phone: "010-3333-4444", company: "합성 한빛식당", channel: "매입DB" } });
    expect(channel).toEqual({ action: "channel", id: LEAD, revision: 4, channel: "현수막" });
    expect(await writes()).toEqual([{ tool: "update_company", step: 1 }]);
    expect(text(await callTool("update_company", { leadId: LEAD }))).toMatch(/^invalid_input/);
    expect(text(await callTool("update_company", { leadId: LEAD, phone: "1" }, otherToken))).toMatch(/^not_found/);
  });

  it("delete_company: 첫 호출은 지울 내용만(안 지움·기록 수 없음), confirmRevision 으로 다시 부르면 지운다 · 그사이 바뀌면 conflict", async () => {
    const first = (await callTool("delete_company", { leadId: LEAD })).structuredContent!;
    expect(first).toMatchObject({ deleted: false, confirmRevision: 3, summary: expect.stringContaining("유입 1 · 컨택 2") });
    expect(svc.executeDbSheet.mock.calls.map((c) => c[1].action)).toEqual(["delete-preview"]);
    expect(await writes()).toEqual([]);

    expect(text(await callTool("delete_company", { leadId: LEAD, confirmRevision: 2 }))).toMatch(/^conflict/);
    const done = await callTool("delete_company", { leadId: LEAD, confirmRevision: 3 });
    expect(done.structuredContent).toMatchObject({ deleted: true });
    expect(svc.executeDbSheet.mock.calls.at(-1)![1]).toEqual({ action: "delete", id: LEAD, revision: 3, confirmed: true });
    expect(await writes()).toEqual([{ tool: "delete_company", step: 1 }]);
  });

  it("delete_company: 지울 수 없는 업체(blockedReason)는 conflict", async () => {
    svc.executeDbSheet.mockResolvedValueOnce({ leads: [], impact: { inflow: 0, contacts: 0, meetings: 0, rows: [], blockedReason: "계약이 걸린 업체예요." } });
    expect(text(await callTool("delete_company", { leadId: LEAD }))).toMatch(/^conflict: 계약이 걸린/);
  });

  it("reschedule_meeting: 화면 일정 변경과 같다 — 새 미팅(「(변경)」·예약·previousMeetingId) 추가 뒤 원래 미팅을 「변경」+사유 회차", async () => {
    const r = await callTool("reschedule_meeting", { meetingId: MEET, meetingDate: "2026-12-19", time: "15:30", reason: "대표 출장" });
    expect(r.isError).toBe(false);
    const [, moved] = svc.appendNewMeeting.mock.calls[0]!;
    expect(moved).toMatchObject({ 업체명: "(변경) 합성 한빛식당", 미팅날짜: "2026-12-19", 미팅시간: "15:30", 장소: "합성 장소", 상태: "예약", previousMeetingId: MEET, 수임비: 0 });
    expect(moved.id).not.toBe(MEET);
    expect(svc.patchMeeting).toHaveBeenCalledWith(me, MEET, { 상태: "변경", 미팅사유: "1차 상담\n2회차: 대표 출장" });
    expect(svc.appendNewMeeting.mock.invocationCallOrder[0]!).toBeLessThan(svc.patchMeeting.mock.invocationCallOrder[0]!);
    expect(await writes()).toEqual([{ tool: "reschedule_meeting", step: 2 }]);

    h.meetings[0]!.상태 = "완료";
    expect(text(await callTool("reschedule_meeting", { meetingId: MEET, meetingDate: "2026-12-19", time: "15:30" }))).toMatch(/^conflict/);
    expect(text(await callTool("reschedule_meeting", { meetingId: MEET, meetingDate: "2026-12-19", time: "15:30" }, otherToken))).toMatch(/^not_found/);
    expect(svc.appendNewMeeting).toHaveBeenCalledTimes(1);
  });

  it("remove_todo: 내 할 일만 지운다", async () => {
    expect((await callTool("remove_todo", { todoId: "todo-1" })).isError).toBe(false);
    expect(svc.removeTodo).toHaveBeenCalledWith(me, "todo-1");
    expect(text(await callTool("remove_todo", { todoId: "todo-1" }, otherToken))).toMatch(/^not_found/);
    expect(svc.removeTodo).toHaveBeenCalledTimes(1);
    expect(await writes()).toEqual([{ tool: "remove_todo", step: 3 }]);
  });
});

describe("바로가기 메뉴(prompts)", () => {
  it("initialize 가 prompts 를 알리고, 목록 3개 · 업체 인자는 문장에 들어간다 · 없는 이름은 -32602", async () => {
    const init = await rpc(myToken, "initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "t", version: "1" } });
    expect(init.result!.capabilities).toMatchObject({ prompts: { listChanged: false } });
    const list = (await rpc(myToken, "prompts/list")).result!.prompts as { name: string }[];
    expect(list.map((p) => p.name)).toEqual(["morning_brief", "weekly_review", "call_prep"]);
    const got = (await rpc(myToken, "prompts/get", { name: "call_prep", arguments: { company: "합성 한빛식당" } })).result!;
    expect((got.messages as { content: { text: string } }[])[0]!.content.text).toContain("「합성 한빛식당」");
    expect((await rpc(myToken, "prompts/get", { name: "nope" })).error!.code).toBe(-32602);
  });
});
