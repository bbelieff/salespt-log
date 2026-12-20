/**
 * 조직 관리 「현황」 탭(ADR-0046) 순수 계산 — 서버가 준 사람마다의 숫자를 보는 범위(조직 전체·내 담당·부서)로
 * 골라 더하고, 챙길 사람·정렬·날짜 글자·화면 순서 저장값을 만든다. 날짜는 모두 "YYYY-MM-DD"(KST 날짜)이고
 * UTC 자정으로만 계산한다(시간대 어긋남 없음). 주차 계산은 여기서 하지 않는다(정본 lib/util/week.ts — 서버가 한다).
 * lib/util 은 import 0 계약이라 사람 모양은 구조 타입으로 받는다(= @/types OrgDashPerson).
 */

/** 퍼널 다섯 칸(= @/types DashFunnel). */
export interface DashFunnel {
  db: number;
  contact: number;
  planned: number;
  done: number;
  contract: number;
}

/** 계산에 쓰는 사람 모양(= @/types OrgDashPerson). */
export interface DashPerson {
  key: string;
  name: string;
  department: string;
  managerKey: string;
  connected: boolean;
  funnel: DashFunnel;
  revenue: number;
  channels: Record<string, { db: number; contract: number }>;
  weeks: { done: number; contract: number }[];
  thisWeek: number[];
  lastISO: string;
  openMeetings: string[];
  overdueTodos: string[];
}

const DAY_MS = 86_400_000;
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const DOW = ["일", "월", "화", "수", "목", "금", "토"] as const;

export const isISODate = (s: string): boolean => ISO_RE.test(s);
const ms = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
export const addDaysISO = (iso: string, n: number): string => new Date(ms(iso) + n * DAY_MS).toISOString().slice(0, 10);
/** b − a (날 수). */
export const daysBetweenISO = (a: string, b: string): number => Math.round((ms(b) - ms(a)) / DAY_MS);
export const mdOf = (iso: string): string => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
/** 「금 18」 */
export const dayLabelOf = (iso: string): string => `${DOW[new Date(ms(iso)).getUTCDay()]} ${Number(iso.slice(8, 10))}`;

/** 이만큼 넘게 기록이 없으면 챙길 사람. */
export const NO_RECORD_DAYS = 7;

// ── 보는 범위 ────────────────────────────────────────────────

/** all = 조직 전체 · mine = 내 담당 · dept = 그 부서("" = 부서 없음). */
export type OrgDashScope = { kind: "all" } | { kind: "mine" } | { kind: "dept"; dept: string };

export const sameScope = (a: OrgDashScope, b: OrgDashScope): boolean =>
  a.kind === b.kind && (a.kind !== "dept" || (b.kind === "dept" && a.dept === b.dept));

export function peopleInScope<T extends DashPerson>(people: readonly T[], scope: OrgDashScope, meKey = ""): T[] {
  if (scope.kind === "all") return [...people];
  if (scope.kind === "mine") return meKey ? people.filter((p) => p.managerKey === meKey) : [];
  return people.filter((p) => p.department === scope.dept);
}

/** 부서 이름 가나다, 부서 없음은 맨 뒤. */
export function departmentsOf(people: readonly DashPerson[]): string[] {
  return [...new Set(people.map((p) => p.department))].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b, "ko")));
}

/** 범위 칩 — 조직 전체 · 내 담당(있을 때) · 부서마다(이름 있는 부서가 있을 때만, 부서 없음 포함). */
export function scopeChips(people: readonly DashPerson[], meKey: string): { scope: OrgDashScope; label: string; count: number }[] {
  const out: { scope: OrgDashScope; label: string; count: number }[] = [{ scope: { kind: "all" }, label: "조직 전체", count: people.length }];
  const mine = peopleInScope(people, { kind: "mine" }, meKey).length;
  if (mine > 0) out.push({ scope: { kind: "mine" }, label: "내 담당", count: mine });
  const depts = departmentsOf(people);
  if (depts.some(Boolean)) {
    for (const d of depts) out.push({ scope: { kind: "dept", dept: d }, label: d || "부서 없음", count: people.filter((p) => p.department === d).length });
  }
  return out;
}

