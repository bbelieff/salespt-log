/** React Query 훅 — 조직 관리 화면(/api/org, 3단계 ADR-0046). 동작마다 서버가 새 화면 값을 돌려준다. */
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { orgPeriodPickKey as pickKey, orgPeriodPickParams, type OrgAction, type OrgActionResult, type OrgManageView, type OrgPeriodPick } from "@/types";
import { apiErrorMessage } from "@/lib/util/api-error-message";

const ROOT = ["org-manage"] as const;
const THIS_QUARTER: OrgPeriodPick = { quarter: 0 };
const qs = (org: string, pick: OrgPeriodPick = THIS_QUARTER) => {
  const p = orgPeriodPickParams(pick);
  if (org) p.set("org", org);
  const s = p.toString();
  return s ? `?${s}` : "";
};

async function readJson(res: Response): Promise<Record<string, unknown>> {
  return (await res.json().catch(() => ({}))) as Record<string, unknown>;
}

function failure(data: Record<string, unknown>, status: number): Error {
  return new Error(typeof data.message === "string" ? data.message : apiErrorMessage(data, status));
}

/** org = 마스터 관리자가 고른 조직 라벨(조직 관리자는 비워 두면 서버가 자기 조직). 기간 기본 = 이번 분기. */
export function useOrgManage(org = "", pick: OrgPeriodPick = THIS_QUARTER) {
  return useQuery({
    queryKey: [...ROOT, org, pickKey(pick)],
    queryFn: async (): Promise<OrgManageView> => {
      const res = await fetch(`/api/org${qs(org, pick)}`);
      const data = await readJson(res);
      if (!res.ok) throw failure(data, res.status);
      return data as unknown as OrgManageView;
    },
    // 분기를 바꾸는 동안 앞 화면을 그대로 둔다(빈 화면 깜빡임 없음).
    placeholderData: (prev) => prev,
    retry: false,
  });
}

/** 동작 하나 — 성공하면 서버가 준 새 화면 값으로 바꾼다. */
export function useOrgAction(org = "") {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (action: OrgAction): Promise<OrgActionResult> => {
      const res = await fetch(`/api/org${qs(org)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(action),
      });
      const data = await readJson(res);
      if (!res.ok) throw failure(data, res.status);
      return data as unknown as OrgActionResult;
    },
    // 동작 뒤 서버는 이번 분기 숫자로 답한다 — 이번 분기 캐시만 바꾸고 다른 기간은 다시 읽게 한다.
    onSuccess: ({ inviteUrl: _once, ...view }) => {
      const current = pickKey(THIS_QUARTER);
      qc.setQueryData([...ROOT, org, current], view);
      void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === ROOT[0] && q.queryKey[1] === org && q.queryKey[2] !== current });
    },
  });
}

/**
 * 조직원 기록 보기(보기 전용) — 서버가 대리 보기를 켜면 새 탭에 대시보드를 연다.
 * 탭은 누른 순간 먼저 연다(응답을 기다린 뒤 열면 팝업 차단에 막힌다). 탭을 못 열면 이 탭에서 연다.
 */
export async function openOrgMemberView(org: string, key: string): Promise<void> {
  const tab = window.open("", "_blank");
  try {
    const res = await fetch(`/api/org/view${qs(org)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key }),
    });
    const data = await readJson(res);
    if (!res.ok) throw failure(data, res.status);
  } catch (e) {
    tab?.close();
    throw e;
  }
  if (!tab) return window.location.assign("/dashboard");
  tab.opener = null;
  tab.location.href = "/dashboard";
}
