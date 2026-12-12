"use client";
/**
 * 주간 보드 왼쪽 판 — 이번 주 미팅 결과 · 주간 이슈(트레이닝 목표 판은 BoardGoals.tsx). 각 판은 제목 줄을 눌러 접고 편다.
 * 결과 입력 대기 목록(PendingList)은 폰 일정 목록 위 「결과 입력 대기」 판(PendingPanel)도 같이 쓴다.
 */
import { useState, type ReactNode } from "react";
import type { Meeting, ScheduleIssue } from "@/types";
import { needsResult, resultCounts } from "../../_lib/board";
import { dayLabelKO, parseISO } from "../../_lib/week";
import { CH_DOT, RESULT_STATES, ST_BAR, ST_TEXT } from "./board-style";

export function Panel({ title, icon, summary, closedSummary, defaultOpen = true, tone = "", iconTone = "text-violet-700", children }: {
  /** closedSummary = 접혀 있을 때만 보이는 요약(시안: 트레이닝 목표 「정량 2/5 · 과제 3」). iconTone = 제목 아이콘 색(한 달 보드는 하늘). */
  title: string; icon: ReactNode; summary?: ReactNode; closedSummary?: ReactNode; defaultOpen?: boolean; tone?: string; iconTone?: string; children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`min-h-0 ${tone}`}>
      <h2>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
          className="flex w-full items-center gap-2 px-3.5 py-3 text-left text-sm font-extrabold text-slate-900 hover:bg-slate-900/[0.03]">
          <span className={`${iconTone} [&>svg]:h-4 [&>svg]:w-4`}>{icon}</span>{title}
          <span className="ml-auto text-px-11 font-bold tabular-nums text-slate-500">{open ? summary : closedSummary ?? summary}</span>
          <svg aria-hidden="true" viewBox="0 0 24 24" className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "" : "-rotate-90"}`} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg>
        </button>
      </h2>
      {open && <div className="px-3.5 pb-3.5">{children}</div>}
    </section>
  );
}

const ico = (d: string) => <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;

/** 시간이 지났는데 결과가 없는 미팅 — 이른 순. */
export const pendingResults = (meetings: readonly Meeting[], now: Date) =>
  meetings.filter((m) => needsResult(m, now)).sort((a, b) => (a.미팅날짜 + a.미팅시간).localeCompare(b.미팅날짜 + b.미팅시간));

/** 결과 입력 대기 줄 — 누르면 그 미팅 창. tall = 폰·태블릿(누름 영역 44px). */
export function PendingList({ pending, onPending, when, max, tall = false }: {
  pending: Meeting[]; onPending: (m: Meeting) => void; when?: (m: Meeting) => string; max?: number; tall?: boolean;
}) {
  return (
    <>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-1">
        {pending.slice(0, max ?? pending.length).map((m) => (
          <li key={m.id} className="min-w-0">
            <button type="button" onClick={() => onPending(m)} className={`flex w-full items-center gap-2 rounded-lg border border-amber-300/60 bg-amber-50 px-2 text-left hover:bg-amber-100 ${tall ? "h-11" : "h-9"}`}>
              <i className={`h-1.5 w-1.5 shrink-0 rounded-full ${CH_DOT[m.channel]}`} />
              <span className="min-w-0 flex-1 truncate text-px-13 font-bold text-slate-900">{m.업체명}</span>
              <span className="shrink-0 text-px-11 tabular-nums text-slate-500">{when ? when(m) : `${dayLabelKO(parseISO(m.미팅날짜))} ${m.미팅시간}`}</span>
              <span className="shrink-0 text-px-11 font-extrabold text-amber-800">입력</span>
            </button>
          </li>
        ))}
      </ul>
      {max !== undefined && pending.length > max && <p className="mt-1.5 text-center text-px-11 font-semibold text-slate-500">외 {pending.length - max}건 — 달력의 주황 점</p>}
    </>
  );
}

const PENDING_ICON = ico("M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z");

/** 폰·태블릿 일정 목록 맨 위 「결과 입력 대기」 — 접힌 채 시작, 제목 줄에 건수. 대기가 없으면 그리지 않는다. */
/** 폰·태블릿 일정 목록 위 판 — 처음엔 접혀 있고 제목 줄에 건수만. 대기가 없으면 그리지 않는다. */
export function PendingPanel({ meetings, now, onPending, className = "" }: { meetings: Meeting[]; now: Date; onPending: (m: Meeting) => void; className?: string }) {
  const pending = pendingResults(meetings, now);
  if (!pending.length) return null;
  return (
    <div className={`surface-panel !p-0 overflow-hidden ${className}`}>
      <Panel title="결과 입력 대기" icon={PENDING_ICON} iconTone="text-amber-700" defaultOpen={false} summary={<span className="text-amber-800">{pending.length}건</span>}>
        <PendingList pending={pending} onPending={onPending} tall />
      </Panel>
    </div>
  );
}

export function ResultPanel({ meetings, now, onPending, title = "이번 주 미팅 결과", iconTone, when, max, extra }: {
  meetings: Meeting[]; now: Date; onPending: (m: Meeting) => void;
  /** 한 달 보드용 — 제목·아이콘 색·대기 줄의 때 표시(기본 「화 09:00」)·대기 줄 수 제한·숫자 아래 덧붙일 줄(계약 수임비). */
  title?: string; iconTone?: string; when?: (m: Meeting) => string; max?: number; extra?: ReactNode;
}) {
  const counts = resultCounts(meetings);
  const pending = pendingResults(meetings, now);
  return (
    <Panel title={title} iconTone={iconTone} icon={ico("M3 3v18h18M7 15l4-4 3 3 5-6")} summary={`${meetings.length}건${pending.length ? ` · 대기 ${pending.length}건` : ""}`}>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-slate-200">
        {RESULT_STATES.filter((s) => counts[s]).map((s) => <span key={s} className={ST_BAR[s]} style={{ flex: counts[s] }} title={`${s} ${counts[s]}`} />)}
      </div>
      <div className="mt-2.5 grid grid-cols-5 text-center">
        {RESULT_STATES.map((s) => <div key={s} className="text-px-11 text-slate-500"><b className={`block text-base font-extrabold tabular-nums ${counts[s] ? ST_TEXT[s] : "text-slate-300"}`}>{counts[s]}</b>{s}</div>)}
      </div>
      {extra}
      {pending.length > 0 ? (
        <div className="mt-3" aria-live="polite">
          <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-amber-800">결과 입력 대기 <b>{pending.length}건</b></p>
          <PendingList pending={pending} onPending={onPending} when={when} max={max} />
        </div>
      ) : meetings.some((m) => m.상태 !== "예약") ? <p className="mt-3 text-xs font-bold text-green-700">✓ 지난 미팅 결과를 모두 입력했어요</p> : null}
    </Panel>
  );
}

export function IssuesPanel({ issues, ready, onChange }: { issues: ScheduleIssue[]; ready: boolean; onChange: (next: ScheduleIssue[]) => void }) {
  const [text, setText] = useState("");
  const [urgent, setUrgent] = useState(false);
  const open = issues.filter((i) => !i.done).length;
  // 미해결 → 급함 먼저 → 보통, 해결은 맨 아래.
  const sorted = [...issues].sort((a, b) => Number(a.done) - Number(b.done) || Number(b.urgent) - Number(a.urgent));
  const set = (id: string, patch: Partial<ScheduleIssue>) => onChange(issues.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const add = () => {
    if (!text.trim()) return;
    onChange([...issues, { id: `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, text: text.trim().slice(0, 300), urgent, done: false }]);
    setText("");
    setUrgent(false);
  };
  return (
    <Panel title="주간 이슈" tone="bg-red-500/[0.03]" icon={ico("M15 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V8zM15 3v5h5M8 13h8M8 17h5")} summary={`미해결 ${open}`}>
      {!ready && <p className="mb-2 text-xs text-slate-500">지금은 이슈를 고칠 수 없어요. 잠시 뒤 다시 열어 주세요.</p>}
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
        {sorted.map((i) => (
          <li key={i.id} className="group flex items-start gap-2 rounded-lg px-1 py-1.5 hover:bg-red-500/[0.05]">
            <button type="button" role="checkbox" aria-checked={i.done} disabled={!ready} onClick={() => set(i.id, { done: !i.done })} aria-label={`${i.text} ${i.done ? "해결 취소" : "해결"}`}
              className={`mt-0.5 plan-solve grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-[1.5px] ${i.done ? "border-green-600 bg-green-600 text-white" : "border-red-300"}`}>
              {i.done && <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>}
            </button>
            <span className={`min-w-0 flex-1 text-px-13 leading-snug ${i.done ? "text-slate-400" : "text-slate-800"}`}>{i.text}</span>
            {i.done ? <span className="shrink-0 rounded-md bg-green-50 px-1.5 text-px-11 font-bold text-green-700">해결</span> : (
              <button type="button" disabled={!ready} onClick={() => set(i.id, { urgent: !i.urgent })} title={`눌러서 ${i.urgent ? "보통" : "급함"}으로`}
                className={`shrink-0 rounded-md px-1.5 text-px-11 font-bold ${i.urgent ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>{i.urgent ? "급함" : "보통"}</button>
            )}
            <button type="button" disabled={!ready} onClick={() => onChange(issues.filter((x) => x.id !== i.id))} aria-label={`${i.text} 지우기`} className="plan-delete shrink-0 rounded px-1 text-slate-300 opacity-0 hover:text-red-600 group-hover:opacity-100 focus-visible:opacity-100">×</button>
          </li>
        ))}
      </ul>
      <form className="mt-1.5 flex h-9 items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-2 focus-within:border-solid focus-within:border-red-400"
        onSubmit={(e) => { e.preventDefault(); add(); }}>
        <span aria-hidden="true" className="text-red-700">＋</span>
        <input value={text} disabled={!ready} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="이슈 추가 후 Enter" aria-label="이슈 추가" className="min-w-0 flex-1 bg-transparent text-px-13 outline-none" />
        <button type="button" disabled={!ready} aria-pressed={urgent} onClick={() => setUrgent((v) => !v)} title="급한 이슈로 추가"
          className={`shrink-0 rounded-md px-1.5 text-px-11 font-bold ${urgent ? "bg-red-50 text-red-700" : "border border-dashed border-red-200 text-slate-400"}`}>급함</button>
      </form>
    </Panel>
  );
}
