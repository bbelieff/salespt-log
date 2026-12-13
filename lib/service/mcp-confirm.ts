/**
 * MCP 미리보기 → 확정 4종(mcp-connector PR-4, D4 — 돈·일정이 걸린 기록). book_meeting · meeting_result · add_contract · add_payment.
 * 미리보기는 아무것도 저장하지 않고 10분·1회용 previewId 를 준다. confirm(previewId) 때 대상을 다시 읽어
 * 미리보기 때와 다르면(그사이 바뀌었으면) 저장하지 않는다. 같은 previewId 를 두 번 확정해도 저장은 한 번.
 * 저장은 화면과 같은 service 함수(executeDbSheet · patchMeeting · addFromContract · addStandaloneContract · patchContractPayment).
 */
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { appBaseUrl } from "@/config";
import { DbSheetLeadInput } from "@/types/db-sheet";
import type { ContractPayment, Meeting, PaymentSlot } from "@/types";
import { MCP_PREVIEW_TTL_SEC, MCP_TOOL_STEP, type AddContractInput, type AddPaymentInput, type BookMeetingInput, type MeetingResultInput } from "@/types/mcp";
import { slotsOf, withSlot, isHaltedSlot, slotCount } from "@/lib/analytics/contract-slots";
import { companyKey } from "@/util/db-sheet-identity";
import { stripRescheduleMark } from "@/util/reschedule-mark";
import { todayKST } from "@/util/week";
import * as store from "@/repo/db/mcp-oauth";
import { executeDbSheet, loadDbSheet } from "./db-sheet";
import { patchMeeting, resolveCtx as meetingCtx } from "./contact";
import { findMeetingsByDateRecord, getMeetingRecord } from "./meetings-write";
import { addFromContract, addStandaloneContract, loadContractPayments, patchContractPayment } from "./contract-payment";
import { isMcpFail, mcpDbContext, mcpFail, type McpToolResult } from "./mcp-tools";
import { dbSheetFail, leadView } from "./mcp-write";
import type { McpCaller } from "./mcp-oauth";

type Tool = store.McpPreviewTool;
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const sameName = (a: string, b: string) => companyKey(stripRescheduleMark(a)) === companyKey(stripRescheduleMark(b));
/** 미리보기 때 본 값과 지금 값이 같은가 — 대상이 그사이 바뀌면 확정하지 않는다. */
const snap = (v: unknown) => JSON.stringify(v ?? null);

async function preview(caller: McpCaller, tool: Tool, payload: Record<string, unknown>, summary: string, show: Record<string, unknown>): Promise<McpToolResult> {
  const previewId = randomUUID();
  const expiresAt = new Date(Date.now() + MCP_PREVIEW_TTL_SEC * 1000);
  await store.insertMcpPreview({ id: previewId, grantId: caller.grantId, tool, payload, expiresAt });
  return {
    ok: true,
    data: {
      saved: false, previewId, expiresAt: expiresAt.toISOString(), summary, preview: show,
      next: "아직 저장하지 않았어요. summary 를 사용자에게 보여 주고 「저장」하라는 답을 받은 뒤에만 confirm 에 previewId 를 넘겨 저장하세요.",
    },
  };
}

/* ── book_meeting ─────────────────────────────────────────── */
type BookPayload = { leadId: string; revision: number; meetingDate: string; time: string; place: string; note: string; reservedOn: string };

export async function previewBookMeeting(caller: McpCaller, input: z.output<typeof BookMeetingInput>): Promise<McpToolResult> {
  if (!input.leadId) return mcpFail("invalid_input", "미팅은 DB 목록의 업체에만 잡아요. find_company 로 leadId 를 찾고, 없으면 add_db 로 먼저 추가해 주세요.");
  const ctx = await mcpDbContext(caller.email);
  if (isMcpFail(ctx)) return ctx;
  const lead = (await loadDbSheet(ctx)).find((l) => l.id === input.leadId);
  if (!lead) return mcpFail("not_found", "내 DB 목록에 없는 업체예요. find_company 로 leadId 를 다시 찾아 주세요.");
  if (lead.meetingId) return mcpFail("conflict", "이미 미팅이 잡힌 업체예요. 일정을 바꾸려면 경영일지 STEP 2 일정·계약에서 해 주세요.", { meetingId: lead.meetingId });
  const p: BookPayload = { leadId: lead.id, revision: lead.revision, meetingDate: input.meetingDate, time: input.time, place: input.place, note: input.note.trim(), reservedOn: todayKST() };
  return preview(caller, "book_meeting", p,
    `${lead.company} · ${input.meetingDate} ${input.time} · ${input.place} 미팅을 잡고, 컨택결과를 미팅예약으로 기록합니다.`,
    { company: lead.company, meetingDate: p.meetingDate, time: p.time, place: p.place, note: p.note });
}

