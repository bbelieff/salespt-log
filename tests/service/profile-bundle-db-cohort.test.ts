/**
 * DB 기수의 프로필 bundle(헤더 기수·이름·수강 기간·통계)은 시트 대신 DB 로 읽는다(2026-12-17 시트 읽기 한도).
 * DB 에 수강 날짜가 없거나 시트 기수면 예전처럼 시트. 이름·기수는 가상.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const readProfileBundle = vi.fn();
const readSheetlessProfileFromDb = vi.fn();
const profileStatsFromDb = vi.fn();

vi.mock("@/repo/sales", () => ({ readProfileBundle: (...a: unknown[]) => readProfileBundle(...a) }));
vi.mock("@/repo/db/client", () => ({ dbEnabled: () => true }));
vi.mock("@/repo/db/course-dates", () => ({ readSheetlessProfileFromDb: (...a: unknown[]) => readSheetlessProfileFromDb(...a) }));
vi.mock("@/repo/sheet-detach", () => ({ isSheetDetached: async () => false }));
vi.mock("@/service/profile-stats-db", () => ({ profileStatsFromDb: (...a: unknown[]) => profileStatsFromDb(...a) }));

const { readBundle, _resetBundleCacheForTest, _getSheetBundleFetchCount, _resetSheetBundleFetchCount } = await import("@/service/profile-bundle-cache");

beforeEach(() => {
  vi.clearAllMocks();
  _resetBundleCacheForTest();
  _resetSheetBundleFetchCount();
  readProfileBundle.mockResolvedValue({ cohort: "시트", name: "시트값", courseStart: new Date(), graduation: new Date(), stats: { 미팅예정: 0, 미팅완료: 0, 계약: 0 } });
  profileStatsFromDb.mockResolvedValue([{ 미팅예정: 2, 미팅완료: 3, 계약: 1 }]);
});

describe("DB 기수 프로필 bundle", () => {
  it("DB 기수는 시트를 읽지 않고 DB 로", async () => {
    readSheetlessProfileFromDb.mockResolvedValue({ cohort: "15", name: "가나다", courseStartISO: "2026-11-01", graduationISO: "2027-01-23" });
    const b = await readBundle("sheet-db");
    expect(b.name).toBe("가나다");
    expect(b.stats).toEqual({ 미팅예정: 2, 미팅완료: 3, 계약: 1 });
    expect(readProfileBundle).not.toHaveBeenCalled();
    expect(_getSheetBundleFetchCount()).toBe(0);
  });

  it("DB 기수 통계는 시트 경로와 같은 기본 창(12주로 바뀌지 않는다), 조직만 분기 12주", async () => {
    readSheetlessProfileFromDb.mockResolvedValue({ cohort: "15", name: "가나다", courseStartISO: "2026-11-01", graduationISO: "2027-01-23" });
    await readBundle("sheet-db-span");
    expect(profileStatsFromDb).toHaveBeenCalledTimes(1);
    expect(profileStatsFromDb.mock.calls[0]?.[1]).toBeUndefined();
  });

  it("DB 에 수강 날짜가 없으면 시트로", async () => {
    readSheetlessProfileFromDb.mockResolvedValue({ cohort: "15", name: "가나다", courseStartISO: "", graduationISO: "" });
    expect((await readBundle("sheet-db-nodate")).name).toBe("시트값");
    expect(readProfileBundle).toHaveBeenCalledTimes(1);
  });

  it("시트 기수(5기)는 그대로 시트", async () => {
    readSheetlessProfileFromDb.mockResolvedValue({ cohort: "5", name: "가나다", courseStartISO: "2025-01-01", graduationISO: "2025-03-01" });
    expect((await readBundle("sheet-legacy")).name).toBe("시트값");
    expect(readProfileBundle).toHaveBeenCalledTimes(1);
  });
});
