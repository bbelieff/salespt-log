/**
 * MCP 서버 /api/mcp(mcp-connector PR-3) — 일회성 PGlite 위 실제 SQL(0008 DB 목록 · 0023 OAuth).
 * 토큰 없음 401(+resource_metadata) · 스위치 밖 403 · find_company 는 토큰 주인의 DB 만. 가상 값만 쓴다.
 */
import { readFileSync } from "node:fs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DbSheetLeadInput } from "@/types/db-sheet";

const fixture = vi.hoisted(() => ({ db: null as PGlite | null, unsupported: new Set<string>() }));
vi.mock("pg", () => ({
  Pool: class {
    async query(text: string, params?: unknown[]) {
      const r = await fixture.db!.query(text, (params ?? []) as never[]);
      return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
    }
    async connect() { return { query: this.query.bind(this), release() {} }; }
    on() { return this; }
  },
}));
vi.mock("@/repo/users", async (orig) => ({
  ...(await orig<typeof import("@/repo/users")>()),
  findUserByEmail: vi.fn(async (email: string) => ({ email, spreadsheetId: `sheet-${email}`, cohort: fixture.unsupported.has(email) ? "9" : "15", cohortLabel: "" })),
}));
vi.mock("@/service/daily-source", async (orig) => ({
  ...(await orig<typeof import("@/service/daily-source")>()),
  usesDbStorage: (owner: unknown) => (typeof owner === "string" ? owner : (owner as { cohort: string }).cohort) !== "9",
}));

const ENV = { ...process.env };
const BASE = "https://log.example.test";
const CB = "https://claude.ai/api/mcp/auth_callback";
const me = "student@example.test";
const other = "other@example.test";
const legacy = "legacy@example.test";
let route: typeof import("@/app/api/mcp/route");
let oauth: typeof import("@/service/mcp-oauth");
let ledger: typeof import("@/repo/db/db-sheet");

