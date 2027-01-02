/**
 * MCP 비서 조회 4종(2026-12-15 belie 「A~Z 비서」 1차) — today_brief · company_detail · my_stats · list_contracts.
 * 본인 기록만(토큰의 이메일 하나). 받은 DB 의 신용점수·매출·연체·자금·사업자번호·메모 칸은 AI 에게 돌려주지 않는다
 * (상담 메모는 돌려준다 — 「전화 전 정리」에 필요, 본인이 쓴 통화 기록). 본인이 채운 업체정보는 company_detail 이 돌려준다
 * (2026-12-29 belie — 저장 전후 값을 확인하려고). 주민등록번호·생년월일 칸은 싣지 않고, 메모·현황 같은 글에 섞인 주민등록번호는 가린다.
 * 실적 숫자는 화면과 같은 정의: 컨택·유입·미팅예약 = 일별 기록(sales), 매출 = 수임비 + 수납액 − 반환액(ADR-0034).
 */
import type { z } from "zod";
import { appBaseUrl } from "@/config";
import type { ContractPayment, Meeting } from "@/types";
import type { CompanyDetailInput, ListContractsInput, MyStatsInput, TodayBriefInput } from "@/types/mcp";
import { isHaltedSlot, slotHasData, slotsOf } from "@/lib/analytics/contract-slots";
import { periodBounds, periodRevenue } from "@/util/finance-period";
import { maskIdNumbers } from "@/util/id-number";
import { todayKST } from "@/util/week";
import { readSalesRowsFromDb } from "@/repo/db/client";
import { loadDbSheet } from "./db-sheet";
import { resolveCtx as meetingCtx } from "./contact";
import { getMeetingRecord, listAllMeetingsRecord } from "./meetings-write";
import { loadContractPayments } from "./contract-payment";
import { listAllTodos } from "./todos";
import { companyInfoView, contractInfo } from "./mcp-company-info";
import { isMcpFail, mcpDbContext, mcpFail, type McpToolResult } from "./mcp-tools";

export const BRIEF_LIMIT = 20;

const meetingView = (m: Meeting) => ({
  meetingId: m.id, company: m.업체명, date: m.미팅날짜, time: m.미팅시간, place: m.장소, status: m.상태, reason: maskIdNumbers(m.미팅사유),
});

const slotView = (cp: ContractPayment) => slotsOf(cp)
  .filter(([, s]) => slotHasData(s))
  .map(([slot, s]) => ({ slot, institution: maskIdNumbers(s.진행기관), product: maskIdNumbers(s.진행상품), status: maskIdNumbers(s.현황), progress: s.진행률, approved: s.승인금액, paid: s.수납액, paidAt: s.수납일, halted: isHaltedSlot(s) }));

/** 수납이 덜 된 계약 — 받은 돈이 하나도 없거나, 기관·승인금액이 있는데 아직 수납 안 된(멈춤 아닌) 진행건이 있다. */
export function isUnpaid(cp: ContractPayment): boolean {
  const slots = slotsOf(cp).map(([, s]) => s);
  if (!slots.some((s) => s.수납액 > 0)) return true;
  return slots.some((s) => (s.진행기관.trim() || s.승인금액 > 0) && !s.수납액 && !s.수납일 && !isHaltedSlot(s));
}

const contractView = (cp: ContractPayment) => ({
  contractRow: cp.row ?? null, company: cp.업체명, contractDate: cp.계약일, fee: cp.수임비,
  received: slotsOf(cp).reduce((sum, [, s]) => sum + (s.수납액 || 0), 0), slots: slotView(cp),
});

/** today_brief — 그날 미팅 · 다시 연락할 곳(그날까지 밀린 것 포함) · 할 일(밀린 것 포함). */
export async function todayBrief(email: string, input: z.output<typeof TodayBriefInput>): Promise<McpToolResult> {
  const ctx = await mcpDbContext(email);
  if (isMcpFail(ctx)) return ctx;
  const date = input.date || todayKST();
  const [leads, meetings, todos] = await Promise.all([
    loadDbSheet(ctx), listAllMeetingsRecord(await meetingCtx(email)), listAllTodos(email),
  ]);
  const callBack = leads.filter((l) => l.next && l.next <= date).sort((a, b) => a.next.localeCompare(b.next));
  const open = todos.filter((t) => !t.완료여부 && t.기록종류 !== "history" && !!t.예정일자 && t.예정일자 <= date)
    .sort((a, b) => a.예정일자.localeCompare(b.예정일자) || a.예정시각.localeCompare(b.예정시각));
  return {
    ok: true,
    data: {
      date,
      meetings: meetings.filter((m) => m.미팅날짜 === date).sort((a, b) => a.미팅시간.localeCompare(b.미팅시간)).map(meetingView),
      callBack: callBack.slice(0, BRIEF_LIMIT).map((l) => ({ leadId: l.id, company: l.company, owner: l.owner, phone: l.phone, nextContact: l.next, overdue: l.next < date, lastResult: l.result, stage: l.stage })),
      callBackTotal: callBack.length,
      todos: open.slice(0, BRIEF_LIMIT).map((t) => ({ todoId: t.id, title: maskIdNumbers(t.제목), dueDate: t.예정일자, time: t.예정시각, company: t.업체명, overdue: t.예정일자 < date })),
      todosTotal: open.length,
      openUrl: `${appBaseUrl()}/schedule`,
    },
  };
}

