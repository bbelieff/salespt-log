import type { ContractPayment } from "@/types";
import { slotHasData } from "@/lib/analytics/payment-work-status";
import { isHaltedSlot, slotOf } from "@/lib/analytics/contract-slots";
import { activityTodayISO, compareRepresentativeActivity, compareWorkActivity } from "./payment-progress";
import { companyActivityKey, type InstitutionWorkItem } from "./institution-view";

export type PaymentSortKey = "date-asc" | "date-desc" | "dday";

export interface CompanyWorkItem {
  /** 계약(업체) 키 — 업체 보기는 계약 한 건당 한 항목(belie 2026-09-29: 같은 업체가 진행건마다 두 번 보이던 문제). */
  key: string;
  cp: ContractPayment;
  /** 대표 진행건 — D-day 배지·정렬·선택 시 스크롤 기준(미완료 Todo 가 가장 임박한 진행건, Todo 가 없으면 미지정 → History 순, 없으면 첫 진행). */
  work: InstitutionWorkItem;
  /** 카드에 한 줄씩 보여 줄 진행건(진행 1→3 순). 진행이 없으면 빈 배열. */
  works: InstitutionWorkItem[];
  hasProgress: boolean;
}

/** 계약마다 한 항목. 진행이 여럿이면 works 에 모두 담고, 대표는 가장 급한 진행건. */
export function buildCompanyWorkItems(rows: ContractPayment[], works: InstitutionWorkItem[], todayISO = activityTodayISO()): CompanyWorkItem[] {
  const contracts = new Map(rows.map((cp) => [companyActivityKey(cp), cp]));
  const byContract = new Map<string, InstitutionWorkItem[]>();
  for (const work of works) {
    if (!contracts.has(work.contractKey)) continue;
    byContract.set(work.contractKey, [...(byContract.get(work.contractKey) ?? []), work]);
  }
  return [...byContract.entries()].map(([key, group]) => {
    const cp = contracts.get(key)!;
    const populated = group.filter((w) => slotHasData(slotOf(cp, w.slot))).sort((a, b) => a.slot - b.slot);
    // 중도중지 진행건은 대표(D-day 배지·정렬)에서 뺀다 — 장기관리에서 꺼내 새 진행건에 할 일을 넣어도
    // 멈춘 진행건의 오래된 History 가 먼저 잡혀 D-day 가 안 보이던 문제(2026-10-26 belie). 전부 멈췄으면 그대로.
    const live = populated.filter((w) => !isHaltedSlot(slotOf(cp, w.slot)));
    const primary = [...(live.length ? live : populated)].sort((a, b) => compareRepresentativeActivity(a, b, todayISO))[0] ?? group[0]!;
    return { key, cp, work: primary, works: populated, hasProgress: populated.length > 0 };
  });
}

/** 행 번호 → 업체 보기 항목 키(대시보드·업무현황 링크가 row·slot 으로 올 때). 행이 없으면 null. */
export function companyKeyOfRow(rows: ContractPayment[] | undefined, row: number | null | undefined): string | null {
  const cp = row == null ? undefined : rows?.find((r) => r.row === row);
  return cp ? companyActivityKey(cp) : null;
}

/**
 * D-day: D? → 연체 Todo → 오늘 Todo → 오래된 History → 미래 Todo. 동률은 저장 순서.
 * 계약일순: 계약일이 같으면 최근순은 나중에 저장한 계약이 위(방금 넣은 계약이 그날 묶음 맨 위), 오래된순은 저장 순서.
 */
export function sortCompanyWorkItems(items: CompanyWorkItem[], key: PaymentSortKey, todayISO = activityTodayISO()): CompanyWorkItem[] {
  return items.map((item, index) => ({ item, index })).sort((a, b) => {
    if (key === "dday") {
      const byActivity = compareWorkActivity(a.item.work, b.item.work, todayISO);
      if (byActivity) return byActivity;
    } else {
      const aDate = Date.parse(a.item.cp.계약일.trim());
      const bDate = Date.parse(b.item.cp.계약일.trim());
      const aValid = Number.isFinite(aDate);
      const bValid = Number.isFinite(bDate);
      if (aValid !== bValid) return aValid ? -1 : 1;
      if (aValid && bValid && aDate !== bDate) return key === "date-asc" ? aDate - bDate : bDate - aDate;
      if (key === "date-desc") return b.index - a.index;
    }
    return a.index - b.index;
  }).map(({ item }) => item);
}
