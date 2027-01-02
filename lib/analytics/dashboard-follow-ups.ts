/** Pure follow-up rules shared by the dashboard and its acceptance tests. */
import { isGrantTodo, todoSlotOf } from "./todo-slot";
import { contractRef, normalizeContractRef, sameContractRef } from "@/util/contract-ref";
import type { ContractPayment, Meeting, PaymentSlot, Todo } from "@/types";
import { dbSheetResultLabel, isDbSheetFollowUpResult, isDbSheetParkedStage, type DbSheetLead } from "@/types/db-sheet";
import { addDays, diffDays, fmtISO, isValidISODate, parseISO } from "@/util/week";
import { normalizeInstitution } from "@/util/institution-match";
import { activeWorkContracts, isSlotClosed, slotHasData } from "./payment-work-status";
import { isShortWaitSlot, progressPct, slotOf, slotsOf, type SlotNo } from "./contract-slots";
import { isLongTermContract } from "./long-term";

export const STALL_DAYS = 7;
export const UPCOMING_DAYS = 7;
/** Legacy calendar helper only. Dashboard uses the unbounded pending-meetings endpoint. */
export const UNRESULTED_LOOKBACK_DAYS = 30;
export type FollowUpKind = "initial" | "overdue" | "today" | "meeting" | "recontact" | "stalled" | "upcoming";
export const FOLLOW_UP_KINDS: readonly FollowUpKind[] = ["initial", "overdue", "today", "meeting", "recontact", "stalled", "upcoming"];
/** 1.5·2 는 STEP 2 DB관리로 합쳤다(2026-11-07) — 첫 연락·재연락은 kind 로 나뉜다. */
export type FollowUpStep = "2" | "3" | "4";
export type FollowUpGroup = "today" | "overdue" | "long-overdue" | "upcoming" | "unknown";
export interface FollowUpItem {
  key: string; kind: FollowUpKind; step: FollowUpStep; group: FollowUpGroup;
  title: string; company: string; detail: string; badge: string; href: string;
  dueISO: string | null; overdueDays: number | null; action: string; reasons: string[];
  facts: Array<{ label: string; value: string }>; slot?: SlotNo;
  /** 조건 대기·단기관리 진행건 — 세기는 하되 목록 맨 뒤로(2026-10-23 belie). */
  deferred?: boolean;
}
export type FollowUpCounts = Record<FollowUpKind, number>;
const shiftISO = (iso: string, days: number) => fmtISO(addDays(parseISO(iso), days));
const daysBetween = (later: string, earlier: string) => diffDays(parseISO(later), parseISO(earlier));
const contractRefOf = (cp: ContractPayment) => contractRef(cp.계약일, cp.업체명);
/** 오늘 챙길 일 대상 계약 — 숨김·해지·장기관리 업체는 뺀다(장기관리: long-term.ts). */
const followUpContracts = (contracts: ContractPayment[]) => activeWorkContracts(contracts).filter(cp => !isLongTermContract(cp));
const WAIT_REASON = "조건 대기(단기관리)";
const visibleSlots = (cp: ContractPayment): SlotNo[] => {
  const populated = slotsOf(cp).filter(([, slot]) => slotHasData(slot)).map(([n]) => n);
  return populated.length ? populated : [1];
};
function timing(due: string | null, today: string) {
  const dueISO = due && isValidISODate(due) ? due : null;
  const overdueDays = dueISO ? daysBetween(today, dueISO) : null;
  const group: FollowUpGroup = overdueDays === null ? "unknown" : overdueDays < 0 ? "upcoming" : overdueDays === 0 ? "today" : overdueDays >= STALL_DAYS ? "long-overdue" : "overdue";
  const badge = overdueDays === null ? "날짜 확인" : overdueDays === 0 ? "오늘" : `D${overdueDays > 0 ? "+" : "-"}${String(Math.abs(overdueDays)).padStart(2, "0")}`;
  return { dueISO, overdueDays, group, badge };
}
function item(base: Omit<FollowUpItem, "dueISO" | "overdueDays" | "group" | "badge" | "company">, due: string | null, today: string): FollowUpItem {
  return { ...base, company: base.title, ...timing(due, today) };
}
export function compareFollowUpUrgency(a: FollowUpItem, b: FollowUpItem): number {
  const rank: Record<FollowUpGroup, number> = { "long-overdue": 0, overdue: 1, today: 2, unknown: 3, upcoming: 4 };
  // 조건 대기·단기관리는 어떤 급한 정도보다도 뒤.
  return Number(Boolean(a.deferred)) - Number(Boolean(b.deferred)) || rank[a.group] - rank[b.group] || (a.dueISO ?? "9999").localeCompare(b.dueISO ?? "9999") || a.key.localeCompare(b.key);
}
export interface TodoFollowUps { overdue: FollowUpItem[]; today: FollowUpItem[]; upcoming: FollowUpItem[]; unlinked: number }
/** 기록의 진행건 — 번호가 있으면 그대로, 옛 기록은 기관이 한 진행건에만 맞을 때만(정본: todo-slot). */
function slotForTodo(cp: ContractPayment, todo: Todo): SlotNo | undefined {
  const { slot, ambiguous } = todoSlotOf(cp, todo);
  return slot && !ambiguous ? slot : undefined;
}
export function buildTodoFollowUps(todos: Todo[], contracts: ContractPayment[], today: string): TodoFollowUps {
  const byRef = new Map(contracts.map(cp => [contractRefOf(cp), cp]));
  const active = new Set(followUpContracts(contracts));
  const out: TodoFollowUps = { overdue: [], today: [], upcoming: [], unlinked: 0 };
  const seen = new Set<string>();
  for (const t of [...todos].sort((a, b) => a.예정일자.localeCompare(b.예정일자) || (a.예정시각 || "99").localeCompare(b.예정시각 || "99"))) {
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    if ((t.기록종류 ?? "todo") !== "todo" || t.완료여부 || t.type === "일반" || !isValidISODate(t.예정일자) || t.예정일자 > shiftISO(today, UPCOMING_DAYS)) continue;
    const cp = byRef.get(normalizeContractRef(t.contractRef));
    if (cp && !active.has(cp)) continue;
    if (!cp || cp.row == null) { out.unlinked++; continue; }
    // 공고 할 일(맞춤공고 「할 일로 담기」)은 업체 단위 — 진행건이 끝났어도·없어도 챙긴다.
    const grant = isGrantTodo(t);
    const slot = grant ? undefined : slotForTodo(cp, t);
    if (!grant && (slot ? isSlotClosed(slotOf(cp, slot), today) : visibleSlots(cp).every(n => isSlotClosed(slotOf(cp, n), today)))) continue;
    const kind = t.예정일자 < today ? "overdue" : t.예정일자 === today ? "today" : "upcoming";
    const deferred = grant ? false : slot ? isShortWaitSlot(slotOf(cp, slot)) : visibleSlots(cp).every(n => isSlotClosed(slotOf(cp, n), today) || isShortWaitSlot(slotOf(cp, n)));
    out[kind].push(item({ key: `todo:${t.id}`, kind, step: "4", slot, ...(deferred ? { deferred } : {}),
      title: t.업체명.trim() || cp.업체명 || t.제목,
      detail: [t.제목, normalizeInstitution(t.institutionRef), t.예정시각].filter(Boolean).join(" · "),
      action: t.제목, reasons: [grant ? "공고 신청 준비" : "미완료 할 일", ...(!slot && !grant ? ["연결 진행건 확인 필요"] : []), ...(deferred ? [WAIT_REASON] : [])], facts: [{ label: "예정일", value: t.예정일자 }, { label: "진행", value: slot ? String(slot) : grant ? "업체" : "확인 필요" }],
      href: grant ? `/payment?row=${cp.row}` : `/payment?row=${cp.row}${slot ? `&slot=${slot}` : ""}&focus=${encodeURIComponent(t.id)}`,
    }, t.예정일자, today));
  }
  return out;
}
/** Kept for other calendar consumers, never used to limit pending follow-ups. */
export function meetingLookbackMonths(today: string): string[] {
  const from = parseISO(shiftISO(today, -UNRESULTED_LOOKBACK_DAYS)), to = parseISO(shiftISO(today, -1));
  const months: string[] = [];
  for (let y = from.getFullYear(), m = from.getMonth(); y < to.getFullYear() || (y === to.getFullYear() && m <= to.getMonth());) {
    months.push(`${y}-${String(m + 1).padStart(2, "0")}`); m++; if (m === 12) { m = 0; y++; }
  }
  return months;
}
/** 당일·아직 결과를 물을 때가 아닌 미팅 — 알림 문구가 이 이유로 구분한다. */
export const TODAY_MEETING_REASON = "오늘 미팅 예정";
/** 서울 지금 시각 HH:MM — 당일 미팅이 끝났는지 볼 때만 쓴다. */
export function nowKSTClock(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
}
/** 결과를 물어도 되는 미팅인가 — 지난 날짜, 또는 오늘이면 시작 3시간 뒤부터(belie 2026-10-25). 시간을 모르면 오늘은 묻지 않는다. */
export const MEETING_RESULT_AFTER_MIN = 180;
export function meetingResultDue(date: string, time: string, today: string, nowHHMM?: string): boolean {
  if (date < today) return true;
  if (date > today || !nowHHMM || !/^\d{2}:\d{2}$/.test(time) || !/^\d{2}:\d{2}$/.test(nowHHMM)) return false;
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return min(nowHHMM) >= min(time) + MEETING_RESULT_AFTER_MIN;
}
export function buildUnresultedMeetings(meetings: Meeting[], today: string, nowHHMM?: string): FollowUpItem[] {
  const seen = new Set<string>();
  return meetings.filter(m => {
    if (seen.has(m.id)) return false; seen.add(m.id);
    return m.상태 === "예약" && isValidISODate(m.미팅날짜) && m.미팅날짜 <= shiftISO(today, UPCOMING_DAYS);
  }).sort((a, b) => a.미팅날짜.localeCompare(b.미팅날짜) || a.미팅시간.localeCompare(b.미팅시간)).map(m => item({
    key: `meeting:${m.id}`, kind: "meeting", step: "3", title: m.업체명.replace(/^\(변경\)\s*/, ""),
    detail: [m.미팅날짜, m.미팅시간, m.장소.trim()].filter(Boolean).join(" · "),
    // 당일 미팅은 끝나기 전까지 「오늘 미팅」 — 아침부터 결과를 묻지 않는다(belie 2026-10-25).
    ...(meetingResultDue(m.미팅날짜, m.미팅시간, today, nowHHMM) ? { action: "미팅 결과 입력", reasons: ["미팅 결과 미입력"] }
      : m.미팅날짜 === today ? { action: "오늘 미팅", reasons: [TODAY_MEETING_REASON] } : { action: "미팅 준비", reasons: ["미팅 예정"] }),
    facts: [{ label: "미팅일", value: m.미팅날짜 }, { label: "시간", value: m.미팅시간 }],
    href: `/schedule?date=${m.미팅날짜}&focus=${encodeURIComponent(m.id)}`,
  }, m.미팅날짜, today));
}
/** 완료·취소로 끝난 미팅의 다음 할 일 줄인가 — 미팅 창에서 고른 날(다음날짜)에 뜨고, 이어 잡은 미팅이 있으면 안 뜬다(2026-12-27 belie 승인). */
export const isNextStepItem = (i: Pick<FollowUpItem, "key">) => i.key.startsWith("next:");
/** 이어 잡은 미팅이 있는 것은 부르는 쪽(loadFollowUpView)이 미팅 전체를 보고 이미 뺐다. */
export function buildNextSteps(meetings: Meeting[], today: string): FollowUpItem[] {
  return meetings.filter(m => (m.상태 === "완료" || m.상태 === "취소") && !!m.다음할일 && isValidISODate(m.다음날짜 ?? "") && m.다음날짜! <= shiftISO(today, UPCOMING_DAYS)).map(m => item({
    key: `next:${m.id}`, kind: "recontact", step: "3", title: m.업체명.replace(/^\(변경\)\s*/, ""), detail: "", action: m.다음할일!, reasons: ["미팅 뒤 답 확인"],
    facts: [{ label: "상태", value: m.다음꼬리 || m.상태 }, { label: "미팅일", value: m.미팅날짜 }],
    href: `/schedule?date=${m.미팅날짜}&focus=${encodeURIComponent(m.id)}`,
  }, m.다음날짜!, today)).sort(compareFollowUpUrgency);
}
/** 미팅이 연결됐거나(STEP 3 가 챙김) 계약·해지·장기관리·진행종료인 DB 는 다시 연락할 대상이 아니다. */
export function leadIsActive(lead: DbSheetLead) { return !lead.meetingId && lead.funnel !== "계약" && lead.stage !== "계약해지" && !isDbSheetParkedStage(lead.stage); }
function leadItem(lead: DbSheetLead, today: string, initial: boolean, due: string | null, reason: string): FollowUpItem {
  return item({ key: `lead:${lead.id}`, kind: initial ? "initial" : "recontact", step: "2",
    title: lead.company.trim() || "이름 없는 업체", detail: `${dbSheetResultLabel(lead.result)} · ${lead.channel}`,
    action: initial ? "첫 연락하기" : reason.endsWith("다음 연락일 없음") ? "다음 연락일 정하기" : "다시 연락하기",
    reasons: [reason], facts: [{ label: "유입일", value: lead.date }, { label: "연락 결과", value: dbSheetResultLabel(lead.result) }, ...(lead.first ? [{ label: "최초상담일", value: lead.first }] : []), { label: "다음 연락일", value: lead.next || "미정" }],
    href: `/db-sheet?lead=${encodeURIComponent(lead.id)}`,
  }, due, today);
}
export function buildInitialLeads(leads: DbSheetLead[], today: string): FollowUpItem[] {
  return leads.filter(l => leadIsActive(l) && l.result === "미컨택" && !l.first && !l.followUp?.lastContactDate && (!isValidISODate(l.date) || l.date <= today))
    .map(l => leadItem(l, today, true, l.date, "첫 연락 전")).sort(compareFollowUpUrgency);
}
export function buildRecontactLeads(leads: DbSheetLead[], today: string): FollowUpItem[] {
  return leads.filter(l => leadIsActive(l) && l.result !== "미컨택" && isDbSheetFollowUpResult(l.result)).flatMap(l => {
    const completed = l.followUp && l.followUp.completedGeneration === l.followUp.generation;
    if (isValidISODate(l.next) && !completed) {
      return l.next <= shiftISO(today, UPCOMING_DAYS) ? [leadItem(l, today, false, l.next, "다시 연락 예정")] : [];
    }
    if (!["부재", "컨택진행", "재통화"].includes(l.result)) return [];
    // A completed contact consumes its old reservation. A fresh reservation is a new generation.
    // 재통화는 다음 연락일을 꼭 잡아야 한다 — 안 잡았으면 최초상담일부터 지난 날수(D+N)로 오늘 챙길 일에(2026-10-25 belie).
    const since = l.result === "재통화" && isValidISODate(l.first) ? l.first : l.followUp?.lastContactDate || null;
    return [leadItem(l, today, false, since, l.result === "재통화" ? "재통화 · 다음 연락일 없음" : "다음 연락일 없음")];
  }).sort(compareFollowUpUrgency);
}
/** One row per active work slot; missing institution and missing next task are reasons on that row. */
export function buildStalledWork(contracts: ContractPayment[], todos: Todo[], today: string, stallDays = STALL_DAYS): FollowUpItem[] {
  const out: FollowUpItem[] = [];
  for (const cp of followUpContracts(contracts)) {
    for (const slot of visibleSlots(cp)) {
      const data = slotOf(cp, slot), institution = normalizeInstitution(data.진행기관);
      // 진행률 100% = 이 진행건 일은 끝났다 — 「다음 할 일 없음·N일 정체」로 다시 띄우지 않는다(belie 2026-12-12).
      if (isSlotClosed(data, today) || progressPct(data.진행률) >= 100) continue;
      const records = todos.filter(t => sameContractRef(t.contractRef, contractRefOf(cp)) && slotForTodo(cp, t) === slot && t.type !== "일반");
      const open = records.filter(t => (t.기록종류 ?? "todo") === "todo" && !t.완료여부 && isValidISODate(t.예정일자));
      const activity = records.filter(t => t.기록종류 === "history" || t.완료여부).map(t => t.예정일자)
        .filter(d => isValidISODate(d) && d <= today).sort().at(-1);
      const last = activity || (isValidISODate(cp.계약일) ? cp.계약일 : null);
      const reasons = [!institution ? "진행기관 없음" : "", !open.length ? "다음 할 일 없음" : ""].filter(Boolean);
      const stalled = last !== null && daysBetween(today, last) >= stallDays;
      // 남은 할 일이 있으면 그 할 일 줄이 챙긴다 — 진행기관이 비었다고 같은 업체를 한 줄 더 띄우지 않는다(2027-01-02, 이미 있는 계약에도 걸린다).
      if (!reasons.length || open.length) continue;
      if (stalled) reasons.push(`${stallDays}일 이상 진행 정체`);
      const deferred = isShortWaitSlot(data);
      if (deferred) reasons.push(WAIT_REASON);
      out.push(item({ key: `stalled:${cp.row ?? contractRefOf(cp)}:${slot}`, kind: "stalled", step: "4", slot, ...(deferred ? { deferred } : {}),
        title: cp.업체명, detail: [`진행 ${slot}`, institution || "기관 미정", data.진행상품.trim(), ...reasons].filter(Boolean).join(" · "),
        action: !institution ? "진행기관과 다음 할 일 확인" : "다음 할 일 정하기", reasons,
        facts: [{ label: "진행", value: String(slot) }, { label: "기관", value: institution || "미정" }, { label: activity ? "마지막 일정" : "계약일", value: last ?? "확인 필요" }],
        href: cp.row == null ? "/payment" : `/payment?row=${cp.row}&slot=${slot}`,
      }, last, today));
    }
  }
  return out.sort(compareFollowUpUrgency);
}
export function followUpTotal(counts: FollowUpCounts): number { return FOLLOW_UP_KINDS.filter(k => k !== "upcoming").reduce((sum, key) => sum + (counts[key] ?? 0), 0); }
export function followUpHeadline(counts: FollowUpCounts): string {
  if (counts.overdue) return `밀린 할 일 ${counts.overdue}건부터 정리해요`;
  if (counts.meeting) return `미팅 ${counts.meeting}건 결과를 적어 주세요`;
  if (counts.today) return `오늘 할 일 ${counts.today}건, 하나씩 끝내 봐요`;
  if (counts.initial) return `첫 연락할 DB가 ${counts.initial}곳 있어요`;
  if (counts.recontact) return `다시 연락할 고객이 ${counts.recontact}곳 있어요`;
  if (counts.stalled) return `다음 진행을 정할 일이 ${counts.stalled}건 있어요`;
  return "오늘 챙길 일이 없어요 👏";
}
export interface FollowUpSources { contracts?: ContractPayment[]; todos?: Todo[]; meetings?: Meeting[]; leads?: DbSheetLead[] }
export interface FollowUpSummary {
  groups: Record<FollowUpKind, FollowUpItem[]>; counts: FollowUpCounts; total: number; headline: string; unlinkedTodos: number;
  items: FollowUpItem[]; urgent: FollowUpItem[]; stepCounts: Record<FollowUpStep, number>; groupCounts: Record<FollowUpGroup, number>;
}
export function summarizeFollowUps(src: FollowUpSources, today: string, nowHHMM?: string): FollowUpSummary {
  const todo = src.contracts && src.todos ? buildTodoFollowUps(src.todos, src.contracts, today) : { overdue: [], today: [], upcoming: [], unlinked: 0 };
  const all = [...todo.overdue, ...todo.today, ...todo.upcoming,
    ...(src.meetings ? [...buildUnresultedMeetings(src.meetings, today, nowHHMM), ...buildNextSteps(src.meetings, today)] : []),
    ...(src.leads ? [...buildInitialLeads(src.leads, today), ...buildRecontactLeads(src.leads, today)] : []),
    ...(src.contracts && src.todos ? buildStalledWork(src.contracts, src.todos, today) : [])];
  const items = [...new Map(all.map(i => [i.key, i])).values()].sort(compareFollowUpUrgency);
  const urgent = items.filter(i => i.group !== "upcoming");
  const groups = Object.fromEntries(FOLLOW_UP_KINDS.map(k => [k, items.filter(i => k === "upcoming" ? i.group === "upcoming" : i.kind === k && i.group !== "upcoming")])) as Record<FollowUpKind, FollowUpItem[]>;
  const counts = Object.fromEntries(FOLLOW_UP_KINDS.map(k => [k, groups[k].length])) as FollowUpCounts;
  const stepCounts = Object.fromEntries((["2", "3", "4"] as const).map(step => [step, urgent.filter(i => i.step === step).length])) as Record<FollowUpStep, number>;
  const groupCounts = Object.fromEntries((["today", "overdue", "long-overdue", "upcoming", "unknown"] as const).map(group => [group, items.filter(i => i.group === group).length])) as Record<FollowUpGroup, number>;
  return { groups, counts, total: urgent.length, headline: followUpHeadline(counts), unlinkedTodos: todo.unlinked, items, urgent, stepCounts, groupCounts };
}
/** 밀림·7일 넘게 밀림(옛 이름 경과·장기누락)이 한 건이라도 있으면 카드 테두리를 움직여 강조한다(오늘·예정·날짜 확인만 있으면 정지). */
export function hasOverdueFollowUps(items: readonly FollowUpItem[]): boolean {
  return items.some(i => i.group === "overdue" || i.group === "long-overdue");
}
/** 좌하단 빠른 보기 — 대시보드 전체 숫자와 같은 범위(예정 제외)를 긴급순으로 자른다. */
export function topUrgentFollowUps(items: readonly FollowUpItem[], limit = 5): { top: FollowUpItem[]; rest: number; total: number } {
  const urgent = items.filter(i => i.group !== "upcoming").sort(compareFollowUpUrgency);
  return { top: urgent.slice(0, limit), rest: Math.max(0, urgent.length - limit), total: urgent.length };
}
/** 옛 「N일 미처리」 표기도 D+N 으로 맞춘다(표·빠른 보기 공통). */
export function followUpBadgeLabel(badge: string): string {
  return badge.replace(/^(\d+)일 미처리$/, "D+$1");
}
