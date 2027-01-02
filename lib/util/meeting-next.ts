/** 미팅 뒤 다음 할 일(다음할일·다음날짜·다음꼬리) 세 칸의 규칙 — 서버 저장과 화면 캐시가 같은 것을 쓴다. */

/** 미팅에서 이 규칙이 보는 칸만 — lib/util 은 다른 층을 부르지 않는다. */
interface NextFields { 상태?: string | undefined; 다음할일?: string | undefined; 다음날짜?: string | undefined; 다음꼬리?: string | undefined }
interface Chained { id: string; previousMeetingId?: string | undefined }
const KEYS = ["다음할일", "다음날짜", "다음꼬리"] as const;

/**
 * 상태를 바꾸는 저장이 세 칸을 말하지 않으면 비운다 — 되돌리기·계약·일정 변경 뒤에 옛 할 일이 살아나지 않게.
 * DB 저장은 합치기라 빼는 것만으로는 안 지워진다. 그래서 빈 글자를 넣는다(적힌 적이 없으면 그대로 둔다).
 */
export function withNextRule<P extends NextFields>(cur: NextFields, partial: P): P {
  if (partial.상태 === undefined) return partial;
  const out: P & NextFields = { ...partial };
  for (const k of KEYS) if (out[k] === undefined && cur[k]) out[k] = "";
  return out;
}

/** 앞 미팅을 베껴 만든 새 미팅은 앞 미팅의 할 일을 갖지 않는다. */
export function withoutInheritedNext<M extends NextFields & Chained>(m: M): M {
  if (!m.previousMeetingId) return m;
  const out = { ...m };
  for (const k of KEYS) delete out[k];
  return out;
}

/** 이어 잡은 미팅이 있는 미팅의 id — 일정 변경·추가 미팅은 새 줄이 앞 줄을 가리킨다. */
export const followedUp = (all: readonly Chained[]): Set<string> => new Set(all.flatMap((m) => (m.previousMeetingId ? [m.previousMeetingId] : [])));

/** 그중 이 기간에 보이는 것만 — 주·월 응답에 싣는다. */
export const followedUpIn = (closed: ReadonlySet<string>, days: readonly { meetings: readonly Chained[] }[]): string[] =>
  days.flatMap((d) => d.meetings.filter((m) => closed.has(m.id)).map((m) => m.id));
