/**
 * Layer: service — 구글에서 고친 「앱이 올린 일정」을 앱으로 되돌려 받는 순수 판단부(gcal 개선 3, 2026-12-13).
 *
 * 앱이 구글에 올린 미팅·일반 일정을 구글 캘린더에서 옮기거나 늘리면, 다음 가져오기 때 앱 기록도 맞춘다.
 * 규칙(belie 2026-12-13 「구글에서 고친 것도 저절로 반영, 나중에 고친 쪽 우선」):
 *  - 날짜·시작 시각·길이만 받는다. 제목·메모는 앱이 붙인 머리말·링크가 섞여 있어 받지 않는다.
 *  - 구글 수정 시각이 앱 행의 마지막 저장 시각보다 늦을 때만 받는다(나중에 고친 쪽 우선).
 *    앱에서 고치면 행이 먼저 저장되고 곧바로 구글로 올라가므로, 값이 같으면 아무 일도 없다.
 *  - 미팅은 결과가 아직 없는 것(예약·변경)만. 하루 종일 일정으로 바꾼 미팅은 건너뛴다.
 *  - 구글에서 지운 앱 일정은 앱 기록을 지우지 않는다(실수로 지운 구글 일정이 영업 기록을 없애지 않게).
 */
import type { Meeting, Todo } from "@/types";
import type { GcalRemoteEvent } from "@/repo/gcal-client";
import { eventMinutes, meetingMinutes } from "@/util/schedule-length";
import { remoteToFields } from "./gcal-import-plan";

export type PullbackAction =
  | { kind: "meeting"; id: string; partial: Partial<Pick<Meeting, "미팅날짜" | "미팅시간" | "미팅길이">> }
  | { kind: "todo"; id: string; partial: Partial<Pick<Todo, "예정일자" | "예정시각" | "종료시각">> };

const RESULT_PENDING = new Set(["예약", "변경"]);

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/**
 * @param events 구글 일정(기간 안)
 * @param meetings·todos 사용자 앱 기록
 * @param savedAt 행별 마지막 저장 시각 ISO — 키 `meetings:<id>` / `todos:<id>`. 없으면 건너뜀(판단 불가).
 */
export function planPullback(
  events: GcalRemoteEvent[],
  meetings: Meeting[],
  todos: Todo[],
  savedAt: Record<string, string>,
): PullbackAction[] {
  const mById = new Map(meetings.map((m) => [m.id, m]));
  const tById = new Map(todos.map((t) => [t.id, t]));
  const out: PullbackAction[] = [];
  for (const ev of events) {
    if (!ev.salesptId || ev.status === "cancelled") continue;
    const f = remoteToFields(ev);
    if (!f) continue;
    const later = (key: string) => {
      const s = savedAt[key];
      return !!s && !!ev.updated && Date.parse(ev.updated) > Date.parse(s);
    };
    const m = mById.get(ev.salesptId);
    if (m) {
      if (!RESULT_PENDING.has(m.상태) || !f.예정시각 || !later(`meetings:${m.id}`)) continue;
      const len = f.종료시각 ? toMin(f.종료시각) - toMin(f.예정시각) : meetingMinutes(m);
      const partial: Extract<PullbackAction, { kind: "meeting" }>["partial"] = {};
      if (f.예정일자 !== m.미팅날짜) partial.미팅날짜 = f.예정일자;
      if (f.예정시각 !== m.미팅시간) partial.미팅시간 = f.예정시각;
      if (len >= 15 && len <= 480 && len !== meetingMinutes(m)) partial.미팅길이 = len;
      if (Object.keys(partial).length) out.push({ kind: "meeting", id: m.id, partial });
      continue;
    }
    const t = tById.get(ev.salesptId);
    if (!t || t.gcalSource || !later(`todos:${t.id}`)) continue;
    const partial: Extract<PullbackAction, { kind: "todo" }>["partial"] = {};
    if (f.예정일자 !== t.예정일자) partial.예정일자 = f.예정일자;
    if (f.예정시각 !== (t.예정시각 ?? "")) partial.예정시각 = f.예정시각;
    const appEnd = t.예정시각 ? eventMinutes(t.예정시각, t.종료시각) : 0;
    const gEnd = f.예정시각 ? eventMinutes(f.예정시각, f.종료시각) : 0;
    if (gEnd !== appEnd || partial.예정시각 !== undefined) {
      if ((t.종료시각 ?? "") !== f.종료시각) partial.종료시각 = f.종료시각;
    }
    if (Object.keys(partial).length) out.push({ kind: "todo", id: t.id, partial });
  }
  return out;
}
