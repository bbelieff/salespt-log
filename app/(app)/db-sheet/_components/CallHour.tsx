"use client";
/**
 * 부재로 저장할 때 함께 남기는 「건 시각」(2026-12-26) — 지금 시각을 미리 채워 두고 바꾸거나 「기록 안 함」으로 뺀다.
 * 같은 고르기 칸을 두 곳에서 쓴다: 대시보드 연락 줄 입력칸(저장 전) · DB 목록 표에서 「부재」를 고른 뒤 알림(저장 후).
 * DB정보는 바로 아래 「부재 기록」에 방금 남긴 줄이 보이므로 알림을 띄우지 않는다.
 */
import { useEffect, useRef, useState } from "react";
import { DB_SHEET_CALL_HOURS } from "@/types/db-sheet";
import AppToast from "@/components/ui/AppToast";
import { SheetRequestError } from "./recording-client";

export function CallHourSelect({ value, onChange, className, disabled }: { value: number | null; onChange: (hour: number | null) => void; className: string; disabled?: boolean }) {
  return <select aria-label="건 시각" className={className} disabled={disabled} value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}>
    <option value="">기록 안 함</option>
    {DB_SHEET_CALL_HOURS.map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}시</option>)}
  </select>;
}

/** 표는 고르는 즉시 저장돼 미리 물어볼 자리가 없다 — 남긴 시각을 보여 주고 그 자리에서 고친다. 10초 뒤 닫히고, 마우스를 올린 동안·시각을 고르는 동안은 남는다. */
export function CallHourToast({ company, hour, onHour, onClose }: { company: string; hour: number | null; onHour: (from: number | null, to: number | null) => Promise<unknown>; onClose: () => void }) {
  const [picked, setPicked] = useState(hour), [error, setError] = useState("");
  const [over, setOver] = useState(false), [choosing, setChoosing] = useState(false), [busy, setBusy] = useState(false);
  /** 고른 시각과 서버에 남은 시각 — 저장하는 사이에 또 고를 수 있어 따로 둔다. saving 은 화면이 다시 그려지기 전에 고른 것도 놓치지 않게 state 가 아니다. */
  const want = useRef(hour), saved = useRef(hour), saving = useRef(false);
  const held = over || choosing || busy;
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(onClose, 10_000);
    return () => clearTimeout(timer);
  }, [held, onClose]);
  /** 저장하는 동안에도 칸을 잠그지 않는다(잠그면 키보드 자리를 잃는다). 그 사이 또 고르면 마지막에 고른 시각을 이어서 저장한다. */
  async function change(next: number | null) {
    want.current = next; setPicked(next); setError("");
    if (saving.current) return;
    saving.current = true; setBusy(true);
    try {
      while (saved.current !== want.current) { const to = want.current; await onHour(saved.current, to); saved.current = to; }
      setChoosing(false);
    } catch (e) {
      want.current = saved.current; setPicked(saved.current);
      // 서버가 알려 준 이유만 그대로 보여 준다 — 인터넷이 끊긴 때의 브라우저 영어 문장은 내보내지 않는다.
      setError(e instanceof SheetRequestError ? e.message : "저장하지 못했어요. 다시 시도해 주세요.");
    } finally { saving.current = false; setBusy(false); }
  }
  return <AppToast raised solid>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2" onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)} onFocus={() => setChoosing(true)} onBlur={() => setChoosing(false)}>
      <span className="flex min-w-0 max-w-full"><span className="truncate">{company}</span><span className="shrink-0 whitespace-pre"> · 부재</span></span>
      <span className="ml-auto flex items-center gap-2">
        <label className="flex items-center gap-2">
          <span className="whitespace-nowrap text-slate-300">건 시각</span>
          <CallHourSelect className={`min-h-11 rounded-lg bg-white px-2 text-base font-bold tabular-nums text-slate-900 pc:min-h-9 pc:text-sm ${busy ? "opacity-60" : ""}`} value={picked} onChange={(next) => void change(next)} />
        </label>
        <button type="button" onClick={onClose} aria-label="알림 닫기" className="-mr-2 grid h-11 w-11 place-items-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white pc:h-9 pc:w-9">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>
      </span>
      {error && <span role="alert" className="w-full text-red-300">{error}</span>}
    </div>
  </AppToast>;
}
