/**
 * 조직 관리 「현황」 탭 공용 조각 — 구역 판·제목, 이름 첫 글자 동그라미, 화살표, 사람 열기 버튼(ADR-0046).
 * 색은 앱 slate 체계 그대로: 본문 slate-900, 보조 slate-600, 선 slate-200, 경고 red-700, 강조 blue-700, 매출 green-700.
 */
"use client";

import type { ReactNode } from "react";
import type { OrgDashPerson } from "@/types";

export function Section({ id, title, aside, children, flush }: { id: string; title: ReactNode; aside?: ReactNode; children: ReactNode; flush?: boolean }) {
  return (
    <section aria-labelledby={id} className={`min-w-0 rounded-2xl border border-slate-200 bg-white px-4 pt-4 pc:px-6 ${flush ? "pb-2" : "pb-4"}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id={id} className="text-lg font-bold text-slate-900">
          {title}
        </h2>
        {aside && <div className="text-xs tabular-nums text-slate-600">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

export function Avatar({ name, bad }: { name: string; bad?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${bad ? "bg-red-50 text-red-700" : "bg-blue-50 text-blue-700"}`}
    >
      {Array.from(name.trim())[0] ?? "?"}
    </span>
  );
}

export function Chevron({ dir = "right", className = "h-5 w-5" }: { dir?: "right" | "left" | "down" | "up"; className?: string }) {
  const d = { right: "M9 18l6-6-6-6", left: "M15 18l-6-6 6-6", down: "M6 9l6 6 6-6", up: "M18 15l-6-6-6 6" }[dir];
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

/** 「내 담당」·「관리자」·「나」 작은 표 — 이름 옆. */
export function PersonTags({ p, meKey }: { p: OrgDashPerson; meKey: string }) {
  const me = !!meKey && p.key === meKey;
  const mine = !!meKey && p.managerKey === meKey;
  return (
    <>
      {me && <span className="ml-1.5 rounded bg-slate-900 px-1.5 py-0.5 text-px-11 font-bold text-white">나</span>}
      {mine && <span className="ml-1.5 rounded bg-blue-50 px-1.5 py-0.5 text-px-11 font-medium text-blue-700">내 담당</span>}
    </>
  );
}

/** 사람을 누를 수 있나 — 연결한 사람만(연결 전은 기록이 없다). */
export const canOpen = (p: OrgDashPerson) => p.connected;

export const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400";
