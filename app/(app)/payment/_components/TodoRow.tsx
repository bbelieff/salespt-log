"use client";

import { forwardRef, useEffect, useRef, useState } from "react";
import type { Todo, TodoType } from "@/types";
import DateInputCustom from "@/components/ui/DateInputCustom";
import { useUnsavedTodo } from "./useUnsavedTodo";

const TYPE_BADGE: Record<TodoType, string> = { 미팅: "bg-blue-100 text-blue-700", 전화: "bg-green-100 text-green-700", 메시지: "bg-violet-100 text-violet-700", 기타: "bg-slate-100 text-slate-600", 일반: "bg-teal-100 text-teal-700" };
/** 「+ 결과」·「+ 다음」 점선 태그 — 부모(group) hover 때 실선·옅은 파랑. */
const TAG = "inline-block whitespace-nowrap rounded border border-dashed border-slate-300 bg-white px-1.5 text-px-11 font-semibold leading-5 text-blue-600 group-hover:border-solid group-hover:border-blue-300";
const ACTION = "hit-44-y group inline-flex h-7 min-w-11 items-center justify-center rounded hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 pc:h-9";
const INPUT = "h-8 pc:h-9 rounded-md border border-slate-300 bg-white px-2 text-xs focus:border-blue-500 focus:outline-none";
const tomorrowKST = () => new Date(Date.now() + 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });

interface Props {
  todo: Todo;
  /** 캘린더에서 넘어온 포커스 기록 — 테두리 강조. */
  ring?: boolean;
  /** 방금 추가한 기록 — 잠깐 옅은 파랑 배경. */
  fresh?: boolean;
  /** 「진행 N 기록으로」 지정 버튼(번호 없는 옛 기록 중 진행건이 애매한 것). */
  assignSlot?: number;
  assignTitle?: string;
  /** 완료·결과·진행건 지정은 저장하지 못했으면 reject — 이유를 이 줄 바로 아래에 보여 준다(결과는 적은 글도 남긴다). */
  onToggleDone: (done: boolean) => Promise<unknown>;
  onSaveResult: (result: string) => Promise<unknown>;
  /** 「+ 다음」 — 이 기록에 이어지는 새 할 일을 같은 진행건에 만든다. 실패하면 throw(입력 유지). */
  onCreateNext?: (title: string, date: string) => Promise<void>;
  /** 제목을 누르면 내용·일정 고치기(「자세히」 창 수정 모드). */
  onEdit?: () => void;
  onAssignSlot?: () => Promise<unknown>;
  onRemove: () => void;
}

/**
 * Todo/History 한 줄 — 체크·제목·날짜와 「+ 결과」·「+ 다음」·× 를 모으고 좁으면 줄바꿈.
 * 끝난 기록은 「완료한 할 일」이든 「한 일」이든 같은 모양(belie 2026-12-12 「남는 방식이 일관성 없음」):
 * 같은 자리 파란 체크 · 같은 회색 글자(취소선 없음) · 같은 「+ 결과」·결과 줄·「+ 다음」. 한 일은 체크를 풀 수 없을 뿐이다.
 * 종류 배지는 「기타」가 아닐 때만.
 * 아래 줄은 결과 메모·진행건 지정·열린 입력이 있을 때만 생긴다. 제목을 누르면 고치기.
 */
