/**
 * DB생산 매입DB 「공급처별 비용」 — 구매목록 비용과 DB 목록 성과를 공급처 이름으로 잇는 순수 함수(2026-12-06 3STEP).
 *
 * - 구매비 = 개당단가(부가세 제외) × 주문개수 — summarizeCost 와 같은 식. 구매목록 「공급처」(저장 키 업체명) 기준.
 * - DB·미팅·계약 = DB 목록 매입DB 줄. 단계 셈은 DB 목록 「공급처별 성과」(summarizeSuppliers)를 그대로 쓴다.
 * - 이름은 normalizeDbSheetCompany 로 맞춘다(띄어쓰기·(주)·대소문자 무시). 이름 없는 구매·DB 는 「공급처 미입력」 한 줄.
 * - 전체 기간. 단가 칸은 나눌 값이 0 이면 null(화면 「—」).
 * - 합계의 단가는 구매비와 DB 가 둘 다 있는 줄만으로 나눈다 — 구매 기록 없는 공급처의 DB 가 분모에 들어가면 단가가 실제보다 싸 보인다.
 * 화면은 ../_components/SupplierCostPanel.tsx.
 */
import { normalizeDbSheetCompany, type DbSheetLead } from "@/types/db-sheet";
import {
  BLANK_SUPPLIER_LABEL,
  SUPPLIER_MIN_SAMPLE,
  summarizeSuppliers,
  type SupplierHeadline,
} from "../../db-sheet/_components/supplier-summary";

export type SupplierCostRow = {
  /** 정규화한 이름. "" = 공급처 미입력. */
  key: string;
  label: string;
  /** 부가세 제외 구매비. */
  cost: number;
  /** 구매목록 주문개수 합. */
  purchased: number;
  /** 구매목록 줄이 하나라도 있나 — 0원 구매와 「구매 기록 없음」을 가른다. */
  hasPurchase: boolean;
  /** DB 목록 매입DB 줄 수. */
  dbs: number;
  meetings: number;
  contracts: number;
  perDb: number | null;
  perMeeting: number | null;
  perContract: number | null;
};

export type SupplierCostData = {
  rows: SupplierCostRow[];
  total: SupplierCostRow;
  /** 가장 적게 든 공급처 key — 비교할 공급처가 둘 이상이고 DB 가 SUPPLIER_MIN_SAMPLE 건 이상일 때만. */
  best: string | null;
  /** best 를 고른 칸 — 화면이 그 칸을 강조한다. */
  bestBy: "perContract" | "perMeeting" | null;
  headline: SupplierHeadline | null;
  /** 합계 단가에서 뺀 줄(구매비·DB 중 한쪽만 있음)의 이름 — 화면이 한 줄로 알린다. */
  leftOut: string[];
};

type PurchaseRow = Record<string, unknown>;

const n = (v: unknown): number => Number(v ?? 0) || 0;
const per = (cost: number, count: number): number | null => (cost > 0 && count > 0 ? Math.round(cost / count) : null);

function blankRow(key: string, label: string): SupplierCostRow {
  return { key, label, cost: 0, purchased: 0, hasPurchase: false, dbs: 0, meetings: 0, contracts: 0, perDb: null, perMeeting: null, perContract: null };
}

function withUnitCosts(row: SupplierCostRow): SupplierCostRow {
  return { ...row, perDb: per(row.cost, row.dbs), perMeeting: per(row.cost, row.meetings), perContract: per(row.cost, row.contracts) };
}

/** 구매비 큰 순 → DB 많은 순 → 이름순. 공급처 미입력은 늘 마지막. */
function compareRows(a: SupplierCostRow, b: SupplierCostRow): number {
  if (!a.key !== !b.key) return a.key ? -1 : 1;
  return b.cost - a.cost || b.dbs - a.dbs || a.label.localeCompare(b.label, "ko");
}

function cheapest(rows: SupplierCostRow[], pick: (row: SupplierCostRow) => number | null): SupplierCostRow | null {
  const pool = rows.filter((row) => row.key && row.dbs >= SUPPLIER_MIN_SAMPLE && pick(row) !== null);
  if (pool.length < 2) return null;
  return [...pool].sort((a, b) => pick(a)! - pick(b)! || b.dbs - a.dbs || a.label.localeCompare(b.label, "ko"))[0]!;
}

