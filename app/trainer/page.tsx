/**
 * /trainer — 트레이너 랜딩 (수강생 관리의 read-only 권한축소판).
 *
 * **2026-05-15 개편**: 이전 단순 grid 목록(TrainerLanding) → admin/users 와 동일한
 * 기수박스 > 팀박스 > TraineeCard 계층(TrainerCohortView). 기본은 내 담당만
 * 보이고, **본인 담당 카드에만** [주간목표]/[웹앱] 버튼이 활성화됨.
 *
 * **force-dynamic**: admin 이 /admin/trainers 에서 담당 배정 직후 트레이너가
 * 이 페이지를 열면 즉시 반영되어야 함. 페이지 레벨 RSC 캐시 회피.
 */
import { redirect } from "next/navigation";
import {
  getSessionEmail,
  getEffectiveRole,
  canViewAdminPages,
  isAdminEmail,
} from "@/auth/identity";
import { adminEmails, adminNames } from "@/config";
import {
  findUserByEmail,
  findTrainerByEmail,
  listDistinctUsers,
  isReservedTrainee,
} from "@/repo/users";
import { getArchivedCohortSet } from "@/repo/cohorts";
import { trainerReadGrants } from "@/service/trainer-student-access";
import { enrichUsersWithDates, enrichUsersWithStats } from "@/service";
import TrainerCohortView from "@/components/auth/TrainerCohortView";
import { isOrgCohortLabel } from "@/types";

export const dynamic = "force-dynamic";

export default async function TrainerPage() {
  const sessionEmail = await getSessionEmail();
  if (!sessionEmail) redirect("/");

  const { role, status } = await getEffectiveRole(sessionEmail);

  // admin 도 트레이너 페이지 열람 가능 (마스터 메뉴 → "트레이너 페이지").
  const isAdmin = role === "admin";
  if (!isAdmin && role !== "trainer") redirect("/");
  if (!isAdmin && status === "pending") redirect("/trainer/apply");
  if (!isAdmin && status !== "active") redirect("/");

  // 트레이너 본인 수강생 페이지(0기 코스텝)가 있어도 이름은 트레이너 행에서.
  const trainer = (await findTrainerByEmail(sessionEmail)) ?? (await findUserByEmail(sessionEmail));
  // 트레이너관리 「활성 수강생 조회」 권한이면 담당 아닌 활성 수강생에게도 [웹앱]·[주간목표](2026-11-06 belie).
  // 수석은 아레나·보관 기수까지(2026-11-12 belie) — 등급·권한부여 설정 그대로, 서버 규칙과 같은 분류.
  const grants = isAdmin ? { active: false, arena: false, archived: false } : await trainerReadGrants(sessionEmail);
  const openActive = grants.active;

  // 전체 수강생 명단 — admin/users 와 동일한 활성/보관 분리.
  // 유보(reserved) 와 pending 은 트레이너에게 안 보임 (admin 영역).
  const [all, archivedSet] = await Promise.all([
    listDistinctUsers(),
    getArchivedCohortSet(),
  ]);
  // 상시형 조직(ADR-0044) 사람은 세일즈PT 트레이너 화면에 넣지 않는다 — 조직 관리는 마스터 관리자·조직 관리자 몫.
  const activeApprovedTrainees = all.filter(
    (u) => u.role === "trainee" && u.status === "active" && !isOrgCohortLabel(u.cohort),
  );
  const regularTrainees = activeApprovedTrainees.filter(
    (u) => !isReservedTrainee(u),
  );
  const enriched = await enrichUsersWithDates(regularTrainees);
  // 8주 funnel stats (E4:E6) — 카드의 "예정/완료/계약" 표시용. cache 공유.
  const withStats = await enrichUsersWithStats(enriched);

  // activeTrainers — /admin/users 와 동일 합성·필터 규칙:
  //   (1) ADMIN_EMAILS 멤버 중 registry row 없는 사람은 synth admin row 합성.
  //   (2) registry trainer + status=active OR ADMIN_EMAILS 멤버.
  //   (3) 관리부서(cohort="관리") 는 트레이너 풀에서 제외.
  // 트레이너 페이지에서는 dropdown 안 쓰지만 nameByEmail (담당 표시) lookup 용.
  const adminLc = adminEmails();
  const adminNameMap = adminNames();
  const allEmailsLc = new Set(all.map((u) => u.email.toLowerCase()));
  const synthAdmins = adminLc
    .filter((e) => !allEmailsLc.has(e))
    .map((e) => ({
      email: e,
      cohort: "",
      name: adminNameMap[e] ?? e.split("@")[0] ?? e,
      spreadsheetId: "",
      role: "admin" as const,
      status: "active" as const,
      assignedTrainer: "",
      team: "",
      cohortLabel: "",
      nameLabel: "",
      courseStartISO: "",
      graduationISO: "",
      sortOrder: 0,
    }));
  const adminSet = new Set(adminLc);
  const fullList = [...all, ...synthAdmins].map((u) => {
    const lc = u.email.toLowerCase();
    if (!adminSet.has(lc)) return u;
    const override = adminNameMap[lc];
    return override ? { ...u, name: u.name || override } : u;
  });
  const isManagement = (u: { cohort: string }) => u.cohort.trim() === "관리";
  const activeTrainers = fullList.filter((u) => {
    if (isManagement(u)) return false;
    if (u.role === "trainer" && u.status === "active") return true;
    // 관리자 본인의 수강생 행(예: 0기 GM)은 트레이너가 아니다.
    if (u.role !== "trainee" && adminSet.has(u.email.toLowerCase())) return true;
    return false;
  });

  // 관리자(admin) 또는 관리부서(management) 면 마스터 메뉴 진입 가능.
  const canBackToAdmin = await canViewAdminPages(sessionEmail);

  // admin 이름 fallback — ADMIN_NAMES env 매핑 우선.
  const trainerName =
    trainer?.name ||
    (isAdmin && isAdminEmail(sessionEmail)
      ? adminNameMap[sessionEmail.toLowerCase()] ?? sessionEmail
      : sessionEmail);

  const archivedLabels = Array.from(archivedSet);

  // trainer-weekly-entry: 상단 "담당 수강생 주간 목표·PT과제" 링크와 TrainerInvites
  // 렌더를 제거. 주간 목표 진입은 담당 카드의 [주간목표] 링크로 이동.
  // 초대 관리는 admin 화면에 유지, /trainer/weekly-goals 라우트는 그대로 둔다.
  return (
    <TrainerCohortView
      sessionEmail={sessionEmail}
      trainerName={trainerName}
      trainees={withStats}
      activeTrainers={activeTrainers}
      canBackToAdmin={canBackToAdmin}
      archivedCohorts={archivedLabels}
      openActive={openActive}
      openArena={grants.arena}
      openArchived={grants.archived}
    />
  );
}
