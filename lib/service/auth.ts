/**
 * Layer: service — Self-claim (수강생 / 트레이너 두 경로).
 *
 * 수강생 (cohort = 숫자):
 *   1. Drive API 시트 이름 정확 일치 검색 (`세일즈PT_ N기 이름 수강생 경영일지`)
 *   2. 매칭 1개 →
 *      - admin 사전 등록 row 가 이미 있으면 → email 만 갱신, status 그대로 (즉시 활성).
 *      - row 없으면 → 새 row append (status=pending). 관리자 승인 필요.
 *   3. 0개/복수 → ClaimError("not_found")
 *
 * 트레이너 (cohort = "T"):
 *   1. Drive 검색 X (트레이너는 본인 시트 없음)
 *   2. registry 에 role=trainer, status=pending 으로 신규 append
 *   3. 관리자가 /admin 에서 승인 → status=active 로 전환
 *
 * 승인 흐름 (P10 2026-06-14 승인게이트 제거):
 *   - 수강생(trainee) self-claim 은 Drive 시트가 (cohort,name)으로 매칭된 정상
 *     참가자이므로 status=active 즉시 입장(아레나·8기·현재기수 대기 없음).
 *   - 트레이너(T, 시트 없음)만 status=pending → admin 승인 후 active.
 *   - admin prep row(email 빈) 매칭 시는 status 보존(이미 active).
 *
 * PR B-2 (2026-05-13):
 *   trainee 신규 append 경로 (prep row 없는 케이스) 에서도 시트 B3/C3/O1/O2 를
 *   readProfileBundle 로 1회 fetch → registry I~L 캐시에 stamp. 평시 시트 read 0회
 *   목표의 두 번째 단계. 실패 시 빈값으로 진행 (B-3 sync 버튼이 backfill).
 */
import { isSheetlessTenantKey } from "@/util/tenant-key";
import { isOrgCohortLabel } from "@/types";
import { readSheetlessProfileFromDb } from "@/repo/db/course-dates";
import {
  findSheetByCohortName,
  findExistingSheetIdByCohortName,
  claimRegistry,
  findUserByEmail,
  isNumericCohortArchived,
} from "@/repo/users";
import { getArchivedCohortSet } from "@/repo/cohorts";
import { writeProfile, readProfileBundle } from "@/repo/sales";
import { arenaCohortLabelParts } from "@/service/cohort-token";
import { migrateArenaCarryover } from "@/service/arena-carryover";
import { findArenaRowBySheetId } from "@/repo/users-claim";
import type { CachedLabels } from "@/repo/users-claim";
import { writeCourseDatesToDb } from "@/repo/db/course-dates";

export type ClaimErrorReason = "not_found" | "ambiguous";

export class ClaimError extends Error {
  constructor(public reason: ClaimErrorReason) {
    super(`claim error: ${reason}`);
    this.name = "ClaimError";
  }
}

export interface ClaimResult {
  email: string;
  cohort: string;
  name: string;
  spreadsheetId: string;
  role: "trainee" | "trainer";
  status: "active" | "pending" | "archived";
}

const EMPTY_CACHED: CachedLabels = {
  cohortLabel: "",
  nameLabel: "",
  courseStartISO: "",
  graduationISO: "",
};

function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

/**
 * 시트 메타 1회 fetch → registry I~L 캐시 stamp 용. 실패는 빈값으로 흡수.
 * spreadsheetId 가 빈 문자열이면 fetch 안 함 (트레이너 케이스).
 */
async function fetchCachedLabels(spreadsheetId: string): Promise<CachedLabels> {
  if (!spreadsheetId) return EMPTY_CACHED;
  if (isSheetlessTenantKey(spreadsheetId)) {
    // ADR-0038: 시트 없는 수강생 — 기수·이름·날짜는 사전등록 DB 행에 이미 있다(시트 read 0).
    const p = await readSheetlessProfileFromDb(spreadsheetId).catch(() => null);
    return p ? { cohortLabel: p.cohort, nameLabel: p.name, courseStartISO: p.courseStartISO, graduationISO: p.graduationISO } : EMPTY_CACHED;
  }
  try {
    const b = await readProfileBundle(spreadsheetId);
    return {
      cohortLabel: b.cohort,
      nameLabel: b.name,
      courseStartISO: toISO(b.courseStart),
      graduationISO: toISO(b.graduation),
    };
  } catch (e) {
    console.warn(
      `[auth] cached labels fetch 실패 (sheet=${spreadsheetId}) — 빈값으로 등록. ` +
        `admin /admin/users [🔄 동기화] 에서 backfill 가능.`,
      e instanceof Error ? e.message : e,
    );
    return EMPTY_CACHED;
  }
}

