"use client";
/**
 * 폰 일정·계약 — 날짜 카드 7장 덱(2026-12-17 belie 목업 승인). 시안: docs/design/prototypes/schedule-phone-deck.html
 * 고른 날 한 장만 펼치고 나머지는 접힌 띠로 겹치지 않게 둔다. 위아래로 끌면(휠·손가락) 피커 휠처럼 끈 만큼 하루씩 넘어가고,
 * 월요일에서 더 올리면 지난주 일요일, 일요일에서 더 내리면 다음 주 월요일. 배치 계산은 ../_lib/phone-deck.ts.
 * 일정이 많아 펼친 카드가 화면을 넘는 날은 밀기를 끄고 화면 스크롤에 맡긴다(아래 미팅까지 손가락으로 내려 볼 수 있게).
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Meeting } from "@/types";
import { needsResult } from "../_lib/board";
import { DECK_HEAD, deckLayout, shortMD, type DeckLayout } from "../_lib/phone-deck";
import { dayLabelKO, parseISO } from "../_lib/week";
import { ST_BAR } from "./board/board-style";
import { MeetingRow } from "./DaySection";

export interface DeckDay { date: string; meetings: Meeting[] }

interface Props {
  days: DeckDay[];
  todayISO: string;
  now: Date;
  sel: number;
  onSel: (i: number) => void;
  /** 덱 끝을 넘어 밀었을 때 — -1 지난주(일요일 펼침) / 1 다음 주(월요일 펼침). */
  onCross: (dir: -1 | 1) => void;
  prevRange: string;
  nextRange: string;
  focusId?: string | null;
  onOpen: (m: Meeting) => void;
  dayExtra: (date: string) => ReactNode;
  dayAction: (date: string) => ReactNode;
  /** 다른 주를 불러오는 중 — 흐리게. */
  dim?: boolean;
}

