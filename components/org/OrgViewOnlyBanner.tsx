/**
 * OrgViewOnlyBanner — 조직 관리자가 「기록 보기」로 연 탭 맨 위 띠(3단계, ADR-0046).
 * 그 탭은 보기 전용이다: 서버가 저장을 거절하고(관리자 본인 기록으로 새지 않게), 이 띠가 누구 기록인지 늘 보여 준다.
 * 「닫기」 = 대리 보기를 끄고 탭을 닫는다. 탭이 안 닫히는 브라우저는 조직 관리 화면으로 돌아간다.
 */
"use client";

import { useState } from "react";

export default function OrgViewOnlyBanner({ name }: { name: string }) {
  const [busy, setBusy] = useState(false);

  async function close() {
    setBusy(true);
    try {
      await fetch("/api/org/view", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: null }),
      });
    } finally {
      window.close();
      window.location.assign("/org");
    }
  }

  return (
    <div role="status" className="sticky top-0 z-40 flex items-center gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2">
      <p className="min-w-0 flex-1 break-words text-sm text-amber-900">
        <b className="font-black">{name}</b> 님 기록 · 보기 전용
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={close}
        className="min-h-11 shrink-0 rounded-lg border border-amber-300 bg-white px-4 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
      >
        닫기
      </button>
    </div>
  );
}
