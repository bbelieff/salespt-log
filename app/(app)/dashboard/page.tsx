/** 대시보드: 공용 헤더 → 맨 위 요약 띠(.surface-hero: 진행 줄+기간 칩 / 재무 3종·PC 진행건) → 오늘 챙길 일(폭 전체) → 성과(목표·생산성) → 분석. 폰은 진행도 → 챙길 일 → 재무 순. SSOT: docs/design/components.md §8–9. */
"use client";
import PageContainer from "@/components/PageContainer";
import DashboardActionOverview from "@/components/dashboard/DashboardActionOverview";
import DashboardFollowUps from "@/components/dashboard/DashboardFollowUps";
import PushPrompt from "@/components/push/PushPrompt";
import CollapsibleGoalCard from "@/components/dashboard/CollapsibleGoalCard";
import "@/components/dashboard/dashboard-action-overview.css";

import { useMemo, useState } from "react";
import { courseWeeksForCohort } from "@/config/cohort-dates";
import { isOrgCohortLabel, type DashboardView, type OrgPeriodPick } from "@/types";
import OrgPeriodSelect from "@/components/org/OrgPeriodSelect";
import { todayKST, DAY_KO as KO_DAY } from "@/util/week";
import { computeCourseBanner } from "./_lib/course-banner";
import { useFollowUpMeetingResult } from "./_lib/useFollowUpMeetingResult";
import { useFollowUpLeadContact } from "./_lib/useFollowUpLeadContact";
import { useFollowUpStalledWork } from "./_lib/useFollowUpStalledWork";
import { useFollowUpTodo } from "./_lib/useFollowUpTodo";
import { useFollowUpPhones } from "./_lib/useFollowUpPhones";
import TopHeader from "@/components/TopHeader";
import { useMe } from "@/query/me-hook";
import { useDashboard } from "@/query/dashboard-hooks";
import DashboardProgressBanner from "@/components/dashboard/DashboardProgressBanner";
import DashboardShortcuts from "@/components/dashboard/DashboardShortcuts";
import BadgeChip from "@/components/badges/BadgeChip";
import DashboardFinance, { useFinancePeriodState } from "@/components/dashboard/DashboardFinance";
import { useDashboardWorkItems } from "@/components/dashboard/DashboardWorkStatus";
import PeriodPicker from "@/components/ui/PeriodPicker";
import MobileChartCarousel from "@/components/dashboard/MobileChartCarousel";
import FunnelChart from "@/components/dashboard/FunnelChart";
import WeeklyDualChart from "@/components/dashboard/WeeklyDualChart";
import ChannelPerformance from "@/components/dashboard/ChannelPerformance";
import DashboardSkeleton, { HeroFinanceSkeleton } from "@/components/dashboard/DashboardSkeleton";
import Link from 'next/link';
import FirstStepsCard from '@/components/onboarding/FirstStepsCard';
import {hasDashboardChartRecords} from '@/components/dashboard/chart-records';

/** 모바일 차트 카드: 다음 카드가 살짝 보이는 폭 + 한 장씩 멈춤. PC 는 그리드 칸(폭 자동). */
const CHART_SLIDE = "surface-panel min-w-0 shrink-0 basis-5/6 snap-start pc:shrink pc:basis-auto";
const CHART_LABELS = ["영업 퍼널", "주차 추이", "채널별 성과"] as const;

function fmtMD(iso: string): string {
  const [, m, d] = iso.split("-").map((s) => parseInt(s, 10));
  return `${m}/${d}`;
}

type OrgTrendPeriod = NonNullable<DashboardView["weeklyTrendPeriod"]>;

/** 상시형 조직 통계 기간 이름 — 「이번 분기」·「2분기」·「3/7~4/2」(ADR-0046). */
function orgWindowLabel(p: OrgTrendPeriod | undefined): string {
  if (!p || p.quarterNo === undefined) return "이번 분기";
  if (p.quarterNo === 0) return `${fmtMD(p.startISO)}~${fmtMD(p.endISO)}`;
  return p.quarterNo === p.currentQuarterNo ? "이번 분기" : `${p.quarterNo}분기`;
}


