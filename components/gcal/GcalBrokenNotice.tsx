"use client";
/**
 * GcalBrokenNotice — 구글이 캘린더 연결을 거절했을 때(토큰 만료·해제) 캘린더·일정 화면 아래 왼쪽에 띄우는 한 줄
 * (gcal 개선 1c, 2026-12-13). 예전엔 연동 카드를 열어 봐야만 알 수 있었다. 닫으면 이 화면에서는 다시 안 뜬다.
 * 화면 흐름을 밀지 않도록 고정 위치 — 토스트 자리(가운데)와 오른쪽 아래 떠 있는 버튼(폰 96px)은 피한다.
 */
import { useState } from "react";

export default function GcalBrokenNotice({ show }: { show: boolean }) {
  const [closed, setClosed] = useState(false);
  if (!show || closed) return null;
  return (
    <div role="status" className="fixed bottom-[calc(env(safe-area-inset-bottom)+12px)] left-3 right-24 z-40 flex items-center pc:right-auto gap-2 rounded-xl border border-red-200 bg-white py-2 pl-3 pr-1.5 text-sm shadow-lg">
      <span title="구글 캘린더 연결이 풀렸어요" className="min-w-0 truncate font-medium text-red-700">구글 연결이 풀렸어요</span>
      <a href="/api/gcal/auth" className="inline-flex h-8 shrink-0 items-center rounded-lg bg-neutral-900 px-3 text-xs font-medium text-white">다시 연결</a>
      <button type="button" aria-label="안내 닫기" onClick={() => setClosed(true)} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600">✕</button>
    </div>
  );
}
