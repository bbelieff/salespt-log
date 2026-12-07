/**
 * DbNudgeBanner — 미기록 넛지 (C5). 직접생산이 "생산중인데 종료일이 지난 미완"이거나
 * 완료인데 비용(기간예산) 0 인 행을 감지해 입력을 유도. 클라 빈도제어(오늘 닫으면 숨김).
 * 데이터: useDBOverview (직접생산). 의존: C1(시작/종료·생산개수 모델).
 */
"use client";

import { useEffect, useState } from "react";
import { useDBOverview } from "@/query/db-hooks";
import { useGuardedRouter } from "@/components/DirtyGuard";
import { todayKST } from "@/util/week";

const DISMISS_KEY = "db-nudge-dismissed-on";
const num = (r: Record<string, unknown>, k: string) => Number(r[k] ?? 0) || 0;
const str = (r: Record<string, unknown>, k: string) => String(r[k] ?? "");

interface Props {
  /** 직접생산 탭으로 전환 (배너 CTA). */
  onGoDirect: () => void;
}

export default function DbNudgeBanner({ onGoDirect }: Props) {
  const overview = useDBOverview();
  const router = useGuardedRouter();
  const [dismissed, setDismissed] = useState(true); // SSR 기본 숨김 → mount 후 판정

  const today = todayKST();
  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === today);
    } catch {
      setDismissed(false);
    }
  }, [today]);

  const prods = overview.data?.productions ?? [];
  // 생산중(생산개수 0)인데 종료일이 오늘보다 이전 = 그 기간 일별 기록 유입이 없다(생산개수는 유입합 자동, ADR-0024).
  const overdueRows = prods.filter(
    (p) => num(p as never, "생산개수") === 0 && str(p as never, "종료일") && str(p as never, "종료일") < today,
  );
  const overdue = overdueRows.length;
  /** DB 목록 직접 입력을 그 생산기간 첫날로 연다 — 유입이 그 기간으로 세지게. */
  const overdueStart = overdue > 0 ? str(overdueRows[0] as never, "시작일") : "";
  // 완료인데 비용(기간예산) 0 = 비용 미입력
  const noCost = prods.filter(
    (p) => num(p as never, "생산개수") > 0 && num(p as never, "기간예산") === 0,
  ).length;

  if (dismissed || (overdue === 0 && noCost === 0)) return null;

  const close = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, today);
    } catch {
      /* ignore */
    }
  };

  const msg =
    overdue > 0
      ? `생산기간이 끝난 직접생산 ${overdue}건의 생산개수가 0이에요. 그 기간에 모은 DB를 DB 목록에 올리면 채워져요.`
      : `직접생산 ${noCost}건에 비용(기간예산)이 비어 있어요. 비용을 입력해 주세요.`;
  const openDaily = () => {
    // 일별 기록 탭을 뺐다(2026-12-06 목업) — DB 목록 직접 입력을 그 생산기간 첫날로 연다.
    const qs = new URLSearchParams({ add: "직접생산" });
    if (/^\d{4}-\d{2}-\d{2}$/.test(overdueStart)) qs.set("day", overdueStart);
    router.push(`/db-sheet?${qs.toString()}`);
  };

  return (
    <div className="mb-3 flex items-start gap-2 rounded-r-lg border-l-4 border-amber-400 bg-amber-50 px-3 py-2.5">
      <span className="shrink-0 text-base">⏰</span>
      <div className="min-w-0 flex-1">
        <p className="text-xs leading-relaxed text-amber-800">{msg}</p>
        <button
          type="button"
          onClick={overdue > 0 ? openDaily : onGoDirect}
          className="hit-44 mt-1 rounded-md bg-amber-500 px-2.5 py-1 text-px-11 font-semibold text-white hover:bg-amber-600"
        >
          {overdue > 0 ? "DB 목록에 올리기" : "직접생산 보기"}
        </button>
      </div>
      <button
        type="button"
        onClick={close}
        aria-label="오늘 그만 보기"
        className="hit-44 shrink-0 text-amber-400 hover:text-amber-700"
      >
        ✕
      </button>
    </div>
  );
}
