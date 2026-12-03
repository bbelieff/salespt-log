/**
 * DB 목록 정렬 — 표 머리글·폰 「목록 정렬」이 같이 쓴다.
 * 기본(2026-12-03 belie): 도달 STEP 높은 순, 같은 STEP 안에서는 유입일 최근 순. 「기본 순서」(null)는 받은 순서 그대로.
 */
import { outcomes, stepStage, type Key, type Row } from "./model";

export type DbSort = { key: Key; desc: boolean };
export const DEFAULT_SORT: DbSort = { key: "step", desc: true };
const STAGES = ["미컨택", "DB컨택중", "상담 중", "미팅예약", "실무진행", "완료", "장기관리", "진행종료"];

export function sortDbRows<T extends Row>(rows: T[], sort: DbSort | null): T[] {
  if (!sort) return rows;
  return [...rows].sort((a, b) => {
    if (sort.key === "step") {
      const n = stepStage(a).rank - stepStage(b).rank;
      return n ? (sort.desc ? -n : n) : (b.date || "").localeCompare(a.date || "");
    }
    const av = a[sort.key], bv = b[sort.key];
    if (!av || !bv) return av ? -1 : bv ? 1 : 0;
    const rank = sort.key === "result" ? outcomes : sort.key === "stage" ? STAGES : null;
    const n = rank ? rank.indexOf(av) - rank.indexOf(bv) : av.localeCompare(bv);
    return sort.desc ? -n : n;
  });
}
