/**
 * SummaryBar — 폰·태블릿 주간 요약 (결과 5칸 + 이번 주 계약 금액).
 *
 * 결과 5칸 = PC 「이번 주 미팅 결과」 판과 같은 정의·낱말·순서·색(2026-12-06 3STEP 정리):
 *   [예약][계약][완료][변경][취소] — 보이는 주 미팅을 지금 상태로 센다(_lib/board.ts resultCounts).
 *   옛 [총건][예정(예약+변경)][완료][취소][계약(해지 제외)] 은 PC 와 숫자가 달랐다 — 일정 변경한 미팅은
 *   원래 카드(변경)와 새 카드(예약)가 둘 다 「예정」에 들어갔고, 해지 계약은 카드엔 「계약」인데 숫자에서 빠졌다.
 *
 * sticky 제거 (부모 schedule/page.tsx가 WeekHeader와 묶어 sticky 처리).
 * SSOT: docs/domains/sheet-structure.md §4 v2 (수수료 = Q+W+AC = 슬롯별 수납액)
 */
"use client";

import { contractRef } from "@/util/contract-ref";
import { useMemo, type ReactNode } from "react";
import type { Meeting } from "@/types";
import { useContractPayments } from "@/query/contract-payment-hooks";
import { formatWon } from "@/lib/format/money";
import { slotTotals } from "@/lib/analytics/contract-slots";
import { resultCounts } from "../_lib/board";
import { RESULT_STATES, ST_TEXT } from "./board/board-style";

interface Props {
  meetings: Meeting[];
  goalSummary?: ReactNode;
}

/** 공용 부품 별칭 — 중복 구현 제거(PR-1 lib/format/money 가 단일 원천). */

export default function SummaryBar({ meetings, goalSummary }: Props) {
  const counts = resultCounts(meetings);

  // "이번 주 계약" = 이번 주 계약 수임비 + 그 계약의 수납액(2026-10-15 D7 — 기간 매출과 구분해 이름을 바꿈).
// 이월(arena-carryover §4) 계약은 제외 — 아레나 점수 비합산. 기간 매출은 대시보드·실무수납(ADR-0034).
  const feeSum = meetings
    .filter((m) => m.계약여부 && m.구분 !== "이월")
    .reduce((s, m) => s + (m.수임비 || 0), 0);

  const cpQuery = useContractPayments();
  const commissionSum = useMemo(() => {
    const rows = cpQuery.data?.rows ?? [];
    const weekContractKeys = new Set(
      meetings
        .filter((m) => m.계약여부 && m.구분 !== "이월")
        .map((m) => contractRef(m.미팅날짜, m.업체명)),
    );
    return rows
      .filter((cp) =>
        weekContractKeys.has(contractRef(cp.계약일, cp.업체명)),
      )
      .reduce(
        (s, cp) => s + slotTotals(cp).received,
        0,
      );
  }, [cpQuery.data, meetings]);

  const revenueSum = feeSum + commissionSum;

  return (
    <div className="px-3 pb-2.5">
      {/* 2026-05-17 [5] 재정돈: row 1 = 5 카운터 균등, row 2 = 매출 (정신없는 wrap 회피).
          화면 마감 v2(2026-11-10): 요약 한 칸 = .surface-hero, 숫자 칸은 상자 대신 세로 선(.stat-split). */}
      <div className="surface-hero px-3 py-2.5">
        <div className="stat-split grid grid-cols-5">
          {RESULT_STATES.map((s) => (
            <Counter key={s} label={s} value={counts[s]} cls={counts[s] ? ST_TEXT[s] : "text-slate-300"} highlight={s === "계약"} />
          ))}
        </div>
        {revenueSum > 0 && (
          <div className="mt-2 flex flex-wrap items-baseline justify-end gap-x-2 gap-y-0.5 border-t border-slate-200/70 pt-2 text-xs">
            <span className="whitespace-nowrap font-medium text-green-700">💰 이번 주 계약</span>
            <span
              className="whitespace-nowrap text-sm font-extrabold text-green-700"
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {formatWon(revenueSum)}
            </span>
            <span
              className="whitespace-nowrap text-px-10 text-slate-500"
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              수임 {formatWon(feeSum)} · 수수료 {formatWon(commissionSum)}
            </span>
          </div>
        )}
        {goalSummary && <div className="mt-1.5 border-t border-slate-200/70">{goalSummary}</div>}
      </div>
    </div>
  );
}

function Counter({
  label,
  value,
  cls,
  highlight,
}: {
  label: string;
  value: number;
  cls: string;
  highlight?: boolean;
}) {
  // 화면 마감 v2: 칸마다 상자 없음 — 계약 강조는 색 글자로만.
  return (
    <div
      className="flex flex-col items-center py-1"
      style={{ fontVariantNumeric: "tabular-nums" }}
    >
      <span className={`text-lg font-extrabold leading-none ${cls}`}>
        {value}
      </span>
      <span
        className={`mt-0.5 text-px-10 ${highlight ? "font-bold text-green-700" : "text-slate-500"}`}
      >
        {label}
      </span>
    </div>
  );
}
