import { redirect } from "next/navigation";
import { getSessionEmail, getSignedInEmail, canViewAdminPages } from "@/auth/identity";
import TopHeader from "@/components/TopHeader";
import DirtyProvider from "@/components/DirtyGuard";
import { findUserByEmail } from "@/repo/users";
import { adminNames } from "@/config";
export default async function TrainerLayout({children}:{children:React.ReactNode}) {
  const sessionEmail = await getSessionEmail();
  if (!sessionEmail) {
    // 접속이 멈춘 조직원(ADR-0046)은 로그인돼 있다 — 지원·초대 화면이 로그인 버튼을 되풀이하지 않게 안내 화면(/)으로.
    if (await getSignedInEmail()) redirect("/");
    return children;
  }
  // 마스터 메뉴 복귀는 /admin 화면들과 동일하게 페이지 최상단 행(배너)에 둔다(수리3 ①).
  const [canBackToAdmin, account] = await Promise.all([
    canViewAdminPages(sessionEmail), findUserByEmail(sessionEmail),
  ]);
  const name = account?.name || adminNames()[sessionEmail.toLowerCase()] || sessionEmail;
  return <DirtyProvider><TopHeader pageEmoji="" pageTitle="트레이너" sessionIdentity={{ name, email: sessionEmail }} pageAction={canBackToAdmin ? { href: "/admin", label: "← 마스터 메뉴" } : undefined} />{children}</DirtyProvider>;
}