/**
 * 아레나 시트 가드 (arena-numeric-duplicate-claim-guard) — 순수, 테스트 대상.
 * 해석된 spreadsheetId 가 이미 아레나(A시즌-기수) 행으로 등록돼 있는데 **숫자 기수**로
 * 클레임하면, 숫자 기수 행을 만들지 않고 그 아레나 (cohort, name) 으로 흡수한다.
 * (하나의 시트 = 한 사람당 한 행, 아레나 시트엔 숫자 기수 행 금지.)
 */
export function resolveArenaSheetClaim(
  claim: { cohort: string; name: string },
  arenaRow: { cohort: string; name: string } | null,
): { cohort: string; name: string; redirected: boolean } {
  const claimingArena = /^A\d+-/.test(String(claim.cohort).trim());
  if (arenaRow && !claimingArena) {
    return { cohort: arenaRow.cohort, name: arenaRow.name, redirected: true };
  }
  return {
    cohort: String(claim.cohort).trim(),
    name: claim.name,
    redirected: false,
  };
}

export async function claimAccount(
  email: string,
  cohort: string,
  name: string,
  /** 관리자 이메일이면 true — 라우트가 판정해 넘긴다(서비스는 로그인 모듈을 부르지 않는다). */
  opts: { isAdmin?: boolean } = {},
): Promise<ClaimResult> {
  // 상시형 조직은 「조직 이름 + 이름」으로 연결하지 않는다 — 사람마다 한 번 쓰는 연결 링크(/join)로만(ADR-0046).
  if (isOrgCohortLabel(cohort)) throw new ClaimError("not_found");
  const existing = await findUserByEmail(email);
  // 보관(행 status=archived 또는 cohorts 탭 보관 기수)뿐이면 short-circuit 하지 않고
  // 신규 클레임 진행(아레나 재참가 합류 — rejoin §2). cohorts read 는 클레임 1회뿐이라
  // hot-path 아님(findUserByEmail 에선 분리, claim-stuck 2026-06-12).
  let existingArchived = existing?.status === "archived";
  if (existing && !existingArchived) {
    const archivedLabels = await getArchivedCohortSet().catch(() => new Set<string>());
    existingArchived = isNumericCohortArchived(existing.role, existing.cohort, archivedLabels);
  }
  if (existing && !existingArchived) {
    // 관리자 본인 시험 계정(0기 GM, 2026-10-06 belie) — 트레이너 행이 있는 관리자도 사전등록 수강생 행을 클레임할 수 있게. 일반 사용자는 영향 없음.
    const claimCohortUpper = String(cohort).trim().toUpperCase();
    // 트레이너 본인 페이지(0기 코스텝, 2026-11-06 belie): 트레이너도 0기 사전등록 행만은 클레임할 수 있다.
    const isAdminTraineeClaim =
      (opts.isAdmin === true || (existing.role === "trainer" && claimCohortUpper === "0")) &&
      existing.role !== "trainee" && claimCohortUpper !== "T";
    if (!isAdminTraineeClaim) {
      return {
        email: existing.email,
        cohort: existing.cohort,
        name: existing.name,
        spreadsheetId: existing.spreadsheetId,
        role: existing.role === "admin" ? "trainer" : existing.role,
        status: existing.status,
      };
    }
  }

  const cohortTrim = String(cohort).trim();
  const isTrainer = cohortTrim.toUpperCase() === "T";

  if (isTrainer) {
    // 트레이너는 시트 없음 → cached 빈값.
    await claimRegistry(email, "T", name, "", "trainer", "pending");
    return {
      email,
      cohort: "T",
      name: name.trim(),
      spreadsheetId: "",
      role: "trainer",
      status: "pending",
    };
  }

  // 멀티 계정 per 시트: 같은 (cohort, name) 으로 이미 누군가 등록되어 있으면
  // 그 spreadsheetId 재사용 (Drive 매칭 우회 — 시트 이름이 prep 패턴과
  // 달라도 추가 계정 OK). 신규는 Drive 검색 fallback.
  const existingSheetId = await findExistingSheetIdByCohortName(cohortTrim, name);
  const spreadsheetId =
    existingSheetId ?? (await findSheetByCohortName(cohortTrim, name));
  if (!spreadsheetId) throw new ClaimError("not_found");

  // 가드: 이 시트가 이미 아레나(A\d+-) 행으로 등록돼 있으면, 숫자 기수로 클레임해도
  // 숫자 행을 만들지 않고 그 아레나 (cohort,name) 으로 흡수(중복 숫자 행 재발 차단).
  const arenaRow = await findArenaRowBySheetId(spreadsheetId);
  const resolved = resolveArenaSheetClaim({ cohort: cohortTrim, name }, arenaRow);

  // 시트 메타 1회 fetch — prep row 케이스에선 claimRegistry 가 cached 무시하므로
  // 헛수고지만, 신규 append 가 압도적으로 흔한 경로이고 readProfileBundle 은
  // 단일 batchGet 이라 비용 무시 가능. prep row 면 빠르게 통과.
  const cached = await fetchCachedLabels(spreadsheetId);

  // DB 배선(BBE-57) — best-effort, claimAccount 성공을 막지 않는다. users 행이 아직
  // 없으면(BBE-55 dual-write 머지 전) 0 rows affected 로 조용히 no-op — 정상 동작.
  // Sheets(registry I~L)가 여전히 정본 폴백이라 실패해도 클레임 자체는 안전.
  // ⚠️ BBE-55 통합 시 순서 주의(적대적 리뷰 지적, 2026-08-08): 이 호출은 UPDATE-only —
  // users 행이 이 시점까지 생성돼 있어야 값이 실제로 박힌다. BBE-55 가 claimAccount 안에
  // row 생성 로직을 넣는다면 **이 줄보다 먼저** 와야 한다. 나중에 오면 최초 로그인 시
  // 즉시 backfill 되는 효과가 영구히 무산되고(admin 🔄 동기화 버튼에만 의존), 조용히
  // 실패하는 형태라 못 알아챌 수 있다.
  try {
    await writeCourseDatesToDb(email, resolved.cohort, cached.courseStartISO, cached.graduationISO);
  } catch (e) {
    console.warn(`[auth] course dates DB 동기화 실패(무시, Sheets 폴백 유지) — email=${email}`, e);
  }

  // claimRegistry 는 prep row(빈 email) 발견 시 그 자리 채움(I~L 보존), 다른
  // 계정으로 점유된 row 있으면 새 row append(같은 spreadsheetId + cached 공유),
  // 신규면 fresh append(cached 포함).
  // 클레임 성공 = Drive 시트가 (cohort,name)으로 매칭된 정상 참가자 → 즉시 active
  // (승인 게이트 제거, P10). 아레나·8기·현재기수 모두 명단/시트 매칭이라 대기 불요.
  // 트레이너(T, 시트 없음)만 위 isTrainer 분기에서 pending 으로 별도 처리.
  await claimRegistry(
    email,
    resolved.cohort,
    resolved.name,
    spreadsheetId,
    "trainee",
    "active",
    cached,
  );
  // 첫 등록자만 시트 B3/C3 작성 (이미 등록된 사람 있으면 덮어쓰지 않음).
  // 아레나로 흡수(redirected)된 경우엔 시트를 건드리지 않음 — B3 에 숫자 기수
  // 오염 방지(이미 아레나 시트로 셋업돼 있음).
  if (!existingSheetId && !resolved.redirected) {
    await writeProfile(spreadsheetId, resolved.cohort, resolved.name);
  }

  // 실제 등록된 status 를 다시 읽어 정확한 결과 반환 (prep row 매칭이면 active,
  // 신규 append 면 pending).
  const persisted = await findUserByEmail(email);
  const status: "active" | "pending" = persisted?.status === "active" ? "active" : "pending";

  // 아레나면 "A{시즌}-{기수}기" 라벨 유지, 일반은 숫자(기 strip).
  // (아레나로 흡수됐으면 resolved.cohort 가 A시즌-기수 → 아레나 라벨로 표기.)
  const parts = arenaCohortLabelParts(resolved.cohort);
  const cohortLabel = parts
    ? `A${parts.season}-${parts.gisu}기`
    : resolved.cohort.replace(/기\s*$/, "").trim();

  // 아레나 클레임 완료 → 이전 기수 파이프라인 자동 이월 1회 (carryover §2, 멱등).
  // 실패해도 클레임은 성공(warn) — backfill 은 admin "이월 실행" 버튼.
  if (parts) {
    try {
      const r = await migrateArenaCarryover(email);
      if (r.prior) {
        console.warn(
          `[claim] carryover ${email}: 미팅 ${r.meetings.copied}복사/${r.meetings.skipped}스킵, ` +
            `계약 ${r.contracts.copied}복사/${r.contracts.skipped}스킵, failed ${r.meetings.failed.length + r.contracts.failed.length}`,
        );
      }
    } catch (e) {
      console.warn("[claim] carryover 실패 (클레임은 성공):", e instanceof Error ? e.message : e);
    }
  }
  return {
    email,
    cohort: cohortLabel,
    name: resolved.name.trim(),
    spreadsheetId,
    role: "trainee",
    status,
  };
}
