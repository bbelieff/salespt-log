"use client";
/**
 * 「오늘 활동」(belie 2026-11-07, 목업 0-v2·B안) — DB 목록 아래에 늘 살짝 나와 있는 그날 숫자 판.
 * 닫혀 있어도 살짝 나와 있다: 폰 = 화면 아래 띠(흐름 숫자), PC = 오른쪽 아래 카드.
 * 펼치면 폰은 아래에서 반쯤 올라오고, PC 는 그 카드가 제자리에서 위·왼쪽으로 커진다(사이드 패널 아님, belie 2026-11-08).
 * 숫자는 일별 숫자(GET /api/daily/날짜) 그대로 — DB 목록에서 한 일은 이미 들어 있다.
 *
 * 일별 기록 탭을 빼면서(belie 2026-12-06 「시트로 기록하는 기수는 없다」) 그 탭이 하던 일을 여기로 모았다 — 하루 마감 자리:
 *  - 이번 주 7칸(금~목): 요일별 컨택·미팅, 누르면 그날로. 일별 기록의 주차 머리를 대신한다. 펼쳤을 때만 읽는다.
 *  - 빠진 것: DB 목록 줄로 찾을 수 있는 기록 구멍 — 그날 들어온 DB 중 결과 없는 곳, 미팅예약인데 일정 없는 곳, 구매 기록 없는 공급처.
 *    닫힌 띠에도 수를 띄운다. 누르면 그 DB 를 연다.
 *  - 목록 밖 숫자: 명단 없이 한 활동(유입·컨택)을 그날로 더한다. 현수막 게시(사람 없는 활동)는 따로. 콜·지·기·소 유입은 DB 목록 등록으로만(생산·유입 함께).
 *    DB 목록이 센 몫은 줄일 수 없다 — 칸 값은 「전체 − DB 목록 몫」.
 * 날짜 ‹ › 로 지난 날을 그 자리에서 넘겨 보고 고친다(belie 2026-11-08). 닫으면 오늘로 돌아온다.
 * DB 추가 입구는 목록 위 「＋ DB 추가」 하나 — 이 패널엔 따로 두지 않는다(2026-11-10 belie 「추천대로」).
 * 현수막은 한 번에 여러 장 붙이므로 게시 수를 칸에 바로 적는다(−/＋ 는 미세 조정, belie 2026-11-08).
 * PC 닫힘 카드는 오른쪽 아래 「오늘 챙길 일」 버튼과 겹치지 않게 그 왼쪽에 두고, 그 창을 열면 창 왼쪽으로 비켜 준다(.ta-pc-card, db-sheet.css).
 */
import Link from "next/link";
import { useEffect, useRef, useState, type TouchEvent as RTouchEvent } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Minus, Plus } from "lucide-react";
import { CHANNEL_ORDER, type Channel } from "@/types";
import ChannelBadge from "@/components/ui/ChannelBadge";
import { useMissingPurchase } from "@/components/DbManagementTabs";
import { useDay, useDays, useSaveMetrics } from "@/query/contact-hooks";
import { addDays, DAY_KO, todayKST } from "@/util/week";
import { meetingUnregistered, type Row } from "./model";

const STEPS = [["production", "생산"], ["inflow", "유입"], ["contactProgress", "컨택"], ["meetingReservation", "미팅"]] as const;
type Key = (typeof STEPS)[number][0];
type DayChannels = Partial<Record<Channel, Partial<Record<Key | "dbSheetInflow" | "dbSheetContacts", number>>>>;
const noon = (iso: string) => new Date(`${iso}T12:00:00+09:00`);
const shiftDay = (iso: string, n: number) => addDays(noon(iso), n).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
const dayLabel = (iso: string) => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "short" }).format(noon(iso));
/** 앱 주차는 금~목(friWeekIndexOf). 정오 KST 는 UTC 로도 같은 날이라 요일을 UTC 로 읽는다. */
const weekOf = (iso: string) => { const start = shiftDay(iso, -((noon(iso).getUTCDay() + 2) % 7)); return Array.from({ length: 7 }, (_, i) => shiftDay(start, i)); };
const sumOf = (ch: DayChannels | undefined, k: Key) => ch ? CHANNEL_ORDER.reduce((n, c) => n + (ch[c]?.[k] ?? 0), 0) : null;
const nameOf = (r: Row) => r.company || r.owner || r.phone || "이름 없음";
const OFF_KEYS = [["inflow", "dbSheetInflow", "유입"], ["contactProgress", "dbSheetContacts", "컨택"]] as const;
/** 목록 밖으로 못 더하는 칸 — 콜·지·기·소는 사람이 늘 있어 DB 목록 등록으로만 센다(생산·유입 함께). */
const offLocked = (c: Channel, k: "inflow" | "contactProgress") => c === "콜·지·기·소" && k === "inflow";

