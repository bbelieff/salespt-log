/**
 * MCP 쓰기 도구(mcp-connector PR-4) — 토큰·미리보기·기록 수는 일회성 PGlite 위 실제 SQL(0023), 저장 service 는 가짜.
 * 「화면 경로와 같은 결과」 = 화면이 부르는 것과 같은 service 명령·인자로 부르는지 본다(그 뒤 DB 행·미러 큐는 service 가 같게 만든다).
 * 바로 저장 3종 · 미리보기 → confirm 1회 저장(두 번 = 한 번) · 그사이 바뀌면 저장 안 함 · 남의 미리보기 못 씀. 가상 값만 쓴다.
 */
import { readFileSync } from "node:fs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DbSheetLeadInput, type DbSheetLead } from "@/types/db-sheet";
import { ContractPayment, Meeting } from "@/types";
import { decideContractFanout } from "@/app/(app)/schedule/_lib/contract-fanout";
import { todayKST } from "@/util/week";

const h = vi.hoisted(() => ({
  db: null as PGlite | null,
  unsupported: new Set<string>(),
  leads: [] as DbSheetLead[],
  meetings: [] as Meeting[],
  contracts: [] as ContractPayment[],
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
  findUserByEmail: vi.fn(async (email: string) => ({ email, spreadsheetId: `sheet-${email}`, cohort: h.unsupported.has(email) ? "9" : "15", cohortLabel: "" })),
}));
const svc = vi.hoisted(() => ({
  executeDbSheet: vi.fn(), patchMeeting: vi.fn(), addFromContract: vi.fn(), addStandaloneContract: vi.fn(),
  patchContractPayment: vi.fn(), createTodo: vi.fn(),
}));
vi.mock("@/service/db-sheet", async (orig) => {
  const real = await orig<typeof import("@/service/db-sheet")>();
  return {
    ...real,
    resolveDbSheetContext: async (email: string) => {
      if (h.unsupported.has(email)) throw new real.DbSheetUnavailable("이 계정은 DB 목록을 쓰지 않아요.", "unsupported");
      return { spreadsheetId: `sheet-${email}`, cohort: "15", email };
    },
    loadDbSheet: async (ctx: { email: string }) => h.leads.filter((l) => l.memo === ctx.email),
    executeDbSheet: svc.executeDbSheet,
  };
});
vi.mock("@/service/contact", async (orig) => ({
  ...(await orig<typeof import("@/service/contact")>()),
  resolveCtx: async (email: string) => ({ spreadsheetId: `sheet-${email}`, cohort: "15", email }),
  patchMeeting: svc.patchMeeting,
}));
vi.mock("@/service/meetings-write", async (orig) => ({
  ...(await orig<typeof import("@/service/meetings-write")>()),
  getMeetingRecord: async (ctx: { email: string }, id: string) => h.meetings.find((m) => m.id === id && m.예약비고 === ctx.email) ?? null,
  findMeetingsByDateRecord: async (ctx: { email: string }, date: string) => h.meetings.filter((m) => m.미팅날짜 === date && m.예약비고 === ctx.email),
}));
vi.mock("@/service/contract-payment", async (orig) => ({
  ...(await orig<typeof import("@/service/contract-payment")>()),
  loadContractPayments: async () => structuredClone(h.contracts),
  addFromContract: svc.addFromContract,
  addStandaloneContract: svc.addStandaloneContract,
  patchContractPayment: svc.patchContractPayment,
}));
vi.mock("@/service/todos", async (orig) => ({ ...(await orig<typeof import("@/service/todos")>()), createTodo: svc.createTodo }));

const ENV = { ...process.env };
const BASE = "https://log.example.test";
const CB = "https://claude.ai/api/mcp/auth_callback";
const me = "student@example.test";
const other = "other@example.test";
const legacy = "legacy@example.test";
let route: typeof import("@/app/api/mcp/route");
let oauth: typeof import("@/service/mcp-oauth");
let confirmMod: typeof import("@/service/mcp-confirm");
let myToken = "";
let otherToken = "";

