"use client";
/**
 * STEP 1 DB관리 탭 — [DB생산 | DB 목록](2026-11-07 belie 「1.5·2 통합」, 2026-12-06 목업 「4STEP → 3STEP」: 옛 STEP 1 DB생산이 첫 탭).
 * 탭 이름은 옛 메뉴 이름 그대로 「DB생산」(2026-12-07 belie — 잠시 「구매·제작」이었다가 DB 목록의 「DB생산」 단추와 맞춤).
 * 일하는 순서대로 — DB 를 사거나 만들고(DB생산) → 하나씩 연락하고 그날 숫자를 본다(DB 목록 + 아래 「오늘 활동」).
 * 일별 기록이 하던 일은 「오늘 활동」이 다 한다(2026-12-06). 다만 아직 쓰는 사람이 있어 바로 빼지 않고
 * 1~2주 함께 둔 뒤 뺀다(belie 2026-12-07 「혼용 기간을 거친 후 빼자」) — DAILY_RECORD_TAB_OPEN.
 * 빼는 날 false 로: 탭이 빠지고, 옛 주소 /contact 는 DB 목록 「오늘 활동」으로 넘어간다(즐겨찾기·알림 링크 보존).
 * 작은 밑줄 탭이라 DB생산을 건너뛸 것 같다(belie 2026-12-06) → STEP 1 초록 알약 전환으로 키우고,
 * DB 목록에 매입DB 가 있는데 구매목록이 빈 공급처가 있으면 DB생산 옆에 그 수를 띄운다(계약당 비용을 못 내는 상태).
 * 화면 위 띠(TopHeader pageNavigation)에 들어간다. 주소는 그대로: DB 목록 = /db-sheet, DB생산 = /db.
 * 이동은 미저장 확인(DirtyGuard)을 거친다 — 저장 안 된 숫자·DB 변경이 있으면 먼저 묻는다.
 */
import { useMemo } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useGuardedRouter } from "@/components/DirtyGuard";
import { useDBOverview } from "@/query/db-hooks";
import { useDbSheetLeads } from "@/query/db-sheet-hooks";
import { countMissingPurchase } from "@/app/(app)/db/_lib/supplier-cost";

/** 혼용 기간 동안 일별 기록 탭을 남긴다. 빼는 날 false — 저장 출처 이벤트(METRICS_SAVED source)로 아직 쓰는지 보고 정한다. */
export const DAILY_RECORD_TAB_OPEN: boolean = true;

const ALL_TABS = [
  { href: "/db", label: "DB생산" },
  { href: "/db-sheet", label: "DB 목록" },
  { href: "/contact", label: "일별 기록" },
] as const;
type TabHref = (typeof ALL_TABS)[number]["href"];
const TABS = ALL_TABS.filter((t) => DAILY_RECORD_TAB_OPEN || t.href !== "/contact");

/** 구매 기록이 빈 공급처 수 — 두 조회가 다 와야 센다(한쪽만 오면 모두 빈 것처럼 보이므로). 화면을 막지 않는 조용한 조회. 「오늘 활동」 빠진 것도 같은 수. */
export function useMissingPurchase(): number {
  const overview = useDBOverview({ background: true });
  const sheet = useDbSheetLeads({ background: true, staleTime: 5 * 60_000 });
  return useMemo(() => {
    if (!overview.data || !sheet.data) return 0;
    return countMissingPurchase(overview.data.purchases as unknown as Array<Record<string, unknown>>, sheet.data.leads);
  }, [overview.data, sheet.data]);
}

export default function DbManagementTabs({ current }: { current: TabHref }) {
  const router = useGuardedRouter();
  const missing = useMissingPurchase();
  return (
    <nav aria-label="DB관리 메뉴" data-db-management-tabs className="ml-2 flex shrink-0 items-center gap-1 sm:ml-3 sm:gap-1.5">
      {TABS.map((t) => {
        const on = t.href === current;
        const gap = t.href === "/db" && missing > 0;
        return (
          <Link
            key={t.href}
            href={t.href as Route}
            aria-current={on ? "page" : undefined}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              if (!on) router.push(t.href);
            }}
            className={`hit-44-y flex h-8 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-500 sm:px-3.5 ${on ? "bg-emerald-700 text-white shadow-sm" : "bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:text-slate-900 hover:ring-slate-300"}`}
          >
            {t.label}
            {gap && (
              <span
                title={`구매 기록이 없는 공급처 ${missing}곳`}
                className={`grid h-4 min-w-4 place-items-center rounded-full px-1 text-px-11 font-bold tabular-nums ${on ? "bg-white text-amber-700" : "bg-amber-700 text-white"}`}
              >
                <span className="sr-only">구매 기록이 없는 공급처 </span>
                {missing}
                <span className="sr-only">곳</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