// ── 더하기 ───────────────────────────────────────────────────

export function sumFunnel(people: readonly DashPerson[]): DashFunnel {
  const f: DashFunnel = { db: 0, contact: 0, planned: 0, done: 0, contract: 0 };
  for (const p of people) {
    f.db += p.funnel.db;
    f.contact += p.funnel.contact;
    f.planned += p.funnel.planned;
    f.done += p.funnel.done;
    f.contract += p.funnel.contract;
  }
  return f;
}

export const sumRevenue = (people: readonly DashPerson[]): number => people.reduce((s, p) => s + p.revenue, 0);

/** 비율(%) 정수 — 분모가 0이면 null(화면에 「—」). */
export const pct = (n: number, d: number): number | null => (d > 0 ? Math.round((n / d) * 100) : null);
/** 소수 한 자리 % — 채널 전환율처럼 작은 값. */
export const pct1 = (n: number, d: number): number | null => (d > 0 ? Math.round((n / d) * 1000) / 10 : null);

export interface ChannelRow<C extends string = string> {
  channel: C;
  db: number;
  contract: number;
}

/** 채널마다 DB·계약 — channels = 채널 순서(@/types CHANNEL_ORDER). */
export function channelRows<C extends string>(people: readonly DashPerson[], channels: readonly C[]): ChannelRow<C>[] {
  return channels.map((channel) => ({
    channel,
    db: people.reduce((s, p) => s + (p.channels[channel]?.db ?? 0), 0),
    contract: people.reduce((s, p) => s + (p.channels[channel]?.contract ?? 0), 0),
  }));
}

export interface DeptRow {
  dept: string;
  count: number;
  done: number;
  contract: number;
  revenue: number;
}

export function deptRows(people: readonly DashPerson[]): DeptRow[] {
  return departmentsOf(people).map((dept) => {
    const ps = people.filter((p) => p.department === dept);
    const f = sumFunnel(ps);
    return { dept, count: ps.length, done: f.done, contract: f.contract, revenue: sumRevenue(ps) };
  });
}

/** 주마다 미팅 완료·계약 합. */
export function weekTotals(people: readonly DashPerson[], weeks: number): { done: number; contract: number }[] {
  return Array.from({ length: weeks }, (_, i) => ({
    done: people.reduce((s, p) => s + (p.weeks[i]?.done ?? 0), 0),
    contract: people.reduce((s, p) => s + (p.weeks[i]?.contract ?? 0), 0),
  }));
}

export interface WeekDayRow {
  iso: string;
  label: string;
  count: number;
  /** 그날 미팅이 있는 사람 — 많은 순, 같으면 가나다. */
  who: { key: string; name: string; count: number }[];
}

/** 이번 주(금~목) 날마다 — 몇 건, 누구. */
export function weekDayRows(people: readonly DashPerson[], weekFrom: string): WeekDayRow[] {
  return Array.from({ length: 7 }, (_, i) => {
    const iso = addDaysISO(weekFrom, i);
    const who = people
      .map((p) => ({ key: p.key, name: p.name, count: p.thisWeek[i] ?? 0 }))
      .filter((w) => w.count > 0)
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ko"));
    return { iso, label: dayLabelOf(iso), count: who.reduce((s, w) => s + w.count, 0), who };
  });
}

export const thisWeekCount = (p: DashPerson): number => p.thisWeek.reduce((s, n) => s + n, 0);

// ── 마지막 기록 · 챙길 사람 ─────────────────────────────────

/** 마지막 기록에서 오늘까지 날 수, 기록이 없으면 null. */
export const daysSinceRecord = (p: Pick<DashPerson, "lastISO">, today: string): number | null =>
  isISODate(p.lastISO) ? Math.max(0, daysBetweenISO(p.lastISO, today)) : null;

/** 「오늘」「어제」「12/16」「9일째 없음」「기록 없음」「연결 전」 — bad = 빨간 글자. */
export function lastRecordLabel(p: Pick<DashPerson, "lastISO" | "connected">, today: string): { text: string; bad: boolean } {
  if (!p.connected) return { text: "연결 전", bad: false };
  const d = daysSinceRecord(p, today);
  if (d === null) return { text: "기록 없음", bad: true };
  if (d > NO_RECORD_DAYS) return { text: `${d}일째 없음`, bad: true };
  if (d === 0) return { text: "오늘", bad: false };
  if (d === 1) return { text: "어제", bad: false };
  return { text: mdOf(p.lastISO), bad: false };
}

