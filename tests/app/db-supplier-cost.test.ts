/** DB생산 「공급처별 비용」 순수 집계(app/(app)/db/_lib/supplier-cost.ts) — 합성 구매·리드만 사용. */
import { describe, expect, it } from "vitest";
import { DbSheetLeadInput, type DbSheetFunnelStep, type DbSheetLead } from "@/types/db-sheet";
import { SUPPLIER_MIN_SAMPLE } from "@/app/(app)/db-sheet/_components/supplier-summary";
import { summarizeSupplierCost } from "@/app/(app)/db/_lib/supplier-cost";

let seq = 0;
function lead(supplier: string, funnel: DbSheetFunnelStep | undefined, channel: "매입DB" | "직접생산" = "매입DB"): DbSheetLead {
  seq += 1;
  const id = `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`;
  return { ...DbSheetLeadInput.parse({ id, supplier, date: "2026-10-05", channel, company: `샘플상사 ${seq}` }), revision: 1, result: "미컨택", first: "", stage: "미컨택", meetingId: null, ...(funnel ? { funnel } : {}) };
}
const many = (n: number, supplier: string, funnel?: DbSheetFunnelStep) => Array.from({ length: n }, () => lead(supplier, funnel));
const buy = (업체명: string, 개당단가: number, 주문개수: number) => ({ row: 0, 구매일: "2026-10-01", 업체명, 개당단가, 주문개수, 주문금액: 개당단가 * 주문개수 });
const pick = (data: ReturnType<typeof summarizeSupplierCost>, label: string) => data.rows.find((row) => row.label === label)!;

describe("summarizeSupplierCost", () => {
  it("구매비(부가세 제외 단가 × 개수)와 DB 목록 매입DB 성과를 같은 공급처로 잇고 단가를 나눈다", () => {
    const data = summarizeSupplierCost(
      [buy("샘플디비A", 15_000, 40), buy("샘플디비A", 15_000, 20)],
      [...many(3, "샘플디비A", "미팅"), ...many(1, "샘플디비A", "계약"), ...many(6, "샘플디비A", "유입")],
    );
    expect(pick(data, "샘플디비A")).toMatchObject({
      cost: 900_000, purchased: 60, hasPurchase: true, dbs: 10, meetings: 4, contracts: 1,
      perDb: 90_000, perMeeting: 225_000, perContract: 900_000,
    });
  });

  it("이름은 띄어쓰기·(주)·대소문자를 무시해 맞추고, 구매목록 이름을 보여 준다", () => {
    const data = summarizeSupplierCost([buy("(주)샘플 디비", 10_000, 10)], [lead("샘플디비", "미팅"), lead("샘플 디비 ", "유입")]);
    expect(data.rows).toHaveLength(1);
    expect(data.rows[0]).toMatchObject({ label: "(주)샘플 디비", dbs: 2, meetings: 1, perMeeting: 100_000 });
  });

  it("매입DB 가 아닌 리드는 세지 않는다", () => {
    const data = summarizeSupplierCost([buy("샘플디비A", 1_000, 1)], [lead("샘플디비A", "계약", "직접생산")]);
    expect(pick(data, "샘플디비A")).toMatchObject({ dbs: 0, contracts: 0, perDb: null, perContract: null });
  });

  it("한쪽만 있는 공급처도 보이고, 나눌 값이 0 이면 단가는 null", () => {
    const data = summarizeSupplierCost([buy("구매만", 5_000, 10)], [lead("DB만", "미팅")]);
    expect(pick(data, "구매만")).toMatchObject({ cost: 50_000, dbs: 0, perDb: null });
    expect(pick(data, "DB만")).toMatchObject({ cost: 0, hasPurchase: false, dbs: 1, perDb: null, perMeeting: null });
  });

  it("공급처 미입력은 한 줄로 맨 끝, 단가를 만들지 않지만 합계에는 들어간다", () => {
    const data = summarizeSupplierCost([buy("", 1_000, 10), buy("샘플디비A", 2_000, 5)], [lead("", "미팅"), lead("샘플디비A", "미팅")]);
    expect(data.rows.map((row) => row.label)).toEqual(["샘플디비A", "공급처 미입력"]);
    expect(data.rows[1]).toMatchObject({ key: "", cost: 10_000, dbs: 1, perDb: null, perMeeting: null, perContract: null });
    expect(data.total).toMatchObject({ cost: 20_000, dbs: 2, meetings: 2, perDb: 10_000, perMeeting: 10_000, perContract: null });
  });

  it("합계 단가는 구매비와 DB 가 둘 다 있는 줄만으로 — 한쪽만 있는 공급처는 빼고 이름을 알린다", () => {
    const data = summarizeSupplierCost([buy("샘플디비A", 10_000, 4), buy("구매만", 5_000, 10)], [...many(4, "샘플디비A", "미팅"), ...many(6, "DB만")]);
    expect(data.total).toMatchObject({ cost: 90_000, dbs: 10, meetings: 4, perDb: 10_000, perMeeting: 10_000 });
    expect(data.leftOut).toEqual(["구매만", "DB만"]);
  });

  it("구매비 큰 순으로 줄을 세운다", () => {
    const data = summarizeSupplierCost([buy("작은곳", 1_000, 1), buy("큰곳", 1_000, 100)], []);
    expect(data.rows.map((row) => row.label)).toEqual(["큰곳", "작은곳"]);
  });

  it(`최저는 DB ${SUPPLIER_MIN_SAMPLE}건 이상 공급처 둘 이상을 비교할 때만 — 계약당이 먼저, 없으면 미팅당`, () => {
    const n = SUPPLIER_MIN_SAMPLE;
    const contracts = summarizeSupplierCost(
      [buy("비싼곳", 10_000, n), buy("싼곳", 5_000, n)],
      [...many(n - 1, "비싼곳"), lead("비싼곳", "계약"), ...many(n - 1, "싼곳"), lead("싼곳", "계약")],
    );
    expect(contracts).toMatchObject({ best: "싼곳", bestBy: "perContract" });
    expect(contracts.headline).toEqual({ before: "계약 1건에 가장 적게 든 공급처 ", name: "싼곳", after: " · 계약당 100,000원" });

    const meetings = summarizeSupplierCost(
      [buy("가", 10_000, n), buy("나", 8_000, n)],
      [...many(n - 1, "가"), lead("가", "미팅"), ...many(n - 1, "나"), lead("나", "미팅")],
    );
    expect(meetings).toMatchObject({ best: "나", bestBy: "perMeeting" });

    const small = summarizeSupplierCost([buy("가", 10_000, 3), buy("나", 8_000, 3)], [lead("가", "계약"), lead("나", "계약")]);
    expect(small).toMatchObject({ best: null, bestBy: null, headline: null });

    const alone = summarizeSupplierCost([buy("가", 10_000, n)], [...many(n - 1, "가"), lead("가", "계약")]);
    expect(alone.best).toBeNull();
  });

  it("아무것도 없으면 빈 줄", () => {
    expect(summarizeSupplierCost([], []).rows).toEqual([]);
  });
});
