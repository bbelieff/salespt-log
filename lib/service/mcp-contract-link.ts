/**
 * MCP add_contract + leadId(2026-12-29 belie) — 계약을 DB 목록의 업체와 잇는다. 둘을 잇는 끈은 미팅 하나뿐이라(02 AK = 미팅 id = DB 줄의 미팅)
 * 그 업체의 미팅을 계약으로 바꾼다. leadId 없이 이미 넣은 계약이면 화면의 「영업기록과 연결」처럼 잇기만 한다.
 *
 * 지키는 것
 *  - 매출이 두 번 잡히지 않게: 같은 계약일 수 있는 것이 이미 있으면 만들지 않고 묻는다. 거절할 때는 다음에 할 수 있는 일을 함께 알려 준다.
 *  - 적은 내용을 잃지 않게: 카드·미팅·DB 목록의 업체정보를 합치고, 남지 않은 값은 응답에 싣는다.
 *  - 도중에 끊겨도 다시 부르면 되게: 내용을 먼저 다 적고, 잇는 끈(계약 줄의 미팅 id → DB 줄의 미팅)은 맨 뒤에 적는다.
 */
import type { z } from "zod";
import { appBaseUrl } from "@/config";
import { upsertCompanyInfoArchive } from "@/repo/company-info-archive";
import { contractRowsOnTheWay } from "@/repo/contract-append-mirror";
import { readDbSheetLeadInfoAt, readRowsUpdatedAt } from "@/repo/db/row-updated-at";
import type { CompanyInfo, ContractPayment, Meeting } from "@/types";
import {
  DB_SHEET_MEETING_DELETED, DB_SHEET_MEETING_STAGE, DbSheetLeadInput, isSimilarDbSheetCompany, type DbSheetContext, type DbSheetImpact, type DbSheetLead,
} from "@/types/db-sheet";
import type { AddContractInput } from "@/types/mcp";
import { isManualContractLink, meetingIdFromLink } from "@/util/contract-link";
import { contractRef } from "@/util/contract-ref";
import { stripRescheduleMark } from "@/util/reschedule-mark";
import { addDays, fmtISO, isValidISODate, parseISO, todayKST } from "@/util/week";
import { mergeCompanyInfo, type InfoSource } from "./company-info-merge";
import { patchMeeting, resolveCtx as meetingCtx } from "./contact";
import { hasCompanyInfo } from "./contract-key-move";
import { ContractLinkError, linkMeetingToContract } from "./contract-meeting-link";
import { addFromContract, loadContractPayments } from "./contract-payment";
import { executeDbSheet, loadDbSheet, loadDbSheetMeetingCandidates } from "./db-sheet";
import { cardInfo, contractInfo, infoToday, leftOut } from "./mcp-company-info";
import { isMcpFail, mcpFail, sameFirm, sameName, won, type McpFail, type McpToolResult } from "./mcp-tools";
import { dbSheetFail } from "./mcp-write";
import { findMeetingsByDateRecord, getMeetingRecord, patchMeetingRecord, type MeetingCtx } from "./meetings-write";

export const NOT_MINE = "내 DB 목록에 없는 업체예요. find_company 로 leadId 를 다시 찾아 주세요.";

type Input = z.output<typeof AddContractInput>;
type Candidate = Awaited<ReturnType<typeof loadDbSheetMeetingCandidates>>[number];
export type Booking = { reservedOn: string; meetingDate: string; time: string; place: string; note: string };

/** 통화 정리 확정(confirmCall)과 같은 순서: save(미팅 초안) → meeting → contact(미팅예약). 상담메모는 그대로. */
export async function reserve(ctx: DbSheetContext, lead: DbSheetLead, b: Booking): Promise<{ lead: DbSheetLead; impact: DbSheetImpact }> {
  const draft = DbSheetLeadInput.parse({ ...lead, contact: { ...lead.contact, date: b.reservedOn, meetingDate: b.meetingDate, time: b.time, place: b.place, reservationNote: b.note } });
  let out = await executeDbSheet(ctx, { action: "save", lead: draft, revision: lead.revision });
  out = await executeDbSheet(ctx, { action: "meeting", id: lead.id, revision: out.leads[0]!.revision, place: b.place });
  const { impact } = out;
  out = await executeDbSheet(ctx, { action: "contact", id: lead.id, revision: out.leads[0]!.revision, date: b.reservedOn, result: "컨택진행", note: lead.contact.note });
  return { lead: out.leads[0]!, impact };
}

