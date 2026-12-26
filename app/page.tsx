/**
 * / — 인트로 + 로그인 페이지 (server component).
 * 검증된 returnTo가 있으면 로그인 후 그 화면으로 복귀하며, 권한은 목적지에서 검사.
 *
 * 라우팅 (역할별):
 *   - 미로그인         → LoginScene (Google 버튼)
 *   - admin           → /admin (항상). impersonation 쿠키 남아있어도 마스터 랜딩으로.
 *   - trainer pending → /trainer (대기 화면)
 *   - trainer (active)→ /trainer (담당 수강생 목록). impersonation 쿠키는 직접
 *                       /dashboard 진입 시에만 효과 — 트레이너 랜딩 우선.
 *   - trainee active   → /dashboard
 *   - trainee pending  → PendingApprovalScreen (관리자 승인 대기)
 *   - trainee 미등록   → /claim  (**R4 G2 이후 /claim 강등의 유일한 사유**)
 *   - trainee 보관(수료)→ /dashboard — 무제한 CRM(R4 G2, 2026-07-26). 본인 시트 보유 시 계속 이용.
 *   - 조직원 보관(퇴사) → 「접속이 멈춘 계정」(ADR-0046) · 관리만 하는 조직 관리자 → /org
 *
 * 변경 (fix/admin-always-land):
 *  - 이전: admin 이 impersonation 쿠키 있으면 즉시 /dashboard 진입.
 *          → 옛 쿠키가 남아있는 admin 이 로그인하면 의도와 달리 dashboard 직진.
 *  - 변경: admin/trainer 는 무조건 본인 메뉴 페이지(/admin, /trainer) 로 안착.
 *          impersonation 은 그 페이지에서 명시적으로 사용자 선택했을 때만 발동
 *          (POST /api/admin/switch + 클라이언트 router.push("/dashboard")).
 */
import { redirect } from "next/navigation";
import type { Route } from "next";
import { findUserByEmail } from "@/repo/users";
import { findOrgManagerByEmail } from "@/repo/db/org-manage";
import { isOrgCohortLabel } from "@/types";
import {
  getSessionEmail,
  getSignedInEmail,
  getEffectiveRole,
  resolveStudentViewContext,
} from "@/auth/identity";
import LoginScene from "@/components/auth/LoginScene";
import PendingApprovalScreen from "@/components/auth/PendingApprovalScreen";
import { restoreRolePath } from "@/service/role-view";
import { safeLoginReturn } from "@/util/login-return";

// **force-dynamic** — claim 직후 router.push("/") 했을 때 옛 캐시가 보이면
// 안 됨. 사고 (2026-05-13): 새 사용자가 /claim 성공해도 홈 server component
// 캐시가 stale 이라 findUserByEmail null → 다시 redirect("/claim") → 사용자가
// "필드만 reset 되고 안 들어가진다" 인식. force-dynamic + claim API 의 revalidatePath
// 둘 다 보강.
export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ returnTo?: string | string[]; loginError?: string | string[] }>;
}) {
  const params = await searchParams;
  const returnTo = safeLoginReturn(params?.returnTo);
  const sessionEmail = await getSignedInEmail();
  if (!sessionEmail) return <LoginScene returnTo={returnTo ?? "/"} loginError={!!params?.loginError} />;
  // 로그인은 했지만 접속이 멈춘 조직원(보관·퇴사, ADR-0046) — 다른 화면은 모두 여기로 돌려보내므로 returnTo 보다 먼저 본다.
  if (!(await getSessionEmail())) {
    return <PendingApprovalScreen icon="⏸" title="접속이 멈춘 계정이에요" subtitle="조직 관리자에게 문의해 주세요." />;
  }

  // An explicit application/invitation entry wins over the default role landing.
  // The destination still performs its normal authentication/authorization checks.
  if (returnTo) redirect(returnTo as Route);

  const { role } = await getEffectiveRole(sessionEmail);

  if (role === "admin") {
    redirect("/admin");
  }

  const remembered = await restoreRolePath(sessionEmail);
  if (remembered) redirect(remembered as Route);

  if (role === "trainer") {
    // raw 쿠키가 아니라 현재 권한·본인 행까지 다시 확인된 자기보기만 복원한다.
    const context = await resolveStudentViewContext();
    if (context.ok && context.mode !== "assigned") redirect("/dashboard");
    redirect("/trainer"); // pending 이면 /trainer 가 대기 화면 렌더
  }

  // trainee
  // null 이면 fresh(캐시 우회) 1회 재확인 — claim 직후 unstable_cache 전파 지연으로
  // 방금 등록 행을 못 보고 /claim 으로 튕기던 무반응 루프 차단(claim-stuck 2026-06-12).
  // 정상 사용자는 첫 read 에서 잡혀 fresh read 안 함(quota 영향 최소).
  let user = await findUserByEmail(sessionEmail);
  if (!user) user = await findUserByEmail(sessionEmail, { fresh: true });
  if (!user) redirect("/claim");
  // **R4 G2(2026-07-26)**: 수료 후에도 쓰는 무제한 CRM → 보관(archived·보관 기수)이어도
  // 본인 시트가 있으면 그대로 입장한다. **미등록(시트 없음)만 /claim**.
  // 이전에는 여기서 status==="archived" / isNumericCohortArchived 로 강등했고
  // hasOwnSheet 예외가 그걸 면제했다(archived-login-access 2026-07-07) — 그 예외가 기본이 됐다.
  // 재참가가 필요한 사람은 /claim 을 직접 열어 이용(강제 리다이렉트만 없음, 클레임 자체는 유지).
  // 부수효과: cohorts 탭 read 가 라우팅에서 빠져 홈 hot-path quota 도 줄어든다.
  // 행 없음은 위 `if (!user) redirect("/claim")` 가 이미 처리했다. 등록된 행은 보관·시트유무
  // 무관하게 통과 — 시트 없는 행을 강등하면 claimAccount short-circuit 으로 무한루프(적대리뷰).
  // 트레이너처럼 수강생도 admin 승인 필요 (2026-05-12).
  // 기존 active trainee 들은 영향 없음 (이미 status=active).
  if (user.status === "pending") {
    return (
      <PendingApprovalScreen subtitle="관리자 승인 후 작성할 수 있어요. 조금만 기다려 주세요." />
    );
  }
  // 상시형 조직(ADR-0046): 관리만 하는 관리자는 조직 관리로 연다.
  if (isOrgCohortLabel(user.cohort) && (await findOrgManagerByEmail(sessionEmail))?.manageOnly) redirect("/org");
  redirect("/dashboard");
}
