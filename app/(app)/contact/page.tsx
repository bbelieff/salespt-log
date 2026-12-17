/** 컨택관리 탭 — 4채널 4지표 + 미팅 슬롯. SSOT: docs/design/prototypes/contact-daily-input.html v7. */
"use client";
import AppToast from "@/components/ui/AppToast";
import DeletedMeetings from "@/components/meeting-safety/DeletedMeetings";
import { useDraftRemoveConfirm } from "@/components/meeting-safety/use-draft-remove-confirm";
import { useMeetingDeleteConfirm } from "@/components/meeting-safety/use-meeting-delete-confirm";
import PageContainer from "@/components/PageContainer";
import WeeklyGoalSummary from "@/components/weekly-goals/WeeklyGoalSummary";
import { useEffect, useMemo, useState } from "react";
import { CHANNEL_ORDER, type Channel, type Meeting } from "@/types";
import {
  useAppendMeeting,
  useDay,
  usePatchMeeting,
  useMoveDailyMetrics,
  useRemoveMeeting,
  useSaveMetrics,
  useWeekMeetings,
} from "@/query/contact-hooks";
import type { ChannelDailyRowMetrics } from "@/service";
import { useSwipe } from "@/lib/hooks/useSwipe";
import WeekHeader from "./_components/WeekHeader";
import ChannelTabsAndPanel from "./_components/ChannelTabsAndPanel";
import TopHeader from "@/components/TopHeader";
import FirstStepTourOffer from "@/components/onboarding/FirstStepTourOffer";
import type { NewSlot } from "./_components/MeetingSlotItem";
import MeetingSlotList from "./_components/MeetingSlotList";
import ContactDbLeads from "../db-sheet/_components/ContactDbLeads";
import { useGuardedNav, useDirtyEntry, useDirtyRegister } from "@/components/DirtyGuard";
import DbManagementTabs, { DAILY_RECORD_TAB_OPEN } from "@/components/DbManagementTabs";
import { useRouter } from "next/navigation";
import ContactSaveRow, { useFlushOnHide } from "./_components/ContactSaveRow";
import ContactResultModals from "./_components/ContactResultModals";
import { isDbSheetUnsupported, useDbSheetLeads } from "@/query/db-sheet-hooks";
import { useStandingOrg } from "@/query/me-hook";
import { eulReul } from "@/util/josa";
import { DAILY_METRIC_LABEL } from "./_lib/channel-meta";
import { uuid } from "./_lib/contactDefaults";
import { useContactMetrics } from "./_lib/use-contact-metrics";
import { useDailyRecordGate } from "./_lib/use-daily-record-gate";
import { addDays, friOf, fmtISO, parseISO, weekIndexOf } from "./_lib/week";
import { useCrossTabParams } from "./_lib/useCrossTabParams";
import RecordMoveModal from "./_components/RecordMoveModal";
import { slotComplete } from "./_lib/meeting-draft";
import { useSlotRegister } from "./_lib/use-slot-register";
import {
  channelConsistencyWarnings,
  metricsSavePayload,
  metricMinimum,
  type MetricKey,
} from "./_lib/metrics-autosave";
import RecordMoveReceipt from "./_components/RecordMoveReceipt";
import { useRecordMove } from "./_lib/use-record-move";
import { discardUnsaved } from "@/components/weekly-goals/weeklyGoalAutosave";
const TODAY_ISO = fmtISO(new Date());
/** 일별 기록 주소 — 보여 줄지·DB 목록으로 넘길지는 useDailyRecordGate(혼용 기간 DAILY_RECORD_TAB_OPEN). */
export default function ContactPage() {
  return useDailyRecordGate() ? <DailyRecordPage /> : null;
}

