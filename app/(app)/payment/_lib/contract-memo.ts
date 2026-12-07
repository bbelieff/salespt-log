/**
 * 「계약 메모」 한 칸 — 미팅에서 적은 계약조건(04 업체관리 P)과 실무/수납의 계약비고(DB)를 화면에서 하나로 보인다.
 *
 * 저장 위치는 그대로 둔다(호환):
 *   - 고치면 계약비고에 저장한다(기존 계약 PATCH 경로).
 *   - 계약비고가 비어 있으면 미팅 계약조건을 보여 준다. 계약조건은 목록 응답이 실어 줄 때만 있다(선택 칸).
 *   - 계약조건은 여기서 바꾸지 않는다 — 미팅 쪽 원래 기록으로 남는다.
 */
import type { ContractPayment } from "@/types";

/** 목록 응답이 연결 미팅의 계약조건을 함께 줄 때의 모양(읽기 전용). */
export type ContractWithMeetingTerms = ContractPayment & { 계약조건?: string };

export function contractMemo(cp: ContractWithMeetingTerms): string {
  const own = cp.계약비고 ?? ""; // 목록 응답은 화면에서 다시 검사하지 않는다 — 옛 행에 칸이 없을 수 있다.
  return own.trim() ? own : (cp.계약조건 ?? "").trim();
}

/** 계약비고 자리에 「계약 메모」를 채운 계약 — 상세 초안의 시작값(빈 칸은 ""). 바뀔 게 없으면 같은 객체. */
export function withContractMemo<T extends ContractWithMeetingTerms>(cp: T): T {
  const memo = contractMemo(cp);
  return memo === cp.계약비고 ? cp : { ...cp, 계약비고: memo };
}
