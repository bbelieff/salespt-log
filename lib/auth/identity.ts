/**
 * 인증·신원·권한 헬퍼.
 *
 * 역할:
 *   - admin   (env ADMIN_EMAILS): 모든 사용자 조회·편집
 *   - trainer (registry role=trainer, status=active): 본인 + 담당 수강생
 *   - trainee: 본인만
 *   - pending trainer (status=pending): 승인 대기 화면만
 *
 * Impersonation (cookie `salespt_as`):
 *   - admin: 누구든 OK
 *   - trainer: 자기 담당 수강생만
 *   - 조직 관리자: 「기록 보기」로 연 자기 조직원 한 사람만, 읽기만(쿠키 `salespt_org_view`, ADR-0046)
 *   - trainee: 불가
 */
import { cookies, headers } from "next/headers";
import { identityFingerprint } from "@/auth/identity-fingerprint";
import { TAB_IDENTITY_HEADER, TAB_IDENTITY_MISMATCH } from "@/auth/tab-identity";
import { auth } from "@/auth";
import { isDevStubAuthed } from "@/auth/dev-stub";
import { adminEmails } from "@/config";
import { findUserByEmail, findTrainerByEmail, parseAssignedTrainers } from "@/repo/users";
import { resolveOwnArenaIdentity } from "@/repo/users-arena";
import { findOrgManagerByEmail } from "@/repo/db/org-manage";
import { ORG_VIEW_COOKIE, ORG_VIEW_MAX_AGE } from "@/auth/org-view";
import { isPausedAccount } from "@/service/paused-member";
import { isPausedOrgMember } from "@/types";
import { canAccessManagedStudent } from "@/service/trainer-student-access";

const AS_COOKIE = "salespt_as";
const ARENA_SELF_COOKIE = "salespt_arena_self";

/** 수강생출신 트레이너의 현재 유효한 자기보기 여부(P14).
 * raw flag만 보지 않고 매 요청 현재 학생/아레나 자격에 다시 결박한다. */
export async function isArenaSelfView(): Promise<boolean> {
  const context = await resolveStudentViewContext();
  return context.ok && (context.mode === "own" || context.mode === "arena");
}

