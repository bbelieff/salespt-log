/**
 * MCP 미팅·결과·계약·수납 4종 — 바로 저장(2026-12-15 belie 「확인 단계 줄이기」, 처음엔 미리보기 → 확정이었다, D4).
 * 저장은 화면과 같은 service 함수(executeDbSheet · patchMeeting · addFromContract · addStandaloneContract · patchContractPayment).
 * 돌려주는 summary 한 줄을 AI 가 사용자에게 그대로 보여 준다 — 잘못이면 고치기·일정 변경·지우기로 되돌린다.
 */
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { appBaseUrl } from "@/config";
import { DbSheetLeadInput } from "@/types/db-sheet";
import type { ContractPayment, Meeting, PaymentSlot } from "@/types";
import { type AddContractInput, type AddPaymentInput, type BookMeetingInput, type MeetingResultInput } from "@/types/mcp";
import { slotsOf, withSlot, isHaltedSlot, slotCount } from "@/lib/analytics/contract-slots";
import { companyKey } from "@/util/db-sheet-identity";
import { stripRescheduleMark } from "@/util/reschedule-mark";
import { todayKST } from "@/util/week";
import { executeDbSheet, loadDbSheet } from "./db-sheet";
import { patchMeeting, resolveCtx as meetingCtx } from "./contact";
import { findMeetingsByDateRecord, getMeetingRecord } from "./meetings-write";
import { addFromContract, addStandaloneContract, loadContractPayments, patchContractPayment } from "./contract-payment";
import { isMcpFail, mcpDbContext, mcpFail, type McpToolResult } from "./mcp-tools";
import { dbSheetFail, leadView } from "./mcp-write";
import type { McpCaller } from "./mcp-oauth";

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const sameName = (a: string, b: string) => companyKey(stripRescheduleMark(a)) === companyKey(stripRescheduleMark(b));

/** 저장 결과에 사람에게 보여 줄 한 줄을 붙인다. */
const done = (out: McpToolResult, summary: string): McpToolResult => (out.ok ? { ok: true, data: { summary, ...out.data } } : out);

/* ── book_meeting ─────────────────────────────────────────── */

/** 통화 정리 확정(confirmCall)과 같은 순서: save(미팅 초안) → meeting → contact(미팅예약). 상담메모는 그대로. */
export async function bookMeeting(caller: McpCaller, input: z.output<typeof BookMeetingInput>): Promise<McpToolResult> {
  if (!input.leadId) return mcpFail("invalid_input", "미팅은 DB 목록의 업체에만 잡아요. find_company 로 leadId 를 찾고, 없으면 add_db 로 먼저 추가해 주세요.");
  const ctx = await mcpDbContext(caller.email);
  if (isMcpFail(ctx)) return ctx;
  const lead = (await loadDbSheet(ctx)).find((l) => l.id === input.leadId);
  if (!lead) return mcpFail("not_found", "내 DB 목록에 없는 업체예요. find_company 로 leadId 를 다시 찾아 주세요.");
  if (lead.meetingId) return mcpFail("conflict", "이미 미팅이 잡힌 업체예요. 날짜·시각을 바꾸려면 reschedule_meeting 을 써 주세요.", { meetingId: lead.meetingId });
  const reservedOn = todayKST();
  const note = input.note.trim();
  try {
    const draft = DbSheetLeadInput.parse({ ...lead, contact: { ...lead.contact, date: reservedOn, meetingDate: input.meetingDate, time: input.time, place: input.place, reservationNote: note } });
    let out = await executeDbSheet(ctx, { action: "save", lead: draft, revision: lead.revision });
    out = await executeDbSheet(ctx, { action: "meeting", id: lead.id, revision: out.leads[0]!.revision, place: input.place });
    out = await executeDbSheet(ctx, { action: "contact", id: lead.id, revision: out.leads[0]!.revision, date: reservedOn, result: "컨택진행", note: lead.contact.note });
    const saved = out.leads[0]!;
    return done({ ok: true, data: { saved: { ...leadView(saved), meetingId: saved.meetingId, meetingDate: input.meetingDate, time: input.time, place: input.place }, openUrl: `${appBaseUrl()}/schedule` } },
      `${lead.company} · ${input.meetingDate} ${input.time} · ${input.place} 미팅을 잡고 컨택결과를 미팅예약으로 기록했어요.`);
  } catch (e) { return dbSheetFail(e); }
}

