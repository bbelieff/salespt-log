/**
 * MCP 등록 시험의 준비물 — 실제 라우트(/api/mcp)·실제 service·실제 SQL(일회성 PGlite). 구글 API 만 가짜이고, 닿으면 숫자가 오른다.
 * 시험 파일은 이 파일을 **맨 먼저** import 한다(가짜 모듈이 먼저 걸려야 한다). 업체·값은 모두 지어냈다.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  db: null as unknown as import("@electric-sql/pglite").PGlite,
  google: 0,
  /** true 를 돌려주는 SQL 은 실패한다 — 저장 도중 끊긴 상황. */
  failOn: null as null | ((sql: string, params: unknown[]) => boolean),
  /** 시트가 붙은 계정(sheetUser)의 가짜 시트. 돌려준 것이 응답의 data 가 된다. */
  sheet: null as null | ((op: "get" | "batchUpdate", params: never) => { values: unknown[][] } | undefined),
}));
export { fixture };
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
vi.mock("googleapis", () => {
  const fn = async () => { fixture.google += 1; return { data: { values: [] } }; };
  const on = (op: "get" | "batchUpdate") => async (params: never) => { const { data } = await fn(); return { data: fixture.sheet?.(op, params) ?? data }; };
  const values = { get: on("get"), batchGet: fn, update: fn, batchUpdate: on("batchUpdate"), append: fn, clear: fn, batchClear: fn };
  return {
    google: {
      auth: { JWT: class {}, GoogleAuth: class {} },
      sheets: () => ({ spreadsheets: { values, get: fn, batchUpdate: fn } }),
      drive: () => ({ files: { get: fn, list: fn, create: fn, update: fn } }),
      calendar: () => ({ events: { list: fn, insert: fn, patch: fn, delete: fn } }),
    },
  };
});
export async function query(sql: string | { text: string; values?: unknown[] }, params: unknown[] = []) {
  if (typeof sql !== "string") { params = sql.values ?? []; sql = sql.text; }
  if (fixture.failOn?.(sql, params)) throw new Error("합성 저장 오류");
  const r = params.length ? await fixture.db.query(sql, params) : await fixture.db.exec(sql).then((rs) => rs[rs.length - 1] ?? { rows: [], affectedRows: 0 });
  return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
}

import { buildInitialLeads } from "@/lib/analytics/dashboard-follow-ups";
import { newSheetlessTenantKey } from "@/util/tenant-key";
import { addDays, fmtISO, parseISO, todayKST } from "@/util/week";

const BASE = "https://log.example.test";
const CB = "https://claude.ai/api/mcp/auth_callback";
const ENV = { ...process.env };
export const me = "me@example.test";
export const other = "other@example.test";
export const gone = "gone@example.test";
export const sheetUser = "sheet@example.test";
export const TODAY = todayKST();
export const YESTERDAY = fmtISO(addDays(parseISO(TODAY), -1));
export const LAST_WEEK = fmtISO(addDays(parseISO(TODAY), -7));
export const YEAR = Number(TODAY.slice(0, 4));

let route: typeof import("@/app/api/mcp/route");
let oauth: typeof import("@/service/mcp-oauth");
export let sheet: typeof import("@/service/db-sheet");
export let pay: typeof import("@/service/contract-payment");
export let todos: typeof import("@/service/todos");
export let contact: typeof import("@/service/contact");
const token: Record<string, string> = {};

async function tokenFor(email: string): Promise<string> {
  const reg = await oauth.registerClient({ client_name: "Claude", redirect_uris: [CB] });
  const clientId = (reg.body as { client_id: string }).client_id;
  const verifier = randomBytes(32).toString("base64url");
  const check = await oauth.checkAuthorizeRequest({
    client_id: clientId, redirect_uri: CB, response_type: "code", state: "s", scope: "records:read records:write offline_access", resource: `${BASE}/api/mcp`,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
  });
  if (check.kind !== "ok") throw new Error(check.kind);
  const code = new URL(await oauth.approveAuthorization(email, check.req)).searchParams.get("code")!;
  const t = await oauth.exchangeToken({ grant_type: "authorization_code", code, code_verifier: verifier, client_id: clientId, redirect_uri: CB, resource: `${BASE}/api/mcp` });
  return (t.body as { access_token: string }).access_token;
}

