"use client";
/**
 * 미팅 창 맨 아래 「더 보기(⋯)」 — 자주 쓰지 않는 동작을 한 곳에(2026-12-06 3STEP 정리: 삭제가 예약 미팅의
 * 「일정·업체명 고치기」 안쪽 세 겹 아래에만 있던 것). 결과가 난 미팅도 같은 자리에서 지운다.
 * 창 아래쪽에 있어 위로 펼친다. Esc·바깥 누르기로 닫히고, Esc 는 미팅 창까지 번지지 않는다.
 */
import { useEffect, useId, useRef, useState } from "react";

export default function MeetingMoreMenu({ disabled = false, onDelete }: { disabled?: boolean; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    first.current?.focus();
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [open]);

  const close = () => { setOpen(false); toggle.current?.focus(); };

  return (
    <div ref={root} className="wb-more" onKeyDown={(e) => { if (open && e.key === "Escape") { e.stopPropagation(); close(); } }}>
      <button ref={toggle} type="button" aria-label="더 보기" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined}
        disabled={disabled} onClick={() => setOpen((v) => !v)}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.9" /><circle cx="12" cy="12" r="1.9" /><circle cx="19" cy="12" r="1.9" /></svg>
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label="더 보기" className="wb-menu">
          <button ref={first} type="button" role="menuitem" onClick={() => { setOpen(false); onDelete(); }}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3" /></svg>
            미팅 삭제
          </button>
        </div>
      )}
    </div>
  );
}
