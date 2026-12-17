/** Read-only recent trend; course KPIs and source selection remain unchanged. */
import { isOrgCohortLabel, type ContractPayment, type DashboardView, type Meeting, type OrgPeriodPick } from "@/types";
import { ceremonyISO, MAX_SHEET_WEEK, STATS_WEEKS, orgPeriodWindow, periodWeekCount } from "@/config/cohort-dates";
import { addDays, fmtISO, friOf, isValidISODate, parseISO, weekIndexOf } from "@/util/week";
import { readWeek } from "@/repo/sales";
import { dbEnabled, readSalesRowsFromDb, type DbSalesRow } from "@/repo/db/client";
import { findByDateRange } from "@/repo/meetings";
import { readOrgStartISO } from "@/repo/db/org-manage";
import { readContractsFromDb, readMeetingsFromDb } from "@/repo/db/read-daily";
import { usesDbStorage } from "./daily-source";
import { weeklyActivityFromDb, weeklyContractsFromDb } from "./dashboard-aggregates";
import { terminatedByWeek } from "./termination-count";

export type RecentTrend = Pick<DashboardView, "weeklyTrend" | "weeklyTrendPeriod">;
export type RecentPeriod = NonNullable<DashboardView["weeklyTrendPeriod"]>;

/** 「최근 8주」의 첫날 — 이번 주(금~목)를 포함한 금~목 8주의 첫 금요일. */
export function recentWindowStartISO(today: string): string {
  return fmtISO(addDays(friOf(parseISO(today)), -(STATS_WEEKS - 1) * 7));
}

/**
 * 상시형 조직(ADR-0046)의 통계 기간 — 기본 이번 분기(조직 시작 금요일부터 12주씩), 분기·직접 설정을 고를 수 있다.
 * orgStartISO = 조직 전체의 첫 기준일(statsStartBaseISO). 직접 설정이 틀리면 이번 분기.
 */
export function orgTrendPeriod(orgStartISO: string, today: string, pick: OrgPeriodPick = { quarter: 0 }): RecentPeriod | undefined {
  if (!isValidISODate(today)) return undefined;
  const start = isValidISODate(orgStartISO) ? orgStartISO : fmtISO(friOf(parseISO(today)));
  let w = orgPeriodWindow(start, today, pick);
  if ("error" in w) w = orgPeriodWindow(start, today, { quarter: 0 }) as Exclude<typeof w, { error: string }>;
  return {
    kind: "org", startISO: w.startISO, endISO: w.endISO, status: "available",
    quarterNo: w.quarterNo, currentQuarterNo: w.currentQuarterNo, orgStartISO: start,
  };
}

/** 통계 분기의 시작 금요일 — 조직은 조직 전체의 첫 기준일(사람마다 기준일이 달라도 분기는 같다), 기수는 그대로. */
export async function statsStartBaseISO(cohort: string | undefined, courseStartISO: string): Promise<string> {
  if (!isOrgCohortLabel(cohort ?? "")) return courseStartISO;
  return (await readOrgStartISO(cohort!).catch(() => "")) || courseStartISO;
}

/** Ceremony itself is still in-course, matching CourseBanner's day-after rule.
 *  상시형 조직은 수강 기간이 없어 늘 고른 기간(기본 이번 분기)이다(ADR-0046). */
export function recentTrendPeriod(
  startISO: string, graduationISO: string, cohort: string | undefined, today: string,
): RecentPeriod | undefined {
  if (!isValidISODate(today)) return undefined;
  if (isOrgCohortLabel(cohort ?? "")) return orgTrendPeriod(startISO, today);
  const end = ceremonyISO(startISO, cohort) || graduationISO;
  if (!isValidISODate(end) || today <= end) return undefined;
  return { kind: "recent", startISO: recentWindowStartISO(today), endISO: today, status: "available" };
}

/** 통계 구간(누적 퍼널·채널·추이)의 기준일 — 기수는 수강 시작일, 조직은 이번 분기 첫날(ADR-0046). */
export function statsAnchorISO(cohort: string | undefined, courseStartISO: string, today: string): string {
  if (!isOrgCohortLabel(cohort ?? "")) return courseStartISO;
  return orgTrendPeriod(courseStartISO, today)?.startISO ?? courseStartISO;
}

