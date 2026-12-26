/**
 * React Query 훅 — 컨택탭 데이터 페칭/뮤테이션.
 *
 * 캐시 키:
 *   - ['day', date]            → ContactDayView
 *
 * ⚠️ 중요: mutation 훅은 stateless (date를 hook 인자로 받지 않음).
 * date는 mutateAsync 호출 시 인자로 전달.
 *   - 이전: useSaveMetrics(date) → mutationFn이 date를 클로저로 캡처 →
 *           re-render 시 새 date로 갱신되어 race condition 발생
 *           (4/29 등록 중 5/1 navigate 시 5/1 row에 4/29 draft 저장됨)
 *   - 현재: useSaveMetrics() → mutateAsync({date, channels}) → 호출 시점의
 *           date가 그대로 mutationFn에 전달되어 closure stale 없음
 */
"use client";

import { patchInPlace, patchMeetingView, touchesContracts } from "./meeting-cache";
import {
  useMutation,
  useQuery,
  useQueries,
  useQueryClient,
  type QueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import type { Channel, Meeting } from "@/types";
import type {
  CalendarMonthView,
  ChannelDailyRowMetrics,
  ContactDayView,
  ScheduleWeekView,
} from "@/service";
import { track, EVENTS } from "@/analytics";
import { leadsPickerKey } from "./db-hooks";
import { cpKey } from "./contract-payment-hooks";

// ── 키 ────────────────────────────────────────────────────────
export const dayKey = (date: string) => ["day", date] as const;
export const weekKey = (weekStart: string) => ["week", weekStart] as const;
export const monthKey = (yyyyMM: string) => ["month", yyyyMM] as const;

// ── 페치 헬퍼 ─────────────────────────────────────────────────
async function fetchJSON<T>(
  input: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === "string" ? data.error : `HTTP ${res.status}`,
    );
  }
  return data as T;
}

// ── 쿼리 ──────────────────────────────────────────────────────
export function useDay(date: string): UseQueryResult<ContactDayView> {
  return useQuery({
    queryKey: dayKey(date),
    queryFn: () => fetchJSON<ContactDayView>(`/api/daily/${date}`),
    enabled: !!date,
    // 2026-05-17: 주차 스와이프 시 깜빡임 제거 — 이전 데이터 유지 후 새 데이터로 swap.
    placeholderData: (prev) => prev,
    // 2026-06: /contact↔/calendar 빠른 전환 시 60s 내 재요청 억제 → 시트 read 폭주(429)
    // 차단. 저장 등 뮤테이션은 invalidateQueries 로 즉시 재요청되므로 신선도 보존.
    staleTime: 60_000,
    // BBE-242 처방4(2026-08-27): 기본 gcTime(5분)이면 5분+ 자리비움 후 리마운트 시
    // 캐시가 완전히 비어 로딩부터 다시 시작 — 10분으로 올려 stale-즉시표시+백그라운드
    // 갱신 창을 넓힌다. invalidateQueries 는 gcTime 과 무관하게 즉시 재요청시키므로
    // 뮤테이션 후 신선도는 그대로 보존.
    gcTime: 10 * 60_000,
  });
}

/** 일정·계약 탭 — 한 주(7일) 미팅 (미팅날짜 기준). */
export function useWeekMeetings(
  weekStart: string,
): UseQueryResult<ScheduleWeekView> {
  return useQuery({
    queryKey: weekKey(weekStart),
    queryFn: () =>
      fetchJSON<ScheduleWeekView>(`/api/meetings/week/${weekStart}`),
    enabled: !!weekStart,
    // 2026-05-17: 동일 — 주차 이동 시 빈 화면 방지.
    placeholderData: (prev) => prev,
    staleTime: 60_000, // 2026-06: 화면 전환 read 폭주 억제 (뮤테이션은 invalidate).
    gcTime: 10 * 60_000, // BBE-242 처방4 — useDay 주석 참고.
  });
}

/** 캘린더 탭 — 한 달 미팅 (yyyy-MM, 미팅날짜 기준, 읽기 전용). */
export function useMonthMeetings(
  yyyyMM: string,
): UseQueryResult<CalendarMonthView> {
  return useQuery({
    queryKey: monthKey(yyyyMM),
    queryFn: () =>
      fetchJSON<CalendarMonthView>(`/api/meetings/month/${yyyyMM}`),
    enabled: !!yyyyMM,
    staleTime: 60_000, // 2026-06: 캘린더↔컨택 전환 read 폭주 억제 (뮤테이션은 invalidate).
    gcTime: 10 * 60_000, // BBE-242 처방4 — useDay 주석 참고.
  });
}

