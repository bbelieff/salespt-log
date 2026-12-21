// 조직 관리(새 조직 도입 3단계, ADR-0046) 화면 확인 — 실제 컴포넌트 + 합성 API(이름·숫자 모두 지어낸 값).
// ?view=home(현황|사람 관리 탭, 조직 관리자) · home&master=1 · home&empty=1 · manage · manage&master=1 · join-out · join-in · join-err · dash · banner
import React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import OrgManageView from "@/components/org/OrgManageView";
import OrgHome from "@/components/org/OrgHome";
import PageContainer from "@/components/PageContainer";
import OrgJoinCard from "@/components/org/OrgJoinCard";
import OrgViewOnlyBanner from "@/components/org/OrgViewOnlyBanner";
import OrgPeriodSelect from "@/components/org/OrgPeriodSelect";
import WeeklyDualChart from "@/components/dashboard/WeeklyDualChart";
import { orgPeriodWindow, periodWeekCount } from "@/config/cohort-dates";
import type { DashboardView, OrgPeriodPick } from "@/types";

Object.assign(window, { __fixtureNavigate: (path: string) => location.assign(path) });
const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
const q = new URLSearchParams(location.search);
const TODAY = "2026-12-17";
const ORG_START = "2026-06-12"; // 3분기 11/27~2/18

function Dash() {
  const [pick, setPick] = React.useState<OrgPeriodPick>({ quarter: 0 });
  const w = orgPeriodWindow(ORG_START, TODAY, pick);
  if ("error" in w) return <p>{w.error}</p>;
  const weeks = periodWeekCount(w.startISO, w.endISO);
  const points = Array.from({ length: weeks }, (_, i) => {
    const s = new Date(Date.parse(w.startISO) + i * 7 * 86400000).toISOString().slice(0, 10);
    const e = new Date(Date.parse(w.startISO) + (i * 7 + 6) * 86400000).toISOString().slice(0, 10);
    return { 주차: i + 1, startISO: s, endISO: e < w.endISO ? e : w.endISO, 계약수: (i * 3) % 5, 활동량: 40 + ((i * 37) % 90) };
  });
  const period: DashboardView["weeklyTrendPeriod"] = { kind: "org", startISO: w.startISO, endISO: w.endISO, status: "available", quarterNo: w.quarterNo, currentQuarterNo: w.currentQuarterNo, orgStartISO: ORG_START };
  const current = points.findIndex((p) => p.startISO <= TODAY && TODAY <= p.endISO) + 1 || undefined;
  return (
    <div className="flex flex-col gap-4 p-3">
      {/* app/(app)/dashboard/page.tsx 의 「성과」 줄과 같은 마크업 */}
      <div className="dash-after flex flex-wrap items-start justify-between gap-2 px-1">
        <h2 className="section-head">성과</h2>
        <OrgPeriodSelect view={{ orgStartISO: ORG_START, quarterNo: w.quarterNo, currentQuarterNo: w.currentQuarterNo, periodFrom: w.startISO, periodTo: w.endISO }} onPick={setPick} />
      </div>
      <div className="surface-panel min-w-0 pc:max-w-md">
        <WeeklyDualChart points={points} period={period} currentWeek={current} />
      </div>
    </div>
  );
}

function Fixture() {
  const view = q.get("view") ?? "manage";
  if (view === "dash") return <Dash />;
  if (view === "banner") return <><OrgViewOnlyBanner name="남궁가나다라" /><p className="p-4 text-sm">본문</p></>;
  if (view.startsWith("join")) {
    const state = view === "join-err"
      ? { kind: "error" as const, reason: (q.get("reason") ?? "invalid") as "invalid" | "taken" | "archived" }
      : { kind: "invite" as const, orgName: "한빛영업본부 수도권동부지사", name: "남궁가나다라", email: view === "join-in" ? "very.long.synthetic.address.for.layout@example.test" : null };
    return <main className="flex min-h-dvh items-center justify-center bg-slate-50 p-6"><OrgJoinCard state={state} onConnect={() => {}} onSwitchAccount={() => {}} /></main>;
  }
  const org = q.get("master") ? "한빛영업(조직)" : undefined;
  // app/(app)/org/page.tsx 와 같은 폭(wide)
  if (view === "home") return <PageContainer width="wide" className="px-4 py-5"><OrgHome org={org} /></PageContainer>;
  return <section className="mx-auto max-w-2xl px-4 py-5"><OrgManageView org={org} /></section>;
}

createRoot(document.getElementById("root")!).render(<QueryClientProvider client={client}><Fixture /></QueryClientProvider>);
