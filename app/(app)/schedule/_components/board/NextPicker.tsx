/**
 * 미팅 창의 「다음은?」 — 줄 하나를 누르면 결과·사유·다음 할 일·날짜가 한 번에 저장된다(2026-12-27 belie 승인 목업).
 * 왼쪽 = 할 일, 오른쪽 = 「오늘 챙길 일」에 다시 뜨는 날. 만나기는 날짜와 시각을 고른 뒤 저장한다.
 * 고른 값은 미팅 창이 들고 있다 — 저장하는 사이 이 칸이 사라졌다 돌아와도 남는다. <form> 이 아니라서 Enter 로 저장되지 않는다.
 */
"use client";

import DateInputCustom from "@/components/ui/DateInputCustom";
import { todayKST } from "@/util/week";
import { nextDate, nextLabel, shortDay, type NextOption } from "../../_lib/next-step";

/** 07:00~21:45, 15분마다 — 새 시각을 고르는 칸이 함께 쓴다. */
export const TIMES = Array.from({ length: 60 }, (_, i) => `${String(7 + Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);
export interface Booking { date: string; time: string }

export function BookRow({ value, pending, onChange, onSave, onBack }: {
  value: Booking; pending: boolean; onChange: (b: Booking) => void; onSave: () => void; onBack?: () => void;
}) {
  return (
    <div className="wb-next" role="group" aria-label="언제 만나나요?">
      <div className="wb-next-h"><b>언제 만나나요?</b>{onBack && <button type="button" className="wb-end" disabled={pending} onClick={onBack}>다른 것 고르기</button>}</div>
      <div className="wb-row2">
        <DateInputCustom value={value.date} min={todayKST()} onChange={(date) => onChange({ ...value, date })} ariaLabel="만날 날짜" autoFocus compact className="wb-date" />
        <select className="wb-in" aria-label="만날 시각" value={value.time} onChange={(e) => onChange({ ...value, time: e.target.value })}>{TIMES.map((t) => <option key={t} value={t}>{t}</option>)}</select>
      </div>
      <button type="button" className="wb-save" disabled={pending} onClick={onSave}>{pending ? "저장하는 중…" : `${shortDay(value.date)} ${value.time} 미팅 저장`}</button>
    </div>
  );
}

export default function NextPicker({ options, pending, onPick, onEnd }: {
  options: NextOption[]; pending: boolean;
  /** date = 다시 뜨는 날. 만나기(when "book")는 날짜가 없다 — 부른 쪽이 BookRow 를 연다. */
  onPick: (o: NextOption, date?: string) => void; onEnd: () => void;
}) {
  const today = todayKST();
  return (
    <div className="wb-next" role="group" aria-label="다음은?">
      <div className="wb-next-h"><b>다음은?</b>{pending && <span role="status">저장하는 중…</span>}</div>
      <div className="wb-next-list">
        {options.map((o) => {
          const date = o.when === "book" ? undefined : nextDate(today, o.when);
          return (
            <button key={o.label} type="button" disabled={pending} onClick={() => onPick(o, date)}>
              <b>{nextLabel(o, today)}</b><span>{date ? shortDay(date) : "날짜 고르기"}</span>
            </button>
          );
        })}
        <button type="button" data-end disabled={pending} onClick={onEnd}><b>여기서 끝</b><span>다시 안 뜸</span></button>
      </div>
    </div>
  );
}