/**
 * 지난 날짜로 잡은 미팅은 컨택일도 그날로 바꾼다 — 그 뒤에 한 컨택이 있으면 되돌린다(was = 미팅을 잡기 전의 컨택일).
 * 도중에 끊겼다 다시 불리면 DB 줄의 컨택일은 이미 지난 날짜라, 컨택 기록에 남은 마지막 날도 본다.
 */
async function keepLastContact(ctx: DbSheetContext, lead: DbSheetLead, reservedOn: string, was = ""): Promise<void> {
  const last = [lead.followUp?.lastContactDate ?? "", was].sort().at(-1)!;
  if (lead.contact.date !== reservedOn || last <= reservedOn) return;
  await executeDbSheet(ctx, { action: "save", lead: DbSheetLeadInput.parse({ ...lead, contact: { ...lead.contact, date: last } }), revision: lead.revision });
}

/**
 * 실무/수납의 계약. 시트가 붙은 계정은 계약 줄이 DB 에 조금 늦게 들어온다(contract-append-mirror) — 그 사이에 읽으면 방금 넣은 계약을
 * 없는 줄 알고 하나 더 만들게 되므로 잠깐 기다리고, 그래도 안 보이면 아무것도 하지 않는다.
 */
export async function settledContracts(email: string, spreadsheetId: string): Promise<ContractPayment[] | McpFail> {
  for (let left = 15; ; left--) {
    const late = contractRowsOnTheWay(spreadsheetId); // 목록보다 먼저 본다 — 그 사이에 들어온 줄은 목록에 보인다
    const contracts = await loadContractPayments(email);
    if (late.every((row) => contracts.some((c) => c.row === row))) return contracts;
    if (!left) return mcpFail("unavailable", "방금 넣은 계약이 아직 실무/수납에 안 보여요. 아무것도 바꾸지 않았으니 잠시 뒤 같은 값으로 다시 불러 주세요.");
    await new Promise((r) => setTimeout(r, 200));
  }
}

/**
 * 미팅을 계약으로 — 미팅 저장 후 실무/수납 장부 행 보장(useMeetingPatch · contract-fanout 과 같은 두 번 쓰기, 둘째는 멱등).
 * 받은 조건이 없으면 미팅에 적힌 조건을 둔다. 계약일을 안 주면 미팅 날짜.
 */
export async function contractMeeting(email: string, m: Meeting, fee: number, terms: string, 계약일 = m.미팅날짜.trim()): Promise<{ row: number }> {
  await patchMeeting(email, m.id, { 상태: "계약", 계약여부: true, 수임비: fee, 계약조건: terms || m.계약조건 });
  return addFromContract(email, { 계약일, 업체명: stripRescheduleMark(m.업체명), 수임비: fee }, m.id);
}

const contractBrief = (c: ContractPayment) => ({ contractRow: c.row ?? null, contractDate: c.계약일, company: c.업체명, fee: c.수임비 });
const namesOf = (lead: DbSheetLead, input: Input) => [input.company, lead.company, lead.contact.companyName];
const similar = (a: string, b: string) => isSimilarDbSheetCompany(stripRescheduleMark(a), stripRescheduleMark(b));
const STUCK = "다른 미팅에 이어져 있거나 오래된 계약이라 여기서는 이을 수 없으니 경영일지 실무/수납에서 확인해 주세요";

/** 실무/수납의 계약과 DB 업체들의 연결. taken = 어느 DB 업체든 이어져 있는 미팅(빈 값은 넣지 않는다 — 미팅 없이 넣은 계약이 이어진 것처럼 보인다). */
type Ledger = { contracts: ContractPayment[]; taken: ReadonlySet<string> };
/** 이 업체와 이을 수 있는 계약인가 — 미팅 없이 넣었거나, 어느 DB 업체와도 안 이어진 미팅에서 나온 계약. 연결 표시가 없는 옛 계약은 못 잇는다. */
function canJoin(c: ContractPayment, lead: DbSheetLead, taken: Ledger["taken"]): boolean {
  const id = meetingIdFromLink(c.linkedMeetingId);
  return isManualContractLink(c.linkedMeetingId) || (!lead.meetingId && !!id && !taken.has(id));
}