export default function DashboardPage() {
  // 원장 창 요약 = 비용 칸과 같은 기간·같은 계산(화석 B5). 아직 계산 전이면 서버 값으로.
  const me = useMe();
  // 상시형 조직(ADR-0044)은 수강 기간이 없다 — 숫자는 고른 기간(기본 이번 분기 12주, ADR-0046).
  const standing = isOrgCohortLabel(me.data?.cohort ?? "");
  const [orgPick, setOrgPick] = useState<OrgPeriodPick>({ quarter: 0 });
  const dash = useDashboard(standing ? orgPick : undefined);
  const orgPeriod = standing && dash.data?.weeklyTrendPeriod?.kind === "org" ? dash.data.weeklyTrendPeriod : undefined;

  const today = todayKST();
  const meetingResult = useFollowUpMeetingResult(today);
  const leadContact = useFollowUpLeadContact(JSON.stringify([me.data?.email,me.data?.cohort,me.data?.spreadsheetId]));
  const stalledWork = useFollowUpStalledWork();
  const todoWork = useFollowUpTodo();
  const phoneOf = useFollowUpPhones();
  const weeks = orgPeriod && dash.data ? dash.data.weeklyTrend.length : courseWeeksForCohort(me.data?.cohort);
  const windowLabel = standing ? orgWindowLabel(orgPeriod) : `${weeks}주 누적`;
  // 조직 기간 차트의 이번 주 칸(오늘이 든 금~목 주, 1부터) — 지난 기간이면 없음.
  const orgCurrentWeek = orgPeriod && dash.data
    ? dash.data.weeklyTrend.findIndex((p) => !!p.startISO && p.startISO <= today && today <= (p.endISO ?? "")) + 1 || undefined
    : undefined;

  // 진행도 라벨 — 더미 날짜 fallback 은 G5 가드 위반이라 제거(R4 W1-3).
  // ⚠️ 날짜가 없어도 **배너 자체는 렌더**한다(hasDates=false 로 진행도 줄만 숨김) — me 시트 read 가
  // 실패해도(200+빈문자열 강등, me.ts) 본문의 매출/비용과 경비장부 진입점은 유지한다.
  const banner = useMemo(() => computeCourseBanner({
    courseStartISO: me.data?.courseStartISO,
    graduationISO: me.data?.graduationISO,
    cohort: me.data?.cohort,
    todayISO: today,
    weeks,
  }), [me.data, today, weeks]);

  const graduated = banner.hasDates && banner.graduated;
  // A안(belie 2026-11-13): 기간 칩은 진행 줄 오른쪽(PC)·재무 칸 위(폰), 진행건은 PC 띠의 네 번째 칸 — 아래 진행건 판과 같은 조회.
  const financePeriod = useFinancePeriodState();
  const work = useDashboardWorkItems(today);

  // pc:min-h-0: short content must not force viewport height — the (app)
  // shell reserves no desktop tabbar space and page bottom padding stays small.
  return (
    <section className="min-h-screen bg-slate-50 pb-20 pc:min-h-0 pc:pb-6">
      <TopHeader pageEmoji="📊" pageTitle="대시보드" pageSubtitle={windowLabel} />

      <PageContainer width="fluid">

      {/* 한 줄 흐름(flex column) — 폰에서는 띠를 풀어 진행도 → 오늘 챙길 일 → 매출·비용 순으로 다시 놓는다(order, dashboard-action-overview.css). */}
      <div className="flex flex-col gap-4 p-3">
        {/* 화면 마감 v2 (belie 2026-11-10 승인 시안): 맨 위 요약 한 칸 — 진행도 + 매출·비용·영업이익을
            밝은 그라데이션 한 띠(.surface-hero)로 묶는다. 재무는 데이터가 오면 같은 띠 아래쪽에 붙는다.
            A안(belie 2026-11-13): PC 는 진행 줄 오른쪽에 기간 칩(두 줄), 재무는 네 칸(매출·비용·영업이익·진행건)+미리보기.
            할 일 구역 개편(belie 2026-11-24): 폰은 진행도 한 줄 띠와 「기간 칩 + 세 칸 숫자」 띠 둘로 갈라지고 그 사이에 「오늘 챙길 일」이 온다. PC 는 한 띠 그대로. */}
        <div className="dash-hero surface-hero" data-testid="dashboard-hero">
          <div role="group" aria-label={standing ? "오늘 날짜" : "오늘 날짜와 수강 진행"} className="dash-hero-progress surface-hero min-w-0">
            <DashboardProgressBanner
              hasDates={banner.hasDates}
              today={fmtMD(today)}
              weekday={KO_DAY[new Date(today + "T00:00").getDay()] ?? ""}
              currentWeek={banner.hasDates ? banner.currentWeek : 0}
              graduated={banner.hasDates ? banner.graduated : false}
              weeksAfterGraduation={banner.hasDates ? banner.weeksAfterGraduation : 0}
              progressPercent={banner.hasDates ? banner.progressPercent : 0}
              graduationISO={banner.hasDates ? banner.endISO : me.data?.graduationISO}
              badge={<BadgeChip variant="pill" />}
              standing={standing}
            />
          </div>
          {/* 폰 바로가기 4칸(belie 2026-12-08 목업 A) — 진행 띠 바로 밑. PC 는 사이드탭이 늘 보여 숨긴다. */}
          <DashboardShortcuts />
          {(dash.data || !dash.isError) && (
            <div className="dash-hero-money surface-hero min-w-0" data-tz-after="1">
              {dash.data && (
                <div role="group" aria-label="매출·비용 기간" data-testid="dashboard-period-chips"
                  className="flex flex-wrap items-center gap-1.5 px-3 pt-3 pc:ml-auto pc:justify-end pc:py-2 pc:pl-0">
                  <PeriodPicker
                    slidingIndicator
                    period={financePeriod.period}
                    from={financePeriod.from}
                    to={financePeriod.to}
                    onPeriod={financePeriod.setPeriod}
                    onFrom={financePeriod.setFrom}
                    onTo={financePeriod.setTo}
                  />
                </div>
              )}
              <div className={`dash-hero-finance px-3 pb-3 ${dash.data ? "pt-2" : "pt-3"} pc:border-t pc:border-slate-200/70 pc:pt-3`}>
                {dash.data ? (
                  <DashboardFinance
                    contractChannels={dash.data.contractChannels}
                    onRefreshChannels={dash.refetch}
                    channelsRefreshing={dash.isFetching}
                    periodState={financePeriod}
                    work={work}
                  />
                ) : <HeroFinanceSkeleton />}
              </div>
            </div>
          )}
        </div>

        {/* 에러 안내 — 500/404 에 무안내 빈 화면이던 부수결함 수리 (P1, 2026-07-28) */}
        {dash.isError && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-5 text-center">
            <p className="text-sm font-bold text-red-700">
              {dash.error instanceof Error && dash.error.message === "no_sheet"
                ? "이 계정은 개인 일지 시트가 없어요"
                : "데이터를 불러오지 못했어요"}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-red-600">
              {dash.error instanceof Error && dash.error.message === "no_sheet"
                ? "트레이너·미등록 계정은 대시보드를 볼 수 없어요. 관리 메뉴를 이용해 주세요."
                : "잠시 후 새로고침해 주세요. 계속되면 운영자에게 알려 주세요."}
            </p>
            {/* 탈출구 — R4 W1-2 로 시트 없는 등록 계정도 강등 없이 들어오게 됐다(루프 방지).
                그래서 이 카드가 종착지가 되면 안 된다: 기수 연결 화면으로 갈 길을 남긴다(적대리뷰 지적). */}
            {dash.error instanceof Error && dash.error.message === "no_sheet" && (
              <a
                href="/claim"
                className="mt-3 inline-block rounded-lg bg-neutral-900 px-3 py-2 text-xs font-bold text-white"
              >
                내 기수에 계정 연결하기
              </a>
            )}
          </div>
        )}

        {/* 로딩은 전역 오버레이(LoadingProvider)가 자동 표시 — 수동 렌더 제거.
            에러 안내는 상단 카드 1곳으로 통합 (P1 2026-07-28 — 이중 표시·상충 문구 제거). */}
        {/* 불러오는 동안 카드 자리를 먼저 잡아 둔다(belie 2026-10-09). */}
        {!dash.data && !dash.isError && <div className="dash-after"><DashboardSkeleton /></div>}
        {dash.data && (
          <>
            {/* 새 수강생 「첫걸음」(2026-11-11) — 처음 하는 일 일곱 가지, 다 하면 사라진다. */}
            <FirstStepsCard view={dash.data} />
            {/* 구역 아래 묶음의 data-tz-after 순번 = 할 일 구역 높이가 바뀌는 전환에서 함께 움직일 이름(dashboard-task-zone.css). 겹치면 안 된다. */}
            {/* 할 일 구역(2026-11-24) — 폭 전체. 관리자가 다른 사람 화면을 볼 때는 이 기기의 「오늘 N건 처리」를 세지 않는다. */}
            <DashboardFollowUps todayISO={today} trackHandled={Boolean(me.data?.email) && !me.data?.impersonating} handledScope={me.data?.email} renderInline={item => meetingResult.render(item) ?? leadContact.render(item) ?? stalledWork.render(item) ?? todoWork.render(item)} phoneOf={phoneOf} />
            {meetingResult.elements}{leadContact.elements}{stalledWork.elements}{todoWork.elements}
            <PushPrompt />
            {orgPeriod ? (
              <div className="dash-after flex flex-wrap items-center justify-between gap-2 px-1" data-tz-after="2">
                <h2 className="section-head">성과 <small className="text-xs font-medium text-slate-500">{windowLabel}</small></h2>
                <OrgPeriodSelect
                  view={{ orgStartISO: orgPeriod.orgStartISO ?? orgPeriod.startISO, quarterNo: orgPeriod.quarterNo ?? 0, currentQuarterNo: orgPeriod.currentQuarterNo ?? 1, periodFrom: orgPeriod.startISO, periodTo: orgPeriod.endISO }}
                  onPick={setOrgPick}
                  loading={dash.isFetching}
                />
              </div>
            ) : (
              <h2 className="section-head dash-after px-1" data-tz-after="2">성과 <small className="text-xs font-medium text-slate-500">{windowLabel}</small></h2>
            )}
            <div className="dash-after" data-tz-after="3">
              <DashboardActionOverview matrix={dash.data.channelMatrix} weeks={weeks} windowLabel={windowLabel}
                todayISO={today} courseStartISO={me.data?.courseStartISO} graduated={graduated} />
            </div>
            {/* [3] 매출·비용·영업이익(기간 선택, ADR-0034)은 맨 위 .surface-hero 띠로 옮겼다(화면 마감 v2).
                상세는 컬럼 클릭 시 행 아래 공용 패널(SSOT: docs/design/components.md §9-2). */}

            {hasDashboardChartRecords(dash.data) ? <div className="dash-after space-y-3 pc:grid pc:grid-cols-3 pc:items-stretch pc:gap-4 pc:space-y-0" data-tz-after="4">
              {/* 1024 미만: 차트 3종을 옆으로 넘기는 카드(인터랙션 ②, 2026-10-09). PC 는 래퍼가 풀려 그리드 칸 그대로. */}
              <MobileChartCarousel labels={dash.data.weeklyTrendPeriod?.kind === 'recent' ? ['영업 퍼널', '지난 8주간 추이', '채널별 성과'] : orgPeriod ? ['영업 퍼널', '주별 추이', '채널별 성과'] : CHART_LABELS}>
                <div className={CHART_SLIDE}><FunnelChart weeks={weeks} windowLabel={windowLabel} matrix={dash.data.channelMatrix} /></div>
                <div className={CHART_SLIDE}><WeeklyDualChart points={dash.data.weeklyTrend} period={dash.data.weeklyTrendPeriod} currentWeek={orgPeriod ? orgCurrentWeek : banner.hasDates && !banner.graduated ? banner.currentWeek : undefined} onRetry={() => { void dash.refetch(); }} /></div>
                <div className={CHART_SLIDE}>
                  <ChannelPerformance weeks={weeks} windowLabel={windowLabel}
                    costBreakdown={dash.data.costBreakdown}
                    matrix={dash.data.channelMatrix}
                  />
                </div>
              </MobileChartCarousel>
            </div> : <section className="dash-after surface-panel flex flex-wrap items-center justify-between gap-3" aria-label="영업 분석 시작하기" data-tz-after="4"><div><h2 className="text-sm font-bold text-slate-900">{dash.data.weeklyTrendPeriod?.kind === 'recent' ? '최근 8주간 분석할 영업 기록이 없어요' : orgPeriod ? '이 기간에 분석할 영업 기록이 없어요' : '아직 분석할 영업 기록이 없어요'}</h2><p className="mt-1 text-xs text-slate-600">DB를 등록하고 활동을 기록하면 퍼널·추이·채널별 성과가 표시됩니다.</p></div><Link href="/db-sheet" className="btn-depth-blue rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">DB 등록하기</Link></section>}
            {/* 수료생 모바일: 주간 목표는 맨 아래, 기본 접힘(belie 2026-11-05). PC 는 위 개요 자리. */}
            {graduated && <div className="dashboard-goals-bottom dash-after surface-panel" data-tz-after="5"><CollapsibleGoalCard layout="mobile" /></div>}
          </>
        )}
      </div>
      </PageContainer>
    </section>
  );
}
