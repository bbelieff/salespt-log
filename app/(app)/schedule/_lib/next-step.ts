/** 미팅 결과와 함께 잡는 다음 할 일의 날짜 — 누른 날부터 세고, 주말이면 다음 월요일(공휴일은 보지 않는다). */
import { addDays, dayLabelKO, fmtISO, parseISO } from "./week";

export function daysLater(fromISO: string, days: number): string {
  let d = addDays(parseISO(fromISO), days);
  while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, 1);
  return fmtISO(d);
}

/** 「1/12 (화)」 */
export const shortDay = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))} (${dayLabelKO(parseISO(iso))})`;
