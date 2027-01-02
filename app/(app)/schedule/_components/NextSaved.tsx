/**
 * 완료·취소·미팅 뒤의 답을 저장한 뒤 알림 — 「날짜 바꾸기」와 「되돌리기」. 계약 저장 알림(ContractHandoff)과 같은 자리·모양.
 * 저장한 줄은 목록에서 빠지고 폰은 화면이 굴러가 있어서, 줄이 아니라 페이지가 화면 아래에 띄운다(useMeetingSaving).
 * 10초 뒤 닫힌다. 마우스를 올려 두거나 키보드로 단추에 와 있으면 떠난 뒤 다시 센다. 날짜를 고르는 중이거나, 저장하는 중이거나, 못 끝낸 것이 있으면 저절로 닫히지 않는다.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import AppToast from "@/components/ui/AppToast";
import DateInputCustom from "@/components/ui/DateInputCustom";
import { todayKST } from "@/util/week";
import { longDay, shortDay } from "../_lib/next-step";
import type { Booking } from "./board/NextPicker";

export interface SavedNext {
  name: string;
  /** 「완료 · 예산 부족」 또는 고른 답. */
  what: string;
  /** 다시 뜨는 날 — 「여기서 끝」이면 "". */
  date: string;
  /** 새로 잡으려던 미팅. booked 가 false 면 결과만 저장됐다. */
  book?: Booking;
  booked: boolean;
  busy: boolean;
  /** 못 끝낸 것의 까닭. */
  problem?: string;
  /** 되돌리다 멈췄다 — 단추가 「다시 되돌리기」가 된다. */
  undoing?: boolean;
}
const SHOW_MS = 10_000;
const plain = "min-h-11 rounded-lg px-3 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-60 pc:min-h-9";
const solid = "min-h-11 rounded-lg bg-white px-3 text-sm font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-60 pc:min-h-9";

export default function NextSaved({ saved: s, onMove, onRebook, onUndo, onClose }: {
  saved: SavedNext; onMove: (date: string) => void; onRebook: () => void; onUndo: () => void; onClose: () => void;
}) {
  const [move, setMove] = useState(false);
  const box = useRef<HTMLDivElement>(null), over = useRef(false);
  const stay = move || s.busy || !!s.problem;
  useEffect(() => {
    if (stay) return;
    let t = setTimeout(function tick() {
      if (over.current || box.current?.querySelector(":focus-visible")) t = setTimeout(tick, SHOW_MS);
      else onClose();
    }, SHOW_MS);
    return () => clearTimeout(t);
  }, [stay, s.date]); // eslint-disable-line react-hooks/exhaustive-deps -- onClose 는 렌더마다 새로 만들어진다. 넣으면 10초가 계속 다시 시작된다.
  const unbooked = s.book && !s.booked;
  return (
    <AppToast>
      <div ref={box} onPointerEnter={(e) => { over.current = e.pointerType === "mouse"; }} onPointerLeave={() => { over.current = false; }} data-board-keep className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="min-w-0 [overflow-wrap:anywhere]">{s.name} {s.what}
          <span className="block text-slate-300">
            {s.problem ?? (s.book ? `${longDay(s.book.date)} ${s.book.time} 미팅을 잡았습니다` : s.date ? `${longDay(s.date)}에 다시 뜹니다` : "저장했습니다")}
          </span>
        </span>
        <span className="ml-auto flex items-center gap-1">
          {unbooked && !s.undoing && <button type="button" disabled={s.busy} onClick={onRebook} className={plain}>다시 잡기</button>}
          {s.date && !s.book && !s.undoing && (move
            ? <DateInputCustom value={s.date} min={todayKST()} text={shortDay(s.date)} onChange={(d) => { setMove(false); if (d && d !== s.date) onMove(d); }} ariaLabel="다시 뜨는 날" compact className="wb-said-date" />
            : <button type="button" disabled={s.busy} onClick={() => setMove(true)} className={plain}>날짜 바꾸기</button>)}
          <button type="button" disabled={s.busy} onClick={onUndo} className={solid}>{s.undoing ? "다시 되돌리기" : "되돌리기"}</button>
          <button type="button" disabled={s.busy} onClick={onClose} aria-label="알림 닫기" className="grid h-11 w-11 place-items-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white pc:h-9 pc:w-9">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </span>
      </div>
    </AppToast>
  );
}
