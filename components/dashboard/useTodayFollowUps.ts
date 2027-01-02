"use client";
/** 「오늘 챙길 일」 조회·집계 단일 진입점 — 대시보드 카드와 우하단 빠른 보기가 같은 쿼리 캐시를 공유한다. */
import { useEffect, useMemo, useState } from "react";
import { useContractPayments } from "@/query/contract-payment-hooks";
import { useAllTodos } from "@/query/todos-hooks";
import { useFollowUpMeetings } from "@/query/follow-up-hooks";
import { isDbSheetUnsupported, useDbSheetLeads } from "@/query/db-sheet-hooks";
import { nowKSTClock, summarizeFollowUps } from "@/lib/analytics/dashboard-follow-ups";

const DASHBOARD_STALE_MS = 5 * 60_000;

/** enabled=false 면 조회하지 않는다(빠른 보기의 지연 시작). background=true 면 전역 로딩 팝업에서 뺀다. */
export function useTodayFollowUps(todayISO: string, opts: { enabled?: boolean; background?: boolean } = {}) {
  const enabled = opts.enabled ?? true;
  // 당일 미팅은 시작 3시간 뒤부터 「결과 입력」 — 화면을 켜 둔 채로도 넘어가도록 5분마다 시각을 갱신한다.
  const [clock, setClock] = useState(() => nowKSTClock());
  useEffect(() => { const t = setInterval(() => setClock(nowKSTClock()), 5 * 60_000); return () => clearInterval(t); }, []);
  const contracts = useContractPayments(opts);
  const todos = useAllTodos(opts);
  const primaryDone = enabled && !contracts.isPending && !todos.isPending;
  const meetings = useFollowUpMeetings(todayISO, { enabled: primaryDone, staleTime: DASHBOARD_STALE_MS });
  const leads = useDbSheetLeads({ enabled: primaryDone, staleTime: DASHBOARD_STALE_MS, background: true });
  const dbHidden = isDbSheetUnsupported(leads.error);
  const dbFailed = leads.isError && !dbHidden;
  const workFailed = contracts.isError || todos.isError;
  const summary = useMemo(() => summarizeFollowUps({
    contracts: workFailed ? undefined : contracts.data?.rows ?? [],
    todos: workFailed ? undefined : todos.data?.todos ?? [],
    // 다시 읽기만 실패했으면 앞서 읽은 미팅을 그대로 둔다 — 빼면 줄 안에 펼친 입력칸이 적던 글째 사라진다.
    meetings: meetings.data?.meetings ?? (meetings.isError ? undefined : []),
    leads: dbFailed || dbHidden ? undefined : leads.data?.leads,
  }, todayISO, clock), [workFailed, contracts.data, todos.data, meetings.isError, meetings.data, dbFailed, dbHidden, leads.data, todayISO, clock]);
  const loading = contracts.isPending || todos.isPending || meetings.isPending || leads.isPending;
  // partial = 서버가 미팅을 다 못 읽었다(장부 대신 시트로 읽어 미팅 뒤의 할 일이 빠졌다).
  const meetingsShort = meetings.isError || Boolean(meetings.data?.partial);
  const anyFailure = workFailed || meetingsShort || dbFailed;
  const allFailed = workFailed && meetings.isError && (dbFailed || dbHidden);
  // 계약·할 일·미팅·DB 기록이 하나도 없는 계정(새 수강생) — 할 일 구역이 「모두 끝냄」 대신 DB 등록 안내를 보인다.
  const hasRecords = Boolean(contracts.data?.rows.length || todos.data?.todos.length || meetings.data?.meetings.length || leads.data?.leads.length);
  const retry = () => {
    if (contracts.isError) void contracts.refetch();
    if (todos.isError) void todos.refetch();
    if (meetingsShort) void meetings.refetch();
    if (dbFailed) void leads.refetch();
  };
  return { summary, loading, anyFailure, allFailed, hasRecords, retry };
}
