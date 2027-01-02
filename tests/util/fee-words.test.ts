/** 수임비 줄여 읽기·최근 금액·저장할 수 없는 값·다음 평일. */
import { describe, expect, it } from "vitest";
import { feeRead, feeWords } from "@/lib/format/money";
import { daysLater, shortDay } from "@/app/(app)/schedule/_lib/next-step";
import { feeProblem, latestFee } from "@/app/(app)/schedule/_components/board/ContractFields";
import type { ContractPayment } from "@/types";

describe("수임비", () => {
  it("만 원에서 반올림하지 않는다", () => {
    expect([3_355_000, 500_000, 100_000_000, 120_005_000, 0, 300].map(feeWords)).toEqual(["335만 5,000", "50만", "1억", "1억 2,000만 5,000", "0", "300"]);
    expect([0, 500_000, 3_355_000].map(feeRead)).toEqual(["0원", "50만 원", "335만 5,000원"]);
  });
  it("빈칸과 1만 원 미만은 막고 0원은 된다", () => {
    expect([null, 1, 9_999].map((v) => !!feeProblem(v))).toEqual([true, true, true]);
    expect([0, 10_000].map(feeProblem)).toEqual(["", ""]);
  });
  it("최근 = 계약일이 늦은 것, 같은 날은 행번호가 큰 것. 단추 금액·0원·해지는 건너뛴다", () => {
    const r = (row: number, 계약일: string, 수임비: number, 해지일 = "") => ({ row, 계약일, 수임비, 해지일 }) as unknown as ContractPayment;
    const rows = [r(1, "2026-12-01", 1_320_000), r(2, "2026-12-01", 1_400_000), r(3, "2026-12-05", 500_000), r(4, "2026-12-06", 0), r(5, "2026-12-07", 2_000_000, "2026-12-08")];
    expect(latestFee(rows, [0, 500_000])).toBe(1_400_000);
    expect(latestFee([], [])).toBeUndefined();
  });
});
describe("날짜", () => {
  it("주말이면 월요일, 해를 넘겨도 맞다", () => {
    expect([daysLater("2027-01-02", 1), daysLater("2027-01-01", 1), daysLater("2026-12-31", 1)]).toEqual(["2027-01-04", "2027-01-04", "2027-01-01"]);
    expect(shortDay("2027-01-12")).toBe("1/12 (화)");
  });
});