/* ── meeting_result ───────────────────────────────────────── */

/** 계약 = 미팅 저장 후 실무/수납 장부 행 보장(useMeetingPatch · contract-fanout 과 같은 두 번 쓰기, 둘째는 멱등). */
async function contractMeeting(email: string, m: Meeting, fee: number, terms: string): Promise<{ row: number }> {
  await patchMeeting(email, m.id, { 상태: "계약", 계약여부: true, 수임비: fee, 계약조건: terms });
  return addFromContract(email, { 계약일: m.미팅날짜.trim(), 업체명: stripRescheduleMark(m.업체명), 수임비: fee });
}

export async function meetingResult(caller: McpCaller, input: z.output<typeof MeetingResultInput>): Promise<McpToolResult> {
  if (input.status === "변경") return mcpFail("invalid_input", "날짜·시각을 옮기는 일정 변경은 reschedule_meeting 을 써 주세요.");
  if (input.status === "계약" && !input.fee) return mcpFail("invalid_input", "계약은 수임비(원, 부가세 제외)를 fee 에 넣어 주세요.");
  const ctx = await mcpDbContext(caller.email);
  if (isMcpFail(ctx)) return ctx;
  const m = await getMeetingRecord(await meetingCtx(caller.email), input.meetingId);
  if (!m) return mcpFail("not_found", "내 일정에 없는 미팅이에요. find_company 로 meetingId 를 다시 찾아 주세요.");
  if (m.상태 !== "예약") return mcpFail("conflict", `이미 결과가 「${m.상태}」로 기록된 미팅이에요. 고치려면 경영일지 STEP 2 에서 해 주세요.`);
  const reasonIn = input.reason.trim();
  const when = `${m.업체명} (${m.미팅날짜} ${m.미팅시간}) 미팅`;
  if (input.status === "계약") {
    const fee = input.fee ?? 0;
    const { row } = await contractMeeting(caller.email, m, fee, reasonIn);
    return done({ ok: true, data: { saved: { meetingId: m.id, company: m.업체명, status: "계약", fee, contractRow: row }, openUrl: `${appBaseUrl()}/payment` } },
      `${when}을 계약(수임비 ${won(fee)}${reasonIn ? ` · 조건: ${reasonIn}` : ""})으로 기록하고 실무/수납에 넣었어요.`);
  }
  // 사유는 회차별로 쌓는다 — 미팅 창(BoardMeetingPop)과 같은 규칙.
  const prev = m.미팅사유.trim();
  const reason = !reasonIn ? prev : !prev ? reasonIn : `${prev}\n${prev.split("\n").length + 1}회차: ${reasonIn}`;
  await patchMeeting(caller.email, m.id, { 상태: input.status, 계약여부: false, 미팅사유: reason });
  return done({ ok: true, data: { saved: { meetingId: m.id, company: m.업체명, status: input.status }, openUrl: `${appBaseUrl()}/schedule` } },
    `${when} 결과를 ${input.status}${reasonIn ? `(사유: ${reasonIn})` : ""}로 기록했어요.`);
}

/* ── add_contract ─────────────────────────────────────────── */

const liveContracts = async (email: string) => (await loadContractPayments(email)).filter((c) => !c.해지일);

