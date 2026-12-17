/** 채널 탭(4) + 채널별 4지표 입력 패널(6:4 그리드). 정본: prototypes/contact-daily-input.html v7 §2-2·§2-3. */
"use client";
import { snapDrop } from "@/components/ui/click-motion";
import { useLeadCandidates } from "@/query/db-hooks";
import { countUnmatchedLeads } from "../_lib/lead-backlog";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useGuardedRouter } from "@/components/DirtyGuard";
import { CHANNEL_ORDER, type Channel } from "@/types";
import type { ChannelDailyRowMetrics } from "@/service";
import { useDBOverview } from "@/query/db-hooks";
import { loadChannelOrder, moveChannel, saveChannelOrder } from "../_lib/channel-order";
import { CHANNEL_META, COLOR_CLASS, DAILY_METRIC_LABEL } from "../_lib/channel-meta";
import { metricMinimum, type MetricKey } from "../_lib/metrics-autosave";
const METRICS: Array<{
  key: MetricKey;
  label: string;
  upstream?: MetricKey;
}> = [
  { key: "production", label: DAILY_METRIC_LABEL.production },
  { key: "inflow", label: DAILY_METRIC_LABEL.inflow },
  { key: "contactProgress", label: DAILY_METRIC_LABEL.contactProgress },
  { key: "meetingReservation", label: DAILY_METRIC_LABEL.meetingReservation, upstream: "contactProgress" },
];
interface Props {
  contextHeader?: ReactNode;
  active: Channel;
  draft: Record<Channel, ChannelDailyRowMetrics>;
  /** 선택 날짜 (YYYY-MM-DD) — 생산 첫 행 읽기전용 파생값 계산용. */
  date: string;
  /** 매입DB 유입대기 base = 생산누적 − 유입누적 + 오늘 저장 유입. UI: max(0, base − draft.유입). */
  inflowWaitBase: number;
  /** 선택 날짜·활성 채널의 저장된 유입(F) — 직접생산 생산수 라이브 계산용(ADR-0024). */
  savedInflow: number;
  /** 현수막 재고 base = Σ주문장수 − Σ게시누적 + 오늘 저장 게시. UI: max(0, base − draft.게시)(ADR-0025). */
  bannerStockBase: number;
  onSelectChannel: (ch: Channel) => void;
  onStep: (key: MetricKey, delta: number) => void;
  onSetVal: (key: MetricKey, value: number) => void;
  /** 교차탭 이동 도착 시 잠깐 강조할 지표 행 (예: DB관리→컨택 시 "production"). */
  highlightKey?: MetricKey;
  /** DB 목록이 있는 기수 — 미팅은 DB 목록 DB정보에서만 잡고, 여기 미팅예약은 숫자만 보인다(2026-12-06 3STEP 목업). */
  meetingsFromDbSheet?: boolean;
}
/** 같은 DB관리 안의 다른 탭으로 — 미저장 확인(DirtyGuard)을 거친다. */
function TabLink({ href, className = "text-blue-700", children }: { href: string; className?: string; children: ReactNode }) {
  const router = useGuardedRouter();
  return <button type="button" onClick={() => router.push(href)} className={`hit-44 shrink-0 text-xs font-semibold underline underline-offset-2 ${className}`}>{children}</button>;
}
// 합계·탭 배지는 유입~미팅예약만 (생산 첫 행은 합산 제외).
function totalOf(m: ChannelDailyRowMetrics): number {
  return m.inflow + m.contactProgress + m.meetingReservation;
}
const numF = (r: Record<string, unknown>, k: string) => Number(r[k] ?? 0) || 0;
const strF = (r: Record<string, unknown>, k: string) => String(r[k] ?? "");
/** 생산 첫 행 채널별 파생 표시(매입DB·콜). 직접생산·현수막은 별도 렌더. */
function firstRowText(
  ch: Channel,
  date: string,
  ov: import("@/service").DBOverview | undefined,
): string {
  if (!ov) return "—";
  if (ch === "매입DB") {
    const acc = ov.purchases
      .filter((p) => strF(p as never, "구매일") <= date)
      .reduce((s, p) => s + numF(p as never, "주문개수"), 0);
    return acc > 0 ? `구매 누적 ${acc}건` : "구매 기록 없음";
  }
  if (ch === "직접생산") {
    const live = ov.productions.filter(
      (p) => strF(p as never, "시작일") <= date && date <= strF(p as never, "종료일"),
    );
    return live.length > 0
      ? `생산기간 진행중 ${live.length}건`
      : "진행 중 기간 없음";
  }
  // 콜·지·기·소: 오늘 발굴(접수) 수 (현수막은 게시 스테퍼라 firstRowText 미사용).
  const n = ov.leads.filter((l) => strF(l as never, "접수일") === date).length;
  return `발굴 ${n}건`;
}
export default function ChannelTabsAndPanel({
  contextHeader,
  active,
  draft,
  date,
  inflowWaitBase,
  savedInflow,
  bannerStockBase,
  onSelectChannel,
  onStep,
  onSetVal,
  highlightKey,
  meetingsFromDbSheet = false,
}: Props) {
  const ch = CHANNEL_META[active];
  const cls = COLOR_CLASS[ch.color];
  const cell = draft[active];
  const overview = useDBOverview();
  // 현수막 재고(라이브) = max(0, base − 오늘 게시 draft). 0 이면 게시 + 클램프(ADR-0025).
  const bannerStock = Math.max(0, bannerStockBase - (cell?.production ?? 0));
  const firstRow =
    active === "매입DB"
      ? `유입대기 ${Math.max(0, inflowWaitBase - (cell?.inflow ?? 0))}건`
      : firstRowText(active, date, overview.data);
  // 콜·지·기·소 유입 표시값 = 오늘 발굴(접수) 수 = 생산(ADR-0029 파생). 생산 행 "발굴 N건"과 **동일 소스**.
  // 잠긴 행·오늘합계·탭 배지가 **모두 이 값**을 써야 화면이 "생산과 동일"을 실제로 지킨다(draft 는 저장 안 됨).
  // DBOverview 로딩 전엔 저장된 값(draft)으로 폴백 — 0 으로 단정 표시하면 생산 행("—")과 어긋난다.
  const leadInflow = overview.data
    ? overview.data.leads.filter((l) => strF(l as never, "접수일") === date).length
    : draft["콜·지·기·소"].inflow;
  // 아직 미팅으로 안 이어진 영업기회 — 접수일 무관 누적(belie 선택 A). 규칙·근거는 _lib/lead-backlog.ts.
  // 저장값(01 영업관리 F)은 ADR-0029 그대로 — 화면 표시만 추가라 통계 불변.
  const leadPool = useLeadCandidates(active === "콜·지·기·소");
  const leadBacklog = countUnmatchedLeads(leadPool.data);
  // 직접생산: 선택 날짜 포함 활성 레코드(유일). 생산수 = 동기화 M ± 오늘 draft 라이브.
  const directProductions = overview.data?.productions ?? [];
  const directIdx = directProductions.findIndex(
    (p) => strF(p as never, "시작일") <= date && date <= strF(p as never, "종료일"),
  );
  const directActive = directIdx >= 0 ? directProductions[directIdx] : undefined;
  const directLiveCount = directActive
    ? Math.max(0, numF(directActive as never, "생산개수") - savedInflow + (cell?.inflow ?? 0))
    : 0;
  // 사용자별 채널 순서 (localStorage) — hydration mismatch 방지 위해 mount 후 적용.
  const [order, setOrder] = useState<Channel[]>(() => [...CHANNEL_ORDER]);
  const moving = useRef<HTMLElement | null>(null);
  const [dragFrom, setDragFrom] = useState<Channel | null>(null);
  const [dragOver, setDragOver] = useState<Channel | null>(null);
  useEffect(() => {
    setOrder(loadChannelOrder());
  }, []);
  const handleDrop = (target: Channel) => {
    if (!dragFrom || dragFrom === target) {
      setDragFrom(null);
      setDragOver(null);
      return;
    }
    const next = moveChannel(order, dragFrom, target);
    setOrder(next);
    snapDrop(moving.current, next.indexOf(dragFrom) - order.indexOf(dragFrom));
    saveChannelOrder(next);
    setDragFrom(null);
    setDragOver(null);
  };
  // 합계 계산은 순서 무관 — CHANNEL_ORDER로 4채널 모두 sum
  const channelSum = (key: MetricKey): number =>
    CHANNEL_ORDER.reduce((acc, c) => acc + draft[c][key], 0);
  return (
    <div className="mb-3 overflow-hidden rounded-2xl bg-white shadow-sm">
      {contextHeader}
      <div className="px-3 pb-2 pt-3 text-xs font-semibold text-slate-700">입력할 채널 <span className="ml-2 font-normal text-slate-400">눌러서 바로 변경</span></div>
      {/* 채널 탭 — 길게 누른 후 드래그하여 순서 변경 (자동 저장) */}
      <div className="flex border-b border-slate-100">
        {order.map((c) => {
          const meta = CHANNEL_META[c];
          const colorCls = COLOR_CLASS[meta.color];
          const isActive = c === active;
          // 배지도 유입 행·합계와 같은 값을 써야 한다(콜지기소 유입 = 라이브 파생, ADR-0029).
          const total =
            c === "콜·지·기·소"
              ? leadInflow + draft[c].contactProgress + draft[c].meetingReservation
              : totalOf(draft[c]);
          const isDragOver = dragOver === c && dragFrom !== c;
          const isDragging = dragFrom === c;
          return (
            <button
              key={c}
              type="button"
              onClick={() => onSelectChannel(c)}
              draggable
              onDragStart={(e) => {
                moving.current = e.currentTarget;
                setDragFrom(c);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", c);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dragOver !== c) setDragOver(c);
              }}
              onDragLeave={() => {
                if (dragOver === c) setDragOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDrop(c);
              }}
              onDragEnd={() => {
                setDragFrom(null);
                setDragOver(null);
              }}
              className={`relative min-h-11 min-w-0 flex-1 px-1 py-2.5 transition-all ${
                isActive ? colorCls.bg50 : "bg-white hover:bg-slate-50"
              } ${isDragging ? "opacity-40" : ""} ${
                isDragOver ? "ring-2 ring-inset ring-blue-300" : ""
              }`}
              aria-pressed={isActive}
              aria-grabbed={isDragging}
              title="드래그하여 순서 변경"
            >
              <div className="flex flex-col items-center gap-1">
                <span
                  className={`whitespace-nowrap text-xs font-bold ${
                    isActive ? colorCls.text700 : "text-slate-500"
                  }`}
                >
                  {c}
                </span>
                {total > 0 ? (
                  <span
                    className={`rounded-full px-1.5 py-px text-px-11 font-semibold leading-none ${
                      isActive ? `${colorCls.bg100} ${colorCls.text700}` : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {total}
                  </span>
                ) : (
                  <span className="text-px-11 leading-none text-slate-300">·</span>
                )}
              </div>
              {isActive && (
                <span
                  className={`absolute bottom-[-1px] left-[12%] right-[12%] h-[3px] rounded-t-sm ${colorCls.under}`}
                />
              )}
            </button>
          );
        })}
      </div>
      {/* 채널 헤더 (배지 + 설명) */}
      <div className={`flex items-center gap-2 border-b ${cls.border} ${cls.bg50} px-3 py-2`}>
        <span className="shrink-0 text-xs font-semibold text-slate-700">{Number(date.slice(5, 7))}/{Number(date.slice(8))}</span>
        <span className={`${ch.badgeClass} shrink-0 whitespace-nowrap`}>{active}</span>
        <span className="break-keep text-xs text-slate-500">{ch.desc} · 이 채널에 기록합니다</span>
      </div>
      {/* 입력 헤더 + 생산 첫 행 — 우측 '⭐ 오늘 합계' 제목 셀이 헤더+생산행 높이를 세로 병합 */}
      <div className="flex items-stretch border-b border-slate-100">
        <div className="min-w-0 flex-1">
          <div className="bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-500">채널 입력</div>
          <div className="border-t border-slate-100 px-3 py-3">
            {active === "직접생산" ? (
              directActive ? (
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 pr-1">
                    <div className="truncate text-sm font-medium text-slate-800">
                      진행중 · 생산 #{directIdx + 1}
                      <span className="ml-1 text-slate-500">
                        ({strF(directActive as never, "소재") || "소재없음"})
                      </span>
                    </div>
                    <div className="break-keep text-xs text-slate-400">
                      {strF(directActive as never, "시작일")}~
                      {strF(directActive as never, "종료일")} ·{" "}
                      <TabLink href="/db?channel=직접생산" className="text-green-700">DB생산에서 보기</TabLink>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="num-mono text-sm font-bold text-green-700">
                      생산 {directLiveCount}건
                    </div>
                    <div className="text-px-11 text-slate-400">유입 집계</div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-500">진행 중 생산 없음</div>
                    {/* 유입을 적었는데 기간이 없으면 생산개수에 안 더해진다 — 모달 대신 이 줄에서 알린다(2026-12-06). */}
                    {(cell?.inflow ?? 0) > 0 && <div className="break-keep text-xs text-amber-700">유입 {cell.inflow}건이 생산개수에 안 더해져요</div>}
                  </div>
                  <TabLink href="/db?channel=직접생산" className="text-green-700">생산기간 추가</TabLink>
                </div>
              )
            ) : active === "현수막" ? (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 pr-1">
                  <div className="text-sm font-medium text-slate-800">게시</div>
                  {/* 설명 없으면 아래 「유입」에 적는 사고가 난다 — 2026-09-19 실제 발생. */}
                  <div className="break-keep text-xs text-slate-400">{ch.helps.production} · <span className={bannerStock <= 0 ? "font-semibold text-amber-700" : ""}>재고 {bannerStock}개</span></div>
                  {bannerStock <= 0 && <TabLink href="/db?channel=현수막" className="text-amber-700">제작목록 추가</TabLink>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    className="stepper-btn hit-44 bg-slate-100 text-slate-600 hover:bg-slate-200"
                    onClick={() => onStep("production", -1)}
                    aria-label="게시 감소"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    className="stepper-val"
                    value={cell.production}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (!Number.isNaN(n)) onSetVal("production", Math.max(0, n));
                    }}
                    aria-label="게시 수치"
                  />
                  <button
                    type="button"
                    className={`stepper-btn hit-44 ${
                      bannerStock <= 0
                        ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                        : `${cls.bg500} text-white ${cls.hover}`
                    }`}
                    onClick={() => onStep("production", 1)}
                    aria-disabled={bannerStock <= 0 ? true : undefined}
                    aria-label="게시 증가"
                  >
                    ＋
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 pr-1">
                  <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-sm font-medium text-slate-800">
                    <span className="whitespace-nowrap">{active === "매입DB" ? "유입대기" : "생산"}</span>
                    <span className="whitespace-nowrap rounded bg-slate-100 px-1 py-px text-px-11 font-bold text-slate-500">
                      🔒 DB자동
                    </span>
                  </div>
                  <div className="line-clamp-2 break-keep text-xs text-slate-400">
                    {active === "매입DB"
                      ? "구매 누적 − 유입 누적 (유입할수록 감소)"
                      : meetingsFromDbSheet ? "DB 목록에서 등록 · 자동 반영" : "DB생산에서 기록 · 자동 반영"}
                  </div>
                </div>
                <div className="shrink-0 num-mono text-sm font-semibold text-slate-700">
                  {firstRow}
                </div>
              </div>
            )}
          </div>
        </div>
        {/* ⭐ 오늘합계 제목 셀 — 헤더+생산행에 걸쳐 세로 병합(슬림 80px). 한 줄·세로 가운데(상하 균등). */}
        <div className="flex w-20 shrink-0 flex-col items-center justify-center border-l-2 bg-indigo-100 px-1 text-center">
          <span className="whitespace-nowrap text-xs font-bold text-indigo-700">⭐ 오늘합계</span>
        </div>
      </div>
      {/* 유입·컨택진행·미팅예약 (스테퍼) — 좌 라벨+도움말·스테퍼, 우 오늘 합계(슬림 64px) */}
      {METRICS.filter((m) => m.key !== "production").map((m, mi, arr) => {
        // 유입 합계: 콜지기소 몫은 draft(저장 안 되는 값) 대신 라이브 파생값 leadInflow 로 대체(ADR-0029).
        const total =
          m.key === "inflow"
            ? CHANNEL_ORDER.reduce(
                (acc, c) => acc + (c === "콜·지·기·소" ? leadInflow : draft[c].inflow),
                0,
              )
            : channelSum(m.key);
        const minimum = metricMinimum(cell, m.key);
        const upstreamVal = m.upstream ? cell[m.upstream] : Infinity;
        const atLimit = m.upstream && cell[m.key] >= upstreamVal;
        const plusClass = atLimit
          ? "bg-slate-200 text-slate-400 cursor-not-allowed"
          : `${cls.bg500} text-white ${cls.hover}`;
        const help = ch.helps[m.key as keyof typeof ch.helps];
        const isHighlight = highlightKey === m.key;
        // 콜·지·기·소 유입 = 생산(03 접수 건수) 파생 — 스테퍼 없이 🔒DB자동 (ADR-0029).
        const isLeadInflow = active === "콜·지·기·소" && m.key === "inflow";
        // 미팅은 DB 목록 DB정보에서만 잡는다 — 여기선 숫자만(DB 목록이 없는 기수는 예전처럼 ＋).
        const isDbMeeting = meetingsFromDbSheet && m.key === "meetingReservation";
        return (
          <div
            key={m.key}
            className={`flex items-stretch ${mi < arr.length - 1 ? "border-b border-slate-50" : ""} ${
              isHighlight ? "animate-pulse rounded-lg ring-2 ring-inset ring-blue-400" : ""
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2 px-3 py-3">
              {/* 라벨 + 보조 도움말(최대 2줄 — 공간은 합계·스테퍼 우선, 좁은 화면에서 잘리지 않게 2026-11-07) */}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-sm font-medium text-slate-800">
                  <span className="whitespace-nowrap">{m.label}</span>
                  {isLeadInflow && (
                    <span className="whitespace-nowrap rounded bg-slate-100 px-1 py-px text-px-11 font-bold text-slate-500">
                      🔒 DB자동
                    </span>
                  )}
                </div>
                {isDbMeeting ? (
                  <TabLink href="/db-sheet">DB 목록에서 잡기</TabLink>
                ) : (
                  <div className="line-clamp-2 break-keep text-xs text-slate-400">
                    {isLeadInflow ? "생산과 동일 · 자동" : help}
                  </div>
                )}
              </div>
              {isLeadInflow || isDbMeeting ? (
                /* 파생값 — 입력 불가. 콜 유입은 생산 행("발굴 N건")과 같은 라이브 소스, 미팅예약은 등록된 미팅 수. */
                <div className="shrink-0 num-mono text-sm font-semibold text-slate-700">
                  {isDbMeeting ? cell.meetingReservation : leadInflow}
                </div>
              ) : (
                /* 스테퍼 */
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    className="stepper-btn hit-44 bg-slate-100 text-slate-600 hover:bg-slate-200"
                    disabled={cell[m.key] <= minimum}
                    title={minimum > 0 ? "DB 목록에서 잡힌 숫자는 DB 목록에서 바꿔 주세요" : undefined}
                    onClick={() => onStep(m.key, -1)}
                    aria-label={`${m.label} 감소`}
                  >
                    −
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={minimum}
                    className="stepper-val"
                    value={cell[m.key]}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (!Number.isNaN(n)) onSetVal(m.key, Math.max(minimum, n));
                    }}
                    aria-label={`${m.label} 수치`}
                  />
                  <button
                    type="button"
                    className={`stepper-btn hit-44 ${plusClass}`}
                    onClick={() => onStep(m.key, 1)}
                    aria-disabled={atLimit ? true : undefined}
                    aria-label={`${m.label} 증가`}
                  >
                    ＋
                  </button>
                </div>
              )}
            </div>
            {/* 오늘 합계 (슬림 80px, 채널색, 지표명 중복 제거) — 본질 정보라 항상 노출 */}
            <div className="flex w-20 shrink-0 flex-col items-center justify-center border-l-2 bg-indigo-50 py-2 text-center">
              <div
                className={`num-mono text-2xl font-extrabold leading-none ${
                  total > 0 ? cls.text700 : "text-slate-300"
                }`}
              >
                {total}
              </div>
            </div>
          </div>
        );
      })}
      {active === "콜·지·기·소" && !meetingsFromDbSheet && leadBacklog > 0 && (
        <div className="flex items-center gap-2 border-t border-slate-100 bg-violet-50 px-3 py-2.5 text-xs text-violet-900">
          <span aria-hidden="true">📌</span>
          <span>
            아직 미팅 안 잡은 영업기회 <b className="font-bold">{leadBacklog}건</b>
            <span className="block text-px-11 text-violet-500">
              미팅예약 ＋를 누르면 여기서 골라요
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
