"use client";
/**
 * 일반 일정 만들기 — 시간 칸을 누르면 그 시각(30분 단위), 종일 줄을 누르면 종일 일정.
 * 캘린더 탭 일반 일정과 같은 기록(type 「일반」, 계약 없음)으로 저장 — 통계·아레나에는 들어가지 않는다.
 * shortcut: 기간 일정(시작~종료일)은 투두에 끝나는 날 칸이 없어 아직 하루짜리만 — 칸을 더하는 별도 작업에서 확장.
 */
import { useState } from "react";
import TimeSelectPair from "@/components/ui/TimeSelectPair";
import { newTodoOperationId, useCreateTodo } from "@/query/todos-hooks";
import { addMinutes, DEFAULT_LENGTH_MIN, eventMinutes } from "@/util/schedule-length";
import { dayLabelKO, parseISO } from "../../_lib/week";
import BoardPopover from "./BoardPopover";

const INPUT = "h-10 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-violet-500 focus:outline-none";

export default function EventPopover({ date, time, anchor, onClose, onSaved, onCreated }: {
  date: string; time: string | null; anchor: DOMRect | null; onClose: () => void; onSaved: (msg: string) => void; onCreated?: (id: string) => void;
}) {
  const create = useCreateTodo();
  const [title, setTitle] = useState("");
  const [start, setStart] = useState(time ?? "");
  const [end, setEnd] = useState(time ? addMinutes(time, DEFAULT_LENGTH_MIN) : "");
  const [memo, setMemo] = useState("");
  const [error, setError] = useState("");
  const allDay = time === null;

  const save = async () => {
    if (!title.trim()) return setError("제목을 적어 주세요.");
    const s = start || "09:00";
    if (!allDay && end && end <= s) return setError("끝나는 시각은 시작보다 늦게 골라 주세요.");
    setError("");
    try {
      const result = await create.mutateAsync({
        contractRef: "", institutionRef: "", 업체명: "", type: "일반", 분류: "기타", 제목: title.trim(),
        예정일자: date, 예정시각: allDay ? "" : s, 종료시각: allDay ? "" : end, 장소: "", 상세: memo.trim(), showOnCalendar: true, operationId: newTodoOperationId(),
      });
      if (result.todo?.id) onCreated?.(result.todo.id);
      onSaved(`✓ ${allDay ? "종일 " : ""}일정 「${title.trim()}」 만들었어요`);
      onClose();
    } catch {
      setError("만들지 못했어요. 잠시 뒤 다시 해 주세요.");
    }
  };

  const d = parseISO(date);
  return (
    <BoardPopover anchor={anchor} onClose={onClose} label={allDay ? "종일 일정 만들기" : "일반 일정 만들기"} title={<>
      <h3 className="text-lg font-black tracking-tight text-slate-900">{allDay ? "종일 일정 만들기" : "일반 일정 만들기"}</h3>
      <p className="mt-0.5 text-xs tabular-nums text-slate-500">{d.getMonth() + 1}/{d.getDate()} ({dayLabelKO(d)})</p>
    </>}>
      <form className="grid gap-2.5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label className="grid gap-1 text-xs font-bold text-slate-600">제목
          <input autoFocus value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} placeholder="예: 점심 약속, 병원" className={INPUT} />
        </label>
        {!allDay && (
          <div className="grid grid-cols-2 gap-2">
            <div className="grid gap-1 text-xs font-bold text-slate-600">시작
              <TimeSelectPair value={start} onChange={(v) => { if (end && start && v) setEnd(addMinutes(v, eventMinutes(start, end))); setStart(v); }} hourMin={7} hourMax={21} ariaLabel="일정 시작 시각" />
            </div>
            <div className="grid gap-1 text-xs font-bold text-slate-600">끝
              <TimeSelectPair value={end} onChange={setEnd} hourMin={7} hourMax={23} ariaLabel="일정 끝나는 시각" />
            </div>
          </div>
        )}
        <label className="grid gap-1 text-xs font-bold text-slate-600">장소·메모
          <input value={memo} maxLength={200} onChange={(e) => setMemo(e.target.value)} placeholder="선택" className={INPUT} />
        </label>
        {error && <p role="alert" className="text-xs font-semibold text-red-600">{error}</p>}
        <button type="submit" disabled={create.isPending} className="wb-btn h-11 rounded-xl bg-violet-700 text-sm font-bold text-white shadow-sm hover:bg-violet-800 disabled:opacity-60">
          {create.isPending ? "만드는 중…" : "일정 만들기"}
        </button>
      </form>
    </BoardPopover>
  );
}
