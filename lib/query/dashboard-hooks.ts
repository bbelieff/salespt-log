/**
 * React Query 훅 — 대시보드 view.
 * 캐시: ['dashboard'](상시형 조직이 고른 기간은 ['dashboard', 기간]) — 5분 stale.
 */
"use client";

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { orgPeriodPickKey, orgPeriodPickParams, type DashboardView, type OrgPeriodPick } from "@/types";

async function fetchDashboard(pick?: OrgPeriodPick): Promise<DashboardView> {
  const q = pick ? orgPeriodPickParams(pick).toString() : "";
  const res = await fetch(q ? `/api/dashboard?${q}` : "/api/dashboard");
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `dashboard fetch ${res.status}`);
  }
  return (await res.json()) as DashboardView;
}

/** pick = 상시형 조직의 통계 기간(기본 이번 분기, ADR-0046). 기수는 비운다. 기간을 바꾸는 동안 앞 화면을 그대로 둔다. */
export function useDashboard(pick?: OrgPeriodPick): UseQueryResult<DashboardView> {
  const keyPart = pick && orgPeriodPickKey(pick) !== "q0" ? [orgPeriodPickKey(pick)] : [];
  return useQuery({
    queryKey: ["dashboard", ...keyPart],
    queryFn: () => fetchDashboard(keyPart.length ? pick : undefined),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    placeholderData: pick ? (prev) => prev : undefined,
  });
}
