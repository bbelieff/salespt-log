"use client";
/**
 * 계약 저장 뒤 알림 카드 — 「계약 저장, 실무/수납에 추가됐어요」 + 「실무/수납에서 열기」(2026-12-06 3STEP 정리).
 * 미팅 창이 닫혀도(대시보드 줄 안 입력칸은 저장하면 줄이 빠진다) 이어서 갈 곳이 남도록 페이지 맨 위 알림 자리(AppToast)에 띄운다.
 * 띄우는 쪽 = useManualLinkPrompt(계약 저장 단계의 창들을 한곳에서 띄운다). 10초 뒤·✕·이동하면 닫힌다(첫 할 일을 못 저장했으면 저절로 닫히지 않는다).
 * data-board-keep = 주간 보드 미팅 창이 이 카드를 누를 때 닫히지 않게(BoardPopover 바깥 누르기 예외).
 */
import type { Route } from "next";
import { useRouter } from "next/navigation";
import AppToast from "@/components/ui/AppToast";
import { useGuardedNav } from "@/components/DirtyGuard";
import { paymentHref } from "../_lib/contract-row";

export interface Handoff {
  /** 실무/수납 장부 행 — 모르면 null(목록으로). */
  row: number | null;
  /** 같은 이름 업체와 연결했으면 true. */
  linked: boolean;
  /** 계약과 함께 잡은 첫 할 일 — 못 저장했으면 이 알림에서 그것만 다시 저장한다. */
  first?: { text: string; state: "saved" | "saving" | "failed"; save: () => Promise<unknown> };
}

export default function ContractHandoff({ handoff, onRetryFirst, onClose }: { handoff: Handoff; onRetryFirst: () => void; onClose: () => void }) {
  const router = useRouter();
  const guarded = useGuardedNav();
  const { first } = handoff;
  const open = () => {
    onClose();
    guarded(() => router.push(paymentHref(handoff.row) as Route));
  };
  return (
    <AppToast>
      <div data-board-keep className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="flex min-w-0 items-center gap-2">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-green-400" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>
          {handoff.linked ? "계약 저장, 실무/수납 업체와 연결했어요" : "계약 저장, 실무/수납에 추가됐어요"}
        </span>
        {first && (
          <span className="flex w-full flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0 [overflow-wrap:anywhere]">{first.state === "saved" ? `첫 할 일 ${first.text}` : "첫 할 일은 저장하지 못했어요"}</span>
            {first.state !== "saved" && (
              <button type="button" disabled={first.state === "saving"} onClick={onRetryFirst} className="hit-44 relative h-8 rounded-lg border border-white/40 px-3 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-60">
                {first.state === "saving" ? "저장하는 중…" : "다시 저장"}
              </button>
            )}
          </span>
        )}
        <span className="ml-auto flex items-center gap-1">
          <button type="button" onClick={open} className="min-h-11 rounded-lg bg-white px-3 text-sm font-bold text-slate-900 hover:bg-slate-100 pc:min-h-9">
            실무/수납에서 열기
          </button>
          <button type="button" onClick={onClose} aria-label="알림 닫기" className="grid h-11 w-11 place-items-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white pc:h-9 pc:w-9">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </span>
      </div>
    </AppToast>
  );
}
