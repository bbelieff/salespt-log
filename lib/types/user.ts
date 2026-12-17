/**
 * Layer: types — 사용자(마스터 레지스트리) + 기수 그룹/정렬 헬퍼(repo·component 공유).
 * index.ts 배럴에서 재수출(2026-07-19, 500줄 캡 분리). 소비자는 `@/types` 유지.
 * SSOT: data-model.md · ADR-0007/0014.
 */
import { z } from "zod";
import { isOrgCohortLabel } from "./org-cohort";

// ── 사용자 — 마스터 레지스트리 ─────────────────────────────────
export const User = z.object({
  email: z.string().email(),
  cohort: z.string(), // 예: "7" (수강생) / "T" (트레이너) / 빈값(admin)
  name: z.string(),
  spreadsheetId: z.string(), // 트레이너·admin 은 빈 문자열 허용
  role: z.enum(["trainee", "trainer", "admin"]).default("trainee"),
  /** active=정상, pending=승인 대기, archived=종강 보관(아레나 재참가 시 옛 기수 행 — 라우팅 미사용, arena-carryover §1) */
  status: z.enum(["active", "pending", "archived"]).default("active"),
  /** 수강생 row 의 담당 트레이너 email (관리자가 배정). 빈값 = 미배정. */
  assignedTrainer: z.string().default(""),
  /** 기수 내 팀 (예: "서울", "부산"). 빈값 = 미배정 → 기수 박스 내 개별 카드. */
  team: z.string().default(""),
  /** 시트 B3 캐시 (예: "PRM 7기"). 빈값이면 enrichUsersWithDates 가 fallback 으로
   *  시트 fetch. PR B (2026-05-13) 에서 도입 — registry SSOT 가 시트 SSOT 의
   *  주요 메타를 그림자로 저장해 평시 시트 read 0회 달성. */
  cohortLabel: z.string().default(""),
  /** 시트 C3 캐시 (예: "김상목"). 빈값이면 fallback. */
  nameLabel: z.string().default(""),
  /** 시트 O1 ISO date (YYYY-MM-DD) 캐시. 빈값이면 fallback. */
  courseStartISO: z.string().default(""),
  /** 시트 O2 ISO date (YYYY-MM-DD) 캐시. 빈값이면 fallback. */
  graduationISO: z.string().default(""),
  /** 박스 내 admin 수동 정렬 순서 (M 컬럼). 0 = 미정렬 (이름 알파 fallback, box 하단),
   *  >0 = explicit ASC. dnd-kit 드래그 후 box 내 카드들에 1..N 일괄 재할당.
   *  PR C-1 (2026-05-13). 같은 (cohort, team) 박스 단위로 의미 부여 — 다른 박스 간에는
   *  비교 안 함. */
  sortOrder: z.number().int().nonnegative().default(0),
  /** Drive 부모 폴더 경로/URL (온보딩 입력, registry N). */
  driveParentPath: z.string().default(""),
  /** 01 피드백업체 폴더 ID (자동 탐색 결과, registry O). */
  feedbackFolderId: z.string().default(""),
  /** Drive 연결 상태: "ok" / "" (미연결) / "error" (registry P). */
  driveLinkStatus: z.string().default(""),
  /** 아레나 회장/입금 메모 (registry Q, "회장"/"입금"/"회장,입금"/빈). 전광판 입금자 모수 필터용. */
  memo: z.string().default(""),
  /** 아레나 회장이 맡은 cohort (registry R, 기 제거형 예 "A1-1"). 빈값=일반 참가자.
   *  role 은 trainee 유지(회장도 플레이어). 값 있으면 "기수임원" 조회 권한 (§6). */
  captainOf: z.string().default(""),
  /** 구글 캘린더 refresh token (registry S) — AES-256-GCM 암호화(ADR-0028). 빈값=미연결. */
  gcalToken: z.string().default(""),
  /** 구글 캘린더 설정 JSON (registry T) — {calendarId}. 빈값=기본(primary). */
  gcalSettings: z.string().default(""),
});
export type User = z.infer<typeof User>;

/** 그룹/정렬 키: 아레나 회장(captainOf)이 옛 기수로 저장돼도 올바른 아레나 그룹으로
 * 통일. captainOf 우선, 없으면 cohort. 기 접미사 제거(arena-grouping §1).
 * repo(listAllUsers 정렬)·component(그룹 박스) 공유 — 최하위 types 레이어 배치. */
export function cohortGroupKey(cohort: string, captainOf?: string): string {
  const cap = String(captainOf ?? "").trim();
  const base = (cap || String(cohort ?? "")).replace(/기\s*$/, "").trim();
  return base || "—";
}

/** 정렬 튜플(사전식): 일반 기수 desc → 아레나(A시즌-기수) desc → 기타 끝.
 *  기수 박스는 위에서 아래로 최신 → 과거이며, 아레나는 정규 기수 아래에 둔다
 *  (2026-09-14 belie 지시 — 이전에는 아레나가 맨 위였다). */
export function cohortSortTuple(groupKey: string): [number, number, number] {
  // 그룹 우선순위: 일반 기수(0) → 아레나(1) → 기타(2).
  // 아레나를 일반 기수 아래로 내린다 — 평소 보는 것은 최신 정규 기수이고
  // 아레나는 시즌 단위라 자주 열지 않는다(2026-09-14 belie 지시).
  // 같은 그룹 안에서는 숫자 desc(최신순): 11기 → 10기 → 9기.
  const m = /^A(\d+)-(\d+)/.exec(groupKey);
  if (m) return [1, -parseInt(m[1]!, 10), -parseInt(m[2]!, 10)];
  const n = parseInt(groupKey, 10);
  if (Number.isFinite(n)) return [0, -n, 0];
  return [2, 0, 0];
}

/** 그룹키 정렬 비교자(repo·component 공유). cohortSortTuple 사전식 비교. */
export function cohortGroupCompare(a: string, b: string): number {
  const ka = cohortSortTuple(a), kb = cohortSortTuple(b);
  return ka[0] - kb[0] || ka[1] - kb[1] || ka[2] - kb[2];
}

/** 그룹키 → 상위 카테고리. A시즌-0기=테스트(테스터), A시즌-N기=아레나, 「이름(조직)」=조직(ADR-0044), 그 외 숫자=수강생.
 *  날짜 추측 없이 라벨 모양만으로 결정(admin-cohort-category-boxes). */
export function cohortCategory(groupKey: string): "수강생" | "아레나" | "조직" | "테스트" {
  if (isOrgCohortLabel(groupKey)) return "조직";
  if (/^A\d+-0$/.test(groupKey)) return "테스트";
  if (/^A\d+-/.test(groupKey)) return "아레나";
  return "수강생";
}
export const COHORT_CATEGORY_ORDER = ["수강생", "아레나", "조직", "테스트"] as const;