export function unavailableRecentTrend(period: RecentPeriod): RecentTrend {
  return { weeklyTrend: [], weeklyTrendPeriod: { ...period, status: "unavailable" } };
}

export function buildRecentTrend(
  period: RecentPeriod, sales: DbSalesRow[], meetings: Meeting[], payments: ContractPayment[],
): RecentTrend {
  const within = (date: string | undefined) => !!date && isValidISODate(date)
    && date >= period.startISO && date <= period.endISO;
  const selectedSales = sales.filter((row) => within(row.date));
  const selectedMeetings = meetings.filter((row) => within(row.미팅날짜));
  const selectedPayments = payments.filter((row) => within(row.계약일));
  const anchor = parseISO(period.startISO);
  // 최근 8주는 늘 8칸, 조직 기간은 그 기간의 주 수(분기 12칸, 직접 설정은 길이만큼).
  const span = period.kind === "org" ? periodWeekCount(period.startISO, period.endISO) : STATS_WEEKS;
  const contracts = weeklyContractsFromDb(selectedMeetings, anchor, span);
  const activity = weeklyActivityFromDb(selectedSales, selectedMeetings, anchor, span);
  const terminated = terminatedByWeek(selectedPayments, anchor, span);
  return {
    weeklyTrendPeriod: period,
    weeklyTrend: Array.from({ length: span }, (_, index) => {
      const startISO = fmtISO(addDays(anchor, index * 7));
      const through = fmtISO(addDays(anchor, index * 7 + 6));
      return {
        주차: index + 1, startISO, endISO: through < period.endISO ? through : period.endISO,
        계약수: Math.max(0, (contracts[index] ?? 0) - (terminated[index] ?? 0)),
        활동량: activity[index] ?? 0,
      };
    }),
  };
}

/** A fallback must never substitute a stale DB mirror for canonical sheet days. */
export async function readRecentSheetTrend(
  sheetId: string, courseStart: Date, period: RecentPeriod, payments: ContractPayment[],
): Promise<RecentTrend> {
  const dates: string[] = [];
  const physicalWeeks = new Set<number>();
  let needsDb = false;
  for (let day = parseISO(period.startISO); fmtISO(day) <= period.endISO; day = addDays(day, 1)) {
    dates.push(fmtISO(day));
    const week = weekIndexOf(day, courseStart);
    if (week >= 1 && week <= MAX_SHEET_WEEK) physicalWeeks.add(week);
    if (week > MAX_SHEET_WEEK) needsDb = true;
  }
  if (needsDb && !dbEnabled()) throw new Error("recent_trend_db_unavailable");
  const [weeks, dbRows, meetingMap] = await Promise.all([
    Promise.all([...physicalWeeks].map((week) => readWeek(sheetId, week))),
    needsDb ? readSalesRowsFromDb(sheetId) : Promise.resolve([]),
    findByDateRange(sheetId, dates, "meeting"),
  ]);
  const rows = [
    ...weeks.flatMap((week) => week.rows),
    ...dbRows.filter((row) => weekIndexOf(parseISO(row.date), courseStart) > MAX_SHEET_WEEK),
  ];
  return buildRecentTrend(period, rows, Array.from(meetingMap.values()).flat(), payments);
}

/** The viewed sheet's source matters, including a trainer's own-arena override. */
export async function readRecentTrendForSource(
  sheetId: string, courseStart: Date, cohort: string, period: RecentPeriod, payments: ContractPayment[],
): Promise<RecentTrend> {
  if (!usesDbStorage(cohort)) return readRecentSheetTrend(sheetId, courseStart, period, payments);
  const [sales, meetings, contracts] = await Promise.all([
    readSalesRowsFromDb(sheetId), readMeetingsFromDb(sheetId), readContractsFromDb(sheetId),
  ]);
  return buildRecentTrend(period, sales, meetings, contracts);
}
