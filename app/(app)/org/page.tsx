/**
 * /org — 조직 관리(새 조직 도입 3단계, ADR-0046). 조직 관리자(captain_of = 자기 조직 라벨)만.
 * 「현황」(조직 관리자 대시보드, 기본) | 「사람 관리」 두 탭(OrgHome). PC 는 넓은 폭(wide) — 사람 목록 + 표.
 * 아니면 처음 화면으로 — 마스터 관리자는 관리자 › 기수 관리 › 「조직 관리 →」(/admin/org)로 들어간다.
 * 데이터·권한은 /api/org 가 다시 확인한다(이 가드는 화면 입구일 뿐).
 */
import { redirect } from "next/navigation";
import PageContainer from "@/components/PageContainer";
import TopHeader from "@/components/TopHeader";
import OrgHome from "@/components/org/OrgHome";
import { getSessionEmail } from "@/auth/identity";
import { isOrgManager } from "@/service/org-manage";

export const metadata = { title: "조직 관리" };
export const dynamic = "force-dynamic";

export default async function OrgPage() {
  const sessionEmail = await getSessionEmail();
  if (!sessionEmail || !(await isOrgManager(sessionEmail))) redirect("/");
  return (
    <>
      <TopHeader pageEmoji="" pageTitle="조직 관리" />
      <PageContainer width="wide" className="px-4 py-5">
        <OrgHome />
      </PageContainer>
    </>
  );
}
