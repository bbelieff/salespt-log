import { beforeEach, describe, expect, it, vi } from "vitest";
import { ContractPayment, Meeting } from "@/types";
import { parseISO } from "@/util/week";
import { buildRecentTrend, orgTrendPeriod, readRecentSheetTrend, readRecentTrendForSource, recentTrendPeriod, recentWindowStartISO, statsAnchorISO, unavailableRecentTrend } from "@/service/dashboard-recent-trend";
import { courseWeeksForCohort, orgPeriodWindow, periodWeekCount } from "@/config/cohort-dates";

const mocks = vi.hoisted(() => ({ readWeek: vi.fn(), readSalesRowsFromDb: vi.fn(), readMeetingsFromDb: vi.fn(), readContractsFromDb: vi.fn(), dbEnabled: vi.fn(), findByDateRange: vi.fn() }));
vi.mock("@/repo/db/read-daily", async original => ({ ...await original<typeof import("@/repo/db/read-daily")>(), readMeetingsFromDb: mocks.readMeetingsFromDb, readContractsFromDb: mocks.readContractsFromDb }));
vi.mock("@/repo/sales", async original => ({ ...await original<typeof import("@/repo/sales")>(), readWeek: mocks.readWeek }));
vi.mock("@/repo/db/client", async original => ({ ...await original<typeof import("@/repo/db/client")>(), readSalesRowsFromDb: mocks.readSalesRowsFromDb, dbEnabled: mocks.dbEnabled }));
vi.mock("@/repo/meetings", async original => ({ ...await original<typeof import("@/repo/meetings")>(), findByDateRange: mocks.findByDateRange }));

const row = (date: string, production = 2, contactProgress = 2) => ({ date, channel: "매입DB" as const, production, contactProgress, inflow: 0, meetingReservation: 0 });
const meeting = (date: string, 상태: "계약" | "완료" | "예약" = "계약", 구분?: "이월") => Meeting.parse({ id: `${date}-${상태}`, 미팅날짜: date, 예약일: date, 예약시각: "09:00", 미팅시간: "10:00", 장소: "합성 장소", channel: "매입DB", 업체명: "합성 업체", 상태, 계약여부: 상태 === "계약", ...(구분 ? { 구분 } : {}) });
const period = () => recentTrendPeriod("2025-10-03", "2025-11-22", "9", "2026-01-05")!;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.dbEnabled.mockReturnValue(true);
  mocks.readWeek.mockResolvedValue({ rows: [] });
  mocks.readSalesRowsFromDb.mockResolvedValue([]);
  mocks.readMeetingsFromDb.mockResolvedValue([]);
  mocks.readContractsFromDb.mockResolvedValue([]);
  mocks.findByDateRange.mockResolvedValue(new Map());
});

