/**
 * 일정·계약 탭 (PR 03 / Phase 2).
 * 정본: docs/design/prototypes/schedule-weekly.html
 *
 * 흐름:
 *   - useWeekMeetings(weekStart) → ScheduleWeekView (7일 미팅, 미팅날짜 기준)
 *   - 미팅 줄/칸 클릭 → 미팅 창(BoardMeetingPop — PC 는 칸 옆, 폰·태블릿은 아래 시트) → 결과 선택 → 저장
 *   - 계약/완료/취소: usePatchMeeting → invalidate week-key
 *   - 변경: useAppendMeeting(새 미팅) + usePatchMeeting(원본=변경) 순차 → invalidate week
 */
"use client";

import AppToast from "@/components/ui/AppToast";
import DeletedMeetings from "@/components/meeting-safety/DeletedMeetings";
import { useMeetingDeleteConfirm } from "@/components/meeting-safety/use-meeting-delete-confirm";
import PageContainer from "@/components/PageContainer";
import WeekBody from "./_components/WeekBody";
import WeeklyGoalSummary from "@/components/weekly-goals/WeeklyGoalSummary";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Meeting } from "@/types";
import { useWeekMeetings } from "@/query/contact-hooks";
import { useStandingOrg } from "@/query/me-hook";
import { useGcalImportOnMount } from "@/query/gcal-import-hooks";
import GcalBrokenNotice from "@/components/gcal/GcalBrokenNotice";
import { useManualLinkPrompt } from "./_lib/use-manual-link-prompt";
import { useSwipe } from "@/lib/hooks/useSwipe";
import { useGuardedNav } from "@/components/DirtyGuard";
import WeekHeader from "./_components/WeekHeader";
import SummaryBar from "./_components/SummaryBar";
import DaySection from "./_components/DaySection";
import WeekFallback from "./_components/WeekFallback";
import TopHeader from "@/components/TopHeader";
import FirstStepTourOffer from "@/components/onboarding/FirstStepTourOffer";
import { addDays, fmtISO, friOf, parseISO, weekIndexOf } from "./_lib/week";
import { mondayOf, shortMD, weekName } from "./_lib/phone-deck";
import PhoneDayDeck from "./_components/PhoneDayDeck";
import PhoneWeekTop, { PhonePendingRow } from "./_components/PhoneWeekTop";
import { useWeekStartSync } from "./_lib/useWeekStartSync";
import { useMeetingActions } from "./_lib/useMeetingActions";
import { useMeetingPatch } from "./_lib/useMeetingPatch";
import { useBoardView } from "./_lib/useBoardView";
import WeekBoard from "./_components/board/WeekBoard";
import ViewSwitch from "./_components/board/ViewSwitch";
import BoardMeetingPop from "./_components/board/BoardMeetingPop";
import BoardPopover from "./_components/board/BoardPopover";
import MeetingPopHead from "./_components/board/MeetingPopHead";
import { useMobileExtras } from "./_components/board/useMobileExtras";
import { PendingPanel } from "./_components/board/SidePanels";

const TODAY_ISO = fmtISO(new Date());
/** 월요일부터 몇째 날(0=월 … 6=일) — 폰 날짜 카드 덱의 칸 번호. */
const dayIdx = (iso: string) => (parseISO(iso).getDay() + 6) % 7;

