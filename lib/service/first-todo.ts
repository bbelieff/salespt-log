/**
 * Layer: service — 계약과 함께 잡는 첫 할 일(2027-01-02).
 *
 * 할 일 id 를 미팅 id 에서 계산한다(lib/util/first-todo-id). 두 번 눌러도, 예약으로 되돌렸다가 다시 계약해도 안 끝낸 것은 하나만 남는다.
 * 아직 안 끝낸 줄이 있으면 그대로 둔다 — 답만 못 받아 다시 보낸 것이 그사이 고친 내용을 덮으면 안 된다.
 * 지웠거나 끝낸 줄은 건드리지 않고 다음 번호를 쓴다.
 * DB 기수만 — 시트에는 같은 키로 하나만 만들 방법이 없다(todos.ts createTodo).
 */
import { readContractsFromDb, readTodoRowStateFromDb } from "@/repo/db/read-daily";
import type { FirstTodoInput } from "@/types";
import { contractRef } from "@/util/contract-ref";
import { FIRST_TODO_ROUNDS, firstTodoId } from "@/util/first-todo-id";
import { stripRescheduleMark } from "@/util/reschedule-mark";
import { resolveCtx } from "./contact";
import { usesDbStorage } from "./daily-source";
import { getMeetingRecord } from "./meetings-write";
import { createTodo, removeTodo, TodoOperationConflict } from "./todos";

export class FirstTodoError extends Error {
  constructor(message: string, readonly status: 404 | 409) { super(message); this.name = "FirstTodoError"; }
}

export async function canSaveFirstTodo(email: string): Promise<boolean> {
  return usesDbStorage((await resolveCtx(email)).cohort);
}

/** 계약 미팅의 첫 할 일을 만든다. 여러 번 불러도 하나다. */
export async function saveFirstTodo(email: string, meetingId: string, input: FirstTodoInput): Promise<{ id: string }> {
  const ctx = await resolveCtx(email);
  if (!usesDbStorage(ctx.cohort)) throw new FirstTodoError("이 기록에는 첫 할 일을 함께 저장할 수 없어요.", 409);
  const m = await getMeetingRecord(ctx, meetingId);
  if (!m) throw new FirstTodoError("미팅을 찾지 못했어요.", 404);
  if (m.상태 !== "계약") throw new FirstTodoError("계약으로 저장된 미팅이 아니에요.", 409);
  // 장부 줄의 날짜·이름을 쓴다 — 기존 업체에 연결했거나 실무/수납에서 이름을 고쳤으면 미팅과 다를 수 있다.
  const row = (await readContractsFromDb(ctx.spreadsheetId)).find((r) => r.linkedMeetingId === meetingId);
  const 업체명 = row?.업체명 ?? stripRescheduleMark(m.업체명);
  const fields = {
    contractRef: contractRef(row?.계약일 ?? m.미팅날짜, 업체명), institutionRef: "", 업체명, type: "기타" as const, 분류: "", 제목: input.제목,
    예정일자: input.예정일자, 예정시각: "", 장소: "", 상세: "", showOnCalendar: true, slot: 1,
  };
  for (let round = 1; round <= FIRST_TODO_ROUNDS; round++) {
    const id = firstTodoId(meetingId, round);
    let state = await readTodoRowStateFromDb(ctx.spreadsheetId, id);
    if (!state) {
      try {
        await createTodo(email, fields, { operationId: id });
        return { id };
      } catch (e) {
        if (!(e instanceof TodoOperationConflict)) throw e;
        state = await readTodoRowStateFromDb(ctx.spreadsheetId, id); // 거의 동시에 누른 다른 저장이 먼저 만들었다
      }
    }
    if (state && !state.cleared && !state.todo?.완료여부) return { id };
  }
  throw new FirstTodoError("첫 할 일을 저장하지 못했어요.", 409);
}

/** 예약으로 되돌릴 때 — 이 계약과 함께 만든 첫 할 일을 지운다. 이미 끝낸 것은 남긴다. */
export async function removeFirstTodo(email: string, meetingId: string): Promise<void> {
  const ctx = await resolveCtx(email);
  if (!usesDbStorage(ctx.cohort)) return;
  for (let round = 1; round <= FIRST_TODO_ROUNDS; round++) {
    const id = firstTodoId(meetingId, round);
    const state = await readTodoRowStateFromDb(ctx.spreadsheetId, id);
    if (!state) return;
    if (!state.cleared && !state.todo?.완료여부) await removeTodo(email, id);
  }
}
