/**
 * MCP 도구 실행(mcp-connector PR-3 — 읽기). 신원은 토큰의 이메일 하나뿐이다: 대리 보기·sheetOverride 없음.
 * 민감 칸(신용점수·매출·연체·자금·사업자번호·메모)은 AI 에게 돌려주지 않는다.
 */
import { appBaseUrl } from "@/config";
import type { DbSheetContext, DbSheetLead } from "@/types/db-sheet";
import { bizKey, companyKey, domesticPhoneDigits } from "@/util/db-sheet-identity";
import { DbSheetUnavailable, loadDbSheet, resolveDbSheetContext } from "./db-sheet";

export const FIND_COMPANY_LIMIT = 10;

export type McpCompanyHit = {
  leadId: string; company: string; owner: string; phone: string; channel: string;
  dbDate: string; stage: string; nextContact: string; meetingId: string | null; contractRow: number | null;
};

/** 이름 일부(공백·대소문자 무시) · 전화 4자리 이상 일부 · 사업자번호 10자리 — 하나라도 맞으면. 최근 DB 먼저. */
export function matchCompanies(leads: readonly DbSheetLead[], query: string): McpCompanyHit[] {
  const name = companyKey(query);
  const digits = domesticPhoneDigits(query);
  const biz = bizKey(query);
  const hit = (l: DbSheetLead) =>
    (!!name && companyKey(l.company).includes(name))
    || (digits.length >= 4 && domesticPhoneDigits(l.phone).includes(digits))
    || (biz.length === 10 && bizKey(l.biz) === biz);
  return leads.filter(hit)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, FIND_COMPANY_LIMIT)
    .map((l) => ({
      leadId: l.id, company: l.company, owner: l.owner, phone: l.phone, channel: l.channel,
      dbDate: l.date, stage: l.stage, nextContact: l.next, meetingId: l.meetingId, contractRow: l.contractRow ?? null,
    }));
}

export type McpFailCode = "not_supported" | "unavailable" | "invalid_input" | "not_found" | "conflict" | "duplicate" | "expired";
export type McpFail = { ok: false; code: McpFailCode; message: string; data?: Record<string, unknown> };
export type McpToolResult = { ok: true; data: Record<string, unknown> } | McpFail;
export const mcpFail = (code: McpFailCode, message: string, data?: Record<string, unknown>): McpFail => ({ ok: false, code, message, ...(data ? { data } : {}) });

/** 토큰 주인의 DB 목록 맥락 — DB 전환 전 기수는 not_supported(쓰기·읽기 모두). */
export async function mcpDbContext(email: string): Promise<DbSheetContext | McpFail> {
  try { return await resolveDbSheetContext(email); } catch (e) {
    if (e instanceof DbSheetUnavailable) return mcpFail(e.code === "unsupported" ? "not_supported" : "unavailable", e.message);
    throw e;
  }
}
export const isMcpFail = (v: unknown): v is McpFail => !!v && typeof v === "object" && (v as { ok?: unknown }).ok === false;

/** find_company — 내 DB 목록에서만 찾는다. DB 전환 전 기수는 not_supported. */
export async function findCompany(email: string, query: string): Promise<McpToolResult> {
  const ctx = await mcpDbContext(email);
  if (isMcpFail(ctx)) return ctx;
  const matches = matchCompanies(await loadDbSheet(ctx), query);
  return { ok: true, data: { query, count: matches.length, limit: FIND_COMPANY_LIMIT, matches, openUrl: `${appBaseUrl()}/db-sheet` } };
}
