/**
 * 계약과 함께 만든 첫 할 일의 id — 미팅 id 에서 계산한다(화면·서버 공용 순수 함수).
 * 두 번 저장해도, 되돌렸다 다시 계약해도 같은 줄을 가리킨다. 번호(round)는 앞의 것을 이미 끝냈을 때만 늘어난다.
 * 암호용이 아니다 — 한 사람의 할 일 안에서 겹치지 않으면 되고, 모양만 UUID(operationId 검사 통과)다.
 */
export const FIRST_TODO_ROUNDS = 20;

export function firstTodoId(meetingId: string, round: number): string {
  const text = `first-todo:${meetingId}:${round}`;
  const part = (seed: number) => { // FNV-1a + 마무리 섞기(murmur3)
    let n = 0x811c9dc5 ^ seed;
    for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 0x01000193);
    n = Math.imul(n ^ (n >>> 16), 0x85ebca6b);
    n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
    return ((n ^ (n >>> 16)) >>> 0).toString(16).padStart(8, "0");
  };
  const h = part(0) + part(0x9e3779b9) + part(0x3c6ef372) + part(0xdaa66d2b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20)}`;
}

/** 할 일 목록에서 이 미팅의 첫 할 일 — 끝낸 뒤 다시 만든 것이 있으면 가장 나중 것. */
export function findFirstTodo<T extends { id: string }>(todos: readonly T[], meetingId: string): T | undefined {
  let found: T | undefined;
  for (let round = 1; round <= FIRST_TODO_ROUNDS; round++) {
    const id = firstTodoId(meetingId, round);
    found = todos.find((t) => t.id === id) ?? found;
  }
  return found;
}
