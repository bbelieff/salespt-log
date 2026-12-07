"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Todo } from "@/types";

/** 지운 뒤 되돌릴 수 있는 시간. */
export const TODO_UNDO_MS = 5000;

/** 되돌리기를 기다리는 삭제는 화면 전체에 하나 — 다른 진행건에서 또 지우면 앞의 것을 바로 확정해 알림이 겹치지 않는다. */
let settleOther: (() => void) | null = null;

/**
 * 할 일 지우기 — 누르면 줄만 숨기고 5초 동안 되돌리기를 받는다. 시간이 지나거나 이 칸이 닫히면(진행건 접기·업체 바꾸기)
 * 그때 서버에서 지운다. 서버 삭제가 실패하면 줄을 다시 보이고 onError 로 알린다.
 * 창을 5초 안에 닫으면 지우지 않은 채 남는다(잃지 않는 쪽).
 */
export function useUndoableTodoRemove(remove: (todo: Todo, handlers: { onError: () => void }) => void, onError: () => void) {
  const [pending, setPending] = useState<Todo | null>(null);
  // 서버에 지우라고 보냈지만 목록이 아직 새로 오지 않은 줄 — 잠깐 다시 보였다 사라지는 깜빡임을 막는다.
  const [sent, setSent] = useState<ReadonlySet<string>>(() => new Set());
  const pendingRef = useRef<Todo | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const removeRef = useRef(remove);
  removeRef.current = remove;
  const errorRef = useRef(onError);
  errorRef.current = onError;

  const settle = useCallback(() => {
    const todo = pendingRef.current;
    if (!todo) return;
    window.clearTimeout(timer.current);
    pendingRef.current = null;
    if (settleOther === settle) settleOther = null;
    setPending(null);
    setSent((ids) => new Set(ids).add(todo.id));
    removeRef.current(todo, {
      onError: () => {
        setSent((ids) => { const next = new Set(ids); next.delete(todo.id); return next; });
        errorRef.current();
      },
    });
  }, []);

  const request = useCallback((todo: Todo) => {
    if (settleOther && settleOther !== settle) settleOther();
    settle(); // 이 칸에서 앞서 지운 것도 확정
    pendingRef.current = todo;
    setPending(todo);
    settleOther = settle;
    timer.current = window.setTimeout(settle, TODO_UNDO_MS);
  }, [settle]);

  const undo = useCallback(() => {
    window.clearTimeout(timer.current);
    pendingRef.current = null;
    if (settleOther === settle) settleOther = null;
    setPending(null);
  }, [settle]);

  // 칸이 닫히면 되돌리기 알림도 사라지므로 그 자리에서 확정한다.
  useEffect(() => settle, [settle]);

  const hidden = useCallback((id: string) => id === pending?.id || sent.has(id), [pending, sent]);
  return { pending, request, undo, hidden };
}
