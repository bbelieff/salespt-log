"use client";
import { useEffect,useRef,type ReactNode } from "react";
/**
 * 미팅 확인 창(삭제·되돌리기·복원) — 네이티브 <dialog>.showModal().
 * role="dialog" 를 글로 적어 둔다: 주간 보드 미팅 창(BoardPopover)은 [role=dialog] 안을 누른 건 「바깥」으로 보지 않는다.
 * Esc 는 이 창만 닫는다 — 뒤에 열린 미팅 창(window 의 Escape 듣기)까지 닫히지 않게 번짐을 막는다.
 */
export default function MeetingSafetyDialog({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}) {
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{ref.current?.showModal();},[]);
 return <dialog ref={ref} role="dialog" aria-label={title} onKeyDown={event=>{if(event.key==="Escape")event.stopPropagation();}} onCancel={event=>{event.preventDefault();onClose();}} onClick={event=>{if(event.target===event.currentTarget)onClose();}} className="w-[calc(100%_-_2rem)] max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl backdrop:bg-black/40"><h2 className="mb-3 text-base font-bold text-slate-900">{title}</h2>{children}</dialog>;
}
