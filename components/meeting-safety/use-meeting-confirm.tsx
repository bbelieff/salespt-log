"use client";
/**
 * 미팅 화면의 「정말 할까요?」 확인 — 브라우저 confirm() 대신 앱 확인 창(MeetingSafetyDialog) 하나로(2026-12-06 3STEP 정리).
 * 되돌리기·추가 미팅 지우기처럼 무언가 함께 사라지는 동작에 쓴다. ask() 가 고른 값을 돌려준다(돌아가기·Esc·바깥 = false).
 * 모양은 적던 카드 지우기 확인(use-draft-remove-confirm)과 같다: 본문 한두 줄 + [돌아가기] [빨간 확인].
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import MeetingSafetyDialog from "./MeetingSafetyDialog";

export interface MeetingConfirm {
  title: string;
  body: ReactNode;
  /** 빨간 버튼 글자 — 할 일을 그대로(「계약까지 되돌리기」). */
  confirmLabel: string;
}

export function useMeetingConfirm() {
  const [req, setReq] = useState<MeetingConfirm | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const finish = (ok: boolean) => { resolver.current?.(ok); resolver.current = null; setReq(null); };
  useEffect(() => () => { resolver.current?.(false); }, []);
  const ask = (next: MeetingConfirm) =>
    new Promise<boolean>((resolve) => { resolver.current?.(false); resolver.current = resolve; setReq(next); });
  const element = req ? (
    <MeetingSafetyDialog title={req.title} onClose={() => finish(false)}>
      <div className="mb-4 text-sm leading-relaxed text-slate-600">{req.body}</div>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="min-h-11 rounded-lg border px-4 py-2 text-sm" onClick={() => finish(false)}>돌아가기</button>
        <button type="button" className="min-h-11 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-bold text-red-700" onClick={() => finish(true)}>{req.confirmLabel}</button>
      </div>
    </MeetingSafetyDialog>
  ) : null;
  return { ask, element };
}