/** 이름이 다르면 같은 업체인지 먼저 묻는다. 그 이름의 계약이 이미 있으면 DB 목록 이름으로 다시 부르게 하지 않는다 — 같은 계약이 하나 더 생긴다. */
function otherName({ contracts, taken }: Ledger, lead: DbSheetLead, input: Input): McpFail | null {
  const own = [lead.company, lead.contact.companyName].filter((n) => n.trim()); // DB 목록의 이름과, 이어진 미팅의 이름
  if (own.some((n) => similar(n, input.company))) return null;
  const who = own.length ? `leadId 의 업체는 「${own[0]}」인데 company 는 「${input.company}」예요` : "leadId 의 업체는 DB 목록에 이름이 비어 있어요";
  const named = contracts.filter((c) => !!c.row && !c.해지일 && sameFirm(c.업체명, input.company));
  const onDay = named.filter((c) => c.계약일 === input.contractDate);
  const joinable = (list: ContractPayment[]) => list.find((c) => canJoin(c, lead, taken));
  if (onDay.length && !joinable(onDay)) {
    return mcpFail("duplicate", `${who}. 그날 「${input.company}」 계약은 이미 실무/수납에 있어요(${STUCK}). 같은 계약이면 새로 넣지 말고, leadId 가 맞는지도 사용자에게 물어 주세요.`, { contracts: onDay.map(contractBrief) });
  }
  const has = joinable(onDay) ?? joinable(named);
  const next = own.length && !has ? "맞으면 company 에 DB 목록의 이름을 넣어 주세요."
    : `맞으면 update_company 로 DB 목록의 업체명을 「${has?.업체명 ?? input.company}」로 고친 뒤 다시 불러 주세요${has ? `(이미 넣은 ${has.계약일} 계약이 있어요)` : ""}.`;
  return mcpFail("invalid_input", `${who}. 같은 업체인지 사용자에게 묻고, ${next}`);
}

/** 말한 계약이 이미 실무/수납에 있으면 그 계약. 같은 계약일 수 있는 것이 있으면 새로 만들지 않고 묻는다. */
function existingContract({ contracts, taken }: Ledger, candidates: Candidate[], lead: DbSheetLead, input: Input): { contract?: ContractPayment } | McpFail {
  const date = input.contractDate;
  const live = contracts.filter((c) => !!c.row && !c.해지일);
  const names = namesOf(lead, input);
  const ofFirm = (c: ContractPayment) => names.some((n) => sameFirm(n, c.업체명));
  const ofCandidate = (c: ContractPayment) => candidates.some((m) => m.id === c.linkedMeetingId);

  const joinable = live.filter((c) => c.계약일 === date && (ofCandidate(c) || (isManualContractLink(c.linkedMeetingId) && ofFirm(c))));
  const exact = joinable.filter((c) => sameName(c.업체명, input.company));
  const found = exact.length ? exact : joinable;
  if (found.length > 1) {
    return mcpFail("conflict", `그날 이 업체 계약이 실무/수납에 ${found.length}건 있어 어느 계약인지 정할 수 없어요. 경영일지 실무/수납에서 확인해 주세요.`, { contracts: found.map(contractBrief) });
  }
  if (found[0]) return { contract: found[0] };

  const onDay = contracts.filter((c) => c.계약일 === date && ofFirm(c));
  if (onDay.some((c) => c.해지일)) return mcpFail("conflict", "그날 이 업체 계약은 해지돼 있어요. 다시 계약했으면 leadId 없이 넣어 주세요.", { contracts: onDay.map(contractBrief) });
  if (onDay.length) {
    return mcpFail("duplicate", `그날 이 업체 계약이 이미 실무/수납에 있어요. ${STUCK}.`, { contracts: onDay.map(contractBrief) });
  }
  // 이 업체에는 아직 이어진 계약이 없다 — 같은 업체 계약이나, 이름만 다르게 넣었을 수 있는 계약이면 먼저 묻는다.
  const near = live.filter((c) => {
    if (ofCandidate(c) || ofFirm(c)) return true;
    const twin = c.계약일 === date && c.수임비 === input.fee;
    const alike = names.some((n) => similar(n, c.업체명));
    // 이미 다른 DB 업체의 계약이면 날짜·금액이 우연히 같을 수 있다 — 이름까지 비슷할 때만 묻는다.
    return taken.has(meetingIdFromLink(c.linkedMeetingId) ?? "") ? twin && alike : twin || alike;
  });
  if (near.length) {
    return mcpFail("duplicate", `이 업체 것일 수 있는 계약이 이미 실무/수납에 있어요(${near.map((c) => `${c.업체명} ${c.계약일}`).join(", ")}). 같은 계약인지 사용자에게 물어 주세요. ${
      near.some((c) => canJoin(c, lead, taken)) ? "같은 계약이면 contractDate 와 company 에 그 계약의 날짜와 이름을 넣어 다시 불러 주세요" : `같은 계약이면 새로 넣지 마세요(${STUCK})`
    }. 따로 새로 한 계약이면 leadId 없이 먼저 넣은 뒤 같은 값에 leadId 를 더해 다시 불러 주세요.`, { contracts: near.map(contractBrief) });
  }
  return {};
}

