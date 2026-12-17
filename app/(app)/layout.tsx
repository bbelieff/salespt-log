/**
 * (app) route group — 로그인 후 5탭 셸.
 *
 * 메뉴는 좌측 사이드탭(DesktopNav) 하나 — PC 는 본문을 밀고, 1024px 미만은 페이지 배너 메뉴 버튼으로 여는 덮는 서랍
 * (2026-11-07 belie, ADR-0036 — 하단 TabBar 대체). content-area 아래 여백은 iOS 안전 영역만.
 *
 * 권한 가드 (server component):
 *   - 미로그인 → /
 *   - pending trainee → 대기 화면 (직접 URL 입력으로 /dashboard 진입 차단).
 *   - admin 은 impersonation 으로 진입할 수 있어 통과.
 *   - active trainee/trainer 통과.
 *   - 보관(퇴사)된 조직원 → 「접속이 멈춘 계정」 화면(ADR-0046). 조직 관리자 「기록 보기」 중이면 맨 위 보기 전용 띠.
 *   - **레지스트리 행 없음 → /claim** — R4 G2 이후 강등의 **유일한** 사유.
 *     보관(수료)·시트 미배정 등 등록된 행은 모두 통과(무제한 CRM) — 시트 없는 행을 강등하면
 *     claimAccount short-circuit 으로 홈↔클레임 루프가 된다(적대리뷰 BLOCKER). 저장도 W1-1 로 열렸다.
 *
 * 페이지 배경: bg-slate-100 (#f1f5f9)
 */