/** 통화 정리 확정(confirmCall)과 같은 순서: save(미팅 초안) → meeting → contact(미팅예약). 상담메모는 그대로. */
async function runBookMeeting(email: string, p: BookPayload): Promise<McpToolResult> {
  const ctx = await mcpDbContext(email);
  if (isMcpFail(ctx)) return ctx;
  const lead = (await loadDbSheet(ctx)).find((l) => l.id === p.leadId);
  if (!lead) return mcpFail("not_found", "업체가 DB 목록에서 사라졌어요.");
  if (lead.revision !== p.revision || lead.meetingId) return mcpFail("conflict", "미리보기 뒤에 이 업체 기록이 바뀌었어요. 다시 미리보기 해 주세요.");
  try {
    const input = DbSheetLeadInput.parse({ ...lead, contact: { ...lead.contact, date: p.reservedOn, meetingDate: p.meetingDate, time: p.time, place: p.place, reservationNote: p.note } });
    let out = await executeDbSheet(ctx, { action: "save", lead: input, revision: lead.revision });
    out = await executeDbSheet(ctx, { action: "meeting", id: lead.id, revision: out.leads[0]!.revision, place: p.place });
    out = await executeDbSheet(ctx, { action: "contact", id: lead.id, revision: out.leads[0]!.revision, date: p.reservedOn, result: "컨택진행", note: lead.contact.note });
    const saved = out.leads[0]!;
    return { ok: true, data: { saved: { ...leadView(saved), meetingId: saved.meetingId, meetingDate: p.meetingDate, time: p.time, place: p.place }, openUrl: `${appBaseUrl()}/schedule` } };
  } catch (e) { return dbSheetFail(e); }
}

/* ── meeting_result ───────────────────────────────────────── */
type ResultPayload = { meetingId: string; status: "계약" | "완료" | "취소"; reason: string; fee: number; before: string };
const resultSnap = (m: Meeting) => snap({ 상태: m.상태, 수임비: m.수임비, 미팅사유: m.미팅사유, 미팅날짜: m.미팅날짜, 업체명: m.업체명 });

export async function previewMeetingResult(caller: McpCaller, input: z.output<typeof MeetingResultInput>): Promise<McpToolResult> {
  if (input.status === "변경") return mcpFail("invalid_input", "일정 변경(새 날짜로 옮기기)은 경영일지 STEP 2 일정·계약에서 해 주세요.");
  if (input.status === "계약" && !input.fee) return mcpFail("invalid_input", "계약은 수임비(원, 부가세 제외)를 fee 에 넣어 주세요.");
  const ctx = await mcpDbContext(caller.email);
  if (isMcpFail(ctx)) return ctx;
  const m = await getMeetingRecord(await meetingCtx(caller.email), input.meetingId);
  if (!m) return mcpFail("not_found", "내 일정에 없는 미팅이에요. find_company 로 meetingId 를 다시 찾아 주세요.");
  if (m.상태 !== "예약") return mcpFail("conflict", `이미 결과가 「${m.상태}」로 기록된 미팅이에요. 고치려면 경영일지 STEP 2 에서 해 주세요.`);
  const p: ResultPayload = { meetingId: m.id, status: input.status, reason: input.reason.trim(), fee: input.fee ?? 0, before: resultSnap(m) };
  const what = p.status === "계약" ? `계약 · 수임비 ${won(p.fee)}${p.reason ? ` · 조건: ${p.reason}` : ""} — 실무/수납에도 계약 업체로 넣습니다` : `${p.status}${p.reason ? ` · 사유: ${p.reason}` : ""}`;
  return preview(caller, "meeting_result", p, `${m.업체명} (${m.미팅날짜} ${m.미팅시간}) 미팅 결과를 ${what}.`,
    { company: m.업체명, meetingDate: m.미팅날짜, time: m.미팅시간, status: p.status, fee: p.status === "계약" ? p.fee : undefined, reason: p.reason });
}

/** 계약 = 미팅 저장 후 실무/수납 장부 행 보장(useMeetingPatch · contract-fanout 과 같은 두 번 쓰기, 둘째는 멱등). */
async function contractMeeting(email: string, m: Meeting, fee: number, terms: string): Promise<{ row: number }> {
  await patchMeeting(email, m.id, { 상태: "계약", 계약여부: true, 수임비: fee, 계약조건: terms });
  return addFromContract(email, { 계약일: m.미팅날짜.trim(), 업체명: stripRescheduleMark(m.업체명), 수임비: fee });
}

