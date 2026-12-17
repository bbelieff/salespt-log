"use client";
import "./weekly-goals-flow.css";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Target, ChevronRight, ChevronLeft, ChevronUp } from "lucide-react";
import { useGuardedRouter } from "@/components/DirtyGuard";
import { GOAL_KEYS, type GoalKey } from "@/types/weekly-goals";
import { addDays, fmtISO, friOf, parseISO, todayKST } from "@/util/week";
import { goalReturnTarget } from "@/util/weekly-goal-navigation";
import { useGoalView } from "@/components/weekly-goals/client";
import GoalCompactMetrics from "@/components/weekly-goals/GoalCompactMetrics";
import GoalRings from "@/components/weekly-goals/GoalRings";
import { splitTaskRows } from "@/util/weekly-goal-tasks";
import { isOrgCohortLabel } from "@/types";

interface Props {
  date?: string; metrics?: readonly GoalKey[]; student?: string; className?: string; compact?: boolean;
  /** 있으면 제목 줄에 「접기」 버튼(수료생 대시보드 — CollapsibleGoalCard). */
  onCollapse?: () => void;
}

function TaskSummaryCopy({ task, refreshKey }: { task?: string; refreshKey: string }) {
  const measureRef = useRef<HTMLParagraphElement>(null);
  const [overflowsTwoLines, setOverflowsTwoLines] = useState(false);
  const rows = splitTaskRows(task ?? "");
  const text = task?.trim() ?? "";

  useEffect(() => {
    const element = measureRef.current;
    if (!element) return;
    let disposed = false;
    let frame = 0;
    const measure = () => {
      if (disposed) return;
      setOverflowsTwoLines(element.scrollHeight > element.clientHeight + 1);
    };
    const scheduleMeasure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };

    setOverflowsTwoLines(false);
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(element);
    window.addEventListener("resize", scheduleMeasure);
    void document.fonts?.ready.then(scheduleMeasure);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
    };
  }, [text, refreshKey]);

  const visibleText = rows.length === 0 ? "0건" : overflowsTwoLines ? `${rows.length}건` : text;
  return <div className="weekly-goals-task-copy-shell">
    <p className="weekly-goals-task-copy">{visibleText}</p>
    <p ref={measureRef} className="weekly-goals-task-measure" aria-hidden="true">{text}</p>
  </div>;
}

