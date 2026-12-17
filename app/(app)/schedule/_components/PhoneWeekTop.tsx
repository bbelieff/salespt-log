"use client";
/**
 * 폰 일정·계약 윗판 — 주 이동 · 7일 띠(점=미팅 수·상태색, 빨간 점=결과 대기) · 결과 5칸 한 줄(누르면 펼침),
 * 그 아래 「결과 입력 대기」 한 줄. 아래 날짜 카드 덱(PhoneDayDeck)과 같은 고른 날(sel)을 쓴다.
 * 시안: docs/design/prototypes/schedule-phone-deck.html (2026-12-17 belie 승인)
 */
import { useState, type ReactNode } from "react";
import type { Meeting } from "@/types";
import { needsResult, resultCounts } from "../_lib/board";
import { shortMD } from "../_lib/phone-deck";
import { dayLabelKO, parseISO } from "../_lib/week";
import { RESULT_STATES, ST_BAR, ST_TEXT } from "./board/board-style";
import type { DeckDay } from "./PhoneDayDeck";

interface Props {
  days: DeckDay[];
  todayISO: string;
  now: Date;
  sel: number;
  onSel: (i: number) => void;
  title: string;
  range: string;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  /** 결과 5칸을 펼쳤을 때 아래에 — 이번 주 계약 금액(SummaryBar). */
  summary: ReactNode;
  swipe?: Record<string, unknown>;
}

const Arrow = ({ d }: { d: string }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

export default function PhoneWeekTop({ days, todayISO, now, sel, onSel, title, range, onPrevWeek, onNextWeek, summary, swipe }: Props) {
  const [open, setOpen] = useState(false);
  const all = days.flatMap((d) => d.meetings);
  const counts = resultCounts(all);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = Math.max(0, Math.min(6, sel + (e.key === "ArrowRight" ? 1 : -1)));
    onSel(next);
    (e.currentTarget.querySelector(`[data-i="${next}"]`) as HTMLElement | null)?.focus();
  };

  return (
    <div className="relative z-10 rounded-b-3xl bg-white shadow-lg shadow-slate-900/10" {...swipe}>
      <div className="flex items-center justify-between px-1 pt-1">
        <button type="button" onClick={onPrevWeek} aria-label="지난주" className="flex h-11 w-11 items-center justify-center text-slate-400 active:scale-90"><Arrow d="M15 19l-7-7 7-7" /></button>
        <p className="flex items-baseline gap-1.5 text-base font-bold text-slate-900">{title}<span className="text-xs font-normal tabular-nums text-slate-500">{range}</span></p>
        <button type="button" onClick={onNextWeek} aria-label="다음 주" className="flex h-11 w-11 items-center justify-center text-slate-400 active:scale-90"><Arrow d="M9 5l7 7-7 7" /></button>
      </div>

      <div className="grid grid-cols-7 gap-1 px-2 pb-2" role="group" aria-label="요일 고르기" onKeyDown={onKey}>
        {days.map((day, i) => {
          const d = parseISO(day.date);
          const dow = d.getDay();
          const isToday = day.date === todayISO;
          const picked = i === sel;
          const late = day.meetings.some((m) => needsResult(m, now));
          const n = day.meetings.length;
          return (
            <button key={day.date} type="button" data-i={i} onClick={() => onSel(i)} aria-pressed={picked} tabIndex={picked ? 0 : -1}
              aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일 ${dayLabelKO(d)}요일${isToday ? " · 오늘" : ""} · 미팅 ${n}건${late ? " · 결과 대기" : ""}`}
              className={`relative flex flex-col items-center gap-px rounded-xl border-[1.5px] pb-1.5 pt-1.5 transition-colors ${picked ? "border-slate-900 bg-slate-900" : "border-transparent bg-slate-50"}`}>
              {late && <span aria-hidden="true" className="absolute right-1 top-1 h-[7px] w-[7px] rounded-full bg-red-500 ring-[1.5px] ring-white" />}
              <span className={`text-px-11 font-medium ${picked ? "text-white" : dow === 6 ? "text-sky-700" : dow === 0 ? "text-red-600" : "text-slate-500"}`}>{dayLabelKO(d)}</span>
              <span className={`text-base font-bold leading-tight ${isToday ? "min-w-[26px] rounded-full bg-blue-700 px-1 text-center text-white" : picked ? "text-white" : "text-slate-800"}`}>{d.getDate()}</span>
              <span aria-hidden="true" className="flex h-1.5 items-center gap-0.5">
                {day.meetings.slice(0, 4).map((m) => <i key={m.id} className={`h-[5px] w-[5px] rounded-full ${ST_BAR[m.상태]}`} />)}
                {n > 4 && <em className={`text-px-9 not-italic leading-none ${picked ? "text-slate-300" : "text-slate-500"}`}>+{n - 4}</em>}
              </span>
            </button>
          );
        })}
      </div>

      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className="flex w-full items-center gap-2 whitespace-nowrap rounded-b-3xl border-t border-slate-100 px-3.5 py-2 text-px-13 text-slate-600">
        <span className="min-w-0 truncate">
          {RESULT_STATES.map((s, i) => (
            <span key={s}>{i > 0 && " · "}{s} <b className={`font-bold tabular-nums ${counts[s] ? ST_TEXT[s] : "text-slate-300"}`}>{counts[s]}</b></span>
          ))}
        </span>
        <svg aria-hidden="true" viewBox="0 0 24 24" className={`ml-auto h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && <div className="pb-2">{summary}</div>}
    </div>
  );
}

/** 「결과 입력 대기」 한 줄 — 빨간 테두리 · 건수 · 가장 이른 미팅 · 「결과 넣기」(누르면 그날 카드가 펼쳐진다). */
export function PhonePendingRow({ meetings, now, onGo }: { meetings: Meeting[]; now: Date; onGo: (m: Meeting) => void }) {
  const pending = meetings.filter((m) => needsResult(m, now)).sort((a, b) => (a.미팅날짜 + a.미팅시간).localeCompare(b.미팅날짜 + b.미팅시간));
  const first = pending[0];
  if (!first) return null;
  const d = parseISO(first.미팅날짜);
  return (
    <button type="button" onClick={() => onGo(first)}
      className="mx-3 mt-2.5 flex w-[calc(100%-1.5rem)] items-center gap-2.5 rounded-2xl border-[1.5px] border-red-400 bg-white px-3 py-2 text-left active:bg-red-50">
      <span className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full bg-red-500 text-sm font-bold text-white tabular-nums">{pending.length}</span>
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <b className="text-sm font-bold text-red-800">결과 입력 대기</b>
        <span className="truncate text-xs text-slate-500">{shortMD(d)}({dayLabelKO(d)}) {first.미팅시간} · {first.업체명}{pending.length > 1 ? ` 외 ${pending.length - 1}건` : ""}</span>
      </span>
      <span className="flex shrink-0 items-center text-px-13 font-bold text-red-600">결과 넣기
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
      </span>
    </button>
  );
}