export interface MonthsMeetingsOptions {
  /** 대시보드: 계약·할 일 조회가 끝난 뒤에만 읽는다(첫 화면 조회 몰림 완화). */
  enabled?: boolean;
  /** 대시보드 관찰자는 5분 — 미팅 뮤테이션의 ['month'] 무효화로만 갱신한다. */
  staleTime?: number;
}

export interface MonthsMeetingsResult {
  /** 모든 달을 받았을 때만 채운다(일부만 받은 목록으로 셈하지 않게). 응답 모양이 어긋나도 빈 배열로 읽는다. */
  meetings: Meeting[] | undefined;
  isPending: boolean;
  isError: boolean;
  /** 실패한 달만 다시 읽는다. */
  refetchFailed: () => void;
}

/** 여러 날의 일별 숫자 — useDay 와 같은 캐시 키라 그날 화면과 요청을 나눠 쓴다(DB 목록 「오늘 활동」 이번 주 칸). 미래 날은 묻지 않는다. */
export function useDays(dates: readonly string[]): (ContactDayView | undefined)[] {
  return useQueries({
    queries: dates.map((date) => ({
      queryKey: dayKey(date),
      queryFn: () => fetchJSON<ContactDayView>(`/api/daily/${date}`),
      enabled: !!date,
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      meta: { background: true },
    })),
    combine: (results) => results.map((r) => r.data),
  });
}

type MonthQueryResult ={ data?: Partial<CalendarMonthView>; isPending: boolean; isError: boolean; refetch: () => Promise<unknown> };

/** 모듈 상수(참조 고정) — useQueries 가 결과가 바뀔 때만 다시 계산한다. */
function combineMonths(results: MonthQueryResult[]): MonthsMeetingsResult {
  const complete = results.every((r) => r.data);
  return {
    meetings: complete
      ? results.flatMap((r) => (r.data?.daysByMeetingDate ?? []).flatMap((day) => day?.meetings ?? []))
      : undefined,
    isPending: results.some((r) => r.isPending),
    isError: results.some((r) => r.isError),
    refetchFailed: () => results.forEach((r) => { if (r.isError) void r.refetch(); }),
  };
}

// 수납 탭(useDailyRevenue / useSaveDailyRevenue / paymentKey)은
// PR #38·39·40에서 contract-payment로 모델 재정의되어 폐기됨.
// 새 훅: lib/query/contract-payment-hooks.ts

// ── Mutation 입력 타입 ────────────────────────────────────────
export interface SaveMetricsArgs {
  date: string;
  channels: Partial<Record<Channel, ChannelDailyRowMetrics>>;
}
export interface AppendMeetingArgs {
  date: string; // 캐시 invalidate용 (현재 view date)
  meeting: Meeting;
}
export interface PatchMeetingArgs {
  /** 컨택탭 캐시 invalidate용 (현재 view date). 일정·계약 탭에서 호출 시 빈 문자열 가능. */
  date: string;
  /** 일정·계약 탭 캐시 invalidate용 (선택). 컨택탭에서 호출 시 미설정 OK. */
  weekStart?: string;
  id: string;
  partial: Partial<Omit<Meeting, "id">>;
}
export interface RemoveMeetingArgs {
  date: string;
  weekStart?: string;
  id: string;
}

// ── 뮤테이션 ──────────────────────────────────────────────────
/**
 * 백그라운드 자동저장 opt-in — silent === true 일 때만 LoadingProvider 차단
 * 오버레이에서 제외(meta.silent). 기본값(미지정)은 기존 차단 표시 그대로.
 * 컨택 수치·미팅 자동저장 호출자만 opt-in, 생성/등록/삭제/옮기기·타 페이지는 기본값.
 */
export interface SilentAutosaveOpt {
  silent?: boolean;
}

const silentMeta = (opts?: SilentAutosaveOpt) =>
  opts?.silent === true ? { silent: true } : undefined;

/**
 * 미팅이 바뀌면 함께 달라지는 캐시 — 캘린더·대시보드 「오늘 챙길 일」의 월 미팅(['month'])과
 * 계약 목록(cpKey: 계약↔예약 되돌림·삭제·케이스 되살리기가 02 행을 cascade 로 바꾼다).
 * 예전 ['payments'] 키는 어떤 쿼리도 쓰지 않는 죽은 키였다(2026-10-12 정리).
 */
function invalidateMeetingDerived(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ["month"] });
  qc.invalidateQueries({ queryKey: ["meeting-follow-ups"] });
  qc.invalidateQueries({ queryKey: cpKey() });
}

