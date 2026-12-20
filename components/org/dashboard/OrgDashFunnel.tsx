/**
 * 조직 성과 — 숫자 다섯 칸(DB 유입 → 컨택 → 미팅 예정 → 미팅 완료 → 계약) 뒤에 배경 깔때기, 옆에 매출(ADR-0046 현황 탭).
 * 깔때기 높이는 제곱근 비율 — 계약처럼 작은 숫자도 띠가 보이게. PC = 가로 깔때기, 폰 = 세로로 쌓은 띠.
 * 매출 = 기간 매출(ADR-0034: 수임비 + 수납 − 반환), 1인당 = 보는 범위 사람 수로 나눔.
 */
"use client";

import { formatCount, formatMoneyCompact } from "@/lib/format/money";
import type { OrgDashFunnel } from "@/types";
import { pct } from "@/util/org-dashboard";
import { Section } from "./parts";

const STAGES = [
  { key: "db", label: "DB 유입", base: "", fill: "fill-blue-100", band: "bg-blue-100" },
  { key: "contact", label: "컨택", base: "DB의", fill: "fill-blue-200", band: "bg-blue-200" },
  { key: "planned", label: "미팅 예정", base: "컨택의", fill: "fill-blue-200", band: "bg-blue-200" },
  { key: "done", label: "미팅 완료", base: "예정의", fill: "fill-blue-300", band: "bg-blue-300" },
  { key: "contract", label: "계약", base: "미팅의", fill: "fill-green-200", band: "bg-green-200" },
] as const;

const H = 176;
const MAX_BAND = 160;
const MIN_BAND = 20;

/** 띠 높이(0~1) — 제곱근 비율, 가장 작아도 MIN_BAND. */
function ratio(v: number, max: number): number {
  if (max <= 0) return MIN_BAND / MAX_BAND;
  return Math.max(MIN_BAND / MAX_BAND, Math.sqrt(Math.max(0, v) / max));
}

function rateOf(f: OrgDashFunnel, i: number): number | null {
  if (i === 0) return null;
  const prev = STAGES[i - 1]!.key;
  return pct(f[STAGES[i]!.key], f[prev]);
}

function ariaOf(f: OrgDashFunnel): string {
  return `조직 성과 깔때기. ${STAGES.map((s, i) => {
    const r = rateOf(f, i);
    return `${s.label} ${formatCount(f[s.key])}${r === null ? "" : `(${s.base} ${r}%)`}`;
  }).join(", ")}`;
}

function Rate({ f, i }: { f: OrgDashFunnel; i: number }) {
  const r = rateOf(f, i);
  if (i === 0) return <span aria-hidden="true">&nbsp;</span>;
  const tone = i === STAGES.length - 1 ? "text-green-700" : "text-blue-700";
  return (
    <>
      {STAGES[i]!.base} <b className={tone}>{r === null ? "—" : `${r}%`}</b>
    </>
  );
}

/** PC — viewBox 1000×176 에 칸마다 사다리꼴(왼쪽 = 이 칸 높이, 오른쪽 = 다음 칸 높이). */
function WideFunnel({ f }: { f: OrgDashFunnel }) {
  const max = f.db;
  const hs = STAGES.map((s) => ratio(f[s.key], max) * MAX_BAND);
  const w = 1000 / STAGES.length;
  return (
    <div className="relative mt-3 h-44 min-w-0 flex-1" role="img" aria-label={ariaOf(f)}>
      <svg aria-hidden="true" viewBox={`0 0 1000 ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        {STAGES.map((s, i) => {
          const x0 = i * w + (i === 0 ? 0 : 3);
          const x1 = (i + 1) * w - (i === STAGES.length - 1 ? 0 : 3);
          const l = hs[i]!;
          const r = i === STAGES.length - 1 ? l * 0.82 : hs[i + 1]!;
          const c = H / 2;
          return <polygon key={s.key} className={s.fill} points={`${x0},${c - l / 2} ${x1},${c - r / 2} ${x1},${c + r / 2} ${x0},${c + l / 2}`} />;
        })}
      </svg>
      <div className="relative grid h-full grid-cols-5 tabular-nums">
        {STAGES.map((s, i) => (
          <div key={s.key} className="flex flex-col items-center justify-between py-1 text-center">
            <p className={`text-xs ${i === STAGES.length - 1 ? "font-bold text-green-700" : "font-medium text-slate-600"}`}>{s.label}</p>
            <p className="text-3xl font-bold text-slate-900">{formatCount(f[s.key])}</p>
            <p className="text-xs text-slate-600">
              <Rate f={f} i={i} />
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 폰 — 가운데 정렬 띠를 위에서 아래로, 오른쪽에 앞 단계 대비 비율. */
function StackFunnel({ f }: { f: OrgDashFunnel }) {
  const max = f.db;
  return (
    <div className="mt-3 flex flex-col gap-0.5" role="img" aria-label={ariaOf(f)}>
      {STAGES.map((s, i) => {
        const inset = ((1 - ratio(f[s.key], max)) / 2) * 100;
        const last = i === STAGES.length - 1;
        return (
          <div key={s.key} className="flex items-center gap-2">
            <div className="relative h-11 min-w-0 flex-1">
              <i aria-hidden="true" className={`absolute inset-y-0 rounded ${s.band}`} style={{ left: `${inset}%`, right: `${inset}%` }} />
              <span className={`relative flex h-full items-center justify-center gap-2 text-xs tabular-nums ${last ? "font-bold text-green-700" : "text-slate-700"}`}>
                {s.label}
                <b className="text-lg font-bold text-slate-900">{formatCount(f[s.key])}</b>
              </span>
            </div>
            <span className="w-20 shrink-0 text-right text-xs tabular-nums text-slate-600">
              <Rate f={f} i={i} />
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function OrgDashFunnelSection({ funnel, revenue, people, aside }: { funnel: OrgDashFunnel; revenue: number; people: number; aside: string }) {
  const perHead = people > 0 ? revenue / people : 0;
  return (
    <Section id="org-dash-funnel" title="조직 성과" aside={aside}>
      <div className="hidden items-stretch gap-4 pc:flex">
        <WideFunnel f={funnel} />
        <div className="mt-3 flex w-44 shrink-0 flex-col justify-center gap-1 rounded-xl bg-green-50 p-4">
          <p className="text-xs font-bold text-green-700">매출</p>
          <p className="text-3xl font-bold tabular-nums text-slate-900">{formatMoneyCompact(revenue)}</p>
          {people > 1 && <p className="text-xs tabular-nums text-slate-600">1인당 {formatMoneyCompact(perHead)}</p>}
        </div>
      </div>
      <div className="pc:hidden">
        <StackFunnel f={funnel} />
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-green-50 px-4 py-3">
          <p className="text-xs font-bold text-green-700">매출</p>
          <p className="text-xl font-bold tabular-nums text-slate-900">
            {formatMoneyCompact(revenue)}
            {people > 1 && <span className="ml-2 text-xs font-normal text-slate-600">1인당 {formatMoneyCompact(perHead)}</span>}
          </p>
        </div>
      </div>
    </Section>
  );
}