const TodoRow = forwardRef<HTMLDivElement, Props>(function TodoRow({ todo: t, ring, fresh, assignSlot, assignTitle, onToggleDone, onSaveResult, onCreateNext, onEdit, onAssignSlot, onRemove }, ref) {
  const history = t.기록종류 === "history";
  /** 끝난 기록 — 완료한 할 일 + 한 일. 모양·결과·다음 버튼을 똑같이 쓴다. */
  const done = t.완료여부 || history;
  // 방금 완료로 바꾼 체크만 톡 튄다(효과 ③ — 처음 그릴 때 이미 완료인 줄은 가만히).
  const [pop, setPop] = useState(false);
  const result = (t.result ?? "").trim(); // 옛 캐시·합성 데이터 방어
  const { unsaved, saveResult, save, drop } = useUnsavedTodo(t, onSaveResult);
  const [draft, setDraft] = useState<string | null>(null); // null = 적는 중이 아님
  const editing = draft !== null || unsaved?.text !== undefined;
  const [nextOpen, setNextOpen] = useState(false);
  const settled = useRef(false); // Enter/Esc 로 닫은 뒤 뒤따르는 blur 가 한 번 더 저장하지 않게
  const open = () => { settled.current = false; setDraft(result); };
  const close = () => { settled.current = true; setDraft(null); drop(); };
  const commit = async (value: string, fromBlur: boolean) => {
    if (settled.current) return;
    const next = value.trim();
    close();
    // 빈 값: 새로 쓰는 중이면 그냥 닫고, 고치는 중 Enter 면 결과를 지운다(blur 는 원래대로).
    if (next === result || (!next && fromBlur)) return;
    if (await saveResult(next)) settled.current = false; // 저장하지 못해 다시 열린 칸
  };
  const why = useRef<HTMLParagraphElement>(null);
  // 화면 맨 아래 줄을 눌렀으면 이유가 화면 밑으로 떨어진다 — 보일 만큼만 올린다. 줄이 화면 밖이면 그대로 둔다(다른 칸을 적는 중일 수 있다).
  useEffect(() => {
    const line = why.current;
    if (line && line.getBoundingClientRect().bottom > window.innerHeight && line.parentElement!.getBoundingClientRect().top < window.innerHeight) line.scrollIntoView({ block: "nearest" });
  }, [unsaved]);
  const canNext = !!onCreateNext && done;
  const tint = ring ? "ring-2 ring-inset ring-blue-400" : fresh ? "bg-blue-50" : "";
  const when = !t.예정일자 ? "일정 미정" : `${t.예정일자.slice(5).replace("-", "/")}${t.예정시각 ? ` ${t.예정시각}` : ""}`;
  return (
    <div ref={ref} data-todo-id={t.id} className={`px-2 py-1.5 transition-colors duration-700 ${tint}`}>
      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
        {!history && <input type="checkbox" aria-label="완료 토글" checked={t.완료여부} onChange={(e) => { setPop(e.target.checked); void save(onToggleDone(e.target.checked)); }} onAnimationEnd={() => setPop(false)} className={`h-4 w-4 shrink-0 accent-blue-600 ${pop ? "fx-check-pop" : ""}`}/>}
        {history && <span role="img" aria-label="한 일" title="한 일" className="flex h-4 w-4 shrink-0 items-center justify-center rounded-sm bg-blue-700 text-white"><svg viewBox="0 0 16 16" aria-hidden="true" className="h-3 w-3"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg></span>}
        {t.type !== "기타" && <span className={`shrink-0 rounded px-1.5 py-0.5 text-px-11 ${TYPE_BADGE[t.type]}`}>{t.type}</span>}
        {onEdit ? (
          <button type="button" onClick={onEdit} aria-label={`${t.제목} 고치기`} className={`min-w-12 flex-1 truncate rounded text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${done ? "text-slate-500" : "text-slate-800"}`}>{t.제목}</button>
        ) : (
          <span className={`min-w-12 flex-1 truncate text-xs ${done ? "text-slate-500" : "text-slate-800"}`}>{t.제목}</span>
        )}
        {/* 일정을 눌러도 고치기(2026-10-28 belie 「다음으로 넣은 투두 일정을 지우고 다시 만들기 번거롭다」). */}
        {onEdit ? (
          <button type="button" onClick={onEdit} aria-label={`${t.제목} 일정 고치기 (${when})`} className="shrink-0 rounded px-1 text-px-11 tabular-nums text-slate-500 underline decoration-dotted underline-offset-2 transition-colors hover:bg-blue-50 hover:text-blue-700 active:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">{when}</button>
        ) : (
          <span className="shrink-0 text-px-11 tabular-nums text-slate-400">{when}</span>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {done && !result && !editing && <button type="button" onClick={open} aria-label={`${t.제목} 결과 적기`} className={ACTION}><span className={TAG}>+ 결과</span></button>}
          {canNext && !nextOpen && <button type="button" onClick={() => setNextOpen(true)} aria-label={`${t.제목} 다음 할 일 적기`} className={ACTION}><span className={TAG}>+ 다음</span></button>}
          {/* 지우기 — 폰 44px 누름 칸(옆 「+ 결과」·「+ 다음」과 같은 높이). 바로 지우지 않고 5초 되돌리기(TodoSection). */}
          <button type="button" onClick={onRemove} className="-mr-1.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded text-base leading-none text-slate-400 hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 pc:h-9 pc:w-9" aria-label="기록 삭제">×</button>
        </div>
      </div>
      {/* 아래 줄 — 결과 메모(초록)·진행건 지정. 없으면 줄 자체가 없다. */}
      {((done && result && !editing) || assignSlot) && (
        <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-1 pl-5">
          {done && result && !editing && (
            <button type="button" onClick={open} aria-label="결과 고치기" className="min-w-0 max-w-full truncate rounded px-0.5 text-left text-px-11 text-emerald-700 hover:bg-emerald-50">
              <span className="text-slate-400">결과 · </span>{result}
            </button>
          )}
          {assignSlot && <button type="button" onClick={() => void save(onAssignSlot?.())} title={assignTitle} className="shrink-0 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-px-11 font-semibold text-amber-800 hover:bg-amber-100">진행 {assignSlot} 기록으로</button>}
        </div>
      )}
      {editing && (
        <input
          autoFocus={draft !== null} // 저장하지 못해 다시 열린 칸은 지금 쓰는 칸의 초점을 빼앗지 않는다
          aria-label="결과 메모"
          value={draft ?? unsaved?.text ?? ""}
          maxLength={300}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter") { e.preventDefault(); void commit(e.currentTarget.value, false); }
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
          }}
          onBlur={(e) => void commit(e.currentTarget.value, true)}
          placeholder="결과"
          className={`mt-1 w-full ${INPUT}`}
        />
      )}
      {unsaved && <p ref={why} role="alert" className="mt-1 scroll-mb-10 break-keep break-words text-px-11 font-medium text-red-600">{unsaved.why}</p>}
      {nextOpen && onCreateNext && <NextTodoInput onCreate={onCreateNext} onClose={() => setNextOpen(false)}/>}
    </div>
  );
});