beforeAll(async () => {
  fixture.db = new PGlite();
  await fixture.db.exec(`create table sheet_rows(cohort text,email text,spreadsheet_id text,tab text,row_key text,payload jsonb,mirror_pending boolean default false,updated_at timestamptz default now(),unique(spreadsheet_id,tab,row_key));`);
  await fixture.db.exec(readFileSync("lib/repo/db/migrations/0008_db_sheet.sql", "utf8"));
  await fixture.db.exec(readFileSync("lib/repo/db/migrations/0023_mcp_oauth.sql", "utf8"));
  process.env.DATABASE_URL = "postgres://isolated.invalid/unused";
  process.env.AUTH_URL = BASE;
  process.env.MCP_CONNECTOR_EMAILS = [me, other, legacy].join(",");
  fixture.unsupported.add(legacy);
  vi.resetModules();
  oauth = await import("@/service/mcp-oauth");
  ledger = await import("@/repo/db/db-sheet");
  route = await import("@/app/api/mcp/route");
  const ctx = (email: string) => ({ spreadsheetId: `sheet-${email}`, cohort: "15", email });
  const lead = (company: string, phone: string, date: string, biz: string) =>
    DbSheetLeadInput.parse({ id: randomUUID(), date, channel: "직접생산", company, phone, biz, credit: "합성 신용 900", memo: "합성 메모" });
  await ledger.saveDbSheetLead(ctx(me), lead("합성 한빛식당", "010-1111-2222", "2026-12-01", "123-45-67890"), null);
  await ledger.saveDbSheetLead(ctx(me), lead("합성 한빛 2호점", "010-3333-4444", "2026-12-05", "123-45-67891"), null);
  await ledger.saveDbSheetLead(ctx(other), lead("합성 한빛상사", "010-5555-6666", "2026-12-02", "123-45-67890"), null);
}, 60_000);
afterAll(async () => {
  await fixture.db?.close();
  for (const k of ["DATABASE_URL", "AUTH_URL", "MCP_CONNECTOR_EMAILS"]) {
    if (ENV[k] === undefined) delete process.env[k]; else process.env[k] = ENV[k];
  }
});
beforeEach(() => { process.env.MCP_CONNECTOR_EMAILS = [me, other, legacy].join(","); });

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
function call(token: string | null, body: unknown, headers: Record<string, string> = {}): Promise<Response> {
  return route.POST(new Request(`${BASE}/api/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}
const rpc = (method: string, params: unknown = {}) => ({ jsonrpc: "2.0", id: ++seq, method, params });
async function find(token: string, args: unknown) {
  const r = await call(token, rpc("tools/call", { name: "find_company", arguments: args }));
  expect(r.status).toBe(200);
  return (await r.json()).result as { isError: boolean; structuredContent?: { count: number; matches: Record<string, unknown>[] }; content: { text: string }[] };
}

describe("인증", () => {
  it("토큰 없음·가짜 토큰 = 401 + WWW-Authenticate resource_metadata", async () => {
    for (const t of [null, "fake-token"]) {
      const r = await call(t, rpc("initialize"));
      expect(r.status).toBe(401);
      expect(r.headers.get("www-authenticate")).toBe(`Bearer resource_metadata="${BASE}/.well-known/oauth-protected-resource/api/mcp", scope="records:read records:write offline_access"`);
    }
  });
  it("스위치에서 빠지면 살아 있는 토큰도 403, 다시 넣으면 통과", async () => {
    const t = await tokenFor(me);
    process.env.MCP_CONNECTOR_EMAILS = other;
    expect((await call(t, rpc("ping"))).status).toBe(403);
    process.env.MCP_CONNECTOR_EMAILS = me;
    expect((await call(t, rpc("ping"))).status).toBe(200);
  });
  it("GET 스트림·세션 삭제는 405", async () => {
    expect(route.GET().status).toBe(405);
    expect(route.DELETE().status).toBe(405);
  });
});

describe("프로토콜", () => {
  it("initialize 는 요청 버전을 따르고 모르는 버전엔 최신으로 답한다", async () => {
    const t = await tokenFor(me);
    const a = await (await call(t, rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "x", version: "1" } }))).json();
    expect(a.result).toMatchObject({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "salespt-log" } });
    const b = await (await call(t, rpc("initialize", { protocolVersion: "1999-01-01" }))).json();
    expect(b.result.protocolVersion).toBe("2025-11-25");
  });
  it("알림은 202 본문 없음, 일괄·깨진 JSON·모르는 메서드·지원 안 하는 버전 머리는 오류", async () => {
    const t = await tokenFor(me);
    const n = await call(t, { jsonrpc: "2.0", method: "notifications/initialized" });
    expect(n.status).toBe(202);
    expect(await n.text()).toBe("");
    expect((await call(t, [rpc("ping")])).status).toBe(400);
    expect((await (await call(t, "{oops")).json()).error.code).toBe(-32700);
    expect((await (await call(t, rpc("resources/list"))).json()).error.code).toBe(-32601);
    expect((await call(t, rpc("ping"), { "mcp-protocol-version": "1999-01-01" })).status).toBe(400);
    expect((await call(t, rpc("ping"), { "mcp-protocol-version": "2025-11-25" })).status).toBe(200);
  });
  it("tools/list 는 권한별 — 조회 도구(읽기 전용)는 records:read 없는 연결엔 없다(쓰기 도구는 2026-12-15 비서 1차 포함)", async () => {
    const READ = ["find_company", "today_brief", "company_detail", "my_stats", "list_contracts", "research_company", "grant_matches", "policy_news", "training_log", "work_tools"];
    const WRITE = ["add_db", "log_contact", "book_meeting", "meeting_result", "reschedule_meeting", "add_contract", "add_payment", "save_progress", "add_todo", "update_company", "update_company_info", "delete_company", "remove_todo"];
    const r = await (await call(await tokenFor(me), rpc("tools/list"))).json();
    const tools = r.result.tools as { name: string; annotations: { readOnlyHint: boolean } }[];
    expect(tools.map((x) => x.name)).toEqual([...READ.slice(0, 1), ...WRITE, ...READ.slice(1)]);
    for (const t of tools) expect(t.annotations.readOnlyHint).toBe(READ.includes(t.name));
    const ro = await (await call(await tokenFor(me, "records:read"), rpc("tools/list"))).json();
    expect(ro.result.tools.map((x: { name: string }) => x.name)).toEqual(READ);
    const w = await (await call(await tokenFor(me, "records:write"), rpc("tools/list"))).json();
    expect(w.result.tools.map((x: { name: string }) => x.name)).toEqual(WRITE);
    const c = await find(await tokenFor(me, "records:write"), { query: "한빛" });
    expect(c.isError).toBe(true);
  });
});

describe("find_company", () => {
  it("토큰 주인의 DB 만 — 남의 같은 이름 업체는 안 나온다, 최근 DB 먼저", async () => {
    const r = await find(await tokenFor(me), { query: "한빛" });
    expect(r.isError).toBe(false);
    expect(r.structuredContent!.matches.map((m) => m.company)).toEqual(["합성 한빛 2호점", "합성 한빛식당"]);
    const o = await find(await tokenFor(other), { query: "한빛" });
    expect(o.structuredContent!.matches.map((m) => m.company)).toEqual(["합성 한빛상사"]);
  });
  it("인자로 다른 사람 이메일을 넣어도 무시(입력은 query 하나)", async () => {
    const r = await find(await tokenFor(me), { query: "한빛상사", email: other });
    expect(r.isError).toBe(false);
    expect(r.structuredContent!.count).toBe(0);
  });
  it("전화 뒷자리·공백 무시 이름·사업자번호로 찾고, 민감 칸은 돌려주지 않는다", async () => {
    const t = await tokenFor(me);
    expect((await find(t, { query: "1234567891" })).structuredContent!.matches.map((m) => m.company)).toEqual(["합성 한빛 2호점"]);
    const byPhone = await find(t, { query: "3333-4444" });
    expect(byPhone.structuredContent!.matches.map((m) => m.company)).toEqual(["합성 한빛 2호점"]);
    expect((await find(t, { query: "한빛식 당" })).structuredContent!.count).toBe(1);
    const text = JSON.stringify(byPhone);
    for (const secret of ["합성 신용 900", "합성 메모", "123-45-6789", "123456789"]) expect(text).not.toContain(secret);
  });
  it("빈 검색어는 입력 오류, DB 전환 전 기수는 not_supported", async () => {
    expect((await find(await tokenFor(me), { query: "  " })).isError).toBe(true);
    const l = await find(await tokenFor(legacy), { query: "한빛" });
    expect(l.isError).toBe(true);
    expect(l.content[0]!.text).toMatch(/^not_supported/);
  });
});
