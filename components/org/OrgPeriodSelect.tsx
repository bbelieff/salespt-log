/**
 * OrgPeriodSelect — 조직 관리 화면의 숫자 기간(ADR-0046). 기본은 이번 분기(조직 시작 금요일부터 12주씩),
 * 지난 분기를 고르거나 「직접 설정」으로 시작일·종료일을 정한다. 날짜 칸은 앱 공용 달력(DateInputCustom).
 */
"use client";

import { useState } from "react";
import DateInputCustom from "@/components/ui/DateInputCustom";
import { orgQuarterRange } from "@/config/cohort-dates";
import type { OrgManageView, OrgPeriodPick } from "@/types";

const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;

/** 「2분기 · 3/5~5/27」 */
export function orgQuarterLabel(orgStartISO: string, no: number): string {
  const r = orgQuarterRange(orgStartISO, no);
  return `${no}분기 · ${md(r.startISO)}~${md(r.endISO)}`;
}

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

  function setRange(f: string, t: string) {
    setFrom(f);
    setTo(t);
    if (f && t && f <= t) onPick({ from: f, to: t });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor="org-period" className="shrink-0 text-xs font-bold text-slate-500">
        기간
      </label>
      <select
        id="org-period"
        value={custom ? "custom" : String(view.quarterNo)}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "custom") {
            setCustom(true);
            setRange(view.periodFrom, view.periodTo);
            return;
          }
          setCustom(false);
          const n = Number(v);
          onPick({ quarter: n === view.currentQuarterNo ? 0 : n });
        }}
        className="min-h-11 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-base tabular-nums sm:text-sm"
      >
        {Array.from({ length: view.currentQuarterNo }, (_, i) => view.currentQuarterNo - i).map((n) => (
          <option key={n} value={n}>
            {orgQuarterLabel(view.orgStartISO, n)}
            {n === view.currentQuarterNo ? " (이번)" : ""}
          </option>
        ))}
        <option value="custom">직접 설정…</option>
      </select>
      {custom && (
        <span className="flex items-center gap-1.5">
          <DateInputCustom compact ariaLabel="시작일" value={from} onChange={(v) => setRange(v, to)} className="h-11 !w-36 shrink-0" />
          <span className="text-slate-300" aria-hidden="true">
            –
          </span>
          <DateInputCustom compact ariaLabel="종료일" value={to} onChange={(v) => setRange(from, v)} className="h-11 !w-36 shrink-0" />
        </span>
      )}
      {reversed && (
        <span role="alert" className="text-xs text-red-700">
          시작일이 종료일보다 늦어요.
        </span>
      )}
      {loading && <span className="text-xs text-slate-400">불러오는 중…</span>}
    </div>
  );
}