function headlineFor(rows: SupplierCostRow[]): Pick<SupplierCostData, "best" | "bestBy" | "headline"> {
  const byContract = cheapest(rows, (row) => row.perContract);
  if (byContract) {
    return { best: byContract.key, bestBy: "perContract", headline: { before: "계약 1건에 가장 적게 든 공급처 ", name: byContract.label, after: ` · 계약당 ${byContract.perContract!.toLocaleString("ko-KR")}원` } };
  }
  const byMeeting = cheapest(rows, (row) => row.perMeeting);
  if (byMeeting) {
    return { best: byMeeting.key, bestBy: "perMeeting", headline: { before: "미팅 1건에 가장 적게 든 공급처 ", name: byMeeting.label, after: ` · 미팅당 ${byMeeting.perMeeting!.toLocaleString("ko-KR")}원` } };
  }
  return { best: null, bestBy: null, headline: null };
}

export function summarizeSupplierCost(purchases: readonly PurchaseRow[], leads: readonly DbSheetLead[]): SupplierCostData {
  const groups = new Map<string, SupplierCostRow>();
  const rowFor = (name: string): SupplierCostRow => {
    const key = normalizeDbSheetCompany(name.trim());
    let row = groups.get(key);
    if (!row) {
      row = blankRow(key, key ? name.trim() : BLANK_SUPPLIER_LABEL);
      groups.set(key, row);
    }
    return row;
  };

  for (const purchase of purchases) {
    const row = rowFor(String(purchase["업체명"] ?? ""));
    row.cost += n(purchase["개당단가"]) * n(purchase["주문개수"]);
    row.purchased += n(purchase["주문개수"]);
    row.hasPurchase = true;
  }

  const bought = leads.filter((lead) => lead.channel === "매입DB");
  for (const s of summarizeSuppliers(bought, { from: "", to: "" }).rows) {
    const row = rowFor(s.supplier);
    row.dbs += s.total;
    row.meetings += s.meetings;
    row.contracts += s.contracts;
  }

  const rows = [...groups.values()].map(withUnitCosts).sort(compareRows);
  // 공급처 미입력 줄은 구매비와 DB 가 서로 다른 건이라 단가를 만들지 않는다.
  const blank = rows.find((row) => !row.key);
  if (blank) Object.assign(blank, { perDb: null, perMeeting: null, perContract: null });

  const sum = rows.reduce((acc, row) => ({
    ...acc,
    cost: acc.cost + row.cost,
    purchased: acc.purchased + row.purchased,
    hasPurchase: acc.hasPurchase || row.hasPurchase,
    dbs: acc.dbs + row.dbs,
    meetings: acc.meetings + row.meetings,
    contracts: acc.contracts + row.contracts,
  }), blankRow("total", "합계"));

  const paired = rows.filter((row) => row.hasPurchase && row.dbs > 0);
  const base = paired.reduce((acc, row) => ({ cost: acc.cost + row.cost, dbs: acc.dbs + row.dbs, meetings: acc.meetings + row.meetings, contracts: acc.contracts + row.contracts }), { cost: 0, dbs: 0, meetings: 0, contracts: 0 });
  const total = { ...sum, perDb: per(base.cost, base.dbs), perMeeting: per(base.cost, base.meetings), perContract: per(base.cost, base.contracts) };
  const leftOut = paired.length ? rows.filter((row) => !paired.includes(row)).map((row) => row.label) : [];

  return { rows, total, leftOut, ...headlineFor(rows) };
}

/** DB 목록에 매입DB 가 있는데 구매목록에 한 줄도 없는 공급처 수 — DB관리 탭 「DB생산」 옆 숫자(구매비를 빼먹으면 계약당 비용을 못 낸다). */
export function countMissingPurchase(purchases: readonly PurchaseRow[], leads: readonly DbSheetLead[]): number {
  return summarizeSupplierCost(purchases, leads).rows.filter((row) => row.key && row.dbs > 0 && !row.hasPurchase).length;
}
