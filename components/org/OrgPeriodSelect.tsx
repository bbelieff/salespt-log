/**
 * OrgPeriodSelect — 조직 숫자 기간(ADR-0046). 기본은 이번 분기(조직 시작 금요일부터 12주씩).
 * ‹ › 로 분기를 하나씩 넘기고(캘린더 달 이동과 같은 꼴), 「기간 직접 정하기」로 시작일·종료일을 정한다.
 * 날짜 칸은 앱 공용 달력(DateInputCustom). 조직 관리 화면과 조직원 대시보드 「성과」 줄이 같이 쓴다.
 */
"use client";

import { useState } from "react";
import DateInputCustom from "@/components/ui/DateInputCustom";
import type { OrgManageView, OrgPeriodPick } from "@/types";

const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;

const chev = (d: string) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
const ARROW =
  "grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:text-slate-300 disabled:hover:bg-transparent";
const LINK = "min-h-11 shrink-0 rounded-lg px-2 text-xs font-bold text-blue-700 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400";

export default function OrgPeriodSelect({
  view,
  onPick,
  loading,
}: {
  view: Pick<OrgManageView, "orgStartISO" | "quarterNo" | "currentQuarterNo" | "periodFrom" | "periodTo">;
  onPick: (pick: OrgPeriodPick) => void;
  loading?: boolean;
}) {
  const [custom, setCustom] = useState(view.quarterNo === 0);
  const [from, setFrom] = useState(view.periodFrom);
  const [to, setTo] = useState(view.periodTo);
  const reversed = custom && !!from && !!to && from > to;
  // 직접 설정에서 분기로 돌아오면 이번 분기부터.
  const shown = view.quarterNo || view.currentQuarterNo;
  const isNow = shown === view.currentQuarterNo;

  function setRange(f: string, t: string) {
    setFrom(f);
    setTo(t);
    if (f && t && f <= t) onPick({ from: f, to: t });
  }
  const goQuarter = (n: number) => onPick({ quarter: n === view.currentQuarterNo ? 0 : n });

  return (
    <div className="flex w-full min-w-0 flex-col gap-1 sm:w-80" aria-busy={loading || undefined}>
      {custom ? (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1.5">
          <DateInputCustom compact ariaLabel="시작일" value={from} onChange={(v) => setRange(v, to)} className="h-11 min-w-0 flex-1" />
          <span className="text-slate-400" aria-hidden="true">
            ~
          </span>
          <DateInputCustom compact ariaLabel="종료일" value={to} onChange={(v) => setRange(from, v)} className="h-11 min-w-0 flex-1" />
        </div>
      ) : (
        <nav aria-label="기간" className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
          <button type="button" aria-label="이전 분기" disabled={shown <= 1} onClick={() => goQuarter(shown - 1)} className={ARROW}>
            {chev("M15 18l-6-6 6-6")}
          </button>
          <p className="min-w-0 flex-1 text-center" aria-live="polite">
            <span className="block text-sm font-black text-slate-900">
              {shown}분기{isNow ? " · 이번" : ""}
            </span>
            <span className="block text-xs tabular-nums text-slate-500">
              {md(view.periodFrom)} ~ {md(view.periodTo)}
            </span>
          </p>
          <button type="button" aria-label="다음 분기" disabled={isNow} onClick={() => goQuarter(shown + 1)} className={ARROW}>
            {chev("M9 18l6-6-6-6")}
          </button>
        </nav>
      )}
      <div className="flex items-center justify-end gap-2">
        {reversed && (
          <span role="alert" className="mr-auto text-xs text-red-700">
            시작일이 종료일보다 늦어요.
          </span>
        )}
        {loading && <span className="mr-auto text-xs text-slate-400">불러오는 중…</span>}
        {custom ? (
          <button
            type="button"
            onClick={() => {
              setCustom(false);
              onPick({ quarter: 0 });
            }}
            className={LINK}
          >
            분기로 보기
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setCustom(true);
              setRange(view.periodFrom, view.periodTo);
            }}
            className={LINK}
          >
            기간 직접 정하기
          </button>
        )}
      </div>
    </div>
  );
}