import { redirect } from "next/navigation";
import DesktopNav from "@/components/desktop/DesktopNav";
import DirtyProvider from "@/components/DirtyGuard";
import {
  getSessionEmail,
  isAdminEmail,
  isArenaSelfView,
  resolveStudentViewContext,
  getEffectiveRole,
  currentOrgViewTarget,
} from "@/auth/identity";
import { findUserByEmail } from "@/repo/users";
import { isArchivedOrgMember } from "@/repo/db/org-manage";
import { isOrgCohortLabel } from "@/types";
import OrgViewOnlyBanner from "@/components/org/OrgViewOnlyBanner";
import { shouldRedirectToClaim } from "@/repo/user-priority";
import PendingApprovalScreen from "@/components/auth/PendingApprovalScreen";
import AnnouncementsGate from "@/components/announcements/AnnouncementsGate";
import PullToRefresh from "@/components/PullToRefresh";
import IdentityGuard from "@/components/auth/IdentityGuard";
import "./record-flow.css";
import FollowUpsLauncher from "@/components/dashboard/FollowUpsLauncher";
import VersionUpdateBanner from "@/components/app-version/VersionUpdateBanner";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionEmail = await getSessionEmail();
  if (!sessionEmail) redirect("/");

  // 우하단 「오늘 챙길 일」 — 수강생 화면 맥락(본인·대리접속·아레나)이 있을 때만. 관리자 본인 화면은 조회할 수강생이 없어 숨김.
  let showFollowUpsLauncher = true;
  // admin 본인은 통과 (impersonation 으로 누구든 진입 가능).
  if (isAdminEmail(sessionEmail)) {
    showFollowUpsLauncher = (await resolveStudentViewContext()).ok;
  } else {
    const context = await resolveStudentViewContext();
    const sessionRole = await getEffectiveRole(sessionEmail);
    // 트레이너의 잘못되었거나 만료된 대상 쿠키, 혹은 권한이 사라진 자기보기는
    // 학생 셸을 렌더하지 않고 기존 담당 수강생 목록으로 복구한다.
    if (!context.ok && sessionRole.role === "trainer") redirect("/trainer");

    // 일반 수강생의 미등록/승인대기 판정은 기존 경로를 그대로 보존한다.
    const activeEmail = context.ok ? context.email : sessionEmail;
    const u = await findUserByEmail(activeEmail);
    // 보관한 조직원(ADR-0046)은 접속만 멈춘다 — 조직 행일 때만 DB 를 한 번 더 본다(세피 사람은 추가 조회 없음).
    if (u && isOrgCohortLabel(u.cohort) && (await isArchivedOrgMember(sessionEmail))) return <ArchivedOrgMemberScreen />;
    // 수강생출신 트레이너(시트 없음)는 "내 아레나 일지" self-view(쿠키)일 때만 (app)
    // 대시보드 허용 — 아니면 /trainer(빈 대시보드 방지, P14).
    // ⚠️ **클레임 강등보다 반드시 먼저** — 트레이너는 시트가 없어 강등 판정에 걸리면
    // /claim ↔ / 무한루프가 된다(적대리뷰 2026-07-26). shouldRedirectToClaim 자체도
    // trainee 전용으로 막아뒀지만, 순서로도 이중 방어한다.
    if (u && u.role === "trainer" && u.status === "active" && !(await isArenaSelfView())) {
      redirect("/trainer");
    }
    // **R4 G2(2026-07-26)**: 보관(수료)이어도 본인 시트가 있으면 그대로 입장.
    // **미등록 수강생만 /claim**(직접 URL 차단). page.tsx 와 동일 판정 —
    // 중복 분기를 shouldRedirectToClaim 한 곳으로 통합했다(인벤토리 §2.4).
    // pending 은 아래 대기화면이 담당하므로 여기서 강등하지 않는다.
    // 쓰기 권한은 별도 축(getWritableUserEmail) — W1-1/ADR-0029 가 archived 차단을 **폐지**했으므로
    // 수료자는 입장(이 가드)과 저장(쓰기 진입점)이 둘 다 열린다. 미등록만 클레임으로.
    // 행 자체가 없는 사용자(직접 URL 진입)도 여기서 클레임으로 — master 는 `u &&` 가드 때문에
    // 앱 셸을 그대로 렌더했다(적대리뷰 지적 갭).
    if (shouldRedirectToClaim(u)) redirect("/claim");
    if (u && u.status === "pending") {
      return (
        <PendingApprovalScreen
          subtitle={
            u.role === "trainer"
              ? "관리자 승인 후 담당 수강생을 볼 수 있어요. 조금만 기다려 주세요."
              : "관리자 승인 후 작성할 수 있어요. 조금만 기다려 주세요."
          }
        />
      );
    }
  }

  const orgView = isAdminEmail(sessionEmail) ? "" : await currentOrgViewTarget();
  const orgViewName = orgView ? (await findUserByEmail(orgView))?.name || "조직원" : "";

  return (
    <div className="min-h-dvh bg-slate-100">
      {orgView && <OrgViewOnlyBanner name={orgViewName} />}
      {/* 미저장 이탈 가드(전역) — children(페이지가 register) + TabBar + DesktopNav(사이드바
          라우팅)가 한 컨텍스트 공유. 사이드바도 이동을 일으키므로 반드시 이 안에 있어야 한다. */}
      <DirtyProvider>
        {/* pc(1024px+) 에서만 2단. 그 아래는 지금 그대로 1단 — DesktopNav 가 hidden 이라 자리도 없다.
            TabBar 는 pc:hidden 이라 데스크탑 여백이 필요 없다: main 하단 여백은
            .app-shell-main 이 담당 — 모바일 var(--app-tabbar-height) 그대로,
            데스크탑 0 (globals.css 스코프). 각 페이지의 작은 pc:pb 는 유지.
            desktop-shell = 글래스 스코프 (globals.css — 이 클래스 안에서만 데스크탑
            도장이 걸린다. 모바일·모달·sticky 오프셋은 손대지 않는다). */}
        <div className="desktop-shell pc:flex">
          <DesktopNav />
          <div className="min-w-0 pc:flex-1">
            <main className="app-shell-main">
              {children}
            </main>
          </div>
        </div>
        {/* 우하단 오늘 챙길 일 빠른 보기 — 대시보드는 카드가 있어 컴포넌트가 스스로 숨는다. */}
        {showFollowUpsLauncher && <FollowUpsLauncher />}
      </DirtyProvider>
      {/* 새소식 자동 팝업 (announcement-popup §3) — 조건 미충족 시 null. */}
      <AnnouncementsGate />
      {/* 새 버전 알림 — 배포가 끝나면 아래 가운데에 「새 버전이 나왔어요 · 새로고침」. */}
      <VersionUpdateBanner />
      {/* 모바일 당겨서 새로고침 — PC/모달/가로 스와이프 가드 내장. */}
      <PullToRefresh />
      {/* 탭 신원 가드 — 다른 탭에서 대리접속 대상이 바뀌면 이 탭을 막는다(잘못된 사람에게 저장 방지). */}
      <IdentityGuard />
    </div>
  );
}

/** 보관(퇴사)된 조직원 — 기록은 남고 접속만 멈춘다(ADR-0046). app/page.tsx 와 같은 화면. */
function ArchivedOrgMemberScreen() {
  return <PendingApprovalScreen icon="⏸" title="접속이 멈춘 계정이에요" subtitle="조직 관리자에게 문의해 주세요." />;
}
