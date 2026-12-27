/**
 * AutosaveStatus — compact aria-live autosave state. Place near the relevant
 * section heading. Never a card, never a footer. Routine success is quiet text.
 */
"use client";

import { CONTRACT_KEY_TAKEN } from "@/util/contract-ref";
import type { AutosaveStatus as Status } from "./useAutosave";

export default function AutosaveStatus({
  status,
  error,
  savedAt,
  onRetry,
  canUndo,
  onUndo,
}: {
  status: Status;
  error?: string;
  savedAt?: number | null;
  onRetry?: () => void;
  canUndo?: boolean;
  onUndo?: () => void;
}) {
  const time =
    savedAt != null
      ? new Date(savedAt).toLocaleTimeString("ko-KR", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;
  return (
    <span aria-live="polite" className="inline-flex min-w-0 flex-wrap items-center justify-end gap-1 text-right text-xs text-slate-400">
      {status === "pending" && <span>저장중..</span>}
      {status === "saved" && <span>저장됨{time ? ` ${time}` : ""}</span>}
      {status === "error" && (
        <span title={error || undefined} aria-label={error ? `저장 실패: ${error}` : "저장 실패"} className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-red-600">
          저장 실패
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-11 underline underline-offset-2"
            >
              다시 시도
            </button>
          )}
        </span>
      )}
      {/* 다시 눌러도 안 되는 거절은 이유를 글로 — title 은 휴대폰에서 안 보인다. 글이 길어서, 옆에 다른 것이 있는 줄은 실패일 때 flex-wrap 으로 줄을 나눈다. */}
      {status === "error" && error === CONTRACT_KEY_TAKEN && <span className="w-full break-keep text-red-600">{error}</span>}
      {status !== "error" && canUndo && onUndo && (
        <button
          type="button"
          onClick={onUndo}
          className="min-h-11 underline underline-offset-2"
        >
          되돌리기
        </button>
      )}
    </span>
  );
}