async function runMeetingResult(email: string, p: ResultPayload): Promise<McpToolResult> {
  const m = await getMeetingRecord(await meetingCtx(email), p.meetingId);
  if (!m || resultSnap(m) !== p.before) return mcpFail("conflict", "미리보기 뒤에 이 미팅이 바뀌었어요. 다시 미리보기 해 주세요.");
  if (p.status === "계약") {
    const { row } = await contractMeeting(email, m, p.fee, p.reason);
    return { ok: true, data: { saved: { meetingId: m.id, company: m.업체명, status: "계약", fee: p.fee, contractRow: row }, openUrl: `${appBaseUrl()}/payment` } };
  }
  // 사유는 회차별로 쌓는다 — 미팅 창(BoardMeetingPop)과 같은 규칙.
  const prev = m.미팅사유.trim();
  const reason = !p.reason ? prev : !prev ? p.reason : `${prev}\n${prev.split("\n").length + 1}회차: ${p.reason}`;
  await patchMeeting(email, m.id, { 상태: p.status, 계약여부: false, 미팅사유: reason });
  return { ok: true, data: { saved: { meetingId: m.id, company: m.업체명, status: p.status }, openUrl: `${appBaseUrl()}/schedule` } };
}

/* ── add_contract ─────────────────────────────────────────── */
type ContractPayload = { contractDate: string; company: string; fee: number; meetingId: string | null; before: string };

const liveContracts = async (email: string) => (await loadContractPayments(email)).filter((c) => !c.해지일);

export async function previewAddContract(caller: McpCaller, input: z.output<typeof AddContractInput>): Promise<McpToolResult> {
  if (!input.fee) return mcpFail("invalid_input", "수임비(원, 부가세 제외)를 fee 에 넣어 주세요.");
  const ctx = await mcpDbContext(caller.email);
  if (isMcpFail(ctx)) return ctx;
  const dup = (await liveContracts(caller.email)).find((c) => c.계약일 === input.contractDate && sameName(c.업체명, input.company));
  if (dup) return mcpFail("duplicate", "같은 날·같은 업체 계약이 이미 실무/수납에 있어요.", { contractRow: dup.row ?? null });
  // 그날 그 업체 미팅이 있으면 그 미팅을 계약으로 — 미팅 없이 장부만 늘면 대시보드 계약 수와 어긋난다(contract-fanout).
  const meetings = (await findMeetingsByDateRecord(await meetingCtx(caller.email), input.contractDate, "meeting")).filter((m) => sameName(m.업체명, input.company));
  if (meetings.some((m) => m.상태 === "계약")) return mcpFail("duplicate", "그날 그 업체 미팅이 이미 계약으로 기록돼 있어요.");
  const m = meetings.find((x) => x.상태 === "예약") ?? null;
  const p: ContractPayload = { contractDate: input.contractDate, company: input.company.trim(), fee: input.fee, meetingId: m?.id ?? null, before: m ? resultSnap(m) : "" };
  const how = m ? `${m.미팅시간} 미팅을 계약으로 바꾸고 실무/수납에 넣습니다` : "미팅 기록 없이 실무/수납에 계약 업체로 넣습니다";
  return preview(caller, "add_contract", p, `${p.company} · 계약일 ${p.contractDate} · 수임비 ${won(p.fee)} — ${how}.`,
    { company: p.company, contractDate: p.contractDate, fee: p.fee, fromMeeting: !!m });
}

async function runAddContract(email: string, p: ContractPayload, previewId: string): Promise<McpToolResult> {
  let row: number;
  if (p.meetingId) {
    const m = await getMeetingRecord(await meetingCtx(email), p.meetingId);
    if (!m || resultSnap(m) !== p.before) return mcpFail("conflict", "미리보기 뒤에 그 미팅이 바뀌었어요. 다시 미리보기 해 주세요.");
    ({ row } = await contractMeeting(email, m, p.fee, ""));
  } else {
    // requestKey = previewId — 응답을 잃고 다시 확정해도 같은 장부 행(멱등, addStandaloneContract).
    ({ row } = await addStandaloneContract(email, { 계약일: p.contractDate, 업체명: p.company, 수임비: p.fee, requestKey: previewId }));
  }
  return { ok: true, data: { saved: { company: p.company, contractDate: p.contractDate, fee: p.fee, contractRow: row }, openUrl: `${appBaseUrl()}/payment` } };
}

/* ── add_payment ──────────────────────────────────────────── */
type PaymentPayload = { row: number; slot: number; amount: number; paidAt: string; institution: string; note: string; before: string };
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

