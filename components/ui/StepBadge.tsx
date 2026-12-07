/**
 * STEP 배지 — 사이드 탭(DesktopNav)과 같은 모양·색(2026-10-26 belie 「사이드탭의 스탭과 동일한 이미지로」).
 * 영업 3단계(2026-12-06 목업): 1 DB관리 초록 · 2 일정·계약 보라 · 3 실무/수납 빨강. DB생산은 DB관리의 한 탭이라 번호가 없다.
 * 옆에 같은 글자가 이미 읽히는 곳(사이드 탭)은 aria-hidden.
 */
export type StepId = "1" | "2" | "3";

export const STEP_BADGE_CLASS: Record<StepId, string> = {
  "1": "bg-emerald-100 text-emerald-800",
  "2": "bg-violet-100 text-violet-800",
  "3": "bg-rose-100 text-rose-800",
};

/** 내부 단계 키(2 DB관리 · 3 일정·계약 · 4 실무/수납 — 저장값·집계 키, 그대로 둔다) → 화면 번호. */
export const STEP_OF_STAGE: Record<"2" | "3" | "4", StepId> = { "2": "1", "3": "2", "4": "3" };

export default function StepBadge({ step, className = "", "aria-hidden": ariaHidden }: { step: StepId; className?: string; "aria-hidden"?: boolean }) {
  return <span aria-hidden={ariaHidden} className={`shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 text-xs font-bold ${STEP_BADGE_CLASS[step]} ${className}`}>STEP {step}</span>;
}
