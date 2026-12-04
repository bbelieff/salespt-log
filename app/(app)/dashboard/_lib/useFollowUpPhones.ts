"use client";
/**
 * 「오늘 챙길 일」 줄마다 통화 버튼(belie 2026-12-04 「모든 할 일에 통화 버튼」) — 줄의 업체 전화번호를 찾는다.
 * 번호는 DB관리시트 업체(leads)에만 있다. 연락 줄은 그 업체 번호, 미팅·진행건·할 일 줄은 업체명이 같은 DB 업체의 번호.
 * 업체명은 띄어쓰기·(주)·주식회사를 빼고 견준다. 같은 이름이 여럿이면 가장 최근에 바뀐(목록 앞쪽) 번호. 못 찾으면 버튼을 그리지 않는다.
 * 조회는 할 일 구역(useTodayFollowUps)과 같은 키를 enabled:false 로 읽기만 한다.
 */
import { useMemo } from "react";
import type { FollowUpItem } from "@/lib/analytics/dashboard-follow-ups";
import type { DbSheetLead } from "@/types/db-sheet";
import { useDbSheetLeads } from "@/query/db-sheet-hooks";

export const companyKey = (name: string) => name.replace(/\(주\)|㈜|주식회사|\s+/g, "").toLowerCase();

export function followUpPhoneLookup(leads: readonly Pick<DbSheetLead, "id" | "company" | "phone">[]): (item: FollowUpItem) => string | undefined {
  const byId = new Map<string, string>(), byName = new Map<string, string>();
  for (const lead of leads) {
    const phone = lead.phone.trim();
    if (!phone) continue;
    byId.set(`lead:${lead.id}`, phone);
    const key = companyKey(lead.company);
    if (key && !byName.has(key)) byName.set(key, phone);
  }
  return item => byId.get(item.key) ?? (item.key.startsWith("lead:") ? undefined : byName.get(companyKey(item.company)));
}

export function useFollowUpPhones() {
  const leads = useDbSheetLeads({ enabled: false });
  return useMemo(() => followUpPhoneLookup(leads.data?.leads ?? []), [leads.data]);
}
