/**
 * 미팅 창 「계약」의 두 칸 — 수임비와 첫 할 일. 둘 다 위는 적는 줄, 아래 띠는 자주 쓰는 단추, 오른쪽 끝은 단추를 고치는 연필.
 * 수임비는 미리 채우지 않는다. null = 고르지 않음, 0 = 0원을 고름(빈칸과 다르다).
 * 단추는 모두 type="button" — <form> 안이라 빠뜨리면 누르는 순간 계약이 저장된다.
 */
"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import DateInputCustom from "@/components/ui/DateInputCustom";
import MoneyInput from "@/components/ui/MoneyInput";
import { feeRead, feeWords } from "@/lib/format/money";
import { useContractPayments } from "@/query/contract-payment-hooks";
import { useContractPresets } from "@/query/contract-presets-hooks";
import { FIRST_TODO_PRESET_MAX, isTerminatedContract, MAX_FEE, MIN_FEE, PRESET_SLOTS, type ContractPayment } from "@/types";
import { todayKST } from "@/util/week";
import { shortDay } from "../../_lib/next-step";

/** 가장 최근 계약의 수임비 — 계약일이 늦은 것, 같은 날이면 행번호가 큰 것. 단추에 있는 금액·0원·해지한 계약은 건너뛴다. */
export function latestFee(rows: readonly ContractPayment[], fees: readonly number[]): number | undefined {
  return rows
    .filter((r) => r.수임비 > 0 && !isTerminatedContract(r) && !fees.includes(r.수임비))
    .sort((a, b) => b.계약일.localeCompare(a.계약일) || (b.row ?? 0) - (a.row ?? 0))[0]?.수임비;
}

/** 저장할 수 없는 수임비면 그 이유. 저장할 수 있으면 "". */
export function feeProblem(fee: number | null): string {
  if (fee === null) return "수임비를 적거나 금액을 눌러 주세요";
  return fee > 0 && fee < MIN_FEE ? `수임비가 ${feeRead(fee)}이에요. 1만 원 이상으로 적어 주세요` : "";
}

/** 단추를 고치는 칸의 글쇠 — Enter 는 확인, Esc 는 고치기만 닫는다(계약이 저장되거나 창까지 닫히지 않게 여기서 멈춘다). */
const editKeys = (ok: () => void, cancel: () => void) => (e: KeyboardEvent) => {
  if (e.key !== "Enter" && e.key !== "Escape") return;
  if (e.key === "Enter" && (e.target as HTMLElement).tagName === "BUTTON") return; // 「확인」 단추는 제 누름으로
  e.preventDefault();
  e.stopPropagation();
  e.nativeEvent.stopImmediatePropagation();
  if (e.nativeEvent.isComposing) return; // 한글을 짓는 중의 Enter·Esc 는 글자만 마친다
  if (e.key === "Enter") ok(); else cancel();
};

/** 띠 — 단추들과 연필, 또는 고쳐 적는 칸. */
function Strip({ label, edit, editing, onEdit, children }: { label: string; edit: ReactNode; editing: boolean; onEdit?: (() => void) | undefined; children: ReactNode }) {
  if (editing) return edit;
  return (
    <div className="wb-f-q">
      <div role="group" aria-label={label}>{children}</div>
      {onEdit && (
        <button type="button" className="wb-pen" aria-label={`${label} 고치기`} title={`${label} 고치기`} data-pen onClick={onEdit}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" /></svg>
        </button>
      )}
    </div>
  );
}

/** 고치기를 닫으면 초점을 연필로 돌려준다(사라진 칸에서 문서 맨 위로 떨어지지 않게). */
function useSlots<T>() {
  const box = useRef<HTMLDivElement>(null);
  const [slots, setSlots] = useState<T[] | null>(null);
  const close = () => { setSlots(null); requestAnimationFrame(() => box.current?.querySelector<HTMLButtonElement>("[data-pen]")?.focus()); };
  return { box, slots, setSlots, close };
}
const put = <T,>(list: T[], i: number, v: T) => list.map((x, k) => (k === i ? v : x));
const Failed = () => <p role="alert" className="wb-warn">단추를 저장하지 못했어요. 다시 해 주세요.</p>;

