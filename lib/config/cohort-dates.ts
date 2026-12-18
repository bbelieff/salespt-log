/**
 * Layer: config — 기간·날짜 정책 상수 SSOT (R4 W1-0 공용부 계약).
 *
 * 이 파일 밖에서 아래 매직값(50/57/10/8)을 다시 하드코딩하면
 * `tests/structural/period-hardcode.test.ts` (G1~G8) 가 실패한다.
 *
 * ⚠️ 세 가지 서로 다른 상한을 혼동하지 말 것 (r4-hardcode-inventory §5-1 핵심 리스크):
 *  - **물리 상한** MAX_SHEET_WEEK(10) — 시트 영업관리 블록이 물리적으로 10주까지만 존재.
 *    좌표 산술(salesRowFor)이 이 밖에서 throw. 무제한(R4)은 DB 정본 전환/템플릿 확장 필요.
 *  - **통계 창** STATS_WEEKS(8) — 9기 이하·비숫자 기수의 퍼널/스킬/주차별 집계 창. 숫자 10기+ 는 12주(ADR-0032).
 *  (옛 **정책 상한** 편집 유예 +69일은 ADR-0031 로 폐지 — 수료 후에도 계속 입력한다. 상수도 2026-10-15 삭제.)
 */

import { isOrgCohortLabel, type OrgPeriodPick } from "@/types";

/**
 * 종강총회 offset (7기+ 현행): O2 = O1 + 50일. ADR-0005.
 * production 은 시트 O2 **직접값**이 진실 — 이 상수는 fixture/진단 전용.
 */
export const GRADUATION_OFFSET_DAYS = 50;

/** 6기 이하 legacy: O2 = O1 + 57일 (ADR-0005). 역시 O2 직접값이 진실. */
export const GRADUATION_OFFSET_DAYS_LEGACY = 57;

/**
 * 시트 영업관리 블록의 물리 주차 상한 (1~10주).
 * blockStart + (week-1)*blockStride 좌표 산술이 유효한 범위 — 정책이 아니라 시트 구조.
 */
export const MAX_SHEET_WEEK = 10;

