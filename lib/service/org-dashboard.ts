/**
 * Layer: service — 조직 관리 「현황」 탭(조직 관리자 대시보드)과 「기록 보기」 띠의 사람 목록(ADR-0046 안의 화면).
 *
 * 범위·기간 판정은 조직 관리 화면과 같다(resolveOrgScope·resolveOrgPeriod — 조직 관리자는 자기 조직만).
 * 숫자 규칙도 같다: 미팅 예정 = 영업 기록 미팅예약 합, 미팅 완료·계약 = 미팅 카드(이월 제외, 미팅날짜),
 * DB 유입 = 유입 합, 컨택 = 컨택진행 합, 매출 = periodRevenue(ADR-0034). 마지막 기록 = 기록 행이
 * 마지막으로 바뀐 날과 DB 목록에 적은 통화 날짜 중 늦은 날(KST). 숫자에 드는 사람 = 보관하지 않았고 관리만 하는 관리자가 아닌 조직원.
 * 서버는 사람마다의 숫자만 — 범위별 합계는 화면이 더한다(lib/util/org-dashboard.ts).
 */
import { periodWeekCount } from "@/config/cohort-dates";
import { listOrgMemberRows } from "@/repo/db/org-manage";
import { readOrgDashRows, readOrgLastRecordAt } from "@/repo/db/org-dashboard";
import { readProfileStatsRowsFromDbBatch } from "@/repo/db/profile-stats";
import type { DbSalesRow } from "@/repo/db/client";
import {
  CHANNEL_ORDER,
  orgNameFromLabel,
  type Channel,
  type ContractPayment,
  type Meeting,
  type OrgDashPerson,
  type OrgDashboardView,
  type OrgPeriodPick,
  type OrgViewPeople,
  type Todo,
} from "@/types";
import { periodRevenue } from "@/util/finance-period";
import { addDaysISO, daysBetweenISO, isISODate, railOrder } from "@/util/org-dashboard";
import { fmtISO, friOf, parseISO, todayKST, weekIndexOf } from "@/util/week";
import { CARRYOVER, DONE } from "./dashboard-aggregates";
import { OrgManageError, orgStartOf, resolveOrgPeriod, resolveOrgScope, type OrgViewer } from "./org-manage";
import { traineeFunnelStatsInRange } from "./profile-stats-db";

/** 챙길 사람이 되는 지난 일(미팅 결과·할 일 기한)을 보는 날 수. */
const CARE_LOOKBACK_DAYS = 30;
/** 이번 주 미팅에 세는 상태 — 바꾼(변경)·취소한 미팅은 뺀다. */
const BOOKED = new Set<Meeting["상태"]>(["예약", "완료", "계약"]);

interface PersonInput {
  salesRows: DbSalesRow[];
  meetings: Meeting[];
  contracts: ContractPayment[];
  todos: Todo[];
  lastAt: Date | undefined;
}

interface DashWindow {
  from: string;
  to: string;
  weeks: number;
  today: string;
  weekFrom: string;
}

const emptyChannels = (): Record<Channel, { db: number; contract: number }> =>
  Object.fromEntries(CHANNEL_ORDER.map((c) => [c, { db: 0, contract: 0 }])) as Record<Channel, { db: number; contract: number }>;

/** 한 사람의 숫자 — 순수 계산(시험에서 직접 부른다). */
export function orgDashNumbers(input: PersonInput, w: DashWindow): Omit<OrgDashPerson, "key" | "name" | "department" | "managerKey" | "isManager" | "connected"> {
  const within = (d: string) => isISODate(d) && d >= w.from && d <= w.to;
  const careFrom = addDaysISO(w.today, -CARE_LOOKBACK_DAYS);
  const yesterday = addDaysISO(w.today, -1);
  const inCare = (d: string) => isISODate(d) && d >= careFrom && d <= yesterday;

  const stats = traineeFunnelStatsInRange(input.salesRows, input.meetings, w.from, w.to);
  const channels = emptyChannels();
  let db = 0;
  let contact = 0;
  for (const r of input.salesRows) {
    if (!within(r.date)) continue;
    db += r.inflow;
    contact += r.contactProgress;
    const ch = channels[r.channel as Channel];
    if (ch) ch.db += r.inflow;
  }

  const weeks = Array.from({ length: w.weeks }, () => ({ done: 0, contract: 0 }));
  const thisWeek = [0, 0, 0, 0, 0, 0, 0];
  const openMeetings: string[] = [];
  for (const m of input.meetings) {
    if (CARRYOVER(m)) continue;
    const d = m.미팅날짜;
    if (within(d)) {
      const slot = weeks[weekIndexOf(parseISO(d), parseISO(w.from)) - 1];
      if (slot && DONE(m.상태)) slot.done += 1;
      if (slot && m.상태 === "계약") slot.contract += 1;
      if (m.상태 === "계약") {
        const ch = channels[m.channel];
        if (ch) ch.contract += 1;
      }
    }
    const day = isISODate(d) ? daysBetweenISO(w.weekFrom, d) : -1;
    if (day >= 0 && day < 7 && BOOKED.has(m.상태)) thisWeek[day]! += 1;
    if (m.상태 === "예약" && inCare(d)) openMeetings.push(d);
  }

  const overdueTodos = input.todos
    .filter((t) => !t.완료여부 && t.기록종류 === "todo" && t.type !== "일반" && inCare(t.예정일자))
    .map((t) => t.예정일자);

  return {
    funnel: { db, contact, planned: stats.미팅예정, done: stats.미팅완료, contract: stats.계약 },
    revenue: periodRevenue(input.contracts, [w.from, w.to]).revenue,
    channels,
    weeks,
    thisWeek,
    lastISO: input.lastAt ? todayKST(input.lastAt) : "",
    openMeetings: openMeetings.sort(),
    overdueTodos: overdueTodos.sort(),
  };
}