export function FeeField({ value, onChange, dateText, warn }: { value: number | null; onChange: (n: number | null) => void; dateText: string; warn: string }) {
  const id = useId();
  const presets = useContractPresets();
  const contracts = useContractPayments({ background: true });
  const { box, slots, setSlots, close } = useSlots<number | null>();
  const last = contracts.data && latestFee(contracts.data.rows, presets.fees);
  const done = () => { presets.save({ fees: [...new Set((slots ?? []).filter((v): v is number => v !== null))].sort((a, b) => a - b) }); close(); };
  const slip = value !== null && value >= 10 && value < MIN_FEE;
  const chip = (v: number, recent = false) => (
    <button key={recent ? "recent" : v} type="button" className="wb-q" aria-pressed={value === v} aria-label={`${recent ? "최근 금액 " : ""}${feeRead(v)}`}
      onClick={() => onChange(value === v ? null : v)}>{recent ? "최근 " : ""}{v === 0 ? "0원" : feeWords(v)}</button>
  );
  return (
    <div className="wb-f">
      <div className="wb-f-h"><label htmlFor={id}>수임비</label><small>부가세 제외</small><span>계약일 {dateText}</span></div>
      <div className="wb-f-box" ref={box} data-bad={!!warn || undefined}>
        {/* 0원을 고르면 칸은 비어 있고 예시 글자가 「0」이다 — 지우면 고르지 않음으로 돌아간다. */}
        <div className="wb-f-in" data-zero={value === 0 || undefined} onKeyDown={(e) => { if (e.key === "Backspace" && value === 0) onChange(null); }}>
          <MoneyInput id={id} value={value ?? 0} placeholder={value === 0 ? "0" : "금액 적기"} aria-invalid={!!warn} aria-describedby={warn ? `${id}-w` : `${id}-r`}
            onChange={(n, raw) => { if (n <= MAX_FEE) onChange(raw.trim() === "" ? null : n); }} />
          {slip ? <button type="button" className="wb-q" data-fix onClick={() => onChange(value * 10_000)}>{feeWords(value * 10_000)} 원으로</button>
            : value !== null && <output id={`${id}-r`} htmlFor={id}>{feeRead(value)}</output>}
        </div>
        <Strip label="금액 단추" editing={!!slots} onEdit={presets.editable ? () => setSlots(Array.from({ length: PRESET_SLOTS }, (_, i) => presets.fees[i] ?? null)) : undefined}
          edit={slots && (
            <div className="wb-f-set" onKeyDown={editKeys(done, close)}>
              {slots.map((v, i) => (
                <label key={i}><input autoFocus={i === 0} inputMode="numeric" aria-label={`금액 단추 ${i + 1}, 만 원`} value={v === null ? "" : String(Math.floor(v / 10_000))} placeholder="빈칸"
                  onChange={(e) => { const s = e.target.value.split(".")[0]!.replace(/\D/g, "").slice(0, 5); setSlots(put(slots, i, s ? Number(s) * 10_000 : null)); }} /><i>만</i></label>
              ))}
              <button type="button" className="wb-q" data-fix onClick={done}>확인</button>
            </div>
          )}>
          {presets.fees.map((v) => chip(v))}
          {last !== undefined && chip(last, true)}
        </Strip>
      </div>
      {warn && <p role="alert" id={`${id}-w`} className="wb-warn">{warn}</p>}
      {presets.failed && <Failed />}
    </div>
  );
}

export function FirstTodoField({ text, date, onText, onDate }: { text: string; date: string; onText: (t: string) => void; onDate: (d: string) => void }) {
  const id = useId();
  const presets = useContractPresets();
  const input = useRef<HTMLInputElement>(null);
  const { box, slots, setSlots, close } = useSlots<string>();
  const [own, setOwn] = useState(false); // 「기타」를 눌러 직접 적는 중
  const { firsts } = presets;
  const done = () => { presets.save({ firsts: [...new Set((slots ?? []).map((s) => s.trim()).filter(Boolean))] }); close(); };
  return (
    <div className="wb-f">
      <div className="wb-f-h"><label htmlFor={id}>첫 할 일</label></div>
      <div className="wb-f-box" ref={box}>
        <div className="wb-f-in">
          {/* Enter 로 계약이 저장되지 않게 — 적던 칸만 마친다. */}
          <input ref={input} id={id} value={text} maxLength={60} autoComplete="off" placeholder={own ? "직접 적기" : "할 일 적기"} onChange={(e) => onText(e.target.value)}
            onKeyDown={(e) => { if (e.key !== "Enter") return; e.preventDefault(); if (!e.nativeEvent.isComposing) input.current?.blur(); }} />
          <DateInputCustom value={date} min={todayKST()} onChange={onDate} ariaLabel={`첫 할 일 날짜 ${shortDay(date)}`} text={shortDay(date)} compact className="wb-f-date" />
        </div>
        <Strip label="할 일 단추" editing={!!slots} onEdit={presets.editable ? () => setSlots(Array.from({ length: PRESET_SLOTS }, (_, i) => firsts[i] ?? "")) : undefined}
          edit={slots && (
            <div className="wb-f-set" data-text onKeyDown={editKeys(done, close)}>
              {slots.map((v, i) => <label key={i}><input autoFocus={i === 0} aria-label={`할 일 단추 ${i + 1}`} value={v} maxLength={FIRST_TODO_PRESET_MAX} placeholder="빈칸" onChange={(e) => setSlots(put(slots, i, e.target.value))} /></label>)}
              <button type="button" className="wb-q" data-fix onClick={done}>확인</button>
            </div>
          )}>
          {firsts.map((t) => <button key={t} type="button" className="wb-q" aria-pressed={text === t} onClick={() => { setOwn(false); onText(t); }}>{t}</button>)}
          <button type="button" className="wb-q" aria-pressed={own && !firsts.includes(text)} onClick={() => { setOwn(true); if (firsts.includes(text)) onText(""); input.current?.focus(); }}>기타</button>
        </Strip>
      </div>
      {presets.failed && <Failed />}
    </div>
  );
}