/** 말없이 계약으로 바꾸는 미팅은 계약일과 그 앞 60일까지 — 앞으로 잡힌 미팅과 오래전에 끝난 미팅은 그대로 두고 계약일에 새로 만든다. */
const SIGNED_WITHIN_DAYS = 60;

/** 계약으로 바꿀 이 업체의 미팅 — DB 에 이어진 것, 없으면 일정의 같은 업체 미팅(link: 끝에 DB 와 이어야 함). 없으면 null(left = 일정에 그대로 두는 이 업체 미팅의 날짜). */
async function meetingToSign(
  mctx: MeetingCtx, { contracts, taken }: Ledger, candidates: Candidate[], lead: DbSheetLead, input: Input, existing: ContractPayment | undefined,
): Promise<{ meeting: Meeting | null; link: boolean; left: string[] } | McpFail> {
  const signed = new Set(contracts.map((c) => meetingIdFromLink(c.linkedMeetingId)));
  if (lead.meetingId) {
    const meeting = await getMeetingRecord(mctx, lead.effectiveMeetingId ?? lead.meetingId);
    if (!meeting || meeting.상태 === "취소" || meeting.상태 === "변경" || !meeting.미팅날짜.trim()) {
      const why = !meeting ? "지워졌어요" : meeting.미팅날짜.trim() ? `「${meeting.상태}」 상태예요` : "날짜가 비어 있어요";
      return mcpFail("conflict", `이 업체에 이어진 미팅이 ${why}. 경영일지에서 그 미팅을 되돌린 뒤 다시 부르거나, leadId 없이 넣어 주세요(실무/수납에만 들어가고 DB 목록과는 안 이어져요).`);
    }
    if (meeting.미팅날짜.trim() === input.contractDate) return { meeting, link: false, left: [] };
    // 계약한 날 이 업체의 다른 미팅이 따로 있으면 어느 미팅에서 계약했는지 사람이 정한다.
    const others = (await findMeetingsByDateRecord(mctx, input.contractDate, "meeting")).filter((m) =>
      m.상태 !== "취소" && m.상태 !== "변경" && !taken.has(m.id) && !signed.has(m.id) && namesOf(lead, input).some((n) => sameFirm(n, m.업체명)));
    if (!others.length) return { meeting, link: false, left: [] };
    return mcpFail("conflict", `이 업체에는 ${meeting.미팅날짜} 미팅이 이어져 있는데, 계약일 ${input.contractDate} 에도 이 업체 미팅이 따로 있어요. 어느 미팅에서 계약했는지 사용자에게 물어 주세요. ${
      existing ? "이미 넣은 계약은 경영일지 실무/수납에서 그 미팅과 이어 주세요."
        : "그날 미팅이면 meeting_result 에 그 meetingId 와 계약을 넣고(실무/수납에 들어가요. DB 목록의 이 업체는 지금 미팅에 그대로 이어져 있어요), 이어진 미팅이면 그날 미팅을 일정에서 취소한 뒤 다시 불러 주세요."}`,
      { meetings: [meeting, ...others].map((m) => ({ meetingId: m.id, meetingDate: m.미팅날짜, status: m.상태, linkedToCompany: m.id === meeting.id })) });
  }
  const joined = candidates.filter((m) => m.id === existing?.linkedMeetingId);
  const free = candidates.filter((m) => !signed.has(m.id) && m.meetingDate.trim());
  const since = fmtISO(addDays(parseISO(input.contractDate), -SIGNED_WITHIN_DAYS));
  const recent = free.filter((m) => m.meetingDate >= since && m.meetingDate <= input.contractDate);
  const onDay = recent.filter((m) => m.meetingDate === input.contractDate);
  const picks = [joined, onDay, recent].find((list) => list.length) ?? [];
  if (picks.length > 1) {
    return mcpFail("conflict", "일정에 같은 업체의 미팅이 여럿이에요. 경영일지 DB 목록에서 이 업체의 미팅을 하나 이어 준 뒤 다시 불러 주세요.",
      { meetings: picks.map((m) => ({ meetingId: m.id, meetingDate: m.meetingDate, status: m.state })) });
  }
  const meeting = picks[0] ? await getMeetingRecord(mctx, picks[0].id) : null;
  return { meeting, link: !!meeting, left: meeting ? [] : free.map((m) => m.meetingDate) };
}

