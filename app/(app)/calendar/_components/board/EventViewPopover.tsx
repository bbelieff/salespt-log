"use client";
/**
 * 일반 일정 보기 창 — 이름·때·메모와 「이 일정 지우기」. 일반 일정은 다른 탭에 안 보여서 여기서 지운다(기존 캘린더와 같은 삭제 경로).
 * 2026-12-13 belie 「일반일정 수정삭제가 안 됨」: 「이 일정 고치기」 — 제목·날짜·시각(비우면 종일)·메모. 주간 캘린더도 이 창을 쓴다.
 * 구글 캘린더에서 가져온 일정은 고치지 않는다(가져온 원본과 어긋나므로) — 지우기만.
 */
import { addMinutes, eventMinutes } from "@/util/schedule-length";
import { useState } from "react";
import type { Todo } from "@/types";
import { usePatchTodo, useRemoveTodo } from "@/query/todos-hooks";
import DateInputCustom from "@/components/ui/DateInputCustom";
import TimeSelectPair from "@/components/ui/TimeSelectPair";
import { dayLabelKO, parseISO } from "../../../schedule/_lib/week";
import BoardPopover from "../../../schedule/_components/board/BoardPopover";

export default function EventViewPopover({ todo: t, anchor, onClose, onSaved, onBack }: { todo: Todo; anchor: DOMRect | null; onClose: () => void; onSaved: (msg: string) => void; onBack?: () => void }) {
  const remove = useRemoveTodo();
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const patch = usePatchTodo();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(t.제목);
  const [date, setDate] = useState(t.예정일자);
  const [allDay, setAllDay] = useState(!t.예정시각);
  const [time, setTime] = useState(t.예정시각 || "09:00");
  const [end, setEnd] = useState(t.예정시각 ? addMinutes(t.예정시각, eventMinutes(t.예정시각, t.종료시각)) : "10:00");
  const [memo, setMemo] = useState(t.상세 ?? "");
  const [editError, setEditError] = useState("");
  const saveEdit = () => {
    if (!title.trim()) return setEditError("제목을 적어 주세요.");
    const s = time || "09:00";
    if (!allDay && end <= s) return setEditError("끝나는 시각은 시작보다 늦게 골라 주세요.");
    setEditError("");
    patch.mutate({ contractRef: t.contractRef, id: t.id, partial: { 제목: title.trim(), 예정일자: date, 예정시각: allDay ? "" : s, 종료시각: allDay ? "" : end, 상세: memo.trim() } },
      { onSuccess: () => { onSaved(`✓ 「${title.trim()}」 일정을 고쳤어요`); onClose(); }, onError: () => setEditError("고치지 못했어요. 입력은 그대로 있어요.") });
  };
  const d = parseISO(t.예정일자);
  const del = () => {
    setFailed(false);
    remove.mutate({ contractRef: t.contractRef, id: t.id }, { onSuccess: () => { onSaved(`✓ 「${t.제목}」 일정을 지웠어요`); onClose(); }, onError: () => setFailed(true) });
  };
  return (
    <BoardPopover glass anchor={anchor} onClose={onClose} onBack={onBack} label={`${t.제목} 일정`} title={<>
      <h3 className="wb-pop-h">{t.제목}</h3>
      <p className="wb-pop-meta">{d.getMonth() + 1}/{d.getDate()} ({dayLabelKO(d)}) {t.예정시각 ? `${t.예정시각}–${addMinutes(t.예정시각, eventMinutes(t.예정시각, t.종료시각))}` : "종일"}{t.업체명 ? ` · ${t.업체명}` : ""}</p>
      <div className="wb-pmeta"><span><i className="bg-teal-600" />{t.gcalSource ? "구글 캘린더에서 가져온 일정" : "일반 일정"} · 점수에 안 들어가요</span></div>
    </>}>
      {t.상세 && <p className="wb-dsum whitespace-pre-wrap break-words text-px-13 text-slate-700">{t.상세}</p>}
      {editing ? (
        <form className="wb-form" onSubmit={(e) => { e.preventDefault(); saveEdit(); }}>
          <label>제목<input autoFocus className="wb-in" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} /></label>
          <div className="wb-fld">날짜<DateInputCustom ariaLabel="일정 날짜" value={date} onChange={setDate} compact className="h-9 !w-auto" /></div>
          <div className="wb-fld">시각
            <label className="!flex items-center gap-1.5 font-semibold"><input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="h-4 w-4 accent-teal-600" />종일</label>
            {!allDay && <TimeSelectPair value={time} onChange={(v) => { if (v && time) setEnd(addMinutes(v, eventMinutes(time, end))); setTime(v); }} hourMin={7} hourMax={21} ariaLabel="일정 시작 시각" />}
          </div>
          {!allDay && <div className="wb-fld">끝<TimeSelectPair value={end} onChange={setEnd} hourMin={7} hourMax={23} ariaLabel="일정 끝나는 시각" /></div>}
          <label>장소·메모<input className="wb-in" value={memo} maxLength={200} onChange={(e) => setMemo(e.target.value)} placeholder="선택" /></label>
          {editError && <p role="alert" className="wb-warn">{editError}</p>}
          <div className="wb-row2">
            <button type="button" disabled={patch.isPending} onClick={() => setEditing(false)} className="h-[38px] rounded-[11px] border border-slate-300 bg-white text-px-13 font-bold text-slate-700 disabled:opacity-50">취소</button>
            <button type="submit" disabled={patch.isPending} className="h-[38px] rounded-[11px] bg-teal-700 text-px-13 font-extrabold text-white hover:bg-teal-800 disabled:opacity-50">{patch.isPending ? "고치는 중…" : "저장"}</button>
          </div>
        </form>
      ) : asking ? (
        <div className="wb-form">
          <p className="text-px-13 leading-relaxed text-slate-700">{t.gcalSource ? "경영일지에서만 지워요. 구글 캘린더의 일정은 그대로 남고, 다시 가져오지 않아요." : "이 일정을 지울까요? 구글 캘린더에 담아 둔 일정도 함께 사라져요."}</p>
          {failed && <p role="alert" className="wb-warn">지우지 못했어요. 잠시 후 다시 시도해 주세요.</p>}
          <div className="wb-row2">
            <button type="button" autoFocus disabled={remove.isPending} onClick={() => setAsking(false)} className="h-[38px] rounded-[11px] border border-slate-300 bg-white text-px-13 font-bold text-slate-700 disabled:opacity-50">취소</button>
            <button type="button" disabled={remove.isPending} onClick={del} className="h-[38px] rounded-[11px] bg-red-600 text-px-13 font-extrabold text-white hover:bg-red-700 disabled:opacity-50">{remove.isPending ? "지우는 중…" : "지우기"}</button>
          </div>
        </div>
      ) : (
        <div className="wb-links">{!t.gcalSource && <button type="button" onClick={() => setEditing(true)}>이 일정 고치기</button>}<button type="button" onClick={() => setAsking(true)}>이 일정 지우기</button></div>
      )}
    </BoardPopover>
  );
}
