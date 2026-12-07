/**
 * 계약 미팅 → 실무/수납 장부 행 찾기 (순수 · 2026-12-06 3STEP 정리).
 * 계약 칸(업체명·수임비·계약일·메모)은 실무/수납이 고친다 — 일정 창은 읽기만 하고 그 행으로 보내 준다.
 * 찾는 순서는 서버 appendFromContract 와 같다: 연결 미팅 id → (계약일 + 「(변경)」 뗀 업체명, 「영업기록 없이 추가」 행 제외).
 * 그래서 여기서 못 찾은 미팅은 서버도 못 찾는다 — 「실무/수납에 넣기」가 새 행을 만드는 게 맞는 경우다.
 */
import type { ContractPayment } from "@/types";
import { isManualContractLink } from "@/util/contract-link";
import { stripRescheduleMark } from "@/util/reschedule-mark";

export function findMeetingContract(
  rows: readonly ContractPayment[],
  meeting: { id: string; 미팅날짜: string; 업체명: string },
): ContractPayment | undefined {
  const byId = rows.find((r) => r.linkedMeetingId === meeting.id);
  if (byId) return byId;
  const name = stripRescheduleMark(meeting.업체명);
  const date = meeting.미팅날짜.trim();
  return rows.find(
    (r) => !isManualContractLink(r.linkedMeetingId) && r.계약일.trim() === date && stripRescheduleMark(r.업체명) === name,
  );
}

/** 실무/수납에서 그 계약 행을 펼친 채 여는 주소(lib/util/payment-focus.ts 가 읽는 형식). 행을 모르면 목록. */
export function paymentHref(row: number | null | undefined): string {
  return row != null ? `/payment?row=${row}` : "/payment";
}