/** 통계(퍼널·주차별 집계·전광판) 창 = 8주. 유예 주(9~10)는 통계 밖. CLAUDE.md §2.5. */
export const STATS_WEEKS = 8;
const EXTENDED_COURSE_WEEKS = 12;
const EXTENDED_COHORT_MIN = 10;
const COHORT_10_CEREMONY_OVERRIDE = "2026-10-25";
export function parseNumericCohort(cohort: string | null | undefined): number | null {
  if (cohort == null) return null;
  const t = cohort.trim();
  if (t === "") return null;
  const m = t.match(/^(\d+)기?$/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isSafeInteger(n) ? n : null;
}
export function courseWeeksForCohort(cohort: string | null | undefined): number {
  if (isOrgCohortLabel(cohort)) return ORG_QUARTER_WEEKS; // 상시형 조직 = 분기 12주(ADR-0046)
  const n = parseNumericCohort(cohort);
  return n !== null && n >= EXTENDED_COHORT_MIN ? EXTENDED_COURSE_WEEKS : STATS_WEEKS;
}
export function isExtendedCourseCohort(cohort: string | null | undefined): boolean {
  const n = parseNumericCohort(cohort);
  return n !== null && n >= EXTENDED_COHORT_MIN;
}
function parseISODateUTC(s: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const parts = s.split("-").map(Number);
  const y = parts[0]!;
  const mo = parts[1]!;
  const d = parts[2]!;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt;
}
function toISODateUTC(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}
export function courseEndISO(start: string, cohort?: string | null): string {
  const s = parseISODateUTC(start);
  if (!s) return "";
  const weeks = courseWeeksForCohort(cohort ?? null);
  const end = new Date(s.getTime() + (weeks * 7 - 1) * 86400000);
  return toISODateUTC(end);
}
export function ceremonyISO(start: string, cohort?: string | null): string {
  const n = parseNumericCohort(cohort ?? null);
  if (n === null || n < EXTENDED_COHORT_MIN) return "";
  const s = parseISODateUTC(start);
  if (!s) return "";
  if (n === EXTENDED_COHORT_MIN) return COHORT_10_CEREMONY_OVERRIDE;
  const lastWeek = (EXTENDED_COURSE_WEEKS - 1) * 7;
  for (let off = lastWeek; off < lastWeek + 7; off++) {
    const d = new Date(s.getTime() + off * 86400000);
    if (d.getUTCDay() === 6) return toISODateUTC(d);
  }
  return "";
}

/** 상시형 조직 통계 기간(ADR-0046) — 조직을 시작한 금요일부터 12주씩 끊은 「분기」. 새 분기는 0 에서 다시 센다.
 * 시작 금요일 = 조직 행들의 가장 이른 기준일(나중에 더한 사람은 기준일이 늦다 — repo readOrgStartISO). */
export const ORG_QUARTER_WEEKS = 12;
const QUARTER_DAYS = ORG_QUARTER_WEEKS * 7;
const DAY_MS = 86_400_000;
const isoMs = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const msISO = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** 그 날짜가 든 분기 번호(1부터). 조직 시작 전 날짜는 1분기. */
export function orgQuarterNo(orgStartISO: string, dateISO: string): number {
  const days = Math.round((isoMs(dateISO) - isoMs(orgStartISO)) / DAY_MS);
  return days < 0 ? 1 : Math.floor(days / QUARTER_DAYS) + 1;
}

/** N분기의 첫날·마지막 날(금~목, ISO). */
export function orgQuarterRange(orgStartISO: string, no: number): { startISO: string; endISO: string } {
  const start = isoMs(orgStartISO) + (no - 1) * QUARTER_DAYS * DAY_MS;
  return { startISO: msISO(start), endISO: msISO(start + (QUARTER_DAYS - 1) * DAY_MS) };
}

/** 직접 설정 기간의 최대 길이(일). */
export const ORG_PERIOD_MAX_DAYS = 366;

function isRealISO(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return msISO(isoMs(iso)) === iso;
}

/**
 * 조직 통계 기간 — 분기 번호(0·범위 밖 = 이번 분기) 또는 직접 설정(양끝 포함). 직접 설정이 틀리면 error 글.
 * 조직 관리 화면과 조직원 대시보드가 같은 기간 규칙을 쓴다(ADR-0046).
 */
export function orgPeriodWindow(
  orgStartISO: string,
  todayISO: string,
  pick: OrgPeriodPick,
): { startISO: string; endISO: string; quarterNo: number; currentQuarterNo: number } | { error: string } {
  const current = orgQuarterNo(orgStartISO, todayISO);
  if ("from" in pick) {
    const { from, to } = pick;
    if (!isRealISO(from) || !isRealISO(to)) return { error: "날짜를 다시 골라 주세요." };
    if (from > to) return { error: "시작일이 종료일보다 늦어요." };
    if ((isoMs(to) - isoMs(from)) / DAY_MS > ORG_PERIOD_MAX_DAYS) return { error: "기간은 1년까지 고를 수 있어요." };
    return { startISO: from, endISO: to, quarterNo: 0, currentQuarterNo: current };
  }
  const q = Number.isInteger(pick.quarter) && pick.quarter >= 1 && pick.quarter <= current ? pick.quarter : current;
  const r = orgQuarterRange(orgStartISO, q);
  return { startISO: r.startISO, endISO: r.endISO, quarterNo: q, currentQuarterNo: current };
}

/** 기간(양끝 포함)을 금~목 주로 나눈 칸 수 — 마지막 주는 덜 찰 수 있다. */
export function periodWeekCount(startISO: string, endISO: string): number {
  return Math.max(1, Math.ceil((Math.round((isoMs(endISO) - isoMs(startISO)) / DAY_MS) + 1) / 7));
}
