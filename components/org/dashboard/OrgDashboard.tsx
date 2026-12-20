/**
 * OrgDashboard — 조직 관리 「현황」 탭(조직 관리자 대시보드, ADR-0046). 2026-12-20 belie 승인 목업 그대로.
 *
 * 머리줄(조직 이름·인원·탭) → 기간(분기 ‹ ›·직접 정하기)·보는 범위 칩·「화면 순서」 → PC 왼쪽 사람 목록 + 구역들.
 * 구역 순서·숨김은 이 기기에 저장(org-dash-order:v1). 주별 추이·채널별이 붙어 있으면 넓은 PC 에서 나란히.
 * 사람을 누르면 그 사람 기록을 보기 전용 새 탭으로(openOrgMemberView), 본인은 내 대시보드로. 숫자는 /api/org/dashboard.
 */
"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { formatCount } from "@/lib/format/money";
import { useOrgDashboard } from "@/query/org-dashboard-hooks";
import { openOrgMemberView } from "@/query/org-manage-hooks";
import type { OrgDashPerson, OrgPeriodPick } from "@/types";
import {
  defaultSectionPrefs,
  ORG_DASH_ORDER_KEY,
  parseSectionPrefs,
  peopleInScope,
  sameScope,
  scopeChips,
  serializeSectionPrefs,
  sumFunnel,
  sumRevenue,
  type OrgDashScope,
  type OrgDashSectionId,
  type OrgDashSectionPrefs,
} from "@/util/org-dashboard";
import OrgPeriodSelect from "../OrgPeriodSelect";
import OrgDashFunnelSection from "./OrgDashFunnel";
import { OrgDashChannels, OrgDashDepts, OrgDashTrend, OrgDashWeek } from "./OrgDashCharts";
import OrgDashOrderDialog from "./OrgDashOrderDialog";
import { OrgDashCare, OrgDashPeopleSection } from "./OrgDashPeople";
import { OrgDashRail, OrgDashStrip } from "./OrgDashRail";
import { FOCUS } from "./parts";

const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
const PAIR: ReadonlySet<OrgDashSectionId> = new Set(["trend", "channel"]);

function loadPrefs(): OrgDashSectionPrefs {
  try {
    return parseSectionPrefs(window.localStorage.getItem(ORG_DASH_ORDER_KEY));
  } catch {
    return defaultSectionPrefs();
  }
}