beforeAll(async () => {
  Object.assign(process.env, {
    REGISTRY_DB_READ: "1", DATABASE_URL: "postgres://synthetic.invalid/sandbox", AUTH_URL: BASE, MCP_CONNECTOR_EMAILS: [me, other, gone, sheetUser].join(","),
  });
  fixture.db = new PGlite();
  for (const f of ["0001_users_cohorts", "0002_users_natural_key", "0002_gcal_tokens", "0003_gcal_event_ids", "0005_weekly_goals", "0008_db_sheet", "0014_call_records", "0015_contact_scripts", "0016_db_sheet_feeds", "0023_mcp_oauth"]) {
    await fixture.db.exec(readFileSync(`lib/repo/db/migrations/${f}.sql`, "utf8"));
  }
  await fixture.db.exec(`create table if not exists sheet_rows (
    id bigserial primary key, cohort text not null, email text, spreadsheet_id text not null,
    tab text not null, row_key text not null, payload jsonb not null,
    updated_at timestamptz not null default now(), mirror_pending boolean not null default false,
    unique (spreadsheet_id, tab, row_key))`);
  for (const [email, cohort, status] of [[me, "0", "active"], [other, "0", "active"], [gone, "가상컨설팅(조직)", "archived"], [sheetUser, "0", "active"]] as const) {
    await query(
      `insert into users(id,email,cohort,name,spreadsheet_id,role,course_start_iso,graduation_iso,cohort_label,status)
       values($1,$2,$3,'합성 사용자',$4,'trainee','2026-10-05','2026-12-26',$3,$5)`,
      [randomUUID(), email, cohort, email === sheetUser ? "synthetic-sheet-1" : newSheetlessTenantKey(randomUUID()), status],
    );
  }
  oauth = await import("@/service/mcp-oauth");
  route = await import("@/app/api/mcp/route");
  sheet = await import("@/service/db-sheet");
  pay = await import("@/service/contract-payment");
  todos = await import("@/service/todos");
  contact = await import("@/service/contact");
  for (const email of [me, other, gone, sheetUser]) token[email] = await tokenFor(email);
}, 60_000);
afterAll(async () => {
  for (const k of ["REGISTRY_DB_READ", "DATABASE_URL", "AUTH_URL", "MCP_CONNECTOR_EMAILS"]) {
    if (ENV[k] === undefined) delete process.env[k]; else process.env[k] = ENV[k];
  }
  await fixture.db?.close();
});

export type Data = Record<string, unknown>;
type Reply = { isError: boolean; structuredContent?: Data; content: { text: string }[] };
export const post = (name: string, args: unknown, email = me) => route.POST(new Request(`${BASE}/api/mcp`, {
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token[email]}` },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
}));
export const call = async (name: string, args: unknown, email = me): Promise<Reply> => ((await (await post(name, args, email)).json()) as { result: Reply }).result;
export async function ok(name: string, args: unknown, email = me): Promise<Data> {
  const r = await call(name, args, email);
  expect(r.isError, r.content[0]!.text).toBe(false);
  return r.structuredContent!;
}
export async function refused(name: string, args: unknown, email = me): Promise<string> {
  const r = await call(name, args, email);
  expect(r.isError, r.content[0]!.text).toBe(true);
  return r.content[0]!.text;
}

export const leadsOf = async (email = me) => sheet.loadDbSheet(await sheet.resolveDbSheetContext(email));
export const leadOf = async (id: string) => (await leadsOf()).find((l) => l.id === id)!;
export const contractsOf = async (company: string) => (await pay.loadContractPayments(me)).filter((c) => c.업체명 === company);
export const infoOf = async (계약일: string, 업체명: string) => (await pay.loadCompanyInfoByContract(me, { 계약일, 업체명 }))!;
export const firstContacts = async () => buildInitialLeads(await leadsOf(), TODAY).map((i) => i.key);
/** 그날 일별 기록의 컨택·미팅예약 — 화면 숫자. */
export async function countsOn(date: string) {
  const { rows } = await query("select payload from sheet_rows where tab='sales' and email=$1 and payload->>'date'=$2", [me, date]);
  const sum = (key: string) => (rows as { payload: Record<string, number> }[]).reduce((n, r) => n + Number(r.payload[key] ?? 0), 0);
  return { contacts: sum("contactProgress"), meetings: sum("meetingReservation") };
}
export async function addDb(company: string, extra: Data = {}, email = me): Promise<string> {
  const d = await ok("add_db", { date: YESTERDAY, channel: "매입DB", company, ...extra }, email);
  return (d.saved as { leadId: string }).leadId;
}
export const book = (leadId: string, company: string, meetingDate: string) => ok("book_meeting", { leadId, company, meetingDate, time: "14:00", place: "합성시 미팅로 1" });
export const NO_ID = "000101-0000000";
/** 일정에만 있는 미팅(DB 목록과 안 이어짐). 돌려주는 것 = 미팅 id. */
export async function meet(company: string, 미팅날짜: string, extra: Data = {}, email = me): Promise<string> {
  const id = randomUUID();
  await contact.appendNewMeeting(email, {
    id, 예약일: YESTERDAY, 예약시각: "10:00", 미팅날짜, 미팅시간: "14:00", channel: "매입DB", 업체명: company, 장소: "합성시 미팅로 2",
    예약비고: "", 상태: "예약", 계약여부: false, 수임비: 0, 미팅사유: "", 계약조건: "", ...extra,
  } as Parameters<typeof contact.appendNewMeeting>[1]);
  return id;
}