function DailyRecordPage() {
  const nextRouter = useRouter();
  const deleteConfirm=useMeetingDeleteConfirm();
  const draftConfirm = useDraftRemoveConfirm();
  const [date, setDate] = useState<string>(TODAY_ISO);
  const [activeChannel, setActiveChannel] = useState<Channel>("매입DB");
  const [staticNotice, setStaticNotice] = useState(false);
  const [toast, setToast] = useState<string>("");
  const [newSlots, setNewSlots] = useState<NewSlot[]>([]);
  const [pickerMeetings, setPickerMeetings] = useState<Meeting[] | null>(null);
  // 「잘못 적었어요」 옮기기 (2026-09-03 belie) — 숫자 확인 모달 없음, 자동 저장.
  const [moveOpen, setMoveOpen] = useState(false);
  const dayQuery = useDay(date);
  const standing = useStandingOrg();
  const weekStartISO = useMemo(() => fmtISO(friOf(parseISO(date))), [date]);
  const weekQuery = useWeekMeetings(weekStartISO);
  // 수치·미팅 자동저장은 백그라운드(silent) — 전역 차단 오버레이 제외.
  // 생성/등록/삭제/옮기기는 그대로 차단. 인라인 AutosaveStatus 가 상태 표시.
  const saveMetrics = useSaveMetrics({ silent: true, source: "daily-record" });
  const [highlightProduction, setHighlightProduction] = useState(false);
  const appendMeeting = useAppendMeeting();
  const patchMeeting = usePatchMeeting(); // 명시적 기록 이동은 기존 로딩 유지
  const autosaveMeeting = usePatchMeeting({ silent: true });
  const removeMeeting = useRemoveMeeting();
  const moveMetrics = useMoveDailyMetrics();
  const countsByDay =
    weekQuery.data?.daysByReservationDate.map((d) => d.meetings.length) ??
    (Array(7).fill(0) as number[]);
  const weekFunnel = weekQuery.data?.weekFunnel ?? { 생산: 0, 유입: 0, 컨택진행: 0, 미팅예약: 0 };
  // 숫자 지표 자동 저장 — 채널 숫자만 POST, 미팅 드래프트·dirty 카드와 무관.
  // 서버 스냅샷 병합은 훅 안에서 content-keyed syncServer 로 처리.
  const metrics = useContactMetrics({
    date,
    serverChannels: dayQuery.data?.date === date ? dayQuery.data.channels : undefined,
    saveMetrics,
  });
  // 미팅은 DB 목록 DB정보에서만 잡는다(2026-12-06 3STEP). DB 목록이 없는 기수(503)만 예전처럼 여기서 ＋로 잡는다.
  // ContactDbLeads 와 같은 캐시 키라 요청이 늘지 않는다.
  const dbSheet = useDbSheetLeads();
  const meetingsFromDbSheet = !isDbSheetUnsupported(dbSheet.error);
  const contactLabel = DAILY_METRIC_LABEL.contactProgress;
  // 날짜 교체 = 신규 슬롯 비움 + 일관성 안내. 숫자 기준 이동은 훅이 담당.
  useEffect(() => {
    const server = dayQuery.data;
    if (!server || server.date !== date) return;
    setNewSlots([]); // 날짜 바뀌면 신규 슬롯도 비움
    clearRegisterErrors();
    const bad = channelConsistencyWarnings(server);
    if (bad.length > 0) {
      setStaticNotice(true);
      setToast("⚠ 시트 일관성 경고: " + bad.join(", ") + ". '−' 버튼으로 정정 가능");
      setTimeout(() => setToast(""), 5000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayQuery.data?.date]);
  useCrossTabParams({ setActiveChannel, setDate, setHighlightProduction });
  const savedByChannel = useMemo(() => {
    const result: Record<Channel, Meeting[]> = {
      매입DB: [],
      직접생산: [],
      현수막: [],
      "콜·지·기·소": [],
    };
    for (const m of dayQuery.data?.meetings ?? []) {
      result[m.channel].push(m);
    }
    return result;
  }, [dayQuery.data]);
  const newSlotsForChannel = (ch: Channel) =>
    newSlots.filter((s) => s.channel === ch);
  const meetingCardCount = (ch: Channel) =>
    savedByChannel[ch].length + newSlotsForChannel(ch).length;
  const showToast = (msg: string, quiet = false) => {
    setStaticNotice(quiet);
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  };
  // Per-draft 예약 등록 (실패해도 폼 유지 + 인라인 재시도, 중복 방지).
  const { registerSlot, registering, registerErrors, clearRegisterErrors } = useSlotRegister({
    date, newSlots, serverMeetings: dayQuery.data?.meetings ?? [], appendMeeting, setNewSlots, showToast,
    refetchMeetings: async () => (await dayQuery.refetch?.())?.data?.meetings ?? [],
  });
  const setMetric = (
    channel: Channel,
    key: MetricKey,
    nextValue: number,
  ) => {
    const cur = metrics.draft[channel];
    const next: ChannelDailyRowMetrics = { ...cur, [key]: Math.max(metricMinimum(cur, key), nextValue) };
    if (next.meetingReservation > next.contactProgress) {
      next.meetingReservation = next.contactProgress;
    }
    metrics.update({ ...metrics.draft, [channel]: next });
  };
  /** 채널 metric ±delta 조정 (functional 대신 최신 draft 읽기 — stale closure 안전). */
  const adjustMetric = (
    channel: Channel,
    key: MetricKey,
    delta: number,
  ) => {
    const cur = metrics.draft[channel];
    const newValue = Math.max(metricMinimum(cur, key), cur[key] + delta);
    const next: ChannelDailyRowMetrics = { ...cur, [key]: newValue };
    if (next.meetingReservation > next.contactProgress) {
      next.meetingReservation = next.contactProgress;
    }
    metrics.update({ ...metrics.draft, [channel]: next });
  };
  /** step(key, delta): 미팅예약 +1 → 신규 슬롯 생성, -1 → 슬롯 제거 또는 API DELETE. */
  const step = (key: MetricKey, delta: number) => {
    const ch = activeChannel;
    const cur = metrics.draft[ch];
    const cur2 = cur[key];
    if (delta < 0 && cur2 + delta < metricMinimum(cur, key)) {
      showToast("DB 목록에서 잡힌 숫자는 DB 목록에서 바꿔 주세요");
      return;
    }
    if (key === "meetingReservation") {
      if (delta > 0) {
        if (cur2 >= cur.contactProgress) {
          showToast(`⚠ 미팅예약은 ${contactLabel}보다 클 수 없어요`);
          return;
        }
        const empty: NewSlot = {
          tempId: uuid(),
          channel: ch,
          미팅날짜: date,
          미팅시간: "",
          업체명: "",
          장소: "",
          예약비고: "",
        };
        setNewSlots((s) => [...s, empty]);
        adjustMetric(ch, "meetingReservation", +1);
      } else {
        const news = newSlotsForChannel(ch);
        if (news.length > 0) {
          const last = news[news.length - 1]!;
          setNewSlots((s) => s.filter((x) => x.tempId !== last.tempId));
          adjustMetric(ch, "meetingReservation", -1);
        } else {
          const saved = savedByChannel[ch];
          if (saved.length > 1) {
            setPickerMeetings(saved);
          } else if (saved.length === 1) {
            handleRemoveSavedMeeting(saved[0]!);
          } else if (cur2 > 0) {
            adjustMetric(ch, "meetingReservation", -1); // 카드 없는 phantom H 정정
            showToast("미팅 카드가 없어 미팅예약 수치만 −1로 정정했어요");
          } else {
            showToast("이 채널의 미팅예약이 이미 0입니다");
          }
        }
      }
      return;
    }
    if (key === "contactProgress" && delta < 0) {
      const cards = meetingCardCount(ch);
      if (cur2 + delta < cards) {
        showToast(
          `⚠ 미팅예약 ${cards}건이 잡혀 있어요. 먼저 미팅을 삭제한 뒤 ${contactLabel}${eulReul(contactLabel)} 낮춰 주세요`,
        );
        return;
      }
    }
    // 현수막 게시(production): 재고 0 이면 + 불가(ADR-0025). 이유와 「제작목록 추가」는 게시 줄에 늘 보인다 — 토스트로 다른 탭을 시키지 않는다.
    if (ch === "현수막" && key === "production" && delta > 0) {
      if ((dayQuery.data?.bannerStockBase ?? 0) - cur2 <= 0) return;
    }

    adjustMetric(ch, key, delta);
  };

  const setVal = (key: MetricKey, value: number) => {
    const minimum = metricMinimum(metrics.draft[activeChannel], key);
    if (value < minimum) showToast("DB 목록에서 잡힌 숫자는 DB 목록에서 바꿔 주세요");
    const v = Math.max(minimum, value);
    if (key === "contactProgress") {
      const cards = meetingCardCount(activeChannel);
      if (v < cards) {
        showToast(
          `⚠ 미팅예약 ${cards}건이 잡혀 있어요. 먼저 미팅을 삭제한 뒤 ${contactLabel}${eulReul(contactLabel)} 낮춰 주세요`,
        );
        return;
      }
    }
    // 현수막 게시는 재고 초과 불가 (ADR-0025).
    const bStock = dayQuery.data?.bannerStockBase ?? 0;
    if (activeChannel === "현수막" && key === "production" && v > bStock) {
      showToast("⚠ 현수막 재고를 초과할 수 없어요");
      setMetric(activeChannel, key, Math.max(0, bStock));
      return;
    }
    setMetric(activeChannel, key, v);
  };

  const updateNewSlot = (tempId: string, next: NewSlot) =>
    setNewSlots((s) => s.map((x) => (x.tempId === tempId ? next : x)));

  const removeNewSlot = async (tempId: string) => {
    const target = newSlots.find((s) => s.tempId === tempId);
    if (!target || !await draftConfirm.request(target)) return;
    setNewSlots((s) => s.filter((x) => x.tempId !== tempId));
    adjustMetric(target.channel, "meetingReservation", -1);
    showToast("✕ 삭제 · 미팅예약 -1");
  };

  const handleRemoveSavedMeeting = async (meeting: Meeting) => {
    const hasContract = meeting.상태 === "계약";
    if (!await deleteConfirm.request(meeting)) return;
    const dateAtClick = date;
    try {
      await removeMeeting.mutateAsync({ date: dateAtClick, id: meeting.id });
      showToast(hasContract ? "미팅 + 계약카드를 삭제했어요." : "미팅을 삭제했어요. 유입·컨택 기록은 유지돼요.");
    } catch (e) {
      showToast(`삭제 실패: ${(e as Error).message}`, true);
    }
  };

  // 등록 카드 자동 저장 — 성공은 조용히, 실패는 카드 내 재시도로.
  const handlePatchSavedMeeting = (
    id: string,
    partial: Partial<Omit<Meeting, "id">>,
    frozenDate: string,
  ) => autosaveMeeting.mutateAsync({ date: frozenDate, id, partial });

  /** 2026-05-18 [2]: 슬라이드 방향 state. */
  const [slideDir, setSlideDir] = useState<"right" | "left" | null>(null);
  const moveWeek = (deltaWeeks: number) => {
    if (!dayQuery.data) return;
    setSlideDir(deltaWeeks > 0 ? "right" : "left");
    setDate(fmtISO(addDays(parseISO(date), deltaWeeks * 7)));
    setTimeout(() => setSlideDir(null), 260);
  };

  const guardedNav = useGuardedNav();

  const { moveCandidates, applyMove, saving: moving, error: moveError, receipt, clearReceipt } = useRecordMove({
    date, draft: metrics.draft, newSlots, appendMeeting, patchMeeting, moveMetrics,
    savedMeetings: dayQuery.data?.meetings ?? [],
    setNewSlots,
    setDraft: (action) => {
      const next = typeof action === "function"
        ? (action as (p: Record<Channel, ChannelDailyRowMetrics>) => Record<Channel, ChannelDailyRowMetrics>)(metrics.draft)
        : action;
      metrics.syncServer(next); // 옮기기 결과는 서버 쓰기 — 재POST 없이 기준 이동
    },
    setActiveChannel,
    onDone: () => { setMoveOpen(false); },
    showToast,
  });

  // 날짜·주 이동: 남은 숫자를 먼저 저장하고 넘어간다(묻지 않음). 저장이 실패할 때만 기존 확인 창.
  // 화면이 가려질 때(앱 닫기·다른 앱)도 남은 숫자를 바로 보낸다(belie 2026-10-09).
  useFlushOnHide(metrics.flush, metrics.dirty);
  const registerDirty = useDirtyRegister();
  const saveThenNav = (move: () => void) => {
    if (!metrics.dirty) return guardedNav(move);
    // 저장이 끝나면 숫자 가드를 바로 내려(다음 렌더를 기다리지 않음) 다른 미저장(미팅 카드)만 확인한다.
    void metrics.flush().then(() => { registerDirty("contact-metrics", null); guardedNav(move); }, () => guardedNav(move));
  };
  const weekSwipe = useSwipe({
    onSwipeLeft: () => saveThenNav(() => moveWeek(1)),
    onSwipeRight: () => saveThenNav(() => moveWeek(-1)),
  });

  // 숫자 미저장 가드 — unsent/invalid 만 등록. 저장 성공분은 조용히 해제.
  // 이탈-버림은 discard (F2 core discard() 자동 사용; 아래 syncServer 2곳은
  // 옮기기/버림-복원이라는 서버 쓰기 결과의 기준 이동이라 discard가 아니다).
  useDirtyEntry(
    "contact-metrics",
    metrics.dirty,
    () => metrics.flush(),
    () => discardUnsaved(metrics),
    "일별 기록 입력 (저장 안 됨)",
  );

  // 미등록 신규 슬롯 가드 — save-and-leave 는 완성분만 등록, 미완성은 머무름.
  useDirtyEntry(
    "contact-new-slots",
    newSlots.length > 0,
    async () => {
      for (const s of newSlots) {
        if (!slotComplete(s)) throw new Error("필수 입력이 빠진 미팅이 있어요. 카드를 채우거나 삭제해 주세요.");
      }
      for (const s of newSlots) {
        const ok = await registerSlot(s.tempId);
        if (!ok) throw new Error("미팅 등록에 실패했어요. 다시 시도해 주세요.");
      }
    },
    () => {
      const counts = new Map<Channel, number>();
      for (const s of newSlots) counts.set(s.channel, (counts.get(s.channel) ?? 0) + 1);
      setNewSlots([]);
      if (counts.size > 0 && dayQuery.data) {
        // 버린 슬롯의 H 복원 — 즉시 1회 전송(디바운스 없이), 실패는 다음 자동 저장에.
        const next = { ...metrics.draft };
        for (const [ch, n] of counts) {
          next[ch] = { ...next[ch], meetingReservation: Math.max(0, next[ch].meetingReservation - n) };
        }
        metrics.syncServer(next);
        void saveMetrics.mutateAsync({ date, channels: metricsSavePayload(next) }).catch(() => {});
      }
    },
    "미등록 미팅",
  );

  if (dayQuery.isLoading) return null; // 전역 오버레이가 처리
  if (dayQuery.isError) {
    return (
      <section className="px-4 pt-6">
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          불러오지 못했어요. 잠시 후 다시 시도해 주세요.
        </div>
      </section>
    );
  }
  if (!dayQuery.data) return null;

  const { courseStart } = dayQuery.data;
  const weekIndex = weekIndexOf(parseISO(date), parseISO(courseStart));
  const allSlots: Array<
    | { kind: "saved"; meeting: Meeting }
    | { kind: "new"; slot: NewSlot }
  > = [];
  for (const ch of CHANNEL_ORDER) {
    for (const m of savedByChannel[ch]) allSlots.push({ kind: "saved", meeting: m });
    for (const s of newSlotsForChannel(ch)) allSlots.push({ kind: "new", slot: s });
  }

  return (
    <>
      {deleteConfirm.element}
      {draftConfirm.element}
      <div className="mx-auto flex w-full justify-end px-4 py-2"><DeletedMeetings /></div>
      <TopHeader pageEmoji="📞" pageTitle="일별 기록" pageNavigation={DAILY_RECORD_TAB_OPEN ? <DbManagementTabs current="/contact" /> : undefined} />
      {/* 백그라운드 refetch 로 본문을 dim 하지 않는다 — 자동저장 invalidate 마다
          화면이 깜빡여 느리게 느껴진 원인. 초기 로딩은 전역 오버레이+조기 반환이 담당. */}
      <section className="px-4 pt-4 pb-6 pc:px-0"
      ><PageContainer width="fluid">
        {/* PC(1024+) 5:5 분할(belie 2026-10-09, 옛 1440+): 좌 날짜→채널→수치 입력 | 우 미팅 슬롯 목록.
            DOM 순서는 입력→목록 그대로라 모바일 stacked 순서·날짜→채널→입력
            워크플로·클릭 수 무변경. 목록은 unbounded 자연 스크롤. */}
        {weekQuery.data && <FirstStepTourOffer tour="contact" alreadyDone={weekFunnel.컨택진행 > 0} />}
        {weekQuery.data && !meetingsFromDbSheet && <FirstStepTourOffer tour="meeting" alreadyDone={weekFunnel.미팅예약 > 0} available={weekFunnel.컨택진행 > 0} />}
        <div className="pc:grid pc:grid-cols-2 pc:items-start pc:gap-4">
        <div className="min-w-0">
        <ChannelTabsAndPanel
          contextHeader={<div {...weekSwipe}><div className="flex items-center justify-between gap-2 px-3 pt-3"><span className="text-xs font-semibold text-slate-700">기록 날짜</span>
            {/* 혼용 기간 — 같은 날을 DB 목록 「오늘 활동」에서 연다(숫자·저장 칸이 같다). DB 목록이 없는 기수엔 없다. */}
            {meetingsFromDbSheet && <button type="button" onClick={() => saveThenNav(() => nextRouter.push(`/db-sheet?day=${date}`))} className="hit-44-y shrink-0 text-xs font-semibold text-blue-700 underline underline-offset-2 focus-visible:rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500">오늘 활동에서 열기</button>}
          </div><WeekHeader
            weekIndex={weekIndex}
            courseStart={courseStart}
            selectedDate={date}
            todayISO={TODAY_ISO}
            cohortName={undefined}
            standing={standing}
            countsByDay={countsByDay}
            onPrevWeek={() => saveThenNav(() => moveWeek(-1))}
            onNextWeek={() => saveThenNav(() => moveWeek(1))}
            onSelectDay={(d) => saveThenNav(() => setDate(d))}
            slideDir={slideDir}
          /></div>}
          active={activeChannel}
          draft={metrics.draft}
          date={date}
          inflowWaitBase={dayQuery.data?.inflowWaitBase ?? 0}
          savedInflow={dayQuery.data?.channels[activeChannel]?.inflow ?? 0}
          bannerStockBase={dayQuery.data?.bannerStockBase ?? 0}
          onSelectChannel={(channel) => {
            setActiveChannel(channel);
            try { sessionStorage.setItem("salespt-contact-channel", channel); } catch { /* Optional preference only. */ }
          }}
          onStep={step}
          onSetVal={setVal}
          highlightKey={highlightProduction ? "production" : undefined}
          meetingsFromDbSheet={meetingsFromDbSheet}
        />

        <div className="mb-3 rounded-xl border border-slate-200 bg-white px-3 py-2">
          <div className="mb-1 flex flex-wrap gap-x-3 text-xs text-slate-500">{standing ? "이번 주 합계" : "주차합계"} · 생산 {weekFunnel.생산} · 유입 {weekFunnel.유입} · {contactLabel} {weekFunnel.컨택진행} · 미팅예약 {weekFunnel.미팅예약}</div>
          <div className="hidden md:block"><WeeklyGoalSummary compact date={date} metrics={["inflow", "contacts"]} /></div>
        </div>
        <ContactSaveRow status={metrics.status} error={metrics.error} savedAt={metrics.savedAt}
          dirty={metrics.dirty} onSave={metrics.flush} onRetry={metrics.retry} />
        </div>
        <div className="min-w-0">
        <ContactDbLeads date={date} channel={activeChannel} />
        <MeetingSlotList
          slots={allSlots}
          reservationDate={date}
          onPatchSaved={handlePatchSavedMeeting}
          onRemoveSaved={handleRemoveSavedMeeting}
          onChangeNew={updateNewSlot}
          onRemoveNew={removeNewSlot}
          onRegisterNew={(tempId) => { void registerSlot(tempId); }}
          registeringIds={registering}
          registerErrors={registerErrors}
          onMove={newSlots.length > 0 ? () => setMoveOpen(true) : null}
          fromDbSheet={meetingsFromDbSheet}
        />
        </div>
        </div>
      </PageContainer>
      </section>

      {moveOpen && (
        <RecordMoveModal
          open
          fromDate={date}
          candidates={moveCandidates}
          draft={metrics.draft}
          onBack={() => setMoveOpen(false)}
          onDismiss={() => setMoveOpen(false)}
          saving={moving}
          error={moveError}
          incomplete={newSlots.some((s) => !slotComplete(s))}
          onApply={(d) => { void applyMove(d); }}
        />
      )}

      {receipt && <RecordMoveReceipt receipt={receipt} onClose={clearReceipt} />}

      {toast && (
        <AppToast staticNotice={staticNotice} raised>{toast}</AppToast>
      )}

      <ContactResultModals
        pickerMeetings={pickerMeetings}
        onPick={(m) => { setPickerMeetings(null); handleRemoveSavedMeeting(m); }}
        onPickerClose={() => setPickerMeetings(null)}
      />
    </>
  );
}
