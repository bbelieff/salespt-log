/**
 * DB정보의 글자 칸(상담메모·업체 칸) — 치는 글자는 이 칸에만 두고, 손을 멈추거나(0.3초) 칸을 떠날 때 목록에 넘긴다.
 * 전에는 한 글자마다 DB 목록 전체(표 200줄 가까이)를 다시 그려 글자 하나에 0.1~1초씩 멈췄다(2026-12-03 수강생 제보).
 * 넘긴 뒤의 저장 규칙(0.5초 모아 저장·차례대로)은 db-sheet-store 그대로다.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";

export const LOCAL_TEXT_IDLE_MS = 300;

export function useLocalText(value: string, commit: (value: string) => void, delay = LOCAL_TEXT_IDLE_MS) {
  const [text, setText] = useState(value);
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (pending.current === null) return;
    const next = pending.current;
    pending.current = null;
    commitRef.current(next);
  }, []);
  // 바깥 값이 바뀌면(통화 정리 확인·서버 응답) 입력 중이 아닐 때만 따른다.
  useEffect(() => { if (pending.current === null) setText(value); }, [value]);
  // 창을 닫아 칸이 사라질 때 아직 안 넘긴 글자도 넘긴다.
  useEffect(() => flush, [flush]);
  const change = (next: string) => {
    setText(next);
    pending.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, delay);
  };
  return { text, change, flush };
}

type TextAreaProps = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & { value: string; onCommit: (value: string) => void };
export function LocalTextArea({ value, onCommit, onBlur, ...rest }: TextAreaProps) {
  const local = useLocalText(value, onCommit);
  return <textarea {...rest} value={local.text} onChange={e => local.change(e.target.value)} onBlur={e => { local.flush(); onBlur?.(e); }} />;
}

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & { value: string; onCommit: (value: string) => void };
export function LocalInput({ value, onCommit, onBlur, ...rest }: InputProps) {
  const local = useLocalText(value, onCommit);
  return <input {...rest} value={local.text} onChange={e => local.change(e.target.value)} onBlur={e => { local.flush(); onBlur?.(e); }} />;
}
