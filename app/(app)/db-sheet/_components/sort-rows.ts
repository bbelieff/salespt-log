/**
 * DB 목록 정렬 — 표 머리글·폰 「목록 정렬」이 같이 쓴다.
 * 기본(belie 2026-12-04): 도달 STEP 낮은 순(아직 손 갈 DB 먼저), 같은 STEP 안에서는 유입일 최근 순. 같은 STEP 안 순서는 오름·내림과 상관없이 늘 최근 순. 「기본 순서」(null)는 받은 순서 그대로.
 */
import { outcomes, stepStage, type Key, type Row } from "./model";

export type DbSort = { key: Key; desc: boolean };
export const DEFAULT_SORT: DbSort = { key: "step", desc: false };
/** 새 항목으로 정렬을 바꿀 때 첫 방향 — 도달 STEP 은 낮은 순(기본과 같게), 나머지는 내림(유입일이면 최근 순). */
export const firstDesc = (key: Key) => key !== "step";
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