export function TodayActivity({ rows = [], openOn, onOpenLead }: {
  /** DB 목록 줄 — 빠진 것을 찾는다. */
  rows?: readonly Row[];
  /** 이 날짜로 펼친 채 시작(옛 일별 기록 주소 /contact?date= 에서 넘어옴). */
  openOn?: string;
  /** 빠진 것의 DB 를 연다 — 고른 날짜를 함께 넘겨 그날로 결과를 적게 한다. */
  onOpenLead?: (id: string, day: string) => void;
}) {
  const today = todayKST();
  // 오늘 기록은 띠·카드와 「못 읽는 계정이면 숨기기」 판단에, 보고 있는 날(date)은 펼친 내용에 쓴다. 같은 날이면 같은 캐시.
  const todayQ = useDay(today);
  const start = openOn && /^\d{4}-\d{2}-\d{2}$/.test(openOn) && openOn <= today ? openOn : null;
  const [date, setDate] = useState(start ?? today);
  const day = useDay(date);
  const isToday = date === today;
  const save = useSaveMetrics({ silent: true, source: "today-activity" });
  const [open, setOpenRaw] = useState(!!start), [error, setError] = useState("");
  const setOpen = (v: boolean) => { setOpenRaw(v); if (!v) { setDate(todayKST()); setError(""); } };
  const pickDay = (next: string) => { if (next <= today) { setDate(next); setError(""); setDraft(null); } };
  const goDay = (n: number) => pickDay(shiftDay(date, n));
  const [draft, setDraft] = useState<string | null>(null), [focusBanner, setFocusBanner] = useState(false);
  const bannerInput = useRef<HTMLInputElement>(null), cancelDraft = useRef(false);
  // 폰: 띠를 위로 쓸어 올리면 열고, 펼친 머리를 아래로 쓸어내리면 닫는다(belie 2026-11-08 「스르륵」).
  const touchY = useRef<number | null>(null);
  const swipe = (dir: "up" | "down", act: () => void) => ({
    onTouchStart: (e: RTouchEvent) => { touchY.current = e.touches[0]?.clientY ?? null; },
    onTouchMove: (e: RTouchEvent) => {
      const y0 = touchY.current, y = e.touches[0]?.clientY;
      if (y0 === null || y === undefined) return;
      if (dir === "up" ? y0 - y > 24 : y - y0 > 40) { touchY.current = null; act(); }
    },
    onTouchEnd: () => { touchY.current = null; },
  });
  const ch = day.isError ? undefined : day.data?.channels as DayChannels | undefined;
  const todayCh = todayQ.data?.channels as DayChannels | undefined;
  const banner = day.isError ? undefined : day.data?.channels.현수막;
  const activeChannels = ch ? CHANNEL_ORDER.filter(c => STEPS.some(([k]) => (ch[c]?.[k] ?? 0) > 0)) : [];
  const stock = day.data ? Math.max(0, day.data.bannerStockBase - (banner?.production ?? 0)) : null;
  // 현수막을 산 적이 없으면 현수막 게시 칸·버튼을 뺀다. 재고 base 는 오늘 게시를 더한 값이라 구매 수로 본다(belie 2026-11-08).
  const showBanner = !!banner && !!day.data && (day.data.bannerOrderQty ?? 0) > 0;
  // 매입DB 유입대기 = 산 DB 중 아직 유입 안 된 수(일별 기록과 같은 셈, belie 2026-11-08). 매입DB 를 산 적이 있을 때만.
  const buy = ch?.매입DB;
  const inflowWait = day.data && buy ? Math.max(0, day.data.inflowWaitBase - (buy.inflow ?? 0)) : null;
  const showWait = inflowWait !== null && (inflowWait > 0 || (buy?.production ?? 0) > 0);

  // 이번 주 7칸 — 펼쳤을 때만 읽는다(닫힌 띠는 오늘 하루만).
  const week = weekOf(date);
  const weekData = useDays(open ? week.filter(d => d <= today) : []);
  const weekCh = (d: string) => { const i = week.filter(x => x <= today).indexOf(d); return i < 0 ? undefined : weekData[i]?.channels as DayChannels | undefined; };

  // 빠진 것 — 그날 들어온 DB 중 결과 없는 곳(보는 날), 미팅예약인데 일정 없는 곳, 구매 기록 없는 공급처.
  const missingBuy = useMissingPurchase();
  const unbooked = rows.filter(r => meetingUnregistered(r));
  const noResultOn = (d: string) => rows.filter(r => r.date === d && r.result === "미컨택" && !r.meetingId);
  const noResult = noResultOn(date);
  const gapCount = (d: string) => noResultOn(d).length + unbooked.length + missingBuy;

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // 「＋ 현수막 게시」로 열면 게시 수 칸에 바로 적게 한다.
  useEffect(() => {
    if (open && focusBanner) { bannerInput.current?.focus(); bannerInput.current?.select(); setFocusBanner(false); }
  }, [open, focusBanner]);

  // 그날 한 채널 줄만 보낸다 — 읽은 값 그대로(DB 목록 몫 포함) + 바꾼 칸. 다른 칸·채널은 건드리지 않는다.
  async function saveChannel(c: Channel, patch: Partial<Record<Key, number>>) {
    const row = day.data?.channels[c];
    if (!row || save.isPending) return;
    setError("");
    try { await save.mutateAsync({ date, channels: { [c]: { ...row, ...patch } } as Record<Channel, typeof row> }); }
    catch (e) { setError((e as Error).message || "저장하지 못했어요. 다시 해 주세요."); }
  }
  // 현수막 게시 수 — 산 장수보다 많이 붙일 수는 없다. 늘릴 때만 막고, 줄이는 건 언제나 된다.
  async function setBannerCount(next: number) {
    if (!banner || !Number.isInteger(next) || next < 0 || next > 999 || next === banner.production) return;
    const max = day.data?.bannerStockBase ?? 0;
    if (next > banner.production && next > max) { setError(`재고가 ${Math.max(0, max - banner.production)}개뿐이에요. 산 현수막을 먼저 적어 주세요.`); return; }
    await saveChannel("현수막", { production: next });
  }
  // 목록 밖 숫자 — 칸 값 = 전체 − DB 목록 몫. 저장은 「DB 목록 몫 + 칸 값」. 잠긴 칸(콜·지·기·소 유입)은 목록 밖이 없다 — 합계에도 넣지 않는다.
  const offOf = (c: Channel, k: "inflow" | "contactProgress", tag: "dbSheetInflow" | "dbSheetContacts") => offLocked(c, k) ? 0 : Math.max(0, (ch?.[c]?.[k] ?? 0) - (ch?.[c]?.[tag] ?? 0));
  function setOff(c: Channel, k: "inflow" | "contactProgress", tag: "dbSheetInflow" | "dbSheetContacts", n: number) {
    if (n < 0 || n > 999 || offLocked(c, k)) return;
    void saveChannel(c, { [k]: (ch?.[c]?.[tag] ?? 0) + n });
  }
  const offIn = CHANNEL_ORDER.reduce((n, c) => n + offOf(c, "inflow", "dbSheetInflow"), 0);
  const offCt = CHANNEL_ORDER.reduce((n, c) => n + offOf(c, "contactProgress", "dbSheetContacts"), 0);

  const bump = (delta: number) => banner ? setBannerCount(banner.production + delta) : undefined;
  function commitDraft() {
    if (draft === null) return;
    if (cancelDraft.current) { cancelDraft.current = false; setDraft(null); return; }
    const n = Number(draft.replace(/[^0-9]/g, ""));
    setDraft(null);
    if (draft.trim() !== "") void setBannerCount(n);
  }
  const openBanner = () => { setFocusBanner(true); setOpen(true); };
  const openLead = (id: string) => { setOpen(false); onOpenLead?.(id, date); };
  const funnel = (row: boolean, viewed = false) => { const num = (k: Key) => { const v = sumOf(viewed ? ch : todayCh, k); return v === null ? "–" : String(v); };
  return <ol className={row ? "flex items-center gap-1" : "grid gap-1"} aria-label={viewed && !isToday ? `${dayLabel(date)} 숫자` : "오늘 숫자"}>
    {STEPS.map(([k, label], i) => <li key={k} className={`flex flex-1 items-center gap-1 rounded-lg ${row ? "justify-center px-1 py-1.5" : "justify-between px-3 py-2"} ${i === 3 ? "bg-emerald-50" : "bg-slate-50"}`}>
      {row ? <><b className={`text-base tabular-nums ${i === 3 ? "text-emerald-700" : "text-slate-900"}`}>{num(k)}</b><span className="text-xs text-slate-500">{label}</span></>
        : <><span className="text-sm text-slate-600">{label}</span><b className={`text-lg tabular-nums ${i === 3 ? "text-emerald-700" : "text-slate-900"}`}>{num(k)}</b></>}
    </li>)}
  </ol>; };
  const todayGaps = gapCount(today);
  /** 닫힌 띠의 빠진 것 수 — 0이면 안 보인다. 누르면 펼친다. */
  const gapChip = todayGaps > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold tabular-nums text-amber-800">빠진 것 {todayGaps}</span>;
  const chips = (column: boolean) => <div className={column ? "flex flex-col gap-1.5" : "flex gap-1.5"}>
    <button type="button" className={`rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 ${column ? "rounded-lg py-2 text-left" : "shrink-0"}`} onClick={openBanner}>＋ 현수막 게시{stock !== null && <span className="ml-1 text-xs font-normal tabular-nums text-slate-500">재고 {stock}</span>}</button>
  </div>;

  const head = <div {...swipe("down", () => setOpen(false))} className="relative flex items-start justify-between gap-3 border-b border-slate-100 px-4 pb-3 pt-3">
    <span aria-hidden="true" className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-slate-300 pc:hidden" />
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-2">
        <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-xs font-bold text-emerald-800">STEP 1</span>
        <h2 className="text-base font-bold text-slate-900">{isToday ? "오늘 활동" : "지난 활동"}</h2>
      </div>
      {/* 날짜 넘기기 — 오늘보다 뒤로는 못 간다. 지난 날이면 「오늘로」 */}
      <div className="mt-1.5 flex items-center gap-1" role="group" aria-label="날짜 넘기기">
        <button type="button" aria-label="하루 전" className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100" onClick={() => goDay(-1)}><ChevronLeft size={18} aria-hidden="true" /></button>
        <span className={`min-w-[7.5em] text-center text-sm font-semibold tabular-nums ${isToday ? "text-slate-700" : "text-emerald-800"}`} aria-live="polite">{dayLabel(date)}</span>
        <button type="button" aria-label="하루 뒤" disabled={isToday} className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent" onClick={() => goDay(1)}><ChevronRight size={18} aria-hidden="true" /></button>
        {!isToday && <button type="button" className="ml-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200" onClick={() => pickDay(today)}>오늘로</button>}
      </div>
    </div>
    <button type="button" aria-label="오늘 활동 닫기" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100" onClick={() => setOpen(false)}>
      <ChevronDown size={18} aria-hidden="true" />
    </button>
  </div>;

  /** 이번 주 합계 — 일별 기록의 「주차합계」 줄과 같은 네 숫자(생산·유입·컨택·미팅, belie 2026-12-07). */
  const weekTotal = (k: Key) => week.reduce((n, d) => n + (sumOf(weekCh(d), k) ?? 0), 0);
  /** 이번 주 7칸 — 큰 숫자 = 컨택, 아래 = 미팅. 빈 지난 날은 「–」, 올 날은 흐리게. */
  const weekStrip = <div>
    <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2">
      <h3 className="text-xs font-semibold text-slate-500">이번 주</h3>
      <span aria-label="이번 주 합계" className="text-xs tabular-nums text-slate-500">{STEPS.map(([k, label]) => `${label} ${weekTotal(k)}`).join(" · ")}</span>
    </div>
    <ol aria-label="이번 주 요일별 컨택·미팅" className="grid grid-cols-7 gap-1">
      {week.map(d => {
        const future = d > today, on = d === date, w = weekCh(d);
        const c = sumOf(w, "contactProgress"), m = sumOf(w, "meetingReservation") ?? 0;
        return <li key={d}>
          <button type="button" disabled={future} aria-pressed={on} aria-label={`${dayLabel(d)} 컨택 ${c ?? 0} 미팅 ${m}`} onClick={() => pickDay(d)}
            className={`flex w-full flex-col items-center rounded-lg pb-1 pt-1.5 transition-colors disabled:cursor-default ${on ? "bg-emerald-700 text-white" : future ? "bg-slate-50 text-slate-400" : "bg-slate-50 text-slate-800 hover:bg-slate-100"} ${d === today && !on ? "ring-1 ring-inset ring-emerald-600" : ""}`}>
            <span className={`text-xs ${on ? "text-emerald-50" : d === today ? "font-semibold text-emerald-800" : "text-slate-500"}`}>{DAY_KO[noon(d).getUTCDay()]}</span>
            <b className="text-base leading-6 tabular-nums">{future ? "" : c === null ? "·" : c || "–"}</b>
            <span className={`h-4 whitespace-nowrap text-px-11 font-semibold tabular-nums ${on ? "text-white" : "text-emerald-700"}`}>{!future && m ? `미팅 ${m}` : ""}</span>
          </button>
        </li>;
      })}
    </ol>
  </div>;

  const leadChips = (list: readonly Row[]) => <div className="mt-1.5 flex flex-wrap gap-1.5">
    {list.slice(0, 4).map(r => <button key={r.id} type="button" onClick={() => openLead(r.id)} className="hit-44-y rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-amber-200 hover:ring-amber-400">{nameOf(r)}</button>)}
    {list.length > 4 && <span className="self-center text-xs text-slate-500">외 {list.length - 4}</span>}
  </div>;
  const gapsNow = noResult.length + unbooked.length + missingBuy;
  const gaps = gapsNow > 0 && <section aria-labelledby="ta-gaps" className="mt-4">
    <h3 id="ta-gaps" className="mb-1 text-xs font-semibold text-amber-800">빠진 것 {gapsNow}</h3>
    <ul className="grid gap-1.5">
      {noResult.length > 0 && <li className="rounded-xl bg-amber-50 px-3 py-2.5">
        <div className="text-sm font-semibold text-slate-800">{isToday ? "오늘" : "그날"} 들어온 DB, 결과 없음 <b className="tabular-nums">{noResult.length}</b></div>
        {leadChips(noResult)}
      </li>}
      {unbooked.length > 0 && <li className="rounded-xl bg-amber-50 px-3 py-2.5">
        <div className="text-sm font-semibold text-slate-800">미팅예약인데 일정 없음 <b className="tabular-nums">{unbooked.length}</b></div>
        {leadChips(unbooked)}
      </li>}
      {missingBuy > 0 && <li className="flex items-center justify-between gap-3 rounded-xl bg-amber-50 px-3 py-2.5">
        <span className="text-sm font-semibold text-slate-800">구매 기록 없는 공급처 <b className="tabular-nums">{missingBuy}</b>곳</span>
        <Link href="/db?channel=매입DB" className="hit-44-y shrink-0 text-xs font-semibold text-emerald-800 underline underline-offset-2">DB생산에서 적기</Link>
      </li>}
    </ul>
  </section>;

  const stepper = (label: string, value: number, set: (n: number) => void, locked = false) => locked
    ? <span className="flex h-9 items-center justify-center text-sm text-slate-400" aria-label={`${label} — DB 목록 등록으로만`}>–</span>
    : <span className="flex items-center justify-center gap-1">
      <button type="button" aria-label={`${label} 빼기`} disabled={!value || save.isPending} onClick={() => set(value - 1)} className="hit-44 flex h-8 w-8 items-center justify-center rounded-full bg-white text-slate-700 ring-1 ring-inset ring-slate-200 disabled:opacity-40"><Minus size={15} aria-hidden="true" /></button>
      <b className="w-7 text-center text-base tabular-nums text-slate-900">{value}</b>
      <button type="button" aria-label={`${label} 더하기`} disabled={save.isPending} onClick={() => set(value + 1)} className="hit-44 flex h-8 w-8 items-center justify-center rounded-full bg-white text-slate-700 ring-1 ring-inset ring-slate-200 disabled:opacity-40"><Plus size={15} aria-hidden="true" /></button>
    </span>;
  const totalIn = sumOf(ch, "inflow") ?? 0;
  const offList = <details className="group mt-2 rounded-xl bg-slate-50 px-3 py-2.5" open={offIn + offCt > 0 ? true : undefined}>
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-slate-800 [&::-webkit-details-marker]:hidden">
      <span>유입·컨택 더하기</span>
      <span className="flex items-center gap-1 text-xs font-normal tabular-nums text-slate-500">유입 {offIn} · 컨택 {offCt}<ChevronDown size={14} aria-hidden="true" className="transition-transform group-open:rotate-180" /></span>
    </summary>
    <table className="mt-2 w-full table-fixed text-sm">
      <caption className="sr-only">{dayLabel(date)} 목록 밖 유입·컨택</caption>
      <thead><tr className="text-xs text-slate-500"><th className="w-[34%] text-left font-medium">채널</th>{OFF_KEYS.map(([, , l]) => <th key={l} className="font-medium">{l}</th>)}</tr></thead>
      <tbody>{CHANNEL_ORDER.map(c => <tr key={c}>
        <td className="py-1"><ChannelBadge channel={c} /></td>
        {OFF_KEYS.map(([k, tag, l]) => <td key={k} className="py-1">{stepper(`${c} 목록 밖 ${l}`, offOf(c, k, tag), n => setOff(c, k, tag, n), offLocked(c, k))}</td>)}
      </tr>)}</tbody>
    </table>
    {offIn > 0 && <p className="mt-2 break-keep text-xs text-slate-600">유입 {totalIn}건 중 <b className="tabular-nums text-slate-800">{offIn}건</b>이 목록 밖이에요. 「＋ DB 추가」로 올리면 저절로 세져요.</p>}
  </details>;

  const body = <section aria-label="오늘 활동" className="flex h-full flex-col bg-white pc:h-auto pc:max-h-[min(82dvh,760px)]">
    {head}
    <div className={`min-h-0 flex-1 overflow-y-auto px-4 py-3 transition-opacity ${day.isPlaceholderData ? "opacity-50" : ""}`} aria-busy={day.isPlaceholderData}>
      {weekStrip}
      {day.isError ? <p role="alert" className="mt-3 rounded-lg bg-slate-50 px-3 py-3 text-center text-sm text-slate-500">{dayLabel(date)} 기록을 읽지 못했어요. 기수 기간 밖이면 기록이 없어요.</p> : <>
      <div className="mt-4">{funnel(true, true)}</div>
      {/* 네 칸이 모두 0인 채널은 뺀다(belie 2026-11-08). 다 0이면 한 줄 안내 */}
      {ch && !activeChannels.length ? <p className="mt-3 rounded-lg bg-slate-50 px-3 py-3 text-center text-sm text-slate-500">{isToday ? "아직 오늘 기록이 없어요" : "이날은 기록이 없어요"}</p> :
      <table className="mt-3 w-full table-fixed border-separate border-spacing-y-1 text-center text-sm">
        <caption className="sr-only">채널별 {isToday ? "오늘" : dayLabel(date)} 숫자</caption>
        <thead><tr className="text-xs text-slate-500"><th className="w-[34%] text-left font-medium">채널</th>{STEPS.map(([k, l]) => <th key={k} className="font-medium">{l}</th>)}</tr></thead>
        <tbody>{(ch ? activeChannels : CHANNEL_ORDER).map(c => <tr key={c}><td className="text-left"><ChannelBadge channel={c} /></td>{STEPS.map(([k]) => <td key={k} className="tabular-nums text-slate-700">{ch ? ch[c]?.[k] ?? 0 : "–"}</td>)}</tr>)}</tbody>
      </table>}
      {gaps}
      {showWait && <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5"><ChannelBadge channel="매입DB" /><span className="text-sm font-semibold text-slate-800">유입대기</span></div>
          <div className="mt-0.5 text-xs text-slate-500">산 DB 중 아직 유입 안 된 수</div>
        </div>
        <b className="shrink-0 text-lg tabular-nums text-slate-900">{inflowWait}<span className="ml-0.5 text-sm font-medium text-slate-500">개</span></b>
      </div>}
      <h3 className="mb-1 mt-4 text-xs font-semibold text-slate-500">목록 밖 활동</h3>
      {showBanner && <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl bg-slate-50 px-3 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5"><ChannelBadge channel="현수막" /><span className="text-sm font-semibold text-slate-800">게시</span>
            {stock !== null && <span className={`rounded-full bg-white px-2 py-0.5 text-xs font-bold tabular-nums ring-1 ring-slate-200 ${stock === 0 ? "text-red-700" : "text-slate-700"}`}>재고 {stock}개</span>}</div>
          <div className="mt-0.5 text-xs text-slate-500">{isToday ? "오늘" : "그날"} 붙인 장수를 적어요</div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" aria-label="현수막 게시 빼기" disabled={!banner || !banner.production || save.isPending} onClick={() => void bump(-1)} className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200 text-slate-700 disabled:opacity-40"><Minus size={18} aria-hidden="true" /></button>
          <input ref={bannerInput} type="text" inputMode="numeric" aria-label={`${isToday ? "오늘" : dayLabel(date)} 현수막 게시 수`} disabled={!banner || save.isPending}
            className="h-10 w-16 rounded-lg border border-slate-300 bg-white text-center text-lg font-bold tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200 disabled:bg-slate-100"
            value={draft ?? (banner ? String(banner.production) : "–")}
            onFocus={e => { setDraft(banner ? String(banner.production) : ""); e.currentTarget.select(); }}
            onChange={e => setDraft(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
            onBlur={commitDraft}
            onKeyDown={e => { if (e.key === "Enter") { e.currentTarget.blur(); } else if (e.key === "Escape") { e.stopPropagation(); cancelDraft.current = true; e.currentTarget.blur(); } }} />
          {[1, 5, 10].map(n => <button key={n} type="button" aria-label={`현수막 게시 ${n}장 더하기`} disabled={!banner || save.isPending} onClick={() => void bump(n)} className="flex h-10 min-w-10 items-center justify-center rounded-full bg-emerald-700 px-2 text-sm font-bold tabular-nums text-white disabled:opacity-40">＋{n}</button>)}
        </div>
      </div>}
      {offList}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      </>}
    </div>
  </section>;

  if (todayQ.isError) return null; // 일별 숫자를 못 읽는 계정(시트 없음 등)은 패널 없이 목록만
  return <>
    {/* 펼치면 위 머리줄(z-50)·메뉴(55·56)보다 위, 대화상자(200)보다 아래. */}
    {open && <div aria-hidden="true" className="ta-scrim fixed inset-0 z-[60] bg-slate-900/25 pc:bg-slate-900/10" onClick={() => setOpen(false)} />}
    {/* 펼침 — 폰·태블릿은 아래에서 올라오고, PC 는 닫힘 카드 자리(오른쪽 아래, 오른쪽 끝 같음)에서 커진 카드. 한 벌만 그린다. */}
    {open && <div className="ta-sheet fixed inset-x-0 bottom-0 z-[61] h-[78dvh] overflow-hidden rounded-t-2xl shadow-2xl pc:left-auto pc:right-[calc(96px+env(safe-area-inset-right,0px))] pc:h-auto pc:w-[min(480px,calc(100vw-128px))] pc:border-x pc:border-t pc:border-slate-200">{body}</div>}
    {/* 닫힘 — 폰·태블릿: 아래 띠 / PC: 오른쪽 아래 카드 */}
    {!open && <>
      <div className="fixed inset-x-0 bottom-0 z-40 pc:hidden">
        <section aria-label="오늘 활동" {...swipe("up", () => setOpen(true))} className="relative touch-pan-x rounded-t-2xl border-t border-slate-200 bg-white px-4 pb-[max(10px,env(safe-area-inset-bottom))] pt-3 shadow-lg">
          <span aria-hidden="true" className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-slate-300" />
          <button type="button" aria-expanded={false} className="flex w-full items-center justify-between gap-2" onClick={() => setOpen(true)}>
            <span className="flex items-center gap-2"><span className="text-sm font-bold text-slate-900">오늘 활동</span><span className="text-xs text-slate-500">{dayLabel(today)}</span>{gapChip}</span>
            <span className="flex shrink-0 items-center gap-0.5 text-xs font-semibold text-emerald-700">펼치기<ChevronUp size={14} aria-hidden="true" /></span>
          </button>
          <div className="mt-2">{funnel(true)}</div>
          {showBanner && <div className="mt-2 overflow-x-auto">{chips(false)}</div>}
        </section>
      </div>
      {/* PC 중간 폭(1024~1599px): 표를 덮지 않게 숫자만 한 줄 띠. 목록은 띠 높이만큼 위에서 끝난다(db-sheet.css). */}
      <div className="ta-pc-card ta-pc-pill fixed bottom-0 right-[calc(96px+env(safe-area-inset-right,0px))] z-40 hidden">
        <section aria-label="오늘 활동" className="flex cursor-pointer items-center gap-3 rounded-t-xl border-x border-t border-slate-200 bg-white py-1.5 pl-4 pr-2 shadow-lg" onClick={() => setOpen(true)}>
          <span className="shrink-0 text-sm font-bold text-slate-900">오늘 활동</span>
          <div className="w-72">{funnel(true)}</div>
          {gapChip}
          <button type="button" aria-expanded={false} className="flex h-9 shrink-0 items-center gap-0.5 rounded-full px-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50" onClick={e => { e.stopPropagation(); setOpen(true); }}>펼치기<ChevronUp size={14} aria-hidden="true" /></button>
        </section>
      </div>
      <div className="ta-pc-card ta-pc-full fixed bottom-0 right-[calc(96px+env(safe-area-inset-right,0px))] z-40 hidden w-72 pc:block">
        <section aria-label="오늘 활동" className="rounded-t-2xl border-x border-t border-slate-200 bg-white px-4 pb-4 pt-3 shadow-lg">
          <button type="button" aria-expanded={false} className="flex w-full items-center justify-between gap-2" onClick={() => setOpen(true)}>
            <span className="text-left"><span className="flex items-center gap-2 text-sm font-bold text-slate-900">오늘 활동{gapChip}</span><span className="text-xs text-slate-500">{dayLabel(today)}</span></span>
            <span className="flex shrink-0 items-center gap-0.5 text-xs font-semibold text-emerald-700">펼치기<ChevronUp size={14} aria-hidden="true" /></span>
          </button>
          <div className="mt-3">{funnel(false)}</div>
          {showBanner && <div className="mt-3">{chips(true)}</div>}
        </section>
      </div>
    </>}
  </>;
}
