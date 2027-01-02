/**
 * 미팅 결과와 함께 잡는 다음 할 일 — 결과·사유·답마다 단추, 날짜 세기.
 * 날짜는 미팅 날짜가 아니라 누른 날부터 세고, 주말이면 다음 월요일(공휴일은 보지 않는다).
 */
import { addDays, dayLabelKO, fmtISO, parseISO } from "./week";

const workday = (d: Date): string => {
  while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, 1);
  return fmtISO(d);
};
export const daysLater = (fromISO: string, days: number): string => workday(addDays(parseISO(fromISO), days));

/** 「1/12 (화)」 */
export const shortDay = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))} (${dayLabelKO(parseISO(iso))})`;
/** 「1월 12일 화요일」 */
export const longDay = (iso: string) => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8, 10))}일 ${dayLabelKO(parseISO(iso))}요일`;

/** 며칠 뒤 · 몇 달 뒤 · book = 날짜와 시각을 골라 새 미팅. */
type When = number | "1m" | "3m" | "6m" | "book";
/** label = 단추 글자, todo = 고른 날 「오늘 챙길 일」에 뜨는 이름, sms = 폰이면 문자 앱도 연다. */
export interface NextOption { label: string; todo: string; when: When; sms?: true }

const opt = (label: string, todo: string, when: When): NextOption => ({ label, todo, when });
const sms = (label: string, when: When): NextOption => ({ ...opt(label, HEAR, when), sms: true });
export const HEAR = "답 듣기", BOOK = "만날 날 잡기";
const AGAIN = "다시 연락하기";
const MEET = opt("다시 만나기", BOOK, "book");
const LATER = [opt("1개월 뒤 연락", AGAIN, "1m"), opt("3개월 뒤 연락", AGAIN, "3m"), opt("6개월 뒤 연락", AGAIN, "6m")];

export const REFUSED = "안 한대요";
const DONE: Record<string, NextOption[]> = {
  "": [opt("3일 뒤 답 듣기", HEAR, 3), opt("1주일 뒤 답 듣기", HEAR, 7), MEET],
  "결정권 X": [opt("결정하는 분과 만나기", BOOK, "book"), opt("결정하는 분께 연락", "결정하는 분께 연락", 1), opt("3일 뒤 답 듣기", HEAR, 3)],
  "예산 부족": [opt("금액 다시 말하기", "금액 다시 말하기", 3), opt("1개월 뒤 연락", AGAIN, "1m"), opt("3개월 뒤 연락", AGAIN, "3m")],
  "타사 비교": [sms("자료 보내고 2일 뒤 답 듣기", 2), opt("1주일 뒤 답 듣기", HEAR, 7), MEET],
  "재방문 요청": [MEET, opt("내일 연락해 날 잡기", BOOK, 1), opt("1주일 뒤 연락해 날 잡기", BOOK, 7)],
  [REFUSED]: LATER,
};
const CANCEL: Record<string, NextOption[]> = {
  "": [MEET, opt("내일 다시 연락", AGAIN, 1), opt("1주일 뒤 연락", AGAIN, 7)],
  "노쇼": [sms("문자 남기고 내일 답 듣기", 1), opt("내일 다시 연락", AGAIN, 1), MEET],
};
export const nextOptions = (result: "완료" | "취소", why: string): NextOption[] => {
  const table = result === "완료" ? DONE : CANCEL;
  return table[why] ?? table[""]!;
};

/** 고른 날에 묻는 답. con = 같은 미팅을 계약으로, again = 새 미팅. 나머지는 답마다 다음 단추가 이어진다. */
export type Answer = "con" | "again" | "think" | "none" | "no" | "sms";
export const ANSWERS: [Answer, string][] = [["con", "계약하기로 함"], ["again", "다시 만나기로 함"], ["think", "더 생각한대요"], ["none", "아직 답 없음"], ["no", REFUSED], ["sms", "문자·카톡 보냄"]];
export const ANSWER_NEXT: Record<Exclude<Answer, "con" | "again">, NextOption[]> = {
  think: [opt("3일 뒤 답 듣기", HEAR, 3), opt("1주일 뒤 답 듣기", HEAR, 7), opt("1개월 뒤 연락", AGAIN, "1m")],
  none: [sms("문자 남기고 2일 뒤 답 듣기", 2), opt("1주일 뒤 답 듣기", HEAR, 7), opt("1개월 뒤 연락", AGAIN, "1m")],
  no: LATER,
  sms: [opt("내일 답 듣기", HEAR, 1), opt("3일 뒤 답 듣기", HEAR, 3), opt("1주일 뒤 답 듣기", HEAR, 7)],
};

/** 그 단추를 누르면 다시 뜨는 날. 그 달에 없는 날이면 그 달의 마지막 날. */
export function nextDate(fromISO: string, when: Exclude<When, "book">): string {
  if (typeof when === "number") return daysLater(fromISO, when);
  const from = parseISO(fromISO), y = from.getFullYear(), m = from.getMonth() + parseInt(when, 10);
  return workday(new Date(y, m, Math.min(from.getDate(), new Date(y, m + 1, 0).getDate())));
}
/** 「내일」이 주말에 걸려 밀리면 글자도 옮긴 요일로. */
export const nextLabel = (o: NextOption, fromISO: string): string =>
  o.when === 1 && daysLater(fromISO, 1) !== fmtISO(addDays(parseISO(fromISO), 1)) ? o.label.replace("내일", "월요일에") : o.label;