describe("graduated recent trend", () => {
  it("uses the viewed arena's DB source even when reached through a trainer sheet path", async () => {
    mocks.readSalesRowsFromDb.mockResolvedValue([row("2026-01-05", 12, 0)]);
    const out = await readRecentTrendForSource("synthetic-arena", parseISO("2025-10-03"), "A1-0", period(), []);
    expect(out.weeklyTrend[7]!.활동량).toBe(12);
    expect(mocks.readWeek).not.toHaveBeenCalled();
    expect(mocks.findByDateRange).not.toHaveBeenCalled();
    expect(mocks.readSalesRowsFromDb).toHaveBeenCalledWith("synthetic-arena");
  });
  it("keeps course chart on ceremony day and changes the next day", () => {
    expect(recentTrendPeriod("2026-09-04", "2026-10-24", "11", "2026-11-21")).toBeUndefined();
    expect(recentTrendPeriod("2026-09-04", "2026-10-24", "11", "2026-11-22")).toMatchObject({ kind: "recent", endISO: "2026-11-22" });
    expect(recentTrendPeriod("2026-08-07", "2026-09-26", "10", "2026-10-25")).toBeUndefined();
  });
  it("uses legacy direct graduation date; missing/invalid date cannot falsely graduate", () => {
    expect(recentTrendPeriod("2025-10-03", "2025-11-22", "9", "2025-11-23")).toBeDefined();
    expect(recentTrendPeriod("2025-10-03", "", "9", "2026-01-05")).toBeUndefined();
    expect(recentTrendPeriod("2025-10-03", "2026-02-30", "9", "2026-03-01")).toBeUndefined();
  });
  it("spans eight Friday weeks across years and fills empty weeks", () => {
    const out = buildRecentTrend(period(), [], [], []);
    expect(out.weeklyTrendPeriod).toMatchObject({ startISO: "2025-11-14", endISO: "2026-01-05", status: "available" });
    expect(out.weeklyTrend).toHaveLength(8);
    expect(out.weeklyTrend[0]).toEqual({ 주차: 1, startISO: "2025-11-14", endISO: "2025-11-20", 계약수: 0, 활동량: 0 });
    expect(out.weeklyTrend[7]).toMatchObject({ startISO: "2026-01-02", endISO: "2026-01-05" });
  });
  it("counts the selected dates including today, excludes old/future records and preserves activity weights", () => {
    const out = buildRecentTrend(period(), [row("2025-11-13", 900), row("2025-11-14"), row("2026-01-05"), row("2026-01-06", 900)], [meeting("2025-11-14"), meeting("2026-01-05", "완료"), meeting("2026-01-06")], []);
    expect(out.weeklyTrend[0]).toMatchObject({ 계약수: 1, 활동량: 7 });
    expect(out.weeklyTrend[7]).toMatchObject({ 계약수: 0, 활동량: 7 });
    expect(out.weeklyTrend.reduce((sum, point) => sum + point.활동량, 0)).toBe(14);
  });
  it("preserves termination/manual and carryover activity semantics without double subtracting", () => {
    const payments = [
      ContractPayment.parse({ 계약일: "2026-01-02", 해지일: "2026-01-05", linkedMeetingId: "m" }),
      ContractPayment.parse({ 계약일: "2026-01-02", 해지일: "2026-01-05", linkedMeetingId: "manual:x" }),
    ];
    const out = buildRecentTrend(period(), [], [meeting("2026-01-02"), meeting("2026-01-03", "계약", "이월")], payments);
    expect(out.weeklyTrend[7]).toMatchObject({ 계약수: 1, 활동량: 2 });
  });
  it("reads canonical physical sheet weeks and uses DB only beyond the physical window", async () => {
    mocks.readWeek.mockImplementation(async (_id, week) => ({ rows: week === 9 ? [row("2025-11-28", 3, 0)] : [] }));
    mocks.readSalesRowsFromDb.mockResolvedValue([row("2025-11-28", 999, 0), row("2026-01-05", 7, 0)]);
    const out = await readRecentSheetTrend("synthetic", parseISO("2025-10-03"), period(), []);
    expect(mocks.readWeek.mock.calls.map(call => call[1])).toEqual([7, 8, 9, 10]);
    expect(out.weeklyTrend.reduce((sum, point) => sum + point.활동량, 0)).toBe(10);
    const dates = mocks.findByDateRange.mock.calls[0]![1];
    expect(dates[0]).toBe("2025-11-14");
    expect(dates.at(-1)).toBe("2026-01-05");
  });
  it("does not query DB when all requested dates are physically in the sheet", async () => {
    const p = recentTrendPeriod("2025-10-03", "2025-11-22", "9", "2025-11-23")!;
    await readRecentSheetTrend("synthetic", parseISO("2025-10-03"), p, []);
    expect(mocks.readSalesRowsFromDb).not.toHaveBeenCalled();
  });
  it("does not turn failures or disabled beyond-sheet DB into zero activity", async () => {
    mocks.dbEnabled.mockReturnValue(false);
    await expect(readRecentSheetTrend("synthetic", parseISO("2025-10-03"), period(), [])).rejects.toThrow("recent_trend_db_unavailable");
    expect(unavailableRecentTrend(period())).toMatchObject({ weeklyTrend: [], weeklyTrendPeriod: { status: "unavailable" } });
  });
});

describe("최근 8주 창(수료 뒤)", () => {
  it("최근 8주의 첫날은 이번 주(금~목) 금요일에서 7주 전 금요일", () => {
    expect(recentWindowStartISO("2026-11-10")).toBe("2026-09-18"); // 화 → 11/06 금 − 49일
    expect(recentWindowStartISO("2026-11-13")).toBe("2026-09-25"); // 금 당일이 새 주
  });
});