export default function WeeklyGoalSummary(props: Props) {
  // Reset navigation when the business date/student changes.
  return <Summary key={`${props.student ?? "self"}:${props.date ?? todayKST()}`} {...props} />;
}
function Summary({ date, metrics, student, className = "m-4", compact = false, onCollapse }: Props) {
  const router = useGuardedRouter();
  const pathname = usePathname();
  const [selectedDate, setSelectedDate] = useState<string>();
  const p = new URLSearchParams();
  if (selectedDate ?? date) p.set("date", (selectedDate ?? date)!);
  if (student) p.set("student", student);
  const q = useGoalView(p.toString());
  const entry = new URLSearchParams(p);
  entry.set("returnTo", goalReturnTarget(pathname).href);
  const current = !q.isError ? q.data?.current : undefined;
  // 수료 후에는 PT과제가 없다(belie 2026-11-25) — 이름과 미리보기를 감춘다.
  const graduated = q.data?.graduated === true;
  // 상시형 조직(ADR-0044)은 주차 번호가 없다 — 날짜만(ADR-0045).
  const standing = isOrgCohortLabel(q.data?.student?.cohort ?? "");
  const anchorStart = fmtISO(friOf(parseISO(date ?? todayKST())));
  const move = (days: number) => {
    if (!current) return;
    const next = fmtISO(addDays(parseISO(current.start), days));
    setSelectedDate(next === anchorStart ? undefined : next);
  };
  const navigation = <div className="relative z-20 flex shrink-0 items-center" aria-label="주간 목표 주차 이동">
    <button type="button" aria-label="이전 주차 목표" disabled={!current || q.isFetching || current.week <= 1}
      onClick={() => move(-7)} className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-slate-100 disabled:opacity-30"><ChevronLeft className="h-4 w-4" aria-hidden /></button>
    <button type="button" aria-label="현재 주차로" disabled={selectedDate === undefined}
      onClick={() => setSelectedDate(undefined)} className="min-h-11 rounded-lg px-2 text-xs font-semibold hover:bg-slate-100 disabled:opacity-30">{date ? "선택 주" : "이번 주"}</button>
    <button type="button" aria-label="다음 주차 목표" disabled={!current || q.isFetching || current.week >= 5200}
      onClick={() => move(7)} className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-slate-100 disabled:opacity-30"><ChevronRight className="h-4 w-4" aria-hidden /></button>
  </div>;
  const status = q.isPending ? <span role="status" className="text-xs text-slate-500">불러오는 중…</span> :
    q.isError ? <div role="alert" className="relative z-20 text-xs text-red-600">목표를 불러오지 못했어요.<button type="button" onClick={() => void q.refetch()} className="min-h-11 px-2 underline">다시 시도</button></div> : null;
  if (compact) return <section aria-label="주간 목표" className="relative isolate flex min-h-11 min-w-0 items-center gap-2 rounded-lg text-xs">
    <button type="button" aria-label={graduated ? "목표 열기" : "목표·PT과제 열기"} onClick={() => router.push("/weekly-goals?" + entry)}
      className="absolute inset-0 z-10 rounded-lg hover:bg-blue-500/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" />
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
      <span className="flex shrink-0 items-center gap-1 font-semibold text-slate-600"><Target className="h-3.5 w-3.5" aria-hidden />{current && !standing ? `${current.week}주 목표` : "주간 목표"}</span>
      {status ?? (current && <GoalCompactMetrics goals={current.record.goals} actuals={current.actuals} metrics={metrics ?? GOAL_KEYS} />)}
    </div>
    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
  </section>;
  return <section className={className + " weekly-goals-flow-card relative isolate flex flex-col rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"} aria-label="주간 목표">
    <button type="button" aria-label={graduated ? "주간 목표 상세 보기" : "주간 목표·PT과제 상세 보기"} onClick={() => router.push("/weekly-goals?" + entry)} className="absolute inset-0 z-10 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500" />
    <div className="weekly-goals-heading">
      <div className="weekly-goals-heading-label">
      <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900"><span aria-hidden className="h-5 w-1 shrink-0 rounded-full bg-teal-400" /><span>주간 목표 {current && !standing && <span className="text-sm text-slate-500">· {current.week}주차</span>}</span></h2>
      {current && <p className="weekly-goals-dates">{current.start} ~ {current.end}</p>}
      </div>
      {navigation}
      {onCollapse && <button type="button" aria-expanded="true" aria-label="주간 목표 접기" onClick={onCollapse}
        className="relative z-20 flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg px-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">접기<ChevronUp className="h-4 w-4" aria-hidden /></button>}
    </div>
    {status ?? (current && <div className={"weekly-goals-split" + (graduated ? " weekly-goals-split--solo" : "")}>
      {!graduated && <div className="weekly-goals-qualitative">
        <h3>정성목표</h3>
        <div className="weekly-goals-task">
          <b>{selectedDate ? `${current.week}주차 PT과제` : "이번 주 PT과제"}</b>
          <TaskSummaryCopy task={current.record.task} refreshKey={`${student ?? "self"}:${current.start}:${current.week}`} />
          <span className="weekly-goals-task-link">과제 보기 <ChevronRight className="h-3 w-3" aria-hidden /></span>
        </div>
      </div>}
      <div className="weekly-goals-quantitative">
        {!graduated && <h3>정량목표</h3>}
        <div className="weekly-goals-flow" aria-label="생산 → 유입 → 컨택완료 → 미팅완료 → 계약">
          <GoalRings goals={current.record.goals} actuals={current.actuals} metrics={metrics} showStatus={false} />
        </div>
      </div>
    </div>)}
  </section>;
}