/** 이 업체의 업체정보가 적힌 곳과 적은 시각 — 무엇이든 쓰기 전에 읽는다. */
async function infoSources(email: string, ctx: DbSheetContext, lead: DbSheetLead, contract: ContractPayment | undefined, meeting: Meeting | null): Promise<InfoSource[]> {
  const card = contract && { tab: "company_archive", rowKey: contractRef(contract.계약일, contract.업체명) };
  const met = meeting && { tab: "meetings", rowKey: meeting.id };
  const at = await readRowsUpdatedAt(ctx.spreadsheetId, [card, met].filter((r) => !!r));
  const metAt = met ? at[`meetings:${met.rowKey}`] : null;
  return [
    { info: contract ? await cardInfo(email, ctx, contract) : null, at: card ? at[`company_archive:${card.rowKey}`] : null },
    // DB 목록은 미팅이 이어져 있으면 그 미팅의 업체정보를 보여 준다.
    ...(lead.meetingId ? [] : [{ info: meeting?.업체정보, at: metAt }]),
    { info: lead.contact.ci, at: lead.meetingId ? metAt : await readDbSheetLeadInfoAt(ctx.spreadsheetId, lead.id) },
  ];
}

/** 실무/수납 카드에 업체정보가 비어 있으면 적는다. false = 못 읽었거나 못 적었다(적힌 것을 덮지 않게 못 읽으면 적지 않는다). */
async function fillCard(ctx: DbSheetContext, key: { 계약일: string; 업체명: string }, 업체정보: CompanyInfo): Promise<boolean> {
  try {
    if (hasCompanyInfo(업체정보) && !(await contractInfo(ctx, key))) await upsertCompanyInfoArchive(ctx.spreadsheetId, { ...key, 업체정보 }, { syncDb: true });
    return true;
  } catch { return false; }
}

/** 이어진 것이 DB 목록에 보이나 — 시트가 붙은 계정은 계약 줄이 DB 에 조금 늦게 들어와 잠깐 다시 본다. */
async function linkedLead(ctx: DbSheetContext, leadId: string, row: number): Promise<DbSheetLead | undefined> {
  for (let left = 5; ; left--) {
    const lead = (await loadDbSheet(ctx).catch(() => [])).find((l) => l.id === leadId); // 저장은 끝났다 — 못 읽어도 실패로 만들지 않는다
    if (lead?.contractRow === row) return lead;
    if (!left) return undefined;
    await new Promise((r) => setTimeout(r, 200));
  }
}

