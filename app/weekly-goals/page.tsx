import { redirect } from "next/navigation";
import { currentOrgViewName, getSessionEmail, getEffectiveRole } from "@/auth/identity";
import OrgViewOnlyBanner from "@/components/org/OrgViewOnlyBanner";
import WeeklyGoalPage from "@/components/weekly-goals/WeeklyGoalPage";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const email = await getSessionEmail();
  if (!email) redirect("/");
  const { role, status } = await getEffectiveRole(email);
  if (status === "pending" || (role === "trainer" && status !== "active")) redirect("/");
  const params = await searchParams;
  const value = (key: string) => typeof params[key] === "string" ? params[key] as string : "";
  // 조직 관리자 「기록 보기」 띠 — (app) 셸 밖 화면이라 여기서도 단다(누구 기록인지 늘 보이게, ADR-0046).
  const orgViewName = await currentOrgViewName();
  return <>
    {orgViewName && <OrgViewOnlyBanner name={orgViewName} />}
    <WeeklyGoalPage student={value("student")} date={value("date")} week={value("week")} returnTo={value("returnTo")} trainer={role === "trainer" || role === "admin"} />
  </>;
}