beforeAll(async () => {
  h.db = new PGlite();
  await h.db.exec(readFileSync("lib/repo/db/migrations/0023_mcp_oauth.sql", "utf8"));
  process.env.DATABASE_URL = "postgres://isolated.invalid/unused";
  process.env.AUTH_URL = BASE;
  process.env.MCP_CONNECTOR_EMAILS = [me, other, legacy].join(",");
  h.unsupported.add(legacy);
  vi.resetModules();
  oauth = await import("@/service/mcp-oauth");
  confirmMod = await import("@/service/mcp-confirm");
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

const LEAD = "00000000-0000-4000-8000-0000000000a1";
const BOOKED = "00000000-0000-4000-8000-0000000000a2";
const MEET = "meeting-synthetic-1";
beforeEach(async () => {
  vi.clearAllMocks();
  await h.db!.exec("delete from public.mcp_previews; delete from public.mcp_writes;");
  // loadDbSheet 가짜는 memo 칸을 「주인 이메일」로 쓴다 — 남의 DB 가 안 보이는지 보려고.
  h.leads = [
    { ...DbSheetLeadInput.parse({ id: LEAD, date: "2026-12-01", channel: "매입DB", company: "합성 한빛식당", owner: "합성대표", phone: "010-1111-2222", memo: me, contact: { note: "옛 메모" } }), revision: 4, result: "재통화", first: "", stage: "DB컨택중", meetingId: null, next: "" },
    { ...DbSheetLeadInput.parse({ id: BOOKED, date: "2026-12-02", channel: "매입DB", company: "합성 미팅있음", memo: me }), revision: 2, result: "컨택진행", first: "", stage: "미팅예약", meetingId: "m-x", next: "" },
  ];
  h.meetings = [Meeting.parse({ id: MEET, 예약일: "2026-12-01", 예약시각: "10:00", 미팅날짜: "2026-12-20", 미팅시간: "14:00", channel: "매입DB", 업체명: "(변경) 합성 한빛식당", 장소: "합성 장소", 예약비고: me, 미팅사유: "1차 상담" })];
  h.contracts = [ContractPayment.parse({
    row: 7, 계약일: "2026-12-05", 업체명: "합성 계약상사", 수임비: 3_000_000,
    수납1: { 진행기관: "합성보증", 수납액: 1_000_000, 수납일: "2026-12-06" },
    수납2: { 진행기관: "합성재단" },
  })];
  svc.executeDbSheet.mockImplementation(async (_ctx: unknown, cmd: { action: string; id?: string; lead?: { id: string } }) => {
    const id = cmd.id ?? cmd.lead!.id;
    const cur = h.leads.find((l) => l.id === id);
    const next = cur ? { ...cur, revision: cur.revision + 1, ...(cmd.action === "meeting" ? { meetingId: "m-new" } : {}) } : { ...(cmd.lead as DbSheetLead), revision: 1, stage: "", result: "미컨택", next: "" };
    if (cur) Object.assign(cur, next);
    return { leads: [next] };
  });
  svc.addFromContract.mockResolvedValue({ row: 9 });
  svc.addStandaloneContract.mockResolvedValue({ row: 10 });
  svc.createTodo.mockImplementation(async (_e: string, input: Record<string, unknown>, opts: { operationId: string }) => ({ ...input, id: opts.operationId }));
});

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

let seq = 0;
async function rpc(token: string, method: string, params: unknown = {}) {
  const res = await route.POST(new Request(`${BASE}/api/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++seq, method, params }),
  }));
  return (await res.json()) as { result: { isError: boolean; structuredContent?: Record<string, unknown>; content: { text: string }[]; tools?: { name: string }[] } };
}
const callTool = async (name: string, args: unknown, token = myToken) => (await rpc(token, "tools/call", { name, arguments: args })).result;
const commands = () => svc.executeDbSheet.mock.calls.map((c) => c[1] as Record<string, unknown>);
async function writes(): Promise<{ tool: string; step: number }[]> {
  return (await h.db!.query<{ tool: string; step: number }>("select tool, step from public.mcp_writes order by id")).rows;
}

describe("도구 목록", () => {
  it("쓰기 권한이 있으면 9개, 읽기만 있으면 find_company 하나", async () => {
    const names = (await rpc(myToken, "tools/list")).result.tools!.map((t) => t.name);
    expect(names).toEqual(["find_company", "add_db", "log_contact", "book_meeting", "meeting_result", "add_contract", "add_payment", "add_todo", "confirm"]);
    const readOnly = await tokenFor(me, "records:read");
    expect((await rpc(readOnly, "tools/list")).result.tools!.map((t) => t.name)).toEqual(["find_company"]);
    expect((await callTool("add_db", { date: "2026-12-14", channel: "매입DB", company: "x" }, readOnly)).isError).toBe(true);
    expect(svc.executeDbSheet).not.toHaveBeenCalled();
  });
});

describe("바로 저장 — add_db · log_contact · add_todo", () => {
  it("add_db 는 화면 DB 추가와 같은 save 명령(revision null), 기록 수 STEP 1 하나", async () => {
    const r = await callTool("add_db", { date: "2026-12-14", channel: "현수막", company: "합성 새가게", owner: "합성", phone: "010-9999-0000" });
    expect(r.isError).toBe(false);
    const [cmd] = commands();
    expect(cmd).toMatchObject({ action: "save", revision: null });
    expect(cmd).not.toHaveProperty("allowDuplicate");
    expect(cmd!.lead).toEqual(DbSheetLeadInput.parse({ id: (cmd!.lead as { id: string }).id, date: "2026-12-14", channel: "현수막", company: "합성 새가게", owner: "합성", phone: "010-9999-0000" }));
    expect(r.structuredContent).toMatchObject({ saved: { company: "합성 새가게" }, openUrl: `${BASE}/db-sheet` });
    expect(await writes()).toEqual([{ tool: "add_db", step: 1 }]);
  });

  it("중복이면 저장 없이 duplicate(전화번호 없이 leadId·업체명만), 「그래도 추가」면 allowDuplicate", async () => {
    const { DbSheetDuplicate } = await import("@/repo/db/db-sheet");
    svc.executeDbSheet.mockRejectedValueOnce(new DbSheetDuplicate([{ id: LEAD, company: "합성 한빛식당", phone: "010-1111-2222" }]));
    const r = await callTool("add_db", { date: "2026-12-14", channel: "매입DB", company: "합성 한빛식당" });
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text).toContain("duplicate");
    expect(r.content[0]!.text).toContain(LEAD);
    expect(r.content[0]!.text).not.toContain("010-1111-2222");
    expect(await writes()).toEqual([]);
    await callTool("add_db", { date: "2026-12-14", channel: "매입DB", company: "합성 한빛식당", allowDuplicate: true });
    expect(commands().at(-1)).toMatchObject({ action: "save", allowDuplicate: true });
  });

  it("log_contact 부재: contact(메모 이어 쓰기) → absence(시각 순·중복 제거) → schedule, revision 을 이어서", async () => {
    const r = await callTool("log_contact", { leadId: LEAD, date: "2026-12-14", result: "부재", note: "점심 뒤 다시", absenceHours: [15, 10, 15], next: "2026-12-16" });
    expect(r.isError).toBe(false);
    expect(commands()).toEqual([
      { action: "contact", id: LEAD, revision: 4, date: "2026-12-14", result: "부재", note: "옛 메모\n2026-12-14 점심 뒤 다시" },
      { action: "absence", id: LEAD, revision: 5, entry: { date: "2026-12-14", hour: 10 } },
      { action: "absence", id: LEAD, revision: 6, entry: { date: "2026-12-14", hour: 15 } },
      { action: "schedule", id: LEAD, revision: 7, next: "2026-12-16" },
    ]);
    expect(await writes()).toEqual([{ tool: "log_contact", step: 1 }]);
  });

  it("log_contact: 메모가 없으면 기존 메모 그대로 · 미팅예약은 거절 · 남의/없는 업체는 not_found", async () => {
    await callTool("log_contact", { leadId: LEAD, date: "2026-12-14", result: "재통화" });
    expect(commands()[0]).toMatchObject({ action: "contact", note: "옛 메모" });
    expect((await callTool("log_contact", { leadId: LEAD, date: "2026-12-14", result: "컨택진행" })).content[0]!.text).toContain("book_meeting");
    const notMine = await callTool("log_contact", { leadId: LEAD, date: "2026-12-14", result: "재통화" }, otherToken);
    expect(notMine.content[0]!.text).toMatch(/^not_found/);
    expect(commands()).toHaveLength(1);
  });

  it("add_todo: 계약 업체 하나와 맞으면 그 계약 할 일, 아니면 일반 일정 · operationId 로 멱등 키", async () => {
    await callTool("add_todo", { title: "서류 받기", dueDate: "2026-12-15", time: "10:00", company: "합성계약상사" });
    const [, input, opts] = svc.createTodo.mock.calls[0]!;
    expect(input).toMatchObject({ contractRef: "2026-12-05|합성 계약상사", 업체명: "합성 계약상사", type: "기타", 제목: "서류 받기", 예정일자: "2026-12-15", 예정시각: "10:00" });
    expect(opts.operationId).toMatch(/^[0-9a-f-]{36}$/);
    await callTool("add_todo", { title: "개인 일정", dueDate: "2026-12-15" });
    expect(svc.createTodo.mock.calls[1]![1]).toMatchObject({ contractRef: "", type: "일반", 분류: "기타", 업체명: "" });
    expect((await writes()).map((w) => w.step)).toEqual([3, 3]);
  });

  it("DB 전환 전 기수는 쓰기도 not_supported", async () => {
    const legacyToken = await tokenFor(legacy);
    expect((await callTool("add_db", { date: "2026-12-14", channel: "매입DB", company: "x" }, legacyToken)).content[0]!.text).toMatch(/^not_supported/);
    expect((await callTool("add_todo", { title: "x", dueDate: "2026-12-14" }, legacyToken)).content[0]!.text).toMatch(/^not_supported/);
    expect(svc.executeDbSheet).not.toHaveBeenCalled();
    expect(svc.createTodo).not.toHaveBeenCalled();
  });
});

describe("미리보기 → confirm", () => {
  const book = { leadId: LEAD, company: "합성 한빛식당", meetingDate: "2026-12-20", time: "14:00", place: "합성 장소", note: "대표 직접" };

  it("book_meeting 미리보기는 아무것도 저장하지 않고, confirm 이 통화 정리 확정과 같은 save → meeting → contact", async () => {
    const pv = await callTool("book_meeting", book);
    expect(pv.isError).toBe(false);
    expect(pv.structuredContent).toMatchObject({ saved: false, summary: expect.stringContaining("합성 한빛식당") });
    expect(svc.executeDbSheet).not.toHaveBeenCalled();
    expect(await writes()).toEqual([]);

    const previewId = pv.structuredContent!.previewId as string;
    const ok = await callTool("confirm", { previewId });
    expect(ok.isError).toBe(false);
    const today = todayKST();
    const [save, meeting, contact] = commands();
    expect(save).toMatchObject({ action: "save", revision: 4 });
    expect((save!.lead as DbSheetLead).contact).toMatchObject({ date: today, meetingDate: "2026-12-20", time: "14:00", place: "합성 장소", reservationNote: "대표 직접", note: "옛 메모" });
    expect(meeting).toEqual({ action: "meeting", id: LEAD, revision: 5, place: "합성 장소" });
    expect(contact).toEqual({ action: "contact", id: LEAD, revision: 6, date: today, result: "컨택진행", note: "옛 메모" });
    expect(await writes()).toEqual([{ tool: "book_meeting", step: 2 }]);

    // 같은 previewId 두 번 = 한 번(저장된 결과를 다시 돌려준다).
    const again = await callTool("confirm", { previewId });
    expect(again.structuredContent).toMatchObject({ already: true, tool: "book_meeting" });
    expect(commands()).toHaveLength(3);
    expect(await writes()).toHaveLength(1);
  });

  it("동시에 두 번 확정해도 저장은 한 번", async () => {
    const previewId = (await callTool("book_meeting", book)).structuredContent!.previewId as string;
    const [a, b] = await Promise.all([callTool("confirm", { previewId }), callTool("confirm", { previewId })]);
    expect([a.isError, b.isError].filter((x) => !x).length).toBeGreaterThanOrEqual(1);
    expect(commands().filter((c) => c.action === "meeting")).toHaveLength(1);
    expect(await writes()).toHaveLength(1);
  });

  it("미리보기 뒤에 업체 기록이 바뀌면 저장하지 않는다(conflict)", async () => {
    const previewId = (await callTool("book_meeting", book)).structuredContent!.previewId as string;
    h.leads[0]!.revision = 9;
    const r = await callTool("confirm", { previewId });
    expect(r.content[0]!.text).toMatch(/^conflict/);
    expect(svc.executeDbSheet).not.toHaveBeenCalled();
    expect(await writes()).toEqual([]);
  });

  it("미팅이 이미 있는 업체 · leadId 없음은 미리보기부터 거절", async () => {
    expect((await callTool("book_meeting", { ...book, leadId: BOOKED })).content[0]!.text).toMatch(/^conflict/);
    const { leadId: _omit, ...noLead } = book; void _omit;
    expect((await callTool("book_meeting", noLead)).content[0]!.text).toContain("add_db");
  });

  it("남의 미리보기는 확정할 수 없고, 10분 지나면 만료", async () => {
    const previewId = (await callTool("book_meeting", book)).structuredContent!.previewId as string;
    expect((await callTool("confirm", { previewId }, otherToken)).content[0]!.text).toMatch(/^not_found/);
    await h.db!.query("update public.mcp_previews set expires_at=now() - interval '1 second' where id=$1", [previewId]);
    expect((await callTool("confirm", { previewId })).content[0]!.text).toMatch(/^expired/);
    expect((await callTool("confirm", { previewId: randomUUID() })).content[0]!.text).toMatch(/^not_found/);
    expect(svc.executeDbSheet).not.toHaveBeenCalled();
  });

  it("저장 중 오류가 나면 미리보기를 풀어 다시 확정할 수 있다", async () => {
    const previewId = (await callTool("book_meeting", book)).structuredContent!.previewId as string;
    const { DbSheetConflict } = await import("@/repo/db/db-sheet");
    svc.executeDbSheet.mockRejectedValueOnce(new DbSheetConflict());
    expect((await callTool("confirm", { previewId })).content[0]!.text).toMatch(/^conflict/);
    h.leads[0]!.revision = 4;
    expect((await callTool("confirm", { previewId })).isError).toBe(false);
  });

  it("meeting_result 계약 = 미팅 창과 같은 patch + 장부 행(contract-fanout 과 같은 값, 「(변경)」 뗌)", async () => {
    const pv = await callTool("meeting_result", { meetingId: MEET, status: "계약", fee: 2_200_000, reason: "착수금 50%" });
    expect(pv.structuredContent!.summary).toContain("2,200,000원");
    expect(svc.patchMeeting).not.toHaveBeenCalled();
    await callTool("confirm", { previewId: pv.structuredContent!.previewId });
    expect(svc.patchMeeting).toHaveBeenCalledWith(me, MEET, { 상태: "계약", 계약여부: true, 수임비: 2_200_000, 계약조건: "착수금 50%" });
    const ui = decideContractFanout({ 상태: "계약", 수임비: 2_200_000 }, h.meetings[0]);
    expect(ui.kind).toBe("run");
    expect(svc.addFromContract).toHaveBeenCalledWith(me, (ui as { payload: unknown }).payload);
    expect(await writes()).toEqual([{ tool: "meeting_result", step: 2 }]);
  });

  it("meeting_result 완료·취소는 사유를 회차로 쌓는다 · 변경·수임비 없는 계약·이미 결과 있는 미팅은 거절", async () => {
    await callTool("confirm", { previewId: (await callTool("meeting_result", { meetingId: MEET, status: "완료", reason: "다음 주 서류" })).structuredContent!.previewId });
    expect(svc.patchMeeting).toHaveBeenCalledWith(me, MEET, { 상태: "완료", 계약여부: false, 미팅사유: "1차 상담\n2회차: 다음 주 서류" });
    expect(svc.addFromContract).not.toHaveBeenCalled();
    expect((await callTool("meeting_result", { meetingId: MEET, status: "변경" })).isError).toBe(true);
    expect((await callTool("meeting_result", { meetingId: MEET, status: "계약" })).content[0]!.text).toContain("수임비");
    h.meetings[0]!.상태 = "완료";
    expect((await callTool("meeting_result", { meetingId: MEET, status: "취소" })).content[0]!.text).toMatch(/^conflict/);
    expect((await callTool("meeting_result", { meetingId: MEET, status: "취소" }, otherToken)).content[0]!.text).toMatch(/^not_found/);
  });

  it("add_contract: 그날 그 업체 예약 미팅이 있으면 그 미팅을 계약으로, 없으면 미팅 없는 장부 행(requestKey = previewId)", async () => {
    await callTool("confirm", { previewId: (await callTool("add_contract", { contractDate: "2026-12-20", company: "합성 한빛식당", fee: 1_000_000 })).structuredContent!.previewId });
    expect(svc.patchMeeting).toHaveBeenCalledWith(me, MEET, expect.objectContaining({ 상태: "계약", 수임비: 1_000_000 }));
    expect(svc.addFromContract).toHaveBeenCalledWith(me, { 계약일: "2026-12-20", 업체명: "합성 한빛식당", 수임비: 1_000_000 });

    const pv = await callTool("add_contract", { contractDate: "2026-12-21", company: "합성 소개업체", fee: 500_000 });
    expect(pv.structuredContent!.summary).toContain("미팅 기록 없이");
    await callTool("confirm", { previewId: pv.structuredContent!.previewId });
    expect(svc.addStandaloneContract).toHaveBeenCalledWith(me, { 계약일: "2026-12-21", 업체명: "합성 소개업체", 수임비: 500_000, requestKey: pv.structuredContent!.previewId });
    expect((await writes()).map((w) => w.step)).toEqual([2, 2]);
  });

  it("add_contract: 같은 날·같은 업체 계약이 이미 있으면 duplicate", async () => {
    const r = await callTool("add_contract", { contractDate: "2026-12-05", company: "합성계약상사", fee: 1 });
    expect(r.content[0]!.text).toMatch(/^duplicate/);
  });

  it("add_payment: 기관이 맞는 빈 진행건에 수납만 채우고 나머지 칸은 그대로 · 그사이 바뀌면 저장 안 함", async () => {
    const pv = await callTool("add_payment", { contractRow: 7, amount: 1_500_000, paidAt: "2026-12-14", institution: "합성재단", note: "1차" });
    expect(pv.structuredContent).toMatchObject({ preview: { slot: 2, institution: "합성재단", amount: 1_500_000 } });
    await callTool("confirm", { previewId: pv.structuredContent!.previewId });
    const [email, saved] = svc.patchContractPayment.mock.calls[0]!;
    expect(email).toBe(me);
    expect(saved.수납1).toEqual(h.contracts[0]!.수납1);
    expect(saved.수납2).toMatchObject({ 진행기관: "합성재단", 수납액: 1_500_000, 수납일: "2026-12-14", 메모: "1차" });
    expect(saved.수임비).toBe(3_000_000);
    expect(await writes()).toEqual([{ tool: "add_payment", step: 3 }]);

    const pv2 = await callTool("add_payment", { contractRow: 7, amount: 1, paidAt: "2026-12-14" });
    h.contracts[0]!.수납3 = { ...h.contracts[0]!.수납3, 현황: "누가 화면에서 고침" };
    expect((await callTool("confirm", { previewId: pv2.structuredContent!.previewId })).content[0]!.text).toMatch(/^conflict/);
    expect(svc.patchContractPayment).toHaveBeenCalledTimes(1);
    expect((await callTool("add_payment", { contractRow: 99, amount: 1, paidAt: "2026-12-14" })).content[0]!.text).toMatch(/^not_found/);
  });

  it("수납 진행건 고르기 — 기관 하나면 그것, 여럿이면 묻기, 다 찼으면 새 진행건", () => {
    const cp = h.contracts[0]!;
    expect(confirmMod.pickPaymentSlot(cp, "")).toEqual({ slot: 2 });
    expect(confirmMod.pickPaymentSlot(cp, "모르는기관")).toEqual({ slot: 3 });
    const two = { ...cp, 수납3: { ...cp.수납3, 진행기관: "합성은행" } };
    expect(confirmMod.pickPaymentSlot(two, "")).toEqual({ ask: ["합성재단", "합성은행"] });
    const full = { ...two, 수납2: { ...two.수납2, 수납액: 1 }, 수납3: { ...two.수납3, 수납일: "2026-12-01" } };
    expect(confirmMod.pickPaymentSlot(full, "")).toEqual({ slot: 4 });
  });
});