/** 아레나 self-view 토글 set/unset. */
export async function setArenaSelfView(on: boolean): Promise<void> {
  const jar = await cookies();
  if (!on) {
    jar.delete(ARENA_SELF_COOKIE);
    return;
  }
  jar.set(ARENA_SELF_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return adminEmails().includes(email.toLowerCase());
}

/**
 * 로그인한 구글 계정 그대로 — 보관(퇴사)한 조직원도 돌려준다.
 * 기록에 닿지 않는 곳에서만 쓴다: 「접속이 멈춘 계정」 안내(/), 조직 연결 링크, 강의 등록(/claim). 나머지는 getSessionEmail.
 *
 * STUB_USER_EMAIL fallback 은 **dev 전용** — 프로덕션에서 이게 살아있으면
 * 미들웨어(쿠키 기반)와 server component(STUB fallback) 간 인증 판정이 어긋나
 * `/` ↔ `/admin` 무한 리다이렉트 루프 발생. (incident: 2026-05-11 ERR_TOO_MANY_REDIRECTS)
 */
export async function getSignedInEmail(): Promise<string | null> {
  const session = await auth();
  if (session?.user?.email) return session.user.email;
  // 미들웨어와 동일 가드(@/auth/dev-stub) — dev stub fallback. 프로덕션 무영향.
  if (isDevStubAuthed()) return process.env.STUB_USER_EMAIL!;
  return null;
}

/** 로그인한 사람과, 그 사람 본인 기록이 멈췄는지(보관한 조직원, ADR-0046 결정 9). 멈춘 사람은 트레이너로도 일할 때만 남는다. */
async function currentSession(): Promise<{ email: string; ownPaused: boolean } | null> {
  const email = await getSignedInEmail();
  if (!email) return null;
  const ownPaused = !isAdminEmail(email) && (await isPausedAccount(email));
  return ownPaused && (await findTrainerByEmail(email))?.status !== "active" ? null : { email, ownPaused };
}

/**
 * 실제 로그인한 사용자 email (impersonation 무시).
 * 보관(퇴사)한 조직원이면 null — 화면도 API 도 신원을 여기서 얻으므로 함께 멈춘다(ADR-0046 결정 9).
 * 트레이너로도 일하는 사람은 로그인은 그대로다(트레이너 화면·담당 수강생). 멈춘 본인 기록은
 * resolveStudentViewContext(화면) · getActiveUserEmail(이메일로 읽고 쓰는 API) · canImpersonate(대상이 본인일 때)가 열지 않는다.
 */
export async function getSessionEmail(): Promise<string | null> {
  return (await currentSession())?.email ?? null;
}

export type EffectiveRole = "admin" | "trainer" | "trainee";

export type StudentViewContextCode =
  | "unauthenticated"
  | "invalid_student_target"
  | "student_target_required"
  | "student_view_forbidden";

export type StudentViewContext =
  | {
      ok: true;
      mode: "own" | "assigned" | "arena";
      email: string;
      sheetOverride?: string;
    }
  | { ok: false; status: 401 | 403; code: StudentViewContextCode };

export class StudentViewContextError extends Error {
  constructor(
    public readonly code: StudentViewContextCode,
    public readonly status: 401 | 403,
  ) {
    super(code);
    this.name = "StudentViewContextError";
  }
}

/**
 * 관리부서 멤버 — registry trainer row 중 B 컬럼(cohort)="관리".
 * 권한: /admin/users, /admin/trainers, /admin/cohorts **조회 가능** (편집 X).
 */
export async function isManagementMember(
  email: string | null | undefined,
): Promise<boolean> {
  if (!email) return false;
  const u = await findTrainerByEmail(email);
  return (
    !!u &&
    u.role === "trainer" &&
    u.status === "active" &&
    u.cohort.trim() === "관리"
  );
}

/** admin OR management — 조회 권한 게이트. */
export async function canViewAdminPages(
  email: string | null | undefined,
): Promise<boolean> {
  if (!email) return false;
  if (isAdminEmail(email)) return true;
  return isManagementMember(email);
}

/** admin env 우선, 그 다음 registry. 미등록 = trainee. */
export async function getEffectiveRole(
  email: string | null | undefined,
): Promise<{ role: EffectiveRole; status: "active" | "pending" | "archived" }> {
  if (!email) return { role: "trainee", status: "active" };
  if (isAdminEmail(email)) return { role: "admin", status: "active" };
  const trainer = await findTrainerByEmail(email);
  const user = await findUserByEmail(email);
  const u = trainer?.status === "active" ? trainer : user ?? trainer;
  if (!u) return { role: "trainee", status: "active" };
  return { role: u.role, status: u.status };
}

/**
 * 학생 화면의 현재 신원·권한을 서버에서 매 요청 다시 해석한다.
 *
 * 쿠키는 의도만 전달한다. `salespt_as` 는 canImpersonate()와 현재 대상 시트,
 * `salespt_arena_self` 는 현재 본인 수강생/아레나 자격과 다시 결박돼야 한다.
 * 옵션은 self-view를 켜기 직전의 검증용이며 권한 원천을 바꾸지 않는다.
 */
export async function resolveStudentViewContext(options?: {
  selfViewRequested?: boolean;
  ignoreTarget?: boolean;
}): Promise<StudentViewContext> {
  const sessionEmail = await getSessionEmail();
  if (!sessionEmail) {
    return { ok: false, status: 401, code: "unauthenticated" };
  }

  const jar = await cookies();
  const requestedTarget = jar.get(AS_COOKIE)?.value?.trim() ?? "";
  if (requestedTarget && !options?.ignoreTarget) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requestedTarget)) {
      return { ok: false, status: 403, code: "invalid_student_target" };
    }
    if (!(await canImpersonate(sessionEmail, requestedTarget))) {
      return { ok: false, status: 403, code: "invalid_student_target" };
    }
    const target = await findUserByEmail(requestedTarget, { fresh: true });
    if (!target || target.role !== "trainee" || !target.spreadsheetId) {
      return { ok: false, status: 403, code: "invalid_student_target" };
    }
    return { ok: true, mode: "assigned", email: target.email.toLowerCase() };
  }

  const [role, user, trainer] = await Promise.all([
    getEffectiveRole(sessionEmail),
    findUserByEmail(sessionEmail, { fresh: true }),
    findTrainerByEmail(sessionEmail),
  ]);
  const ownStudent =
    user?.role === "trainee" && user.status !== "pending" && !!user.spreadsheetId && !isPausedOrgMember(user);

  if (role.role !== "trainer") {
    return ownStudent
      ? { ok: true, mode: "own", email: sessionEmail.toLowerCase() }
      : { ok: false, status: 403, code: "student_view_forbidden" };
  }

  const selfViewRequested =
    options?.selfViewRequested ?? jar.get(ARENA_SELF_COOKIE)?.value === "1";
  if (!selfViewRequested) {
    return { ok: false, status: 403, code: "student_target_required" };
  }
  if (ownStudent) {
    return { ok: true, mode: "own", email: sessionEmail.toLowerCase() };
  }
  // 멈춘 조직원 — 아래 아레나 찾기는 보관 여부를 보지 않고 같은 행을 다시 찾아 주므로 여기서 끝낸다.
  if (!trainer || trainer.status !== "active" || isPausedOrgMember(user)) {
    return { ok: false, status: 403, code: "student_view_forbidden" };
  }
  const ownArenaIdentity = await resolveOwnArenaIdentity(sessionEmail, trainer.name);
  return ownArenaIdentity
    ? {
        ok: true,
        mode: "arena",
        email: ownArenaIdentity.email,
        sheetOverride: ownArenaIdentity.spreadsheetId,
      }
    : { ok: false, status: 403, code: "student_view_forbidden" };
}