export async function contractForLead(email: string, ctx: DbSheetContext, leadId: string, input: Input): Promise<McpToolResult> {
  const date = input.contractDate;
  if (!isValidISODate(date)) return mcpFail("invalid_input", `contractDate 가 없는 날짜예요: ${date}`);
  const mctx = await meetingCtx(email);
  const contracts = await settledContracts(email, ctx.spreadsheetId);
  if (isMcpFail(contracts)) return contracts;
  const leads = await loadDbSheet(ctx);
  const lead = leads.find((l) => l.id === leadId);
  if (!lead) return mcpFail("not_found", NOT_MINE);
  if (lead.contractRow) {
    // 지난번에 계약은 이었는데 업체정보 사본만 못 적고 끝났으면 여기서 채운다.
    const cp = contracts.find((c) => c.row === lead.contractRow);
    if (cp) await fillCard(ctx, cp, lead.contact.ci);
    return mcpFail("duplicate", "이미 계약이 이어진 업체예요. company_detail 로 확인해 주세요. 따로 새로 한 계약이면 leadId 없이 넣어 주세요.", { contractRow: lead.contractRow });
  }
  if (lead.stage === "계약해지") return mcpFail("conflict", "이 업체와 이어진 계약은 해지돼 있어요. 다시 계약했으면 leadId 없이 넣어 주세요.");
  const ledger: Ledger = { contracts, taken: new Set(leads.flatMap((l) => [l.meetingId, l.effectiveMeetingId, ...(l.meetingLineageIds ?? [])]).filter((id) => !!id) as string[]) };
  const asked = otherName(ledger, lead, input);
  if (asked) return asked;
  const candidates = lead.meetingId ? [] : (await loadDbSheetMeetingCandidates(ctx, lead.id))
    .filter((m) => m.state !== "변경" && namesOf(lead, input).some((n) => sameFirm(n, m.company)));
  const known = existingContract(ledger, candidates, lead, input);
  if (isMcpFail(known)) return known;
  const existing = known.contract;
  const found = await meetingToSign(mctx, ledger, candidates, lead, input, existing);
  if (isMcpFail(found)) return found;

  try {
    const sources = await infoSources(email, ctx, lead, existing, found.meeting);
    const 업체정보 = mergeCompanyInfo(sources, infoToday());
    const lost = leftOut(업체정보, sources.map((s) => s.info));
    const today = todayKST();
    const booking: Booking = { reservedOn: date < today ? date : today, meetingDate: date, time: "09:00", place: 업체정보.소재지.trim().slice(0, 200) || "장소 미정", note: "" };
    const booked = found.meeting ? null : await reserve(ctx, { ...lead, contact: { ...lead.contact, ci: 업체정보 } }, booking);
    const m = found.meeting ?? (await getMeetingRecord(mctx, booked!.lead.meetingId!))!;
    // 계약을 만들기 전에 되돌린다 — 그 전에 끊겼으면, 다시 부를 때 이어져 있는 「지난번에 여기서 만든 미팅」을 보고 마저 한다.
    if (booked) await keepLastContact(ctx, booked.lead, booking.reservedOn, lead.contact.date);
    else if (lead.meetingId && m.예약일 === booking.reservedOn && m.미팅날짜 === date && m.미팅시간 === booking.time) await keepLastContact(ctx, lead, booking.reservedOn);
    const failures: string[] = [];
    let row = existing?.row ?? 0;
    const key = existing ? { 계약일: existing.계약일, 업체명: existing.업체명 } : { 계약일: date, 업체명: stripRescheduleMark(m.업체명) };
    if (existing) {
      const linked = existing.linkedMeetingId === m.id;
      await patchMeetingRecord(mctx, m.id, linked ? { 업체정보 } : { 상태: "계약", 계약여부: true, 수임비: existing.수임비, 업체명: existing.업체명, 업체정보 });
      await upsertCompanyInfoArchive(ctx.spreadsheetId, { ...key, 업체정보 }, { syncDb: true });
      if (!linked) {
        failures.push(...(await linkMeetingToContract(email, { row, meetingId: m.id, 업체명: existing.업체명, 수임비: existing.수임비, 업체정보, keepDate: true })).failures);
      }
    } else {
      if (!booked) await patchMeetingRecord(mctx, m.id, { 업체정보 });
      row = (await contractMeeting(email, m, input.fee, "", date)).row;
      // addFromContract 는 업체정보 사본을 못 적어도 계약을 살리려고 넘어간다 — 비었으면 한 번 더 적고, 그래도 안 되면 알린다.
      if (!(await fillCard(ctx, key, 업체정보))) failures.push("업체정보");
    }
    if (found.link) await executeDbSheet(ctx, { action: "link-meeting", id: lead.id, revision: lead.revision, meetingId: m.id });

    const after = await linkedLead(ctx, leadId, row);
    const fee = existing ? existing.수임비 : input.fee;
    const warning = [
      failures.length ? `다 옮기지 못한 것이 있어요: ${failures.join(" · ")}. 경영일지 실무/수납에서 확인해 주세요.` : "",
      after ? "" : "실무/수납에는 넣었지만 DB 목록에는 아직 안 보여요. 잠시 뒤 company_detail 로 확인해 주세요.",
    ].filter(Boolean).join(" ");
    const counted = booked ? [booked.impact.contacts && `컨택 ${booked.impact.contacts}`, booked.impact.meetings && `미팅예약 ${booked.impact.meetings}`].filter(Boolean) : [];
    return {
      ok: true,
      data: {
        summary: [
          `${key.업체명} · 계약일 ${date} · 수임비 ${won(fee)} — ${existing ? "이미 있던 계약을 DB 업체와 이었어요" : booked ? "실무/수납에 넣고 DB 업체와 이었어요" : `${m.미팅날짜} ${m.미팅시간} 미팅을 계약으로 바꾸고 실무/수납에 넣었어요`}.`,
          existing && existing.수임비 !== input.fee ? "수임비는 실무/수납에 적혀 있던 금액 그대로예요." : "",
          booked ? `잡힌 미팅이 없어 계약일에 하나 만들었어요(${booking.time} · ${booking.place}${counted.length ? ` · ${counted.join(" · ")}건이 함께 늘었어요` : ""}). 다르면 일정에서 고쳐 주세요.` : "",
          found.left.length ? `일정에 따로 있는 이 업체 미팅(${found.left.join(", ")})은 그대로 뒀어요.` : "",
          lost.note,
        ].filter(Boolean).join(" "),
        saved: { company: key.업체명, contractDate: date, fee, contractRow: row, fromMeeting: !booked, leadId, stage: after?.stage ?? "" },
        ...(lost.replaced.length ? { replaced: lost.replaced } : {}),
        ...(warning ? { warning } : {}),
        openUrl: `${appBaseUrl()}/payment`,
      },
    };
  } catch (e) {
    if (e instanceof ContractLinkError) return mcpFail("conflict", e.message);
    return dbSheetFail(e);
  }
}