const PAD = 14;
const SWIPE = 40;
const DRAG_STEP = 44; // 손가락으로 이만큼 끌면 하루
const WHEEL_STEP = 60; // 휠·트랙패드로 이만큼 굴리면 하루
const CROSS_LOCK_MS = 600;
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const Chev = ({ d }: { d: string }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

export default function PhoneDayDeck({ days, todayISO, now, sel, onSel, onCross, prevRange, nextRange, focusId, onOpen, dayExtra, dayAction, dim = false }: Props) {
  const deckRef = useRef<HTMLDivElement>(null);
  const secRefs = useRef<Array<HTMLElement | null>>([]);
  const padRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [layout, setLayout] = useState<DeckLayout | null>(null);
  const [arm, setArm] = useState<number | "up" | "dn" | null>(null);
  const [moving, setMoving] = useState(false); // 첫 배치 뒤부터 움직임을 켠다(처음엔 제자리에 바로)

  // 배치 — 펼친 카드 높이와 화면에 남은 높이(아래 탭바 위까지)로 7장 위치를 정한다.
  const place = () => {
    const deck = deckRef.current, pad = padRefs.current[sel];
    if (!deck || !pad) return;
    const tab = document.querySelector<HTMLElement>(".app-tabbar");
    const bottom = tab && tab.offsetParent !== null ? tab.getBoundingClientRect().top : window.innerHeight;
    const room = Math.round(bottom - (deck.getBoundingClientRect().top + window.scrollY) - PAD);
    const next = deckLayout({ sel, cardH: DECK_HEAD + pad.offsetHeight, room: Math.max(room, 0) });
    setLayout((prev) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  };
  const placeRef = useRef(place);
  placeRef.current = place;
  useLayoutEffect(() => { place(); }); // 매 렌더 — 미팅·메모가 바뀌어도 맞춘다(값이 같으면 앞 값을 그대로 둬 다시 그리지 않음)
  useEffect(() => {
    const pad = padRefs.current[sel];
    const ro = new ResizeObserver(() => placeRef.current());
    if (pad) ro.observe(pad);
    const onResize = () => placeRef.current();
    window.addEventListener("resize", onResize);
    return () => { ro.disconnect(); window.removeEventListener("resize", onResize); };
  }, [sel, days]);
  useEffect(() => { if (layout && !moving) requestAnimationFrame(() => setMoving(true)); }, [layout, moving]);

  // 처음 한 번 — 펼친 카드가 살짝 들렸다 내려앉고 다음 날 띠가 따라 들썩인다(밀 수 있다는 신호).
  const nudged = useRef(false);
  useEffect(() => {
    if (!layout || nudged.current || reduced()) return;
    nudged.current = true;
    const t = setTimeout(() => {
      const ease = "cubic-bezier(0.23, 1, 0.32, 1)";
      secRefs.current[sel]?.animate([{ translate: "0 0" }, { translate: "0 -10px" }, { translate: "0 0" }], { duration: 620, easing: ease });
      secRefs.current[sel + 1]?.animate([{ translate: "0 0" }, { translate: "0 -6px" }, { translate: "0 0" }], { duration: 620, delay: 70, easing: ease });
    }, 700);
    return () => clearTimeout(t);
  }, [layout, sel]);

  // 주가 바뀌면 덱이 넘어온 쪽에서 들어온다.
  const crossDir = useRef<-1 | 1 | 0>(0);
  const firstDate = days[0]?.date;
  useEffect(() => {
    const d = crossDir.current;
    crossDir.current = 0;
    if (!d || reduced()) return;
    deckRef.current?.animate([{ opacity: 0, transform: `translateY(${d * 24}px)` }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
  }, [firstDate]);

  // 피커 휠(스냅) — 끄는 만큼 하루씩 바로 넘어가고, 되돌리면 돌아오며, 놓으면 그 날에 딱 멈춘다(2026-12-18 belie
  // 「아이폰 알람 숫자처럼」). 주 넘기기(월요일 위·일요일 아래)만 0.6초에 한 번 — 휠 관성에 여러 주가 넘어가지 않게.
  const selRef = useRef(sel);
  selRef.current = sel;
  const crossLock = useRef(0);
  const cross = (dir: -1 | 1) => {
    const t = performance.now();
    if (t < crossLock.current) return;
    crossLock.current = t + CROSS_LOCK_MS;
    crossDir.current = dir;
    onCross(dir);
  };
  const go = (next: number) => {
    if (next === selRef.current) return;
    selRef.current = next;
    onSel(next);
    navigator.vibrate?.(6); // 지원하는 폰(안드로이드)에서 칸마다 톡
  };
  const crossRef = useRef(cross);
  crossRef.current = cross;
  const goRef = useRef(go);
  goRef.current = go;
  const fits = layout?.fits ?? true;
  const fitsRef = useRef(fits);
  fitsRef.current = fits;
  useEffect(() => {
    const deck = deckRef.current;
    if (!deck) return;
    let acc = 0, idle = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.deltaY || !fitsRef.current) return;
      e.preventDefault();
      clearTimeout(idle);
      idle = window.setTimeout(() => { acc = 0; }, 180);
      const d = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY; // 줄 단위 휠은 px 로
      if (acc * d < 0) acc = 0; // 방향을 바꾸면 바로 반대로
      acc += d;
      while (Math.abs(acc) >= WHEEL_STEP) {
        const dir = acc < 0 ? 1 : -1; // 손가락과 같은 방향 — 트랙패드로 아래로 쓸면 미래
        acc += dir * WHEEL_STEP;
        const next = selRef.current + dir;
        if (next < 0 || next > 6) { acc = 0; crossRef.current(dir); break; }
        goRef.current(next);
      }
    };
    deck.addEventListener("wheel", onWheel, { passive: false });
    return () => { deck.removeEventListener("wheel", onWheel); clearTimeout(idle); };
  }, []);

  // 손가락: 끈 거리 DRAG_STEP 마다 하루. 남은 거리만큼 펼친 카드가 살짝 따라오고(놓으면 제자리 = 스냅),
  // 월요일 위·일요일 아래로 더 끌면 「지난주」·「다음 주」 띠가 켜지고 놓으면 넘어간다.
  const drag = useRef<{ y0: number; sel0: number } | null>(null);
  const dragTo = (y: number) => {
    const d = drag.current;
    if (!d || !fits) return;
    const dy = y - d.y0;
    const want = d.sel0 + Math.trunc(dy / DRAG_STEP); // 아래로 끌면 미래(2026-12-18 belie)
    const next = Math.max(0, Math.min(6, want));
    go(next);
    const rest = dy - (next - d.sel0) * DRAG_STEP; // 다음 칸까지 남은 거리(넘친 끝은 그대로)
    const cur = secRefs.current[next];
    if (cur && !reduced()) cur.style.translate = `0 ${Math.max(-24, Math.min(24, rest * 0.3))}px`;
    setArm(want < 0 && rest < -SWIPE / 2 ? "up" : want > 6 && rest > SWIPE / 2 ? "dn" : null);
  };
  const dragEnd = () => {
    const d = drag.current;
    drag.current = null;
    secRefs.current.forEach((el) => { if (el) el.style.translate = ""; });
    const a = arm;
    setArm(null);
    if (d && fits && a) cross(a === "up" ? -1 : 1);
  };

  const L = layout;
  const bar = L?.bar ?? 32;
  return (
    <div ref={deckRef} className={`relative mx-3 overflow-hidden ${fits ? "touch-none" : "touch-pan-y"} transition-opacity duration-200 ${dim ? "opacity-60" : ""}`}
      style={{ height: L?.height ?? 7 * 35 + 120, visibility: L ? "visible" : "hidden" }}
      onTouchStart={(e) => { const t = e.touches[0]; drag.current = t ? { y0: t.clientY, sel0: sel } : null; }}
      onTouchMove={(e) => { const t = e.touches[0]; if (t) dragTo(t.clientY); }}
      onTouchEnd={dragEnd}
      onTouchCancel={dragEnd}>
      <button type="button" onClick={() => { crossDir.current = -1; onCross(-1); }} tabIndex={sel === 0 ? 0 : -1} aria-hidden={sel !== 0}
        className={`deck-move absolute inset-x-3 top-0 flex items-center justify-center gap-1.5 rounded-xl border-[1.5px] text-xs text-slate-600 ${arm === "up" ? "border-solid border-blue-700 bg-indigo-100" : "border-dashed border-slate-400"} ${sel === 0 ? "opacity-100" : "pointer-events-none opacity-0"}`}
        style={{ height: bar, transform: `translateY(${L?.prevY ?? 0}px)` }}>
        <Chev d="M5 15l7-7 7 7" /><b className="font-bold text-slate-700">지난주</b><span className="tabular-nums text-slate-500">{prevRange}</span>
      </button>
      {days.map((day, j) => {
        const k = j - sel;
        const open = k === 0;
        const isToday = day.date === todayISO;
        const d = parseISO(day.date);
        const dow = d.getDay();
        const late = day.meetings.filter((m) => needsResult(m, now));
        const far = Math.abs(k) > 1;
        const tone = open ? "border-slate-900 bg-slate-900 text-white"
          : arm === j ? "border-blue-700 bg-indigo-100"
          : Math.abs(k) === 1 ? "border-slate-300 bg-white shadow-sm" : "border-slate-200 bg-slate-50";
        const dayCls = open ? "text-white" : far ? "text-slate-400" : isToday ? "text-blue-700" : dow === 6 ? "text-sky-700" : dow === 0 ? "text-red-600" : "text-slate-500";
        return (
          <section key={day.date} ref={(el) => { secRefs.current[j] = el; }} aria-label={`${shortMD(d)} ${dayLabelKO(d)}요일`}
            className={`absolute inset-x-0 top-0 flex flex-col ${moving ? "deck-move" : ""}`}
            style={{ transform: `translateY(${L?.ys[j] ?? j * 35}px)`, zIndex: open ? 50 : 40 - Math.abs(k) }}>
            <div className={`flex items-center gap-1.5 border px-2.5 transition-colors ${tone} ${open ? "h-11 rounded-t-2xl text-sm" : "rounded-xl text-px-13"}`}
              style={open ? undefined : { height: bar, marginInline: Math.min(Math.max(Math.abs(k) - 1, 0), 3) * 4 }}>
              <button type="button" onClick={() => onSel(j)} aria-expanded={open} className="flex h-full min-w-0 flex-1 items-center gap-1.5 text-left">
                <b className={isToday ? "rounded-full bg-blue-700 px-2 font-bold leading-[22px] text-white" : `font-semibold ${open ? "text-white" : far ? "text-slate-400" : "text-slate-600"}`}>{shortMD(d)}</b>
                <span className={`font-semibold ${dayCls}`}>({dayLabelKO(d)})</span>
                <span className={`ml-1 flex gap-0.5 ${far ? "opacity-50" : ""}`}>
                  {day.meetings.slice(0, 5).map((m) => <i key={m.id} className={`h-1.5 w-1.5 rounded-full ${ST_BAR[m.상태]} ${open ? "ring-[1.5px] ring-slate-900" : ""}`} />)}
                </span>
                {late.length > 0 && <span className={`ml-1 shrink-0 rounded px-1.5 text-px-10 font-bold leading-4 ${open ? "bg-red-500 text-white" : "bg-red-100 text-red-700"}`}>결과 대기</span>}
                <span className={`ml-auto shrink-0 text-xs tabular-nums ${open ? "font-bold text-white" : far ? "text-slate-400" : "text-slate-500"}`}>{day.meetings.length ? `${day.meetings.length}건` : "없음"}</span>
              </button>
              {open && <span className="ml-1.5 shrink-0">{dayAction(day.date)}</span>}
            </div>
            <div className={`deck-body grid ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`} aria-hidden={!open}>
              <div className="min-h-0 overflow-hidden">
                <div ref={(el) => { padRefs.current[j] = el; }} inert={!open}
                  className="relative rounded-b-2xl border-2 border-t-0 border-slate-900 bg-white px-3 pb-4 shadow-xl shadow-slate-900/20">
                  {day.meetings.length === 0
                    ? <p className="py-3 text-center text-px-13 text-slate-400">미팅 없음</p>
                    : day.meetings.map((m) => <MeetingRow key={m.id} meeting={m} focus={focusId != null && focusId === m.id} onOpen={() => onOpen(m)} late={late.includes(m)} />)}
                  {dayExtra(day.date)}
                  <span aria-hidden="true" className="absolute bottom-1.5 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-slate-300" />
                </div>
              </div>
            </div>
          </section>
        );
      })}
      <button type="button" onClick={() => { crossDir.current = 1; onCross(1); }} tabIndex={sel === 6 ? 0 : -1} aria-hidden={sel !== 6}
        className={`deck-move absolute inset-x-3 top-0 flex items-center justify-center gap-1.5 rounded-xl border-[1.5px] text-xs text-slate-600 ${arm === "dn" ? "border-solid border-blue-700 bg-indigo-100" : "border-dashed border-slate-400"} ${sel === 6 ? "opacity-100" : "pointer-events-none opacity-0"}`}
        style={{ height: bar, transform: `translateY(${L?.nextY ?? 0}px)` }}>
        <b className="font-bold text-slate-700">다음 주</b><span className="tabular-nums text-slate-500">{nextRange}</span><Chev d="M19 9l-7 7-7-7" />
      </button>
    </div>
  );
}