export async function requireStudentViewContext(): Promise<
  Extract<StudentViewContext, { ok: true }>
> {
  const context = await resolveStudentViewContext();
  if (!context.ok) {
    throw new StudentViewContextError(context.code, context.status);
  }
  return context;
}

/**
 * impersonation 권한 게이트.
 *   - 본인 (self): OK (멈춘 조직원은 아님)
 *   - admin: 누구든
 *   - active trainer: 자기가 (다중) 담당 매핑에 포함된 trainee
 *     + 트레이너관리 권한(등급·활성 수강생 조회/수정)이 허락하는 trainee (2026-11-06 belie
 *       「활성수강생 전부 조회·수정 권한인데 담당만 열린다」). 쓰기는 operation="write" 권한.
 *     단 관리자·트레이너 본인 수강생 페이지(0기 GM·0기 코스텝)는 담당이 아니면 열지 않는다.
 *
 * 2026-05-11: 단일 매칭 (===) → parseAssignedTrainers().includes() 로 수정.
 */
export async function canImpersonate(
  sessionEmail: string,
  targetEmail: string,
  operation: "read" | "write" = "read",
): Promise<boolean> {
  if (sessionEmail.toLowerCase() === targetEmail.toLowerCase()) return !(await isPausedAccount(sessionEmail));
  if (isAdminEmail(sessionEmail)) return true;
  if (operation === "read" && (await canOrgManagerView(sessionEmail, targetEmail))) return true;
  const session = await findTrainerByEmail(sessionEmail);
  if (!session || session.role !== "trainer" || session.status !== "active") return false;
  const target = await findUserByEmail(targetEmail, { fresh: true });
  if (!target || target.role !== "trainee") return false;
  if (parseAssignedTrainers(target.assignedTrainer).includes(sessionEmail.toLowerCase())) return true;
  if (isAdminEmail(targetEmail) || (await findTrainerByEmail(targetEmail))) return false;
  return canAccessManagedStudent(sessionEmail, targetEmail, operation);
}

/** 「기록 보기」로 연 사람(보기 쿠키). 요청 밖이면 없음. */
async function orgViewTarget(): Promise<string> {
  try {
    return ((await cookies()).get(ORG_VIEW_COOKIE)?.value ?? "").trim().toLowerCase();
  } catch {
    return "";
  }
}

/**
 * 조직 관리자 보기 전용(ADR-0046) — 보기 쿠키가 가리키는 그 사람이고, 로그인한 본인이 그 사람 조직의
 * 관리자일 때만(보관한 사람 기록도 본다). 쓰기 권한은 주지 않는다.
 */
export async function canOrgManagerView(sessionEmail: string, targetEmail: string): Promise<boolean> {
  const target = targetEmail.trim().toLowerCase();
  if (!target || (await orgViewTarget()) !== target) return false;
  const mgr = await findOrgManagerByEmail(sessionEmail);
  if (!mgr) return false;
  const row = await findUserByEmail(target, { fresh: true });
  return !!row && row.cohort === mgr.label && row.role === "trainee";
}

/** 조직 관리자 「기록 보기」 시작·끝 — 대리 조회 쿠키와 보기 전용 표시 쿠키를 함께 건다. 권한은 호출부가 확인한다. */
export async function setOrgView(target: string | null): Promise<void> {
  const jar = await cookies();
  if (!target) {
    jar.delete(AS_COOKIE);
    jar.delete(ORG_VIEW_COOKIE);
    return;
  }
  const opts = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ORG_VIEW_MAX_AGE,
  };
  jar.set(AS_COOKIE, target.toLowerCase(), opts);
  jar.set(ORG_VIEW_COOKIE, target.toLowerCase(), opts);
}