export async function previewAddPayment(caller: McpCaller, input: z.output<typeof AddPaymentInput>): Promise<McpToolResult> {
  const ctx = await mcpDbContext(caller.email);
  if (isMcpFail(ctx)) return ctx;
  const cp = (await liveContracts(caller.email)).find((c) => c.row === input.contractRow);
  if (!cp) return mcpFail("not_found", "실무/수납에 없는 계약이에요. find_company 의 contractRow 를 다시 확인해 주세요.");
  const pick = pickPaymentSlot(cp, input.institution);
  if ("ask" in pick) return mcpFail("invalid_input", `어느 진행건의 수납인지 institution 에 진행기관을 적어 주세요: ${pick.ask.join(", ")}`, { institutions: pick.ask });
  const p: PaymentPayload = { row: input.contractRow, slot: pick.slot, amount: input.amount, paidAt: input.paidAt, institution: input.institution.trim(), note: input.note.trim(), before: snap(cp) };
  const inst = slotsOf(cp).find(([n]) => n === pick.slot)?.[1].진행기관.trim() || p.institution;
  return preview(caller, "add_payment", p, `${cp.업체명} · 진행건 ${pick.slot}${inst ? `(${inst})` : ""} · ${input.paidAt} 수납 ${won(input.amount)}을 기록합니다.`,
    { company: cp.업체명, slot: pick.slot, institution: inst, amount: p.amount, paidAt: p.paidAt, note: p.note });
}

/** 줄 전체 덮어쓰기(patchContractPayment)라 미리보기 때 읽은 줄과 다르면 저장하지 않는다(동시 수정 보호). */
async function runAddPayment(email: string, p: PaymentPayload): Promise<McpToolResult> {
  const cp = (await liveContracts(email)).find((c) => c.row === p.row);
  if (!cp || snap(cp) !== p.before) return mcpFail("conflict", "미리보기 뒤에 이 계약의 실무/수납이 바뀌었어요. 다시 미리보기 해 주세요.");
  const cur = slotsOf(cp).find(([n]) => n === p.slot)?.[1] ?? { 진행기관: "", 진행상품: "", 진행률: "", 현황: "", 승인금액: 0, 수납액: 0, 수납일: "", 메모: "" };
  const next: PaymentSlot = {
    ...cur, 수납액: p.amount, 수납일: p.paidAt,
    진행기관: cur.진행기관.trim() ? cur.진행기관 : p.institution,
    메모: !p.note ? cur.메모 : cur.메모.trim() ? `${cur.메모.trim()}\n${p.note}` : p.note,
  };
  await patchContractPayment(email, withSlot(cp, p.slot, next));
  return { ok: true, data: { saved: { company: cp.업체명, contractRow: p.row, slot: p.slot, amount: p.amount, paidAt: p.paidAt }, openUrl: `${appBaseUrl()}/payment` } };
}

/* ── confirm ──────────────────────────────────────────────── */
export async function confirmPreview(caller: McpCaller, previewId: string): Promise<McpToolResult> {
  const claim = await store.claimMcpPreview(previewId, caller.grantId);
  if (claim.status === "done") return { ok: true, data: { ...(claim.result as Record<string, unknown>), already: true } };
  if (claim.status === "expired") return mcpFail("expired", "미리보기가 10분이 지나 만료됐어요. 다시 미리보기 해 주세요.");
  if (claim.status === "busy") return mcpFail("conflict", "이 미리보기를 지금 저장하는 중이에요. 잠시 뒤 결과를 확인해 주세요.");
  if (claim.status !== "ok") return mcpFail("not_found", "없는 미리보기예요. 다시 미리보기 해 주세요.");
  let out: McpToolResult;
  try {
    const run: Record<Tool, () => Promise<McpToolResult>> = {
      book_meeting: () => runBookMeeting(caller.email, claim.payload as BookPayload),
      meeting_result: () => runMeetingResult(caller.email, claim.payload as ResultPayload),
      add_contract: () => runAddContract(caller.email, claim.payload as ContractPayload, previewId),
      add_payment: () => runAddPayment(caller.email, claim.payload as PaymentPayload),
    };
    out = await run[claim.tool]();
  } catch (e) {
    await store.releaseMcpPreview(previewId);
    throw e;
  }
  if (!out.ok) { await store.releaseMcpPreview(previewId); return out; }
  const data = { ...out.data, saved: out.data.saved, tool: claim.tool };
  await store.finishMcpPreview(previewId, data);
  await store.recordMcpWrite(caller.grantId, claim.tool, MCP_TOOL_STEP[claim.tool]);
  return { ok: true, data };
}