/** company_detail — 업체 한 곳의 통화·미팅·계약 기록과 업체정보(계약이 있으면 실무/수납에 보이는 것). */
export async function companyDetail(email: string, input: z.output<typeof CompanyDetailInput>): Promise<McpToolResult> {
  const ctx = await mcpDbContext(email);
  if (isMcpFail(ctx)) return ctx;
  const lead = (await loadDbSheet(ctx)).find((l) => l.id === input.leadId);
  if (!lead) return mcpFail("not_found", "내 DB 목록에 없는 업체예요. find_company 로 leadId 를 다시 찾아 주세요.");
  const meeting = lead.meetingId ? await getMeetingRecord(await meetingCtx(email), lead.meetingId) : null;
  const contract = lead.contractRow ? (await loadContractPayments(email)).find((c) => c.row === lead.contractRow) ?? null : null;
  return {
    ok: true,
    data: {
      leadId: lead.id, company: lead.company, owner: lead.owner, phone: lead.phone, channel: lead.channel, supplier: lead.supplier,
      dbDate: lead.date, stage: lead.stage, lastResult: lead.result, lastContact: lead.contact.date, nextContact: lead.next,
      consultNote: maskIdNumbers(lead.contact.note),
      absences: (lead.absences ?? []).slice(-10),
      meeting: meeting ? meetingView(meeting) : null,
      contract: contract ? contractView(contract) : null,
      companyInfo: companyInfoView((contract && (await contractInfo(ctx, contract))) ?? lead.contact.ci),
      openUrl: `${appBaseUrl()}/db-sheet`,
    },
  };
}

/** my_stats — 기간 실적. 기간을 못 정하면(직접인데 날짜가 빠짐) invalid_input. */
export async function myStats(email: string, input: z.output<typeof MyStatsInput>): Promise<McpToolResult> {
  const range = periodBounds(input.period, input.from, input.to, todayKST());
  if (!range) return mcpFail("invalid_input", "직접 기간은 from·to 를 YYYY-MM-DD 로, from ≤ to 로 넣어 주세요.");
  const ctx = await mcpDbContext(email);
  if (isMcpFail(ctx)) return ctx;
  const [from, to] = range;
  const inRange = (d: string) => d >= from && d <= to;
  const [sales, leads, meetings, contracts] = await Promise.all([
    readSalesRowsFromDb(ctx.spreadsheetId), loadDbSheet(ctx), listAllMeetingsRecord(await meetingCtx(email)), loadContractPayments(email),
  ]);
  const activity = { inflow: 0, contacts: 0, meetingsBooked: 0 };
  for (const r of sales) {
    if (!inRange(r.date)) continue;
    activity.inflow += r.inflow; activity.contacts += r.contactProgress; activity.meetingsBooked += r.meetingReservation;
  }
  const byStatus: Record<string, number> = {};
  for (const m of meetings) if (inRange(m.미팅날짜)) byStatus[m.상태] = (byStatus[m.상태] ?? 0) + 1;
  const money = periodRevenue(contracts, range);
  return {
    ok: true,
    data: {
      from, to, period: input.period,
      newDb: leads.filter((l) => inRange(l.date)).length,
      ...activity,
      meetingsHeld: byStatus,
      contracts: money.contracts, fee: money.fee, received: money.received, refunded: money.refunded, revenue: money.revenue,
      note: "컨택·유입·미팅예약은 일별 기록, 미팅은 미팅 날짜 기준 상태별, 매출 = 수임비(계약일) + 수납액(수납일) − 반환액. 원 단위·부가세 제외.",
      openUrl: `${appBaseUrl()}/dashboard`,
    },
  };
}

/** list_contracts — 해지 안 된 계약, 최근 계약 순. unpaidOnly 면 수납이 덜 된 것만. */
export async function listContracts(email: string, input: z.output<typeof ListContractsInput>): Promise<McpToolResult> {
  const ctx = await mcpDbContext(email);
  if (isMcpFail(ctx)) return ctx;
  const live = (await loadContractPayments(email)).filter((c) => !c.해지일 && (!input.unpaidOnly || isUnpaid(c)))
    .sort((a, b) => b.계약일.localeCompare(a.계약일));
  return { ok: true, data: { unpaidOnly: input.unpaidOnly, count: live.length, contracts: live.map(contractView), openUrl: `${appBaseUrl()}/payment` } };
}