export async function addContract(caller: McpCaller, input: z.output<typeof AddContractInput>): Promise<McpToolResult> {
  if (!input.fee) return mcpFail("invalid_input", "수임비(원, 부가세 제외)를 fee 에 넣어 주세요.");
  const ctx = await mcpDbContext(caller.email);
  if (isMcpFail(ctx)) return ctx;
  const company = input.company.trim();
  const dup = (await liveContracts(caller.email)).find((c) => c.계약일 === input.contractDate && sameName(c.업체명, company));
  if (dup) return mcpFail("duplicate", "같은 날·같은 업체 계약이 이미 실무/수납에 있어요.", { contractRow: dup.row ?? null });
  // 그날 그 업체 미팅이 있으면 그 미팅을 계약으로 — 미팅 없이 장부만 늘면 대시보드 계약 수와 어긋난다(contract-fanout).
  const meetings = (await findMeetingsByDateRecord(await meetingCtx(caller.email), input.contractDate, "meeting")).filter((m) => sameName(m.업체명, company));
  if (meetings.some((m) => m.상태 === "계약")) return mcpFail("duplicate", "그날 그 업체 미팅이 이미 계약으로 기록돼 있어요.");
  const m = meetings.find((x) => x.상태 === "예약") ?? null;
  const { row } = m
    ? await contractMeeting(caller.email, m, input.fee, "")
    // requestKey — 같은 요청이 두 번 와도 장부 행 하나(addStandaloneContract 멱등).
    : await addStandaloneContract(caller.email, { 계약일: input.contractDate, 업체명: company, 수임비: input.fee, requestKey: randomUUID() });
  const how = m ? `${m.미팅시간} 미팅을 계약으로 바꾸고 실무/수납에 넣었어요` : "미팅 기록 없이 실무/수납에 계약 업체로 넣었어요";
  return done({ ok: true, data: { saved: { company, contractDate: input.contractDate, fee: input.fee, contractRow: row, fromMeeting: !!m }, openUrl: `${appBaseUrl()}/payment` } },
    `${company} · 계약일 ${input.contractDate} · 수임비 ${won(input.fee)} — ${how}.`);
}

/* ── add_payment ──────────────────────────────────────────── */
const unpaid = (s: PaymentSlot) => !s.수납액 && !s.수납일 && !isHaltedSlot(s);

/** 수납을 적을 진행건 하나 — 기관이 맞는 빈 진행건 → 기관 없는 빈 칸 → 새 진행건. 고를 수 없으면 묻는다. */
export function pickPaymentSlot(cp: ContractPayment, institution: string): { slot: number } | { ask: string[] } {
  const open = slotsOf(cp).filter(([, s]) => unpaid(s));
  const inst = institution.trim();
  const named = open.filter(([, s]) => s.진행기관.trim());
  if (inst) {
    const hit = named.find(([, s]) => s.진행기관.trim() === inst);
    if (hit) return { slot: hit[0] };
  } else if (named.length === 1) return { slot: named[0]![0] };
  else if (named.length > 1) return { ask: named.map(([, s]) => s.진행기관.trim()) };
  const blank = open.find(([, s]) => !s.진행기관.trim() && !s.진행상품.trim() && !s.현황.trim());
  return { slot: blank ? blank[0] : slotCount(cp) + 1 };
}

/** 줄 전체 덮어쓰기(patchContractPayment) — 읽은 줄에 고른 진행건 하나만 바꿔 넣는다. */
export async function addPayment(caller: McpCaller, input: z.output<typeof AddPaymentInput>): Promise<McpToolResult> {
  const ctx = await mcpDbContext(caller.email);
  if (isMcpFail(ctx)) return ctx;
  const cp = (await liveContracts(caller.email)).find((c) => c.row === input.contractRow);
  if (!cp) return mcpFail("not_found", "실무/수납에 없는 계약이에요. find_company 나 list_contracts 의 contractRow 를 다시 확인해 주세요.");
  const pick = pickPaymentSlot(cp, input.institution);
  if ("ask" in pick) return mcpFail("invalid_input", `어느 진행건의 수납인지 institution 에 진행기관을 적어 주세요: ${pick.ask.join(", ")}`, { institutions: pick.ask });
  const note = input.note.trim();
  const cur = slotsOf(cp).find(([n]) => n === pick.slot)?.[1] ?? { 진행기관: "", 진행상품: "", 진행률: "", 현황: "", 승인금액: 0, 수납액: 0, 수납일: "", 메모: "" };
  const next: PaymentSlot = {
    ...cur, 수납액: input.amount, 수납일: input.paidAt,
    진행기관: cur.진행기관.trim() ? cur.진행기관 : input.institution.trim(),
    메모: !note ? cur.메모 : cur.메모.trim() ? `${cur.메모.trim()}\n${note}` : note,
  };
  await patchContractPayment(caller.email, withSlot(cp, pick.slot, next));
  const inst = next.진행기관.trim();
  return done({ ok: true, data: { saved: { company: cp.업체명, contractRow: input.contractRow, slot: pick.slot, institution: inst, amount: input.amount, paidAt: input.paidAt }, openUrl: `${appBaseUrl()}/payment` } },
    `${cp.업체명} · 진행건 ${pick.slot}${inst ? `(${inst})` : ""} · ${input.paidAt} 수납 ${won(input.amount)}을 기록했어요.`);
}
