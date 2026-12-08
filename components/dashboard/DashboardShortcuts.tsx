/**
 * 대시보드 바로가기(폰 전용) — 진행 띠 밑 4칸: STEP 1·2·3 + 캘린더(belie 2026-12-08 목업 A 승인).
 * 폰은 사이드탭이 ☰ 서랍 안에 숨어 있어 핵심 화면이 2번 눌러야 열렸다. PC(≥1024px)는 사이드탭이 늘 보이므로 숨긴다.
 * 단계 정의(주소·이름·색·아이콘)는 TabBar.NAV_STEPS 단일 원천 — 여기서 따로 적지 않는다.
 */
"use client";

import Link from "next/link";
import type { Route } from "next";
import { CalendarDays } from "lucide-react";
import { NAV_STEPS } from "@/components/TabBar";
import { STEP_BADGE_CLASS, type StepId } from "@/components/ui/StepBadge";

const ICON_TILE: Record<string, string> = {
  emerald: "bg-emerald-50 text-emerald-700",
  violet: "bg-violet-50 text-violet-700",
  rose: "bg-rose-50 text-rose-700",
};

const CELL =
  "flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-1 py-2 shadow-sm touch-manipulation hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600";

export default function DashboardShortcuts() {
  return (
    <nav aria-label="바로가기" data-testid="dashboard-shortcuts" className="grid grid-cols-4 gap-2 pc:hidden">
      {NAV_STEPS.map((tab) => (
        <Link key={tab.href} href={tab.href} className={CELL}>
          <span aria-hidden="true" className={`relative flex h-8 w-8 items-center justify-center rounded-lg ${ICON_TILE[tab.color] ?? ""}`}>
            <tab.Icon active={false} />
            {/* 번호 동그라미 = 사이드탭 접힘 모드와 같은 모양(DesktopNav compact). */}
            <span className={`absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-white text-px-10 font-bold ${STEP_BADGE_CLASS[String(tab.step) as StepId]}`}>{tab.step}</span>
          </span>
          <span className="max-w-full truncate text-xs font-bold text-slate-800">
            <span className="sr-only">{`STEP ${tab.step} `}</span>
            {tab.label}
          </span>
        </Link>
      ))}
      <Link href={"/calendar" as Route} className={CELL}>
        <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
          <CalendarDays className="h-5 w-5" />
        </span>
        <span className="max-w-full truncate text-xs font-bold text-slate-800">캘린더</span>
      </Link>
    </nav>
  );
}
