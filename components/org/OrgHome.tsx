/**
 * OrgHome — 조직 관리 화면 뼈대(ADR-0046). 「현황」(조직 관리자 대시보드, 기본) | 「사람 관리」(OrgManageView) 두 탭.
 * 두 탭이 같은 기간(pick)을 쓴다 — 현황에서 고른 분기가 사람 관리 숫자에도 그대로.
 * /org(조직 관리자)·/admin/org(마스터 관리자, org = 조직 라벨)가 같이 쓴다.
 */
"use client";

import { useState } from "react";
import type { OrgPeriodPick } from "@/types";
import OrgDashboard from "./dashboard/OrgDashboard";
import OrgManageView from "./OrgManageView";

type Tab = "dash" | "manage";

const TABS: { id: Tab; label: string }[] = [
  { id: "dash", label: "현황" },
  { id: "manage", label: "사람 관리" },
];

function OrgTabs({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  return (
    <nav aria-label="조직 관리 화면" className="grid w-full grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1 sm:w-auto">
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-current={tab === t.id ? "page" : undefined}
          onClick={() => onTab(t.id)}
          className={`min-h-10 rounded-lg px-5 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
            tab === t.id ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          {t.label}
        </button>
      ))}
    </nav>
  );
}

export default function OrgHome({ org = "" }: { org?: string }) {
  const [tab, setTab] = useState<Tab>("dash");
  const [pick, setPick] = useState<OrgPeriodPick>({ quarter: 0 });
  const tabs = <OrgTabs tab={tab} onTab={setTab} />;
  return tab === "dash" ? (
    <OrgDashboard org={org} pick={pick} onPick={setPick} tabs={tabs} onManage={() => setTab("manage")} />
  ) : (
    <OrgManageView org={org} pick={pick} onPick={setPick} tabs={tabs} />
  );
}
