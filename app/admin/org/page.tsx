/**
 * /admin/org?org=<조직 라벨> — 마스터 관리자의 조직 관리(ADR-0046). 기수 관리의 「조직 관리 →」에서 온다.
 * 관리부서(보기 전용 관리자)는 들어오지 않는다 — 상시형 조직은 마스터 관리자만 본다(ADR-0044).
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionEmail, isAdminEmail } from "@/auth/identity";
import OrgManageView from "@/components/org/OrgManageView";
import { isOrgCohortLabel } from "@/types";

export const metadata = { title: "조직 관리" };
export const dynamic = "force-dynamic";

export default async function AdminOrgPage({ searchParams }: { searchParams?: Promise<{ org?: string | string[] }> }) {
  const sessionEmail = await getSessionEmail();
  if (!sessionEmail || !isAdminEmail(sessionEmail)) redirect("/admin");
  const raw = (await searchParams)?.org;
  const org = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? "";
  if (!isOrgCohortLabel(org)) redirect("/admin/cohorts");
  return (
    <main className="mx-auto max-w-2xl px-4 py-5">
      <Link href="/admin/cohorts" className="mb-3 inline-flex min-h-11 items-center text-xs font-bold text-slate-500 hover:text-slate-800">
        ← 기수 관리
      </Link>
      <OrgManageView org={org} />
    </main>
  );
}