export default function OrgDashboard({
  org,
  pick,
  onPick,
  tabs,
  onManage,
}: {
  org: string;
  pick: OrgPeriodPick;
  onPick: (pick: OrgPeriodPick) => void;
  tabs: ReactNode;
  onManage: () => void;
}) {
  const q = useOrgDashboard(org, pick);
  const [scope, setScope] = useState<OrgDashScope>({ kind: "all" });
  const [prefs, setPrefs] = useState<OrgDashSectionPrefs>(defaultSectionPrefs);
  const [ordering, setOrdering] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // 저장된 순서는 브라우저에서만 읽는다(서버 그림과 어긋나지 않게 첫 그림 뒤에).
  useEffect(() => setPrefs(loadPrefs()), []);

  const view = q.data;
  const all = useMemo(() => view?.people ?? [], [view]);
  const chips = useMemo(() => scopeChips(all, view?.meKey ?? ""), [all, view?.meKey]);
  const active = chips.find((c) => sameScope(c.scope, scope)) ?? chips[0]!;
  const people = useMemo(() => peopleInScope(all, active.scope, view?.meKey ?? ""), [all, active.scope, view?.meKey]);

  function savePrefs(p: OrgDashSectionPrefs) {
    setPrefs(p);
    setOrdering(false);
    try {
      window.localStorage.setItem(ORG_DASH_ORDER_KEY, serializeSectionPrefs(p));
    } catch {
      setNotice("이 브라우저는 순서를 저장하지 못해요. 지금 화면에만 적용했어요.");
    }
  }

  async function openPerson(p: OrgDashPerson) {
    if (!p.connected) return;
    if (view && p.key === view.meKey) return window.location.assign("/dashboard");
    setNotice(null);
    try {
      await openOrgMemberView(org, p.key);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "기록을 열지 못했어요.");
    }
  }

  if (q.isPending) return <p className="py-10 text-center text-sm text-slate-600">불러오는 중…</p>;
  if (q.isError || !view) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {q.error instanceof Error ? q.error.message : "조직 현황을 불러오지 못했어요."}
        <button type="button" onClick={() => q.refetch()} className="ml-2 min-h-11 font-bold underline">
          다시 시도
        </button>
      </div>
    );
  }

  const { counts } = view;
  const weeks = Math.max(0, ...all.map((p) => p.weeks.length));
  const funnelAside = view.currentWeekNo > 0 ? `${view.currentWeekNo}주차까지` : `${md(view.periodFrom)} ~ ${md(view.periodTo)}`;
  const shown = prefs.order.filter((id) => !prefs.hidden.includes(id));

  const render = (id: OrgDashSectionId): ReactNode => {
    switch (id) {
      case "funnel":
        return <OrgDashFunnelSection funnel={sumFunnel(people)} revenue={sumRevenue(people)} people={people.length} aside={funnelAside} />;
      case "care":
        return <OrgDashCare people={people} today={view.todayISO} onOpen={openPerson} />;
      case "people":
        return <OrgDashPeopleSection people={people} meKey={view.meKey} today={view.todayISO} scopeLabel={active.label} onOpen={openPerson} />;
      case "week":
        return <OrgDashWeek people={people} weekFrom={view.weekFrom} weekTo={view.weekTo} today={view.todayISO} />;
      case "trend":
        return <OrgDashTrend people={people} weeks={weeks} currentWeekNo={view.currentWeekNo} />;
      case "channel":
        return <OrgDashChannels people={people} />;
      case "dept":
        return <OrgDashDepts people={people} scopeLabel={active.label} />;
    }
  };

  // 주별 추이·채널별이 이어서 오면 한 줄(넓은 PC 에서 나란히).
  const blocks: ReactNode[] = [];
  for (let i = 0; i < shown.length; i++) {
    const id = shown[i]!;
    const next = shown[i + 1];
    if (next && PAIR.has(id) && PAIR.has(next) && id !== next) {
      blocks.push(
        <div key={`${id}+${next}`} className="grid min-w-0 gap-4 pc:gap-6 wide:grid-cols-2">
          {render(id)}
          {render(next)}
        </div>,
      );
      i++;
    } else {
      blocks.push(<div key={id} className="min-w-0">{render(id)}</div>);
    }
  }

  return (
    <div className="flex flex-col gap-4 pc:gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-black leading-tight text-slate-900 pc:text-3xl">{view.orgName}</h1>
          <p className="mt-1 text-xs tabular-nums text-slate-600">
            조직 · {formatCount(counts.players)}명 · 연결 {formatCount(counts.connected)}명
            {counts.manageOnly > 0 ? ` · 관리만 ${formatCount(counts.manageOnly)}명` : ""}
            {counts.archived > 0 ? ` · 보관 ${formatCount(counts.archived)}명` : ""}
          </p>
        </div>
        {tabs}
      </div>

      {all.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
          <p className="text-sm font-bold text-slate-900">아직 숫자를 볼 조직원이 없어요.</p>
          <button type="button" onClick={onManage} className={`mt-3 min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-bold text-white hover:bg-blue-800 ${FOCUS}`}>
            사람 관리에서 인원 추가
          </button>
        </div>
      ) : (
        <>
          <OrgDashStrip people={all} meKey={view.meKey} today={view.todayISO} onOpen={openPerson} />

          <div className="flex flex-col gap-3 pc:flex-row pc:flex-wrap pc:items-start pc:gap-x-4">
            <OrgPeriodSelect view={view} onPick={onPick} loading={q.isPlaceholderData} />
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <div role="group" aria-label="보는 범위" className="-mx-4 flex min-w-0 flex-1 gap-2 overflow-x-auto px-4 pb-1 pc:mx-0 pc:flex-wrap pc:overflow-visible pc:px-0">
                {chips.map((c) => {
                  const on = sameScope(c.scope, active.scope);
                  return (
                    <button
                      key={c.label}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setScope(c.scope)}
                      className={`min-h-11 shrink-0 rounded-lg border px-3 text-xs tabular-nums ${FOCUS} ${
                        on ? "border-slate-900 bg-slate-900 font-bold text-white" : "border-slate-400 bg-white font-medium text-slate-900 hover:bg-slate-50"
                      }`}
                    >
                      {c.label} {formatCount(c.count)}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setOrdering(true)}
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-slate-400 bg-white px-3 text-xs font-bold text-slate-900 hover:bg-slate-50 ${FOCUS}`}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M8 4v16M8 4L4 8M8 4l4 4M16 20V4M16 20l-4-4M16 20l4-4" />
                </svg>
                화면 순서
              </button>
            </div>
          </div>

          {notice && (
            <div role="status" className="break-words rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
              {notice}
            </div>
          )}

          <div className="flex items-start gap-6">
            <OrgDashRail people={all} meKey={view.meKey} today={view.todayISO} onOpen={openPerson} onManage={onManage} />
            <div className={`flex min-w-0 flex-1 flex-col gap-4 pc:gap-6 ${q.isPlaceholderData ? "opacity-60" : ""}`} aria-busy={q.isPlaceholderData || undefined}>
              {blocks.length > 0 ? blocks : <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">모든 구역을 숨겼어요. 「화면 순서」에서 켜 주세요.</p>}
            </div>
          </div>
        </>
      )}

      {ordering && <OrgDashOrderDialog prefs={prefs} onSave={savePrefs} onClose={() => setOrdering(false)} />}
    </div>
  );
}
