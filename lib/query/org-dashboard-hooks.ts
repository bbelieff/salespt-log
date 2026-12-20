/** React Query 훅 — 조직 관리 「현황」 탭(/api/org/dashboard)과 「기록 보기」 띠의 사람 목록(/api/org/view, ADR-0046). */
"use client";

import { useQuery } from "@tanstack/react-query";
import { orgPeriodPickKey, orgPeriodPickParams, type OrgDashboardView, type OrgPeriodPick, type OrgViewPeople } from "@/types";
import { apiErrorMessage } from "@/lib/util/api-error-message";

const THIS_QUARTER: OrgPeriodPick = { quarter: 0 };

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(typeof data.message === "string" ? data.message : apiErrorMessage(data, res.status));
  return data as T;
}

const qs = (org: string, pick?: OrgPeriodPick) => {
  const p = pick ? orgPeriodPickParams(pick) : new URLSearchParams();
  if (org) p.set("org", org);
  const s = p.toString();
  return s ? `?${s}` : "";
};

/** org = 마스터 관리자가 고른 조직 라벨(조직 관리자는 비워 두면 서버가 자기 조직). 기간 기본 = 이번 분기. */
export function useOrgDashboard(org = "", pick: OrgPeriodPick = THIS_QUARTER) {
  return useQuery({
    queryKey: ["org-dashboard", org, orgPeriodPickKey(pick)],
    queryFn: () => getJson<OrgDashboardView>(`/api/org/dashboard${qs(org, pick)}`),
    // 분기를 바꾸는 동안 앞 화면을 그대로 둔다(빈 화면 깜빡임 없음).
    placeholderData: (prev) => prev,
    retry: false,
  });
}

/** 보기 띠 — 이전/다음·사람 바꾸기 목록. 띠를 열 때 한 번 읽는다. */
export function useOrgViewPeople() {
  return useQuery({
    queryKey: ["org-view-people"],
    queryFn: () => getJson<OrgViewPeople>("/api/org/view"),
    staleTime: 60_000,
    retry: false,
  });
}

/** 보기 띠에서 다른 사람으로 — 보던 화면(주소) 그대로 다시 읽는다. */
export async function switchOrgView(key: string): Promise<void> {
  const res = await fetch("/api/org/view", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ key }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    throw new Error(typeof data.message === "string" ? data.message : apiErrorMessage(data, res.status));
  }
  window.location.reload();
}