export default function SchedulePage() {
  const deleteConfirm=useMeetingDeleteConfirm();
  const router = useRouter();
  // weekStart 초기값=오늘. 동기화(?date= 우선 / 없으면 today 주차 정렬)는
  // useWeekStartSync 훅이 담당. 서버는 input weekStart 를 그대로 사용.
  const [weekStart, setWeekStart] = useState<string>(TODAY_ISO);

  // 보이는 7일: 금~목은 수강 주(weekStart) 그대로, 월~일은 그 안의 월요일부터. PC(1280px+)는 주간 보드.
  const { order, setOrder, viewStart, isBoard, isPhone, ready } = useBoardView(weekStart);
  // 폰(767px 이하)은 달력 주(월~일) 날짜 카드 덱 — 수강 주와 따로 움직인다(2026-12-17 belie 목업 승인).
  const [phoneMon, setPhoneMon] = useState(() => mondayOf(TODAY_ISO));
  const [sel, setSel] = useState(() => dayIdx(TODAY_ISO));
  const queryStart = isPhone ? phoneMon : viewStart;
  const courseWeekFri = fmtISO(friOf(parseISO(isPhone ? phoneMon : weekStart)));
  const weekQuery = useWeekMeetings(queryStart);
  const standing = useStandingOrg();
  const gcalBroken = useGcalImportOnMount(); // 구글에서 직접 넣은 일정 → 일반 일정(gcal-import) + 연결 풀림 여부
  const manualLink = useManualLinkPrompt(); // 같은 이름 「영업기록 없이 추가」 업체 → 연결 제안
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [staticNotice, setStaticNotice] = useState(false);
  const [toast, setToast] = useState("");
  const dayRefs = useRef<Array<HTMLDivElement | null>>([]);

  // 다른 화면 → ?focus=<meetingId> → 그 미팅 창을 한 번 연다(폰은 줄도 스크롤+하이라이트). window.location 직접 파싱(Suspense 회피).
  // ?edit=schedule(DB 화면 「날짜·시간 고치기」)이면 폰·태블릿 창을 「변경」이 골라진 채로.
  const [focusId, setFocusId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search), f = q.get("focus"), d = q.get("date");
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) { setPhoneMon(mondayOf(d)); setSel(dayIdx(d)); }
    if (!f) return;
    setFocusId(f);
    if (q.get("edit") === "schedule") setEditId(f);
  }, []);

  // weekStart 동기화: ?date= 우선(그 주차로 잠금), 없으면 today 주차로 정렬.
  useWeekStartSync(
    weekStart,
    setWeekStart,
    weekQuery.data?.courseStart,
    TODAY_ISO,
  );

  const showToast = (msg: string, quiet = false) => {
    setStaticNotice(quiet);
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  };

  // 미팅 저장(계약 장부 연결 포함) — 캘린더 한 달 보드와 같은 함수(./_lib/useMeetingPatch.ts, decideContractFanout).
  const handlePatch = useMeetingPatch({
    weekStart: queryStart, setPendingId, showToast, manualLink,
    findMeeting: (id) => weekQuery.data?.daysByMeetingDate.flatMap((d) => d.meetings).find((m) => m.id === id),
  });

  const mobile = useMobileExtras({ enabled: !isBoard, viewStart: queryStart, courseWeekFri, toast: showToast });
  const { handleReschedule, handleRevert, handleAddMeeting, handleDelete, handleReviveCase } =
    useMeetingActions({ weekStart: queryStart, setPendingId, showToast, deleteConfirm });

  /** 2026-05-18 [2]: 주차 슬라이드 방향 — 다음 주(right) / 이전 주(left). 220ms 후 reset. */
  const [slideDir, setSlideDir] = useState<"right" | "left" | null>(null);

  // 주차 이동도 미저장 가드(결과 폼 dirty 면 모달). 버튼·스와이프 모두 이 함수 경유.
  const guardedNav = useGuardedNav();
  const moveWeek = (delta: number) =>
    guardedNav(() => {
      setSlideDir(delta > 0 ? "right" : "left");
      const cur = parseISO(weekStart);
      setWeekStart(fmtISO(addDays(cur, delta * 7)));
      setTimeout(() => setSlideDir(null), 260);
    });

  // 폰 덱: 주 이동(open = 새 주에서 펼칠 날, 없으면 같은 요일).
  const movePhoneWeek = (delta: number, open?: number) =>
    guardedNav(() => {
      setPhoneMon(fmtISO(addDays(parseISO(phoneMon), delta * 7)));
      if (open !== undefined) setSel(open);
    });

  // 2026-05-17 [A3]: 좌우 스와이프로 주 이동.
  const weekSwipe = useSwipe({
    onSwipeLeft: () => (isPhone ? movePhoneWeek(1) : moveWeek(1)),
    onSwipeRight: () => (isPhone ? movePhoneWeek(-1) : moveWeek(-1)),
  });

  // 날짜 클릭 스크롤 — 전 요일 sticky 헤더 아래(block:start) 정렬. scroll-mt-[280px]는 ref wrapper(아래)에 둬야 헤더 안 가림(이전 idx 분기+scroll-margin 누락 버그).
  const scrollToDay = (idx: number) => {
    const el = dayRefs.current[idx];
    if (!el) return;
    const bar = document.querySelector<HTMLElement>("[data-phone-week]");
    const phone = window.matchMedia("(max-width: 767px)").matches;
    el.style.scrollMarginTop = phone && bar ? (parseFloat(getComputedStyle(bar).top) + bar.offsetHeight + 8) + "px" : "";
    el.scrollIntoView({ behavior: phone ? "instant" : "smooth", block: "start" });
  };

  // 메모: 모든 미팅 평탄화 (요약 바 입력)
  const allMeetings = useMemo(() => {
    if (!weekQuery.data) return [] as Meeting[];
    return weekQuery.data.daysByMeetingDate.flatMap((d) => d.meetings);
  }, [weekQuery.data]);

  // 2026-05-19: 추가미팅 자식 추적 — previousMeetingId 매칭 set.
  // 원본 카드가 "케이스 종료" 표시되어야 하는지 판단용.
  const followUpParentIds = useMemo(() => {
    const set = new Set<string>();
    for (const m of allMeetings) {
      if (m.previousMeetingId) set.add(m.previousMeetingId);
    }
    return set;
  }, [allMeetings]);

  // 폰·태블릿: 미팅 줄을 누르면 아래에서 올라오는 창 — 주간 보드·캘린더와 같은 창.
  const [openId, setOpenId] = useState<string | null>(null);
  const focusOpened = useRef(false);
  useEffect(() => {
    if (!ready || isBoard || !weekQuery.data) return;
    const has = (id: string | null) => !!id && allMeetings.some((m) => m.id === id);
    if (!focusOpened.current && has(focusId)) {
      focusOpened.current = true;
      setOpenId(focusId);
      const fm = allMeetings.find((m) => m.id === focusId);
      if (fm) setSel(dayIdx(fm.미팅날짜)); // 폰 덱은 그 미팅 날 카드를 펼쳐 둔다
    }
    else if (openId && !has(openId)) setOpenId(null); // 지운 미팅의 창은 닫아 둔다(되살려도 저절로 뜨지 않게)
  }, [ready, isBoard, weekQuery.data, allMeetings, focusId, openId]);
  const closeSheet = () => { setOpenId(null); setEditId(null); };

  const countsByDay = useMemo(() => {
    if (!weekQuery.data) return Array(7).fill(0) as number[];
    return weekQuery.data.daysByMeetingDate.map((d) => d.meetings.length);
  }, [weekQuery.data]);

  const fallback = (weekQuery.isLoading || weekQuery.isError) && (
    <WeekFallback
      state={weekQuery.isError ? "error" : "loading"}
      onRetry={() => weekQuery.refetch()}
      retrying={weekQuery.isFetching}
    />
  );
  // 앞서 읽은 주가 있으면 그대로 두고 안내만 위에 붙인다 — 통째로 바꾸면 열어 둔 미팅 창이 적던 글째 사라진다.
  if (!weekQuery.data) return fallback || null;

  const { courseStart: courseStartISO, daysByMeetingDate } = weekQuery.data;
  // weekIndex는 UI 기준(Fri-Thu)으로 재계산 — 백엔드는 courseStart-DOW 기준이라
  // UI 표시용으로 일관성 위해 재계산.
  const weekIndex = weekIndexOf(
    parseISO(weekStart),
    parseISO(courseStartISO),
  );

  const renderDay = (
    day: (typeof daysByMeetingDate)[number],
    globalIndex: number,
  ) => (
    <div
      key={day.date}
      className="scroll-mt-[280px]"
      ref={(el) => {
        dayRefs.current[globalIndex] = el;
      }}
    >
      <DaySection date={day.date} meetings={day.meetings} todayISO={TODAY_ISO} focusId={focusId}
        onOpen={(m) => setOpenId(m.id)} extra={mobile.dayExtra(day.date)} action={mobile.dayAction(day.date)} />
    </div>
  );

  // 미팅 창 본문 — PC 보드의 칸 옆 창과 폰·태블릿의 아래 시트가 같은 저장 함수를 쓴다.
  const meetingPop = (m: Meeting, initialAct?: "chg") => (
    <BoardMeetingPop key={m.id} meeting={m} pending={pendingId === m.id} initialAct={initialAct}
      onPatch={(partial, opts) => handlePatch(m.id, partial, opts)} onReschedule={(d, t, r) => handleReschedule(m, d, t, r)}
      onRevert={() => handleRevert(m.id)} onAddMeeting={(d, t) => handleAddMeeting(m, d, t)} onDelete={(o) => handleDelete(m, o)}
      hasFollowUp={followUpParentIds.has(m.id)} onReviveCase={() => handleReviveCase(m)} />
  );
  const sheetMeeting = openId ? allMeetings.find((m) => m.id === openId) : undefined;

  const navStart = isPhone ? phoneMon : viewStart;
  const pageNav = (
    <div className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-semibold text-slate-700 sm:gap-2">
      <span aria-hidden="true" className="shrink-0 text-base leading-none">📋</span><span className="truncate">일정·계약</span>
      <ViewSwitch view="week" className="ml-auto" onView={() => guardedNav(() => router.push(`/calendar?date=${TODAY_ISO >= navStart && TODAY_ISO <= fmtISO(addDays(parseISO(navStart), 6)) ? TODAY_ISO : fmtISO(addDays(parseISO(navStart), 3))}`))} />
    </div>
  );
  const overlays = (
    <>
      {mobile.sheets}
      {sheetMeeting && (
        <BoardPopover anchor={null} onClose={closeSheet} label={`${sheetMeeting.업체명} 미팅 결과`} title={<MeetingPopHead meeting={sheetMeeting} now={new Date()} />}>
          {meetingPop(sheetMeeting, editId === sheetMeeting.id ? "chg" : undefined)}
        </BoardPopover>
      )}
      {toast && <AppToast staticNotice={staticNotice}>{toast}</AppToast>}
      {manualLink.element}
    </>
  );

  if (isPhone) {
    const mon = parseISO(phoneMon);
    const rangeOf = (off: number) => `${shortMD(addDays(mon, off * 7))} ~ ${shortMD(addDays(mon, off * 7 + 6))}`;
    const now = new Date();
    return (
      <>
        {deleteConfirm.element}
        <GcalBrokenNotice show={gcalBroken} />
        <TopHeader pageEmoji="📋" pageTitle="일정·계약" pageNavigation={pageNav} />
        {fallback}
        {/* 위 흰 판(주·7일 띠·요약)과 아래 날짜 카드 덱을 한 톤 어두운 바닥으로 가른다. */}
        <div className="bg-slate-200/60 pb-1">
          <PhoneWeekTop days={daysByMeetingDate} todayISO={TODAY_ISO} now={now} sel={sel} onSel={setSel}
            title={weekName(phoneMon, TODAY_ISO)} range={rangeOf(0)} onPrevWeek={() => movePhoneWeek(-1)} onNextWeek={() => movePhoneWeek(1)}
            summary={<SummaryBar meetings={allMeetings} />} swipe={weekSwipe} />
          <PhonePendingRow meetings={allMeetings} now={now} onGo={(m) => setSel(dayIdx(m.미팅날짜))} />
          <div className="mx-3 empty:hidden [&>*]:mt-2.5">
            <FirstStepTourOffer tour="result" available={allMeetings.some((m) => m.상태 === "예약" || m.상태 === "변경")}
              alreadyDone={allMeetings.some((m) => m.상태 === "계약" || m.상태 === "완료")} />
          </div>
          <div className="pt-2.5">
            <PhoneDayDeck days={daysByMeetingDate} todayISO={TODAY_ISO} now={now} sel={sel} onSel={setSel}
              onCross={(dir) => movePhoneWeek(dir, dir < 0 ? 6 : 0)} prevRange={rangeOf(-1)} nextRange={rangeOf(1)}
              focusId={focusId} onOpen={(m) => setOpenId(m.id)} dayExtra={mobile.dayExtra} dayAction={mobile.dayAction}
              dim={weekQuery.isPlaceholderData} />
          </div>
        </div>
        <div className="space-y-3 px-3 pb-6 pt-3">
          {mobile.issuesPanel}
          <div className="flex justify-center"><DeletedMeetings /></div>
        </div>
        {overlays}
      </>
    );
  }

  if (isBoard) {
    return (
      <>
        {deleteConfirm.element}
        <TopHeader pageEmoji="📋" pageTitle="일정·계약" />
        {fallback}
        <WeekBoard courseWeekFri={fmtISO(friOf(parseISO(weekStart)))} viewStart={viewStart} courseStart={courseStartISO} order={order}
          meetings={allMeetings} todayISO={TODAY_ISO} focusId={focusId} toast={showToast} extra={<DeletedMeetings />}
          onPrev={() => moveWeek(-1)} onNext={() => moveWeek(1)} onOrder={setOrder}
          onToday={() => guardedNav(() => setWeekStart(fmtISO(friOf(parseISO(TODAY_ISO)))))}
          onMonth={(date) => guardedNav(() => router.push(`/calendar?date=${date}`))}
          renderMeeting={(m) => meetingPop(m)} />
        {toast && <AppToast staticNotice={staticNotice}>{toast}</AppToast>}
        {manualLink.element}
        <GcalBrokenNotice show={gcalBroken} />
      </>
    );
  }

  return (
    <>
      {deleteConfirm.element}
      <GcalBrokenNotice show={gcalBroken} />
      {/* 폰·태블릿 페이지 띠 오른쪽 「주 | 월」 — 「월」은 캘린더(월 보기)로, 보이는 주의 날짜를 지닌 채. */}
      <TopHeader pageEmoji="📋" pageTitle="일정·계약" pageNavigation={pageNav} />
      {fallback}
      {/* WeekHeader + SummaryBar 를 하나의 sticky 컨테이너로 묶어 drift 방지.
          (이전: 각자 sticky → top 값 추정에 의존하여 살짝 흔들림) */}
      <div data-phone-week className="sticky top-app-content z-30 bg-white shadow-sm" {...weekSwipe}>
        {/* sticky 배경은 전폭, 주차·실적 요약만 풀사이즈에서 중앙 50% */}
        <PageContainer width="fluid">
          <div className="min-[1440px]:mx-auto min-[1440px]:w-1/2">
            <WeekHeader
              weekIndex={weekIndex}
              weekStart={viewStart}
              todayISO={TODAY_ISO}
              countsByDay={countsByDay}
              onPrevWeek={() => moveWeek(-1)}
              onNextWeek={() => moveWeek(1)}
              onClickDay={scrollToDay}
              slideDir={slideDir}
              standing={standing}
            />
            <details className="md:hidden"><summary className="cursor-pointer px-4 py-2 text-sm text-slate-600">이번 주 미팅 결과</summary><SummaryBar meetings={allMeetings} /></details>
            <div className="hidden md:block"><SummaryBar meetings={allMeetings} goalSummary={<WeeklyGoalSummary compact date={weekStart} metrics={["meetings", "contracts"]} />} /></div>
          </div>
        </PageContainer>
      </div>

      <PageContainer width="fluid"><div className="px-4 pt-3 pc:px-0">
        {/* 결과 입력 대기 — 요약 줄 바로 아래, 접어 둔 채 건수만(PC 는 옆 「이번 주 미팅 결과」 판 안에 같은 목록). */}
        <PendingPanel className="mb-3" meetings={allMeetings} now={new Date()} onPending={(m) => setOpenId(m.id)} />
        {mobile.issuesPanel}
        <FirstStepTourOffer tour="result" available={allMeetings.some((m) => m.상태 === "예약" || m.상태 === "변경")}
          alreadyDone={allMeetings.some((m) => m.상태 === "계약" || m.상태 === "완료")} />
      </div></PageContainer>
      <WeekBody
        firstDays={daysByMeetingDate.slice(0, 3).map((day, j) => renderDay(day, j))}
        lastDays={daysByMeetingDate.slice(3).map((day, j) => renderDay(day, j + 3))} />

      {/* 「삭제한 미팅」은 맨 아래로 — 첫 줄을 통째로 차지하던 것(2026-11-16 belie). */}
      <div className="flex justify-center px-4 pb-6 pt-1"><DeletedMeetings /></div>

      {overlays}
    </>
  );
}
