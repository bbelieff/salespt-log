/**
 * Layer: util — 일정 길이(gcal 개선 2b, 2026-12-13). 미팅은 「미팅길이」(분, 없으면 60),
 * 일반 일정은 시작~「종료시각」(없거나 시작보다 이르면 60분). 주간 판·결과 대기·구글 끝 시각이 같은 값을 쓴다.
 */
export const DEFAULT_LENGTH_MIN = 60;
/** 미팅 길이 고르기 칸 — 30분·1시간·1시간 30분·2시간. */
export const MEETING_LENGTH_OPTIONS = [30, 60, 90, 120] as const;

const toMin = (hhmm: string): number => {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export function meetingMinutes(m: { 미팅길이?: number }): number {
  return m.미팅길이 && m.미팅길이 > 0 ? m.미팅길이 : DEFAULT_LENGTH_MIN;
}

/** 시작~끝(HH:MM). 끝이 없거나 시작보다 같거나 이르면 기본 길이. */
export function eventMinutes(start: string, end?: string): number {
  if (!start || !end) return DEFAULT_LENGTH_MIN;
  const d = toMin(end) - toMin(start);
  return d > 0 ? d : DEFAULT_LENGTH_MIN;
}

/** HH:MM + 분 → HH:MM(24시 넘으면 하루 안으로 접는다 — 표시용). */
export function addMinutes(hhmm: string, min: number): string {
  const t = (toMin(hhmm) + min) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

export function lengthLabel(min: number): string {
  const h = Math.floor(min / 60), m = min % 60;
  return h && m ? `${h}시간 ${m}분` : h ? `${h}시간` : `${m}분`;
}
