/**
 * 폰 일정·계약 「날짜 카드 덱」 계산 — 화면과 떨어진 순수 함수(2026-12-17 belie 목업 승인).
 * 시안: docs/design/prototypes/schedule-phone-deck.html
 *
 * 한 주(월~일) 7장 중 고른 날 한 장만 펼치고, 나머지는 접힌 띠로 위·아래에 겹치지 않게 둔다.
 * 펼친 카드는 앞 요일 띠 바로 밑에 붙는다(월요일만 위에 「지난주」 한 칸, 일요일은 아래에 「다음 주」 한 칸).
 * 일정이 많은 날은 접힌 띠 높이를 32→24px 까지 줄여 7일이 다 보이게 하고, 그래도 넘치면 높이를 늘려 화면이 내려가게 둔다.
 */
import { addDays, fmtISO, parseISO } from "./week";

export const DECK_HEAD = 44; // 펼친 카드 머리 띠 높이(h-11)
export const DECK_GAP = 3;
const BAR_MAX = 32;
const BAR_MIN = 24;

export interface DeckLayout {
  /** 접힌 띠 높이(px). */
  bar: number;
  /** 7장의 위쪽 위치(px, 덱 맨 위 기준). */
  ys: number[];
  /** 「지난주」·「다음 주」 띠 위치 — 월요일/일요일을 열었을 때만 보인다. */
  prevY: number;
  nextY: number;
  /** 덱 전체 높이. */
  height: number;
  /** 화면 안에 다 들어가는지 — 아니면 덱이 길어져 화면이 내려간다(그때는 밀기 대신 화면 스크롤). */
  fits: boolean;
}

/** sel = 펼친 날(0=월), cardH = 펼친 카드 전체 높이(머리 띠 포함), room = 덱이 쓸 수 있는 화면 높이. */
export function deckLayout({ sel, cardH, room, n = 7 }: { sel: number; cardH: number; room: number; n?: number }): DeckLayout {
  const top = sel === 0 ? 1 : 0;
  const bot = sel === n - 1 ? 1 : 0;
  const fit = Math.floor((room - cardH) / (n - 1 + top + bot)) - DECK_GAP;
  const bar = Math.max(BAR_MIN, Math.min(BAR_MAX, fit));
  const step = bar + DECK_GAP;
  const y = (sel + top) * step;
  const ys = Array.from({ length: n }, (_, j) => {
    const k = j - sel;
    if (k === 0) return y;
    return k < 0 ? y + k * step : y + cardH + DECK_GAP + (k - 1) * step;
  });
  const need = y + cardH + DECK_GAP + (n - 1 - sel + bot) * step;
  return { bar, ys, prevY: y - step, nextY: y + cardH + DECK_GAP, height: Math.max(room, need), fits: need <= room };
}

/** 「12/17」 — 폰 덱은 좁아서 짧게 쓴다. */
export const shortMD = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;

/** 그 날이 속한 주의 월요일(ISO). */
export function mondayOf(iso: string): string {
  const d = parseISO(iso);
  return fmtISO(addDays(d, -((d.getDay() + 6) % 7)));
}

/** 「이번 주」·「지난주」·「다음 주」·「2주 전」·「3주 뒤」 — 오늘이 속한 주와 견준다. */
export function weekName(monISO: string, todayISO: string): string {
  const diff = Math.round((parseISO(monISO).getTime() - parseISO(mondayOf(todayISO)).getTime()) / (7 * 86400000));
  if (diff === 0) return "이번 주";
  if (diff === -1) return "지난주";
  if (diff === 1) return "다음 주";
  return diff < 0 ? `${-diff}주 전` : `${diff}주 뒤`;
}