export type CareReason =
  | { kind: "noRecord"; days: number | null }
  | { kind: "openMeetings"; dates: string[] }
  | { kind: "overdueTodos"; dates: string[] };

export interface CareItem<T extends DashPerson = DashPerson> {
  person: T;
  reasons: CareReason[];
}

export function careReasonText(r: CareReason): string {
  if (r.kind === "noRecord") return r.days === null ? "아직 기록 없음" : `${r.days}일째 기록 없음`;
  if (r.kind === "openMeetings") return `미팅 결과 안 적음 ${r.dates.length}건`;
  return `할 일 ${r.dates.length}건 기한 지남`;
}

const datesText = (dates: string[], tail: string) =>
  `${dates.slice(0, 3).map(mdOf).join(" · ")}${dates.length > 3 ? ` 외 ${dates.length - 3}` : ""} ${tail}`;

/** 카드 둘째 줄 — 이유가 하나면 그 자세한 날짜, 여럿이면 나머지 이유. */
export function careDetailText(item: CareItem): string {
  const [first, ...rest] = item.reasons;
  if (rest.length > 0) return rest.map(careReasonText).join(" · ");
  if (!first) return "";
  if (first.kind === "noRecord") {
    const week = `이번 주 미팅 ${thisWeekCount(item.person)}건`;
    return first.days === null ? week : `마지막 기록 ${mdOf(item.person.lastISO)} · ${week}`;
  }
  return datesText(first.dates, first.kind === "openMeetings" ? "미팅" : "예정");
}

/**
 * 챙길 사람 — 연결한 사람 중 ① 7일 넘게 기록 없음(한 번도 없음 포함) ② 지난 30일 미팅 결과 안 적음 ③ 지난 30일
 * 기한 지난 할 일. 오래 기록이 없는 사람 → 결과 안 적은 미팅이 많은 사람 → 할 일 순.
 */
export function careList<T extends DashPerson>(people: readonly T[], today: string): CareItem<T>[] {
  const items: CareItem<T>[] = [];
  for (const p of people) {
    if (!p.connected) continue;
    const reasons: CareReason[] = [];
    const d = daysSinceRecord(p, today);
    if (d === null || d > NO_RECORD_DAYS) reasons.push({ kind: "noRecord", days: d });
    if (p.openMeetings.length > 0) reasons.push({ kind: "openMeetings", dates: p.openMeetings });
    if (p.overdueTodos.length > 0) reasons.push({ kind: "overdueTodos", dates: p.overdueTodos });
    if (reasons.length > 0) items.push({ person: p, reasons });
  }
  const rank = (i: CareItem<T>) => {
    const r = i.reasons[0]!;
    if (r.kind === "noRecord") return [0, -(r.days ?? 9999)];
    return [r.kind === "openMeetings" ? 1 : 2, -r.dates.length];
  };
  return items.sort((a, b) => {
    const [ka, va] = rank(a);
    const [kb, vb] = rank(b);
    return ka! - kb! || va! - vb! || a.person.name.localeCompare(b.person.name, "ko");
  });
}

/** 사람 목록 순서 — 내 담당 먼저, 그 안은 가나다. */
export function railOrder<T extends { name: string; managerKey?: string; mine?: boolean }>(people: readonly T[], meKey: string): T[] {
  const mine = (p: T) => p.mine ?? (!!meKey && p.managerKey === meKey);
  return [...people].sort((a, b) => Number(mine(b)) - Number(mine(a)) || a.name.localeCompare(b.name, "ko"));
}

// ── 사람별 정렬 ─────────────────────────────────────────────

export type OrgDashSortKey = "name" | "db" | "done" | "contract" | "rate" | "revenue" | "week" | "last";