/**
 * 「+ 다음」 한 줄 입력 — 제목 + 날짜(기본 내일) + 저장·취소. Enter 저장, Esc·취소로 닫힘.
 * 바깥을 누르면 닫히던 동작은 뺐다(2026-10-27 belie): 휴대폰에서 달력을 열면 초점이 빠져 빈 입력칸이 닫히며 다음 할 일을 못 적었다.
 */
function NextTodoInput({ onCreate, onClose }: { onCreate: (title: string, date: string) => Promise<void>; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(tomorrowKST);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    if (busy || !title.trim()) return;
    setBusy(true); setError("");
    try { await onCreate(title.trim(), date || tomorrowKST()); onClose(); }
    catch (e) { setError(e instanceof Error ? e.message : "저장하지 못했어요. 다시 눌러 주세요."); setBusy(false); }
  };
  return (
    <div
      className="mt-1 pl-5"
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); }
        if (e.key === "Enter") { e.preventDefault(); void submit(); }
      }}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <input autoFocus aria-label="다음 할 일" value={title} maxLength={100} disabled={busy} onChange={(e) => setTitle(e.target.value)} placeholder="다음 할 일" enterKeyHint="done" className={`min-w-0 flex-1 basis-40 ${INPUT}`}/>
        <div className="flex shrink-0 items-center gap-1.5">
          <DateInputCustom ariaLabel="다음 할 일 날짜" value={date} disabled={busy} onChange={setDate} compact className="h-8 !w-auto shrink-0 pc:h-9"/>
          <button type="button" onClick={() => void submit()} disabled={busy || !title.trim()} className="h-8 shrink-0 rounded-md bg-slate-900 px-3 text-xs pc:h-9 font-bold text-white disabled:opacity-40">{busy ? "저장중.." : "저장"}</button>
          <button type="button" onClick={onClose} disabled={busy} aria-label="다음 할 일 적기 취소" className="h-8 shrink-0 rounded-md px-2 text-xs font-semibold text-slate-500 pc:h-9 hover:bg-slate-100">취소</button>
        </div>
      </div>
      {error && <p role="alert" className="mt-1 break-keep break-words text-px-11 font-medium text-red-600">{error}</p>}
    </div>
  );
}

export default TodoRow;
