/**
 * 미팅 저장을 화면에 바로 보이기 — 서버 응답·다시 읽기를 기다리지 않고 캐시 속 그 미팅을 먼저 고친다
 * (2026-12-18 belie 「미팅 저장 속도」: 서버는 0.08초인데 화면은 주·달·후속·계약 목록을 다시 읽은 뒤에야 바뀌었다).
 *
 * - 날짜(미팅날짜·예약일)가 바뀌는 저장은 칸을 옮겨야 해서 손대지 않고 다시 읽기에 맡긴다.
 * - 실패하면 저장 전 캐시로 되돌린다(호출부 onError).
 * - 계약 목록·발굴 피커는 그 칸이 바뀔 때만 다시 읽는다 — 메모·장소만 고쳐도 계약 목록 전체를 다시 읽던 낭비를 뺀다.
 * React·DOM 없음(순수 함수) — vitest node 로 고정.
 */
import type { Meeting } from "@/types";
import { withNextRule } from "@/util/meeting-next";

type Partial_ = Partial<Omit<Meeting, "id">>;
type Day = { date: string; meetings: Meeting[] };

/** 칸 이동 없이 그 자리에서 고칠 수 있는 저장인가. */
export function patchInPlace(partial: Partial_): boolean {
  return partial.미팅날짜 === undefined && partial.예약일 === undefined;
}

function patchDays(days: Day[] | undefined, id: string, partial: Partial_): Day[] | undefined {
  if (!days) return days;
  let hit = false;
  const next = days.map((d) => {
    if (!d.meetings.some((m) => m.id === id)) return d;
    hit = true;
    return { ...d, meetings: d.meetings.map((m) => (m.id === id ? { ...m, ...withNextRule(m, partial) } : m)) };
  });
  return hit ? next : days;
}

/** 주(일정·계약)·달(캘린더)·하루(컨택) 화면 데이터 안의 그 미팅을 고친 새 값. 그 미팅이 없으면 같은 값. */
export function patchMeetingView<T>(view: T, id: string, partial: Partial_): T {
  if (!view || typeof view !== "object") return view;
  const v = view as Record<string, unknown>;
  const out: Record<string, unknown> = { ...v };
  let changed = false;
  for (const key of ["daysByMeetingDate", "daysByReservationDate"] as const) {
    const days = v[key] as Day[] | undefined;
    const next = patchDays(days, id, partial);
    if (next !== days) {
      out[key] = next;
      changed = true;
    }
  }
  const list = v.meetings as Meeting[] | undefined;
  if (Array.isArray(list) && list.some((m) => m.id === id)) {
    out.meetings = list.map((m) => (m.id === id ? { ...m, ...withNextRule(m, partial) } : m));
    changed = true;
  }
  return (changed ? out : view) as T;
}

/** 계약 목록(실무/수납)이 달라질 수 있는 저장인가 — 계약 연결·수임비·계약 메모·업체정보. */
export function touchesContracts(partial: Partial_): boolean {
  return ["상태", "업체명", "미팅날짜", "수임비", "계약조건", "업체정보"].some((k) => k in partial);
}