/** 보기 쿠키가 가리키는 사람 이메일("" = 보기 중 아님). 쿠키가 있는 동안은 쓰기가 막히므로 띠를 항상 보여 준다. */
export async function currentOrgViewTarget(): Promise<string> {
  return (await getSessionEmail()) ? orgViewTarget() : "";
}

/** 「기록 보기」 띠에 쓸 이름("" = 보기 중 아님). 마스터 관리자는 보기 전용이 아니라 띠도 없다. */
export async function currentOrgViewName(): Promise<string> {
  const target = isAdminEmail(await getSessionEmail()) ? "" : await currentOrgViewTarget();
  return target ? (await findUserByEmail(target))?.name || "조직원" : "";
}

/** 현재 작업 대상 — impersonation 적용. 미인증이거나, 대상이 멈춘 본인 기록이면 throw. */
export async function getActiveUserEmail(operation: "read" | "write" = "read"): Promise<string> {
  const session = await currentSession();
  if (!session) throw new Error("[auth] 로그인이 필요합니다.");

  const as = (await cookies()).get(AS_COOKIE)?.value;
  if (as?.includes("@") && (await canImpersonate(session.email, as, operation))) return as.toLowerCase();
  if (session.ownPaused) throw new StudentViewContextError("student_view_forbidden", 403);
  return session.email;
}

/**
 * 쓰기 경로 전용 대상 이메일.
 *
 * **R4 W1-1 / ADR-0031(G1 = 편집 완전 해제)**: archived(수료·보관) 쓰기 차단을 **폐지**한다.
 * 수료 후에도 자기 기록을 계속 입력·수정하는 무제한 CRM 이 목적이므로, 종강이 저장을 막지 않는다.
 * (구 동작 = archived 읽기전용, archived-login-access 2026-07-07 — ADR-0031 §4 가 supersede.)
 *
 * ⚠️ **적용 범위 = 전 기수 전역**(cohort 인자·조회 없음). 파일럿 게이트(chooseWriteSource)는
 * sales-write 등 **쓰기 경로**에만 있고 권한 계층엔 없다 — 즉 비파일럿 수료생도 이 시점부터
 * 1~MAX_SHEET_WEEK 날짜에 자기 시트를 쓸 수 있다(belie G1 '편집 완전 해제'의 귀결).
 * 11주+ 는 시트 좌표가 없어 DB 경로로만 저장한다(sales-write·contact 의 11주+ 분기, ADR-0031·0032).
 * 함수는 **유지**한다(≈30개 쓰기 라우트 호출부 무변경 + "여기가 쓰기 진입점" 표식).
 * 되돌리려면 이 함수 하나만 옛 구현으로 복원하면 된다(롤백 지점 단일화).
 * 미인증 throw 는 동일 — 인증 자체는 그대로 요구한다.
 */
export async function getWritableUserEmail(): Promise<string> {
  await assertTabIdentity();
  const context = await resolveStudentViewContext();
  if (context.ok && context.mode === "arena") return context.email;
  return getActiveUserEmail("write");
}

/** 탭 신원 오류 — 다른 탭에서 대리접속 대상이 바뀐 뒤 이 탭이 저장하려 할 때. */
export class TabIdentityMismatchError extends Error {
  readonly status = 409;
  constructor() { super(TAB_IDENTITY_MISMATCH); this.name = "TabIdentityMismatchError"; }
}

/**
 * 쓰기 요청에 실린 탭 지문(lib/auth/tab-identity.ts)이 지금 신원과 다르면 막는다.
 * 지문은 /api/whoami 와 같은 계산(getActiveUserEmail 읽기 기준). 머리말이 없으면 검사하지 않는다.
 */
export async function assertTabIdentity(): Promise<void> {
  let stamped: string | null = null;
  try { stamped = (await headers()).get(TAB_IDENTITY_HEADER); } catch { return; } // 요청 밖(스크립트) — 검사 없음
  if (!stamped) return;
  const active = await getActiveUserEmail();
  if (identityFingerprint(active) !== stamped) throw new TabIdentityMismatchError();
}

/** admin/trainer 만 impersonation 설정 가능. 권한 위반 시 throw. */
export async function setImpersonation(target: string | null): Promise<void> {
  const sessionEmail = await getSessionEmail();
  if (!sessionEmail) throw new Error("[auth] 로그인이 필요합니다.");

  const jar = await cookies();
  if (!target) {
    jar.delete(AS_COOKIE);
    return;
  }
  const allowed = await canImpersonate(sessionEmail, target);
  if (!allowed) {
    throw new Error("[auth] 이 사용자를 조회할 권한이 없습니다.");
  }
  jar.set(AS_COOKIE, target.toLowerCase(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}
