/**
 * 사람 바로가기(ADR-0046 현황 탭) — 관리자가 가장 자주 하는 일 = 사람 한 명 기록 보기.
 * PC = 왼쪽 목록(이름 찾기, 내 담당 먼저) · 폰 = 맨 위 가로로 넘기는 이름 줄. 보는 범위와 상관없이 조직 전체.
 */
"use client";

import { useMemo, useState } from "react";
import type { OrgDashPerson } from "@/types";
import { lastRecordLabel, railOrder } from "@/util/org-dashboard";
import { Avatar, canOpen, FOCUS } from "./parts";

type Open = (p: OrgDashPerson) => void;

function RailItem({ p, today, onOpen }: { p: OrgDashPerson; today: string; onOpen: Open }) {
  const last = lastRecordLabel(p, today);
  const sub = [p.department, p.isManager ? "관리자" : "", last.text].filter(Boolean).join(" · ");
  const inner = (
    <>
      <Avatar name={p.name} bad={last.bad} />
      <span className="min-w-0">
        <b className="block truncate text-sm font-bold">{p.name}</b>
        <small className={`block truncate text-xs ${last.bad ? "font-bold text-red-700" : "text-slate-600"}`}>{sub}</small>
      </span>
    </>
  );
  return (
    <li>
      {canOpen(p) ? (
        <button type="button" onClick={() => onOpen(p)} className={`-mx-2 flex min-h-12 w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-slate-900 hover:bg-slate-100 ${FOCUS}`}>
          {inner}
        </button>
      ) : (
        <div className="-mx-2 flex min-h-12 items-center gap-2 px-2 py-1 text-slate-500">{inner}</div>
      )}
    </li>
  );
}

export function OrgDashRail({ people, meKey, today, onOpen, onManage }: { people: OrgDashPerson[]; meKey: string; today: string; onOpen: Open; onManage: () => void }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const hit = t ? people.filter((p) => p.name.toLowerCase().includes(t) || p.department.toLowerCase().includes(t)) : people;
    return railOrder(hit, meKey);
  }, [people, meKey, q]);
  const mine = list.filter((p) => meKey && p.managerKey === meKey);
  const rest = list.filter((p) => !(meKey && p.managerKey === meKey));
  return (
    <aside aria-labelledby="org-dash-rail" className="hidden w-60 shrink-0 rounded-2xl border border-slate-200 bg-white p-4 pc:block">
      <h2 id="org-dash-rail" className="mb-2 text-base font-bold text-slate-900">
        사람 <span className="font-medium tabular-nums text-slate-600">{people.length}</span>
      </h2>
      <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-400 px-3 text-slate-600 focus-within:ring-2 focus-within:ring-blue-400">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <span className="sr-only">이름 찾기</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="이름 찾기"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-500"
        />
      </label>
      {list.length === 0 && <p className="mt-3 text-xs text-slate-600">{q ? "찾는 사람이 없어요." : "아직 사람이 없어요."}</p>}
      {mine.length > 0 && (
        <>
          <p className="mb-1 mt-4 text-xs font-bold text-blue-700">내 담당 {mine.length}</p>
          <ul>
            {mine.map((p) => (
              <RailItem key={p.key} p={p} today={today} onOpen={onOpen} />
            ))}
          </ul>
        </>
      )}
      {rest.length > 0 && (
        <>
          {mine.length > 0 && <p className="mb-1 mt-4 text-xs font-bold text-slate-600">그 외 {rest.length}</p>}
          <ul className={mine.length > 0 ? "" : "mt-3"}>
            {rest.map((p) => (
              <RailItem key={p.key} p={p} today={today} onOpen={onOpen} />
            ))}
          </ul>
        </>
      )}
      <button type="button" onClick={onManage} className={`mt-3 min-h-11 w-full border-t border-slate-200 pt-1 text-xs font-bold text-blue-700 hover:underline ${FOCUS}`}>
        사람 추가 · 부서 이동
      </button>
    </aside>
  );
}

export function OrgDashStrip({ people, meKey, today, onOpen }: { people: OrgDashPerson[]; meKey: string; today: string; onOpen: Open }) {
  const list = railOrder(people.filter(canOpen), meKey);
  if (list.length === 0) return null;
  return (
    <section aria-labelledby="org-dash-strip" className="pc:hidden">
      <h2 id="org-dash-strip" className="mb-2 text-sm font-bold text-slate-900">
        사람 <span className="font-medium tabular-nums text-slate-600">{list.length}</span>
      </h2>
      <ul className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1">
        {list.map((p) => {
          const bad = lastRecordLabel(p, today).bad;
          return (
            <li key={p.key} className="shrink-0">
              <button type="button" onClick={() => onOpen(p)} className={`flex min-h-11 items-center gap-1.5 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3 text-sm font-bold text-slate-900 ${FOCUS}`}>
                <Avatar name={p.name} bad={bad} />
                <span className="max-w-32 truncate">{p.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