/**
 * 숫자를 어느 화면에서 저장했나 — 일별 기록 탭을 빼기 전 혼용 기간(belie 2026-12-07)에
 * 「일별 기록에서 아직 저장하는 사람이 있나」를 이벤트로 센다. 저장 내용·주소는 같다.
 */
export type MetricsSaveSource = "daily-record" | "today-activity";

export function useSaveMetrics(opts?: SilentAutosaveOpt & { source?: MetricsSaveSource }) {
  const qc = useQueryClient();
  return useMutation({
    meta: silentMeta(opts),
    mutationFn: ({ date, channels }: SaveMetricsArgs) =>
      fetchJSON<{ ok: true; directProductionHold?: boolean }>(`/api/daily/${date}`, {
        method: "POST",
        body: JSON.stringify(channels),
      }),
    onSuccess: (_, { date, channels }) => {
      track(EVENTS.METRICS_SAVED, {
        channel_count: Object.keys(channels ?? {}).length,
        source: opts?.source,
      });
      qc.invalidateQueries({ queryKey: dayKey(date) });
    },
  });
}

/** 기록 옮기기 — 하루치 지표를 다른 날짜·채널로. 미팅 행 이동은 별도 PATCH.
 *  양쪽 날짜 캐시를 모두 무효화해야 옮긴 결과가 두 화면에 함께 보인다. */
export interface MoveMetricsArgs {
  from: { date: string; channel: Channel; metrics?: ChannelDailyRowMetrics };
  to: { date: string; channel: Channel; metrics?: ChannelDailyRowMetrics };
  deltas: { inflow?: number; contactProgress?: number };
}
export interface MoveMetricsResult {
  ok: true;
  from: ChannelDailyRowMetrics;
  to: ChannelDailyRowMetrics;
  applied: { inflow?: number; contactProgress?: number };
}
export function useMoveDailyMetrics() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: MoveMetricsArgs) =>
      fetchJSON<MoveMetricsResult>(`/api/daily/move`, {
        method: "POST",
        body: JSON.stringify(args),
      }),
    onSuccess: async (_, { from, to }) => {
      // 완료창을 열기 전에 양쪽 날짜·주차가 최신 카드와 숫자를 함께 갖게 한다.
      await Promise.all([
        qc.invalidateQueries({ queryKey: dayKey(from.date) }),
        ...(to.date !== from.date ? [qc.invalidateQueries({ queryKey: dayKey(to.date) })] : []),
        qc.invalidateQueries({ queryKey: ["week"] }),
      ]);
    },
  });
}

export function useAppendMeeting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ meeting }: AppendMeetingArgs) =>
      fetchJSON<{ ok: true; id: string }>(`/api/meeting`, {
        method: "POST",
        body: JSON.stringify(meeting),
      }),
    onSuccess: (_, { date, meeting }) => {
      track(EVENTS.MEETING_BOOKED, {
        cross_day: Boolean(meeting.미팅날짜 && meeting.미팅날짜 !== date),
      });
      qc.invalidateQueries({ queryKey: dayKey(date) });
      if (meeting.미팅날짜 && meeting.미팅날짜 !== date) {
        qc.invalidateQueries({ queryKey: dayKey(meeting.미팅날짜) });
      }
      // 2026-05-19 fix: 일정탭 week view 도 invalidate — 추가미팅이 일정탭에
      // 안 보이던 버그. weekStart 계산 없이 전체 week 무효화.
      qc.invalidateQueries({ queryKey: ["week"] });
      invalidateMeetingDerived(qc);
      // 발굴 피커: 이 미팅이 발굴을 소비했을 수 있음 → matched 재계산(전환된 발굴 숨김, KPI-④).
      qc.invalidateQueries({ queryKey: leadsPickerKey() });
    },
  });
}