export const SORT_LABEL: Record<OrgDashSortKey, string> = {
  name: "이름",
  db: "DB",
  done: "미팅 완료",
  contract: "계약",
  rate: "계약률",
  revenue: "매출",
  week: "이번 주 미팅",
  last: "마지막 기록",
};

function sortValue(p: DashPerson, key: OrgDashSortKey, today: string): number {
  switch (key) {
    case "db": return p.funnel.db;
    case "done": return p.funnel.done;
    case "contract": return p.funnel.contract;
    case "rate": return pct(p.funnel.contract, p.funnel.done) ?? -1;
    case "revenue": return p.revenue;
    case "week": return thisWeekCount(p);
    // 최근일수록 크게 — 기록 없음·연결 전은 맨 끝.
    case "last": return p.connected ? -(daysSinceRecord(p, today) ?? 100_000) : -200_000;
    default: return 0;
  }
}

export function sortPeople<T extends DashPerson>(people: readonly T[], key: OrgDashSortKey, desc: boolean, today: string): T[] {
  return [...people].sort((a, b) => {
    const byName = a.name.localeCompare(b.name, "ko");
    if (key === "name") return desc ? -byName : byName;
    const d = sortValue(a, key, today) - sortValue(b, key, today);
    return (desc ? -d : d) || byName;
  });
}

// ── 화면 순서(이 기기에 저장) ────────────────────────────────

export const ORG_DASH_ORDER_KEY = "org-dash-order:v1";

export const ORG_DASH_SECTIONS = [
  { id: "funnel", label: "조직 성과" },
  { id: "care", label: "챙길 사람" },
  { id: "people", label: "사람별" },
  { id: "week", label: "이번 주 미팅" },
  { id: "trend", label: "주별 추이" },
  { id: "channel", label: "채널별" },
  { id: "dept", label: "부서별" },
] as const;

export type OrgDashSectionId = (typeof ORG_DASH_SECTIONS)[number]["id"];

export interface OrgDashSectionPrefs {
  order: OrgDashSectionId[];
  hidden: OrgDashSectionId[];
}

const SECTION_IDS: readonly OrgDashSectionId[] = ORG_DASH_SECTIONS.map((s) => s.id);
const isSectionId = (v: unknown): v is OrgDashSectionId => typeof v === "string" && (SECTION_IDS as readonly string[]).includes(v);

export const defaultSectionPrefs = (): OrgDashSectionPrefs => ({ order: [...SECTION_IDS], hidden: [] });

/** 저장된 글 → 순서. 모르는 구역은 버리고, 빠진 구역(나중에 생긴 구역)은 처음 순서 자리대로 끝에 붙인다. 깨졌으면 처음 순서. */
export function parseSectionPrefs(raw: string | null | undefined): OrgDashSectionPrefs {
  if (!raw) return defaultSectionPrefs();
  try {
    const v = JSON.parse(raw) as { order?: unknown; hidden?: unknown };
    const order = [...new Set((Array.isArray(v.order) ? v.order : []).filter(isSectionId))];
    for (const id of SECTION_IDS) if (!order.includes(id)) order.push(id);
    const hidden = [...new Set((Array.isArray(v.hidden) ? v.hidden : []).filter(isSectionId))];
    return { order, hidden };
  } catch {
    return defaultSectionPrefs();
  }
}

export const serializeSectionPrefs = (p: OrgDashSectionPrefs): string => JSON.stringify({ order: p.order, hidden: p.hidden });

/** 한 칸 위(−1)·아래(+1)로. 끝이면 그대로. */
export function moveSection(order: readonly OrgDashSectionId[], id: OrgDashSectionId, by: -1 | 1): OrgDashSectionId[] {
  const i = order.indexOf(id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= order.length) return [...order];
  const next = [...order];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

/** 끌어 놓기 — moved 구역을 target 구역 자리로. */
export function dropSection(order: readonly OrgDashSectionId[], moved: OrgDashSectionId, target: OrgDashSectionId): OrgDashSectionId[] {
  if (moved === target) return [...order];
  const rest = order.filter((id) => id !== moved);
  const at = rest.indexOf(target);
  if (at < 0) return [...order];
  rest.splice(order.indexOf(moved) < order.indexOf(target) ? at + 1 : at, 0, moved);
  return rest;
}