export async function loadOrgDashboard(
  viewer: OrgViewer,
  requestedLabel: string | undefined,
  pick: OrgPeriodPick = { quarter: 0 },
  today = todayKST(),
): Promise<OrgDashboardView> {
  const scope = await resolveOrgScope(viewer, requestedLabel);
  const rows = await listOrgMemberRows(scope.label);
  if (rows.length === 0) throw new OrgManageError("not_found", "없는 조직이에요.");
  const orgStart = orgStartOf(rows, today);
  const period = resolveOrgPeriod(orgStart, today, pick);
  const isMgr = (r: (typeof rows)[number]) => r.captainOf === scope.label;
  const managers = new Set(rows.filter((r) => isMgr(r) && r.status !== "archived").map((r) => r.memberKey));
  const players = rows.filter((r) => r.status !== "archived" && !(isMgr(r) && r.manageOnly));
  const keys = players.map((r) => r.memberKey);
  const [stats, dash, last] = await Promise.all([
    readProfileStatsRowsFromDbBatch(keys),
    readOrgDashRows(keys),
    readOrgLastRecordAt(keys),
  ]);

  const weeks = periodWeekCount(period.from, period.to);
  const weekFrom = fmtISO(friOf(parseISO(today)));
  const win: DashWindow = { from: period.from, to: period.to, weeks, today, weekFrom };
  const people: OrgDashPerson[] = players
    .map((r) => ({
      key: r.memberKey,
      name: r.name,
      department: r.team,
      managerKey: managers.has(r.assignedTrainer) ? r.assignedTrainer : "",
      isManager: isMgr(r),
      connected: r.email !== "",
      ...orgDashNumbers(
        {
          salesRows: stats.get(r.memberKey)?.salesRows ?? [],
          meetings: stats.get(r.memberKey)?.meetings ?? [],
          contracts: dash.get(r.memberKey)?.contracts ?? [],
          todos: dash.get(r.memberKey)?.todos ?? [],
          lastAt: last.get(r.memberKey),
        },
        win,
      ),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));

  const meLc = viewer.email.trim().toLowerCase();
  const inPeriod = today >= period.from && today <= period.to;
  return {
    orgName: orgNameFromLabel(scope.label),
    label: scope.label,
    meKey: scope.meKey || (rows.find((r) => r.email !== "" && r.email === meLc)?.memberKey ?? ""),
    orgStartISO: orgStart,
    periodFrom: period.from,
    periodTo: period.to,
    quarterNo: period.quarterNo,
    currentQuarterNo: period.current,
    todayISO: today,
    weekFrom,
    weekTo: addDaysISO(weekFrom, 6),
    currentWeekNo: inPeriod ? weekIndexOf(parseISO(today), parseISO(period.from)) : 0,
    counts: {
      players: players.length,
      connected: players.filter((r) => r.email !== "").length,
      manageOnly: rows.filter((r) => r.status !== "archived" && isMgr(r) && r.manageOnly).length,
      archived: rows.filter((r) => r.status === "archived").length,
    },
    people,
  };
}

/**
 * 「기록 보기」 띠 — 이전/다음·사람 바꾸기 목록. 연결된 조직원(관리만·보관·본인 제외), 내 담당 먼저 가나다.
 * currentEmail = 지금 보기 쿠키가 가리키는 사람(목록에 없으면 currentKey "").
 */
export async function loadOrgViewPeople(viewer: OrgViewer, requestedLabel: string | undefined, currentEmail: string): Promise<OrgViewPeople> {
  const scope = await resolveOrgScope(viewer, requestedLabel);
  const rows = await listOrgMemberRows(scope.label);
  const meLc = viewer.email.trim().toLowerCase();
  const meKey = scope.meKey || (rows.find((r) => r.email !== "" && r.email === meLc)?.memberKey ?? "");
  const isMgr = (r: (typeof rows)[number]) => r.captainOf === scope.label;
  const managers = new Set(rows.filter((r) => isMgr(r) && r.status !== "archived").map((r) => r.memberKey));
  const list = rows.filter(
    (r) => r.email !== "" && r.status !== "archived" && !(isMgr(r) && r.manageOnly) && r.memberKey !== meKey && r.email !== meLc,
  );
  const last = await readOrgLastRecordAt(list.map((r) => r.memberKey));
  const people = railOrder(
    list.map((r) => ({
      key: r.memberKey,
      name: r.name,
      department: r.team,
      mine: !!meKey && managers.has(r.assignedTrainer) && r.assignedTrainer === meKey,
      lastISO: last.has(r.memberKey) ? todayKST(last.get(r.memberKey)) : "",
    })),
    meKey,
  );
  const cur = currentEmail.trim().toLowerCase();
  return { currentKey: list.find((r) => r.email === cur)?.memberKey ?? "", people };
}