/** 이어진 미팅이 없어졌거나 살아 있지 않은 업체 — meetingToSign 이 거절한다. */
const NO_LIVE_MEETING = new Set<string>([DB_SHEET_MEETING_DELETED, DB_SHEET_MEETING_STAGE.취소, DB_SHEET_MEETING_STAGE.변경]);

/** 방금 넣은 계약과 이을 DB 업체 — 같은 업체이고 정말 이을 수 있는 곳이 하나일 때만. 자동으로 잇지 않는다. 계약은 이미 저장됐으니 못 읽어도 실패로 만들지 않는다. */
export async function linkCandidate(ctx: DbSheetContext, company: string, meetingId?: string): Promise<Record<string, unknown>> {
  const near = (await loadDbSheet(ctx).catch(() => []))
    // 미팅에서 나온 계약은 아직 미팅이 없는 업체에만 이을 수 있다(한 업체에 미팅 하나).
    .filter((l) => !l.contractRow && l.stage !== "계약해지" && !NO_LIVE_MEETING.has(l.stage) && !(meetingId && l.meetingId) && sameFirm(l.company, company));
  const lead = near.length === 1 ? near[0]! : null;
  return lead ? {
    linkCandidate: { leadId: lead.id, company: lead.company, dbDate: lead.date, stage: lead.stage },
    next: "같은 업체로 보이는 DB 업체가 있는데 아직 이 계약과 안 이어졌어요. 같은 업체인지 사용자에게 묻고, 맞으면 같은 contractDate·company·fee 에 leadId 를 더해 add_contract 를 다시 부르세요(새 계약이 생기지 않아요).",
  } : {};
}
