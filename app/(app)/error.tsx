"use client";
/**
 * 화면 오류(2026-12-03 수강생 제보) — 흰 화면 「Application error」 대신 다시 불러오기를 보인다.
 * 배포 직후 옛 화면이 없어진 조각 파일을 부르다 실패한 경우(ChunkLoadError)는 1분에 한 번만 저절로 새로고침한다.
 * 오류 문장은 오류신고에 붙도록 남긴다(저장·전송 없음).
 */
import { useEffect } from "react";
import { recordError } from "@/components/bug-report/error-log";

const STALE_BUILD = /ChunkLoadError|Loading (CSS )?chunk|dynamically imported module|Importing a module script failed/i;
const RELOAD_KEY = "app-error-reloaded-at";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    recordError(`${error.name}: ${error.message}`);
    if (!STALE_BUILD.test(`${error.name} ${error.message}`)) return;
    try {
      const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
      if (Date.now() - last < 60_000) return;
      sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    } catch { return; }
    window.location.reload();
  }, [error]);
  return <section role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-20 text-center">
    <h1 className="text-base font-bold text-slate-900">화면을 불러오지 못했어요</h1>
    <div className="flex gap-2">
      <button type="button" className="btn-depth-blue rounded-lg px-4 py-2 text-sm font-bold" onClick={() => window.location.reload()}>새로고침</button>
      <button type="button" className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700" onClick={reset}>다시 시도</button>
    </div>
  </section>;
}