// 합성 조직: 시작 금요일 2026-07-31 → 1분기 7/31~10/22, 2분기 10/23~2027-01-14.
const ORG = "합성영업(조직)";
describe("상시형 조직의 통계 기간 — 기본 이번 분기 12주, 고를 수 있다(ADR-0046)", () => {
  it("조직은 수료일이 없어도 늘 기간이 있고 기본은 오늘이 든 분기, 기수는 수료 전이면 없다", () => {
    expect(recentTrendPeriod("2026-07-31", "", ORG, "2026-11-10")).toEqual({
      kind: "org", startISO: "2026-10-23", endISO: "2027-01-14", status: "available",
      quarterNo: 2, currentQuarterNo: 2, orgStartISO: "2026-07-31",
    });
    expect(recentTrendPeriod("2026-11-06", "2027-01-29", "15", "2026-11-10")).toBeUndefined();
  });
  it("통계 기준일 — 조직은 이번 분기 첫날, 기수는 수강 시작일", () => {
    expect(statsAnchorISO(ORG, "2026-07-31", "2026-11-10")).toBe("2026-10-23");
    expect(statsAnchorISO(ORG, "2026-07-31", "2026-10-22")).toBe("2026-07-31"); // 1분기 마지막 날
    expect(statsAnchorISO("15", "2026-11-06", "2026-11-10")).toBe("2026-11-06");
    expect(statsAnchorISO(undefined, "2026-11-06", "2026-11-10")).toBe("2026-11-06");
  });
  it("지난 분기·직접 설정을 고른다 — 아직 안 온 분기나 틀린 날짜는 이번 분기", () => {
    expect(orgTrendPeriod("2026-07-31", "2026-11-10", { quarter: 1 })).toMatchObject({ startISO: "2026-07-31", endISO: "2026-10-22", quarterNo: 1 });
    expect(orgTrendPeriod("2026-07-31", "2026-11-10", { quarter: 5 })).toMatchObject({ startISO: "2026-10-23", quarterNo: 2 });
    expect(orgTrendPeriod("2026-07-31", "2026-11-10", { from: "2026-09-04", to: "2026-09-24" })).toMatchObject({ startISO: "2026-09-04", endISO: "2026-09-24", quarterNo: 0 });
    expect(orgTrendPeriod("2026-07-31", "2026-11-10", { from: "2026-09-24", to: "2026-09-04" })).toMatchObject({ startISO: "2026-10-23", quarterNo: 2 });
    expect(orgTrendPeriod("2026-07-31", "2026-11-10", { from: "2026-02-30", to: "2026-03-01" })).toMatchObject({ quarterNo: 2 });
  });
  it("기간 규칙은 조직 관리 화면과 같다 — 틀린 직접 설정은 이유를 돌려준다", () => {
    expect(orgPeriodWindow("2026-07-31", "2026-11-10", { from: "2026-09-24", to: "2026-09-04" })).toEqual({ error: "시작일이 종료일보다 늦어요." });
    expect(orgPeriodWindow("2026-07-31", "2026-11-10", { from: "2025-01-01", to: "2026-11-10" })).toEqual({ error: "기간은 1년까지 고를 수 있어요." });
    expect(orgPeriodWindow("2026-07-31", "2026-11-10", { from: "2026-13-01", to: "2026-13-02" })).toEqual({ error: "날짜를 다시 골라 주세요." });
  });
  it("통계 창 주 수 — 조직은 분기 12주, 직접 설정은 그 길이(마지막 주는 덜 찰 수 있다)", () => {
    expect(courseWeeksForCohort(ORG)).toBe(12);
    expect(periodWeekCount("2026-10-23", "2027-01-14")).toBe(12);
    expect(periodWeekCount("2026-09-04", "2026-09-24")).toBe(3);
    expect(periodWeekCount("2026-09-04", "2026-09-05")).toBe(1);
  });
  it("조직 기간 추이는 기간 주 수만큼 칸을 만들고 기간 밖 기록은 빼며 이번 분기 뒤 주는 0", () => {
    const p = orgTrendPeriod("2026-07-31", "2026-11-10")!;
    const out = buildRecentTrend(p, [row("2026-10-22", 9, 0), row("2026-10-23", 4, 0), row("2026-11-06", 6, 0)], [meeting("2026-11-07")], []);
    expect(out.weeklyTrend).toHaveLength(12);
    expect(out.weeklyTrend[0]).toMatchObject({ startISO: "2026-10-23", 활동량: 4 }); // 10/22(1분기)는 빠진다
    expect(out.weeklyTrend[2]).toMatchObject({ startISO: "2026-11-06", 계약수: 1 });
    expect(out.weeklyTrend[11]).toMatchObject({ startISO: "2027-01-08", endISO: "2027-01-14", 활동량: 0, 계약수: 0 });
  });
});
