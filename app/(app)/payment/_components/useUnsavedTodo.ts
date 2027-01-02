"use client";

import { useSyncExternalStore } from "react";
import type { Todo } from "@/types";
import { useDirtyRegister } from "@/components/DirtyGuard";
import { useRemoveTodo } from "@/query/todos-hooks";
import { failLine } from "@/util/api-fetch";

/** 할 일 한 줄에서 저장하지 못한 것 — 이유, 그때의 할 일, 결과를 적은 것이면 그 글. */
type Unsaved = { why: string; state: string; text?: string };
/** 그 뒤에 바뀐 할 일이면(답만 못 받고 저장은 됐거나, 다른 화면에서 저장했거나) 그 이유는 지난 이야기라 보이지 않는다. */
const stateOf = (todo: Todo) => `${todo.완료여부} ${todo.slot ?? ""}`;

/** 줄이 아니라 여기에 둔다 — 누르고 바로 다른 업체를 열거나 진행건을 접으면, 줄이 화면에서 사라진 뒤에 저장이 실패한다. */
const kept = new Map<string, Unsaved>();
const watchers = new Set<() => void>();
const watch = (changed: () => void) => {
  watchers.add(changed);
  return () => { watchers.delete(changed); };
};
const put = (id: string, left?: Unsaved) => {
  if (left) kept.set(id, left);
  else kept.delete(id);
  watchers.forEach((changed) => changed());
};

/** 저장을 기다렸다가, 못 했으면 이유를 남기고 돌려준다. 앞서 못 저장한 결과 글이 있으면 그 글은 그대로 둔다. */
async function attempt(todo: Todo, what: string, saving?: Promise<unknown>, text?: string) {
  if (kept.get(todo.id)?.text === undefined) put(todo.id);
  const why = await Promise.resolve(saving).then(() => undefined, (e: unknown) => failLine(what, e));
  if (why) put(todo.id, { why, state: stateOf(todo), text: text ?? kept.get(todo.id)?.text });
  return why;
}

const guardKey = (id: string) => `todo-result-${id}`;
/** 남긴 이유와 글을 잊는다 — 나갈 때 묻던 것도 함께. */
function useForget() {
  const register = useDirtyRegister();
  return (id: string) => {
    if (!kept.has(id)) return;
    put(id);
    register(guardKey(id), null);
  };
}

/**
 * 할 일 한 줄의 저장 — 못 했으면 이유를 남겨 그 줄 아래에 보인다(unsaved). 결과 글은 글까지 남겨, 줄이 안 보이는 채로
 * 다른 곳을 누르면 「저장하지 않고 나갈까요?」가 알린다(거기서 다시 저장할 수 있다).
 */
export function useUnsavedTodo(todo: Todo, onSaveResult: (result: string) => Promise<unknown>) {
  const left = useSyncExternalStore(watch, () => kept.get(todo.id), () => undefined);
  const register = useDirtyRegister();
  const forget = useForget();
  const drop = () => forget(todo.id);
  /** 결과 글. 저장하지 못했으면 그 이유를 돌려준다. */
  const saveResult = async (text: string) => {
    const why = await attempt(todo, "저장하지 못했어요.", onSaveResult(text), text);
    if (!why) drop();
    else register(guardKey(todo.id), {
      label: `${todo.업체명} · ${todo.제목} 결과`,
      save: async () => { if (await saveResult(text)) throw new Error("저장하지 못했어요"); },
      discard: drop,
    });
    return why;
  };
  return {
    unsaved: left?.text !== undefined || left?.state === stateOf(todo) ? left : undefined,
    saveResult,
    /** 완료·진행건 지정. */
    save: (saving?: Promise<unknown>) => attempt(todo, "저장하지 못했어요.", saving),
    drop,
  };
}

/** 할 일 지우기 — 못 지웠으면 이유를 그 줄 아래에 남기고 돌려준다. 지웠으면 못 저장한 글도 잊는다: 없는 할 일 때문에 나갈 때 묻지 않게. */
export function useTodoRemoval(contractRef: string) {
  const remove = useRemoveTodo();
  const forget = useForget();
  return async (todo: Todo) => {
    const why = await attempt(todo, "지우지 못했어요.", remove.mutateAsync({ contractRef, id: todo.id }));
    if (!why) forget(todo.id);
    return why;
  };
}