export function usePatchMeeting(opts?: SilentAutosaveOpt) {
  const qc = useQueryClient();
  return useMutation({
    meta: silentMeta(opts),
    mutationFn: ({ id, partial }: PatchMeetingArgs) =>
      fetchJSON<{ ok: true }>(`/api/meeting/${id}`, {
        method: "PATCH",
        body: JSON.stringify(partial),
      }),
    // 저장 누르는 순간 화면부터 바꾼다(./meeting-cache) — 서버·다시 읽기를 기다리지 않게(2026-12-18).
    onMutate: async ({ id, partial }) => {
      if (!patchInPlace(partial)) return { snapshot: [] as Array<[readonly unknown[], unknown]> };
      const keys = [["week"], ["day"], ["month"]];
      await Promise.all(keys.map((queryKey) => qc.cancelQueries({ queryKey })));
      const snapshot: Array<[readonly unknown[], unknown]> = [];
      for (const queryKey of keys)
        for (const [key, data] of qc.getQueriesData({ queryKey })) {
          const next = patchMeetingView(data, id, partial);
          if (next === data) continue;
          snapshot.push([key, data]);
          qc.setQueryData(key, next);
        }
      return { snapshot };
    },
    onError: (_e, _v, ctx) => {
      for (const [key, data] of ctx?.snapshot ?? []) qc.setQueryData(key, data);
    },
    onSuccess: (_, { date, weekStart, partial }) => {
      track(EVENTS.MEETING_UPDATED);
      if (date) qc.invalidateQueries({ queryKey: dayKey(date) });
      if (weekStart) qc.invalidateQueries({ queryKey: weekKey(weekStart) });
      qc.invalidateQueries({ queryKey: ["month"] });
      qc.invalidateQueries({ queryKey: ["meeting-follow-ups"] });
      // 계약 목록·발굴 피커는 그 칸이 바뀔 때만(계약 연결·수임비·메모·업체정보 / 업체명) — 메모·장소만 고치면 다시 읽지 않는다.
      if (touchesContracts(partial)) qc.invalidateQueries({ queryKey: cpKey() });
      if ("업체명" in partial || "미팅날짜" in partial) qc.invalidateQueries({ queryKey: ["todos"] }); // 계약 할 일도 새 이름·날짜로 옮겨진다
      if ("업체명" in partial || "상태" in partial) qc.invalidateQueries({ queryKey: leadsPickerKey() });
    },
  });
}

export interface RevertMeetingArgs {
  /** 일정·계약 탭 캐시 invalidate */
  weekStart?: string;
  /** 컨택탭 캐시 invalidate (선택) */
  date?: string;
  id: string;
}

/**
 * 미팅 결과 되돌리기 (2026-05-17 [2a]).
 * 서버에서 상태별 cascade 수행 → 응답으로 cascade 요약 반환 (UI 토스트용).
 */
export function useRevertMeeting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: RevertMeetingArgs) =>
      fetchJSON<{ ok: true; status: string; cascade: string }>(
        `/api/meeting/${id}/revert`,
        { method: "POST" },
      ),
    onSuccess: (_, { date, weekStart }) => {
      track(EVENTS.MEETING_REVERTED);
      if (date) qc.invalidateQueries({ queryKey: dayKey(date) });
      if (weekStart) qc.invalidateQueries({ queryKey: weekKey(weekStart) });
      invalidateMeetingDerived(qc); // 상태별 cascade(계약 행 삭제 등) — 수납·캘린더·대시보드
      // 되돌리기=미팅 소비 취소 → 발굴 matched 재계산(재선택 가능하게, KPI-④ 대칭).
      qc.invalidateQueries({ queryKey: leadsPickerKey() });
    },
  });
}

/** 케이스 종료 되살리기 (2026-05-19) — 자식 추가미팅 삭제. */
export function useReviveCaseClosure() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: { id: string; weekStart?: string }) =>
      fetchJSON<{ ok: true; cascade: string; childId: string | null }>(
        `/api/meeting/${id}/revive-case`,
        { method: "POST" },
      ),
    onSuccess: () => {
      track(EVENTS.CASE_REVIVED);
      qc.invalidateQueries({ queryKey: ["week"] });
      invalidateMeetingDerived(qc);
      // 자식 미팅 삭제=소비 취소 가능 → 발굴 matched 재계산(KPI-④ 대칭).
      qc.invalidateQueries({ queryKey: leadsPickerKey() });
    },
  });
}

export function useRemoveMeeting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: RemoveMeetingArgs) =>
      fetchJSON<{ ok: true }>(`/api/meeting/${id}`, { method: "DELETE" }),
    onSuccess: (_, { date }) => {
      track(EVENTS.MEETING_REMOVED);
      qc.invalidateQueries({ queryKey: dayKey(date) });
      qc.invalidateQueries({ queryKey: ["week"] });
      // 02 계약수납관리 cascade (PR #241) 후 수납탭·캘린더/대시보드도 무효화.
      invalidateMeetingDerived(qc);
      // 미팅 삭제=발굴 소비 취소 → matched 재계산(전환됐던 발굴 재선택 가능, KPI-④ 대칭).
      qc.invalidateQueries({ queryKey: leadsPickerKey() });
    },
  });
}

/** 확인창에서 예약일이 아니라 실제 미팅 예정 주를 조회한다. */
export function useMeetingScheduleWeeks(weeks: string[], enabled: boolean) {
  return useQueries({ queries: weeks.map((week) => ({
    queryKey: weekKey(week),
    queryFn: () => fetchJSON<ScheduleWeekView>(`/api/meetings/week/${week}`),
    enabled,
    staleTime: 0,
  })) });
}
