/**
 * AppToast — 알림 한 줄(효과 ⑦, belie 2026-10-28). 모든 화면에서 같은 자리(휴대폰 = 아래 탭 위 가운데, PC = 아래 가운데)·같은 모양.
 * 전에는 화면마다 위·아래·높이가 달랐다. raised = 화면 아래에 고정 버튼 줄이 있는 곳(컨택)에서 그 위로 띄운다.
 * solid = 고르는 칸이 든 알림(건 시각)은 뒤 글자가 비치지 않게 바탕을 꽉 채운다.
 */
import type { ReactNode } from "react";

export default function AppToast({ children, raised = false, solid = false, staticNotice = false }: { children: ReactNode; raised?: boolean; solid?: boolean; staticNotice?: boolean }) {
  return (
    <div role="status" aria-live="polite" data-raised={raised || undefined} data-static-notice={staticNotice || undefined} className={`app-toast rounded-xl px-5 py-3 text-sm font-medium text-white shadow-lg ${solid ? "bg-slate-900" : "bg-slate-900/95"}`}>
      {children}
    </div>
  );
}
