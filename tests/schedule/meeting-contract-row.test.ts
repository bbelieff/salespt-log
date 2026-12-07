/** 일정 창 3STEP 정리(2026-12-06) — 계약 미팅의 실무/수납 행 찾기·주소, 요약 숫자 정의(PC·폰 공통). */
import { describe, expect, it } from "vitest";
import { findMeetingContract, paymentHref } from "@/app/(app)/schedule/_lib/contract-row";
import { resultCounts } from "@/app/(app)/schedule/_lib/board";
import { parsePaymentRowTarget } from "@/lib/util/payment-focus";
import type { ContractPayment, Meeting } from "@/types";

const row = (r: Partial<ContractPayment> & { row: number }) =>
  ({ 계약일: "2026-12-01", 업체명: "가상상사", linkedMeetingId: "", ...r } as ContractPayment);
const meeting = { id: "m-1", 미팅날짜: "2026-12-01", 업체명: "가상상사" };

describe("계약 미팅 → 실무/수납 행", () => {
  it("연결 미팅 id 가 먼저 — 이름·날짜가 달라도 그 행", () => {
    const rows = [row({ row: 5 }), row({ row: 9, 업체명: "바뀐이름", 계약일: "2026-12-03", linkedMeetingId: "m-1" })];
    expect(findMeetingContract(rows, meeting)?.row).toBe(9);
  });

  it("id 가 없으면 계약일 + 「(변경)」 뗀 업체명", () => {
    expect(findMeetingContract([row({ row: 4 })], { ...meeting, 업체명: "(변경) 가상상사" })?.row).toBe(4);
  });

  it("「영업기록 없이 추가」한 행은 이름·날짜가 같아도 고르지 않는다", () => {
    expect(findMeetingContract([row({ row: 7, linkedMeetingId: "manual:k1" })], meeting)).toBeUndefined();
  });

  it("다른 날짜·다른 업체는 없음", () => {
    expect(findMeetingContract([row({ row: 3, 계약일: "2026-12-02" }), row({ row: 6, 업체명: "다른상사" })], meeting)).toBeUndefined();
  });

  it("주소는 실무/수납이 읽는 ?row= 형식, 행을 모르면 목록", () => {
    expect(paymentHref(12)).toBe("/payment?row=12");
    expect(parsePaymentRowTarget(paymentHref(12).split("?")[1]!)).toEqual({ row: 12, slot: null });
    expect(paymentHref(null)).toBe("/payment");
    expect(paymentHref(undefined)).toBe("/payment");
  });
});

describe("요약 숫자 — PC·폰 같은 정의", () => {
  it("지금 상태 그대로 하나씩 센다(예정=예약+변경 같은 겹침 없음)", () => {
    const ms = (["예약", "예약", "변경", "계약", "완료", "취소"] as const).map((상태, i) => ({ id: `m${i}`, 상태 } as Meeting));
    expect(resultCounts(ms)).toEqual({ 예약: 2, 계약: 1, 완료: 1, 변경: 1, 취소: 1 });
    expect(Object.values(resultCounts(ms)).reduce((a, b) => a + b, 0)).toBe(ms.length);
  });
});
