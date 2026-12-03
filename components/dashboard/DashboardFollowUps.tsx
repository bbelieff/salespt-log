"use client";

import DashboardFollowUpsView from "./DashboardFollowUpsView";
import { useTodayFollowUps } from "./useTodayFollowUps";
import BadgeChip from "@/components/badges/BadgeChip";
import type { ReactNode } from "react";
import type { FollowUpItem } from "@/lib/analytics/dashboard-follow-ups";

/** trackHandled=false 면 이 기기의 「오늘 N건 처리」를 세지 않는다(관리자가 다른 사람 화면을 볼 때). handledScope 는 한 브라우저의 계정을 가른다. */
export default function DashboardFollowUps({ todayISO, trackHandled = true, handledScope, renderInline }: { todayISO: string; trackHandled?: boolean; handledScope?: string; renderInline?: (item: FollowUpItem) => ReactNode }) {
  const { summary, loading, anyFailure, allFailed, hasRecords, retry } = useTodayFollowUps(todayISO);
  // 불러오는 동안 구역 자리(제목·건수·막대·줄 세 개)를 먼저 잡는다.
  if (loading) return <section data-dashboard-follow-ups aria-label="오늘 챙길 일" aria-busy="true" className="follow-ups-card ft-card tz-zone">
    <div className="fx-skeleton h-4 w-28 rounded-md" />
    <div className="fx-skeleton mt-2 h-7 w-40 rounded-md" />
    <div className="fx-skeleton mt-3 h-2.5 w-full rounded-full" />
    <div className="mt-3 space-y-2">{[0, 1, 2].map(i => <div key={i} className="fx-skeleton h-11 w-full rounded-lg" />)}</div>
  </section>;
  const notice = <>
    {summary.unlinkedTodos > 0 && <p className="mt-2 text-px-11 text-slate-500">업체 연결이 끊긴 할 일 {summary.unlinkedTodos}건은 빼고 셌어요 · 캘린더에서 정리해 주세요</p>}
    {anyFailure && <p className="mt-1 flex items-center gap-2 text-px-11 text-slate-500" role="status"><span>{allFailed ? "오늘 챙길 일을 불러오지 못했어요." : "일부 항목을 불러오지 못했어요"}</span><button type="button" onClick={retry} className="min-h-11 px-1 font-semibold text-blue-700 pc:min-h-0">다시 시도</button></p>}
    {/* 배지 칩 — 승인 목업 2026-10-24: 챙길 일이 0건이어도 남는다 */}
    <BadgeChip />
  </>;
  return <DashboardFollowUpsView items={summary.items} incomplete={anyFailure} firstRun={!hasRecords} todayISO={trackHandled ? todayISO : undefined} handledScope={handledScope} notice={notice} renderInline={renderInline} />;
}
