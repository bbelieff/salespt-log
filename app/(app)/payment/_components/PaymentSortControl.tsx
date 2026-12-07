/**
 * PaymentSortControl — 실무수납 계약 카드 정렬 세그먼트 (payment-sort §P8).
 * D-day순(기본)·계약일 최근순·오래된순. CompanySearchBar 아래 배치.
 * 고른 정렬은 기기에 기억한다(usePaymentSort, 3STEP 개편 — 새 계약이 맨 아래에 묻히던 문제).
 * 장기관리 칩은 없앴다 — 장기관리 업체는 목록 맨 아래 접힌 묶음(LongTermFold, 2026-10-31).
 * 기관 보기는 정렬이 없어 아무것도 그리지 않는다(showSort=false).
 */
"use client";

import { useEffect, useState } from "react";
import type { PaymentSortKey } from "../_lib/company-work-view";

// D-day순이 먼저(belie 2026-12-06 「d-day순을 우선으로」) — 급한 업체가 위. 방금 넘긴 계약은 정렬과 상관없이 「실무/수납에서 열기」로 찾아가 빛난다(usePaymentFocus).
const OPTIONS: { key: PaymentSortKey; label: string }[] = [
  { key: "dday", label: "D-day순" },
  { key: "date-desc", label: "최근 계약순" },
  { key: "date-asc", label: "오래된 계약순" },
];

const KEY = "payment-sort";
export const DEFAULT_PAYMENT_SORT: PaymentSortKey = "dday";

/** 정렬 기억 — 저장소가 막힌 기기에서는 D-day순으로 시작하고 이번 화면에서만 기억한다. */
export function usePaymentSort(): [PaymentSortKey, (next: PaymentSortKey) => void] {
  const [sort, setSort] = useState<PaymentSortKey>(DEFAULT_PAYMENT_SORT);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (OPTIONS.some((o) => o.key === saved)) setSort(saved as PaymentSortKey);
    } catch { /* 기본 정렬 */ }
  }, []);
  const set = (next: PaymentSortKey) => {
    setSort(next);
    try { localStorage.setItem(KEY, next); } catch { /* 이번 화면만 */ }
  };
  return [sort, set];
}

export default function PaymentSortControl({
  value,
  onChange,
  showSort = true,
}: {
  value: PaymentSortKey;
  onChange: (k: PaymentSortKey) => void;
  showSort?: boolean;
}) {
  if (!showSort) return null;
  // 폰은 보이는 알약은 그대로, 누르는 칸만 44px 높이(버튼이 감싼다). PC 는 알약 크기 그대로.
  return (
    <div className="flex items-center gap-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-1.5" role="group" aria-label="정렬">
      {OPTIONS.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => onChange(o.key)}
          aria-pressed={value === o.key}
          className="group inline-flex min-h-11 shrink-0 items-center focus-visible:outline-none pc:min-h-0"
        >
          <span className={`rounded-full border px-2 py-1 text-px-11 font-medium transition-colors group-focus-visible:ring-2 group-focus-visible:ring-blue-400 sm:px-3 sm:text-xs ${
            value === o.key
              ? "border-brand-red bg-red-50 text-brand-red"
              : "border-slate-200 bg-white text-slate-500 group-hover:bg-slate-50"
          }`}>{o.label}</span>
        </button>
      ))}
    </div>
  );
}
