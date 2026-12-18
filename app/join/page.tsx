/**
 * /join#<연결 링크> — 조직 연결 링크로 구글 계정을 조직 명단의 한 사람에 잇는다(ADR-0046).
 * 로그인 없이 열린다(로그인은 이 화면의 구글 단추로). 링크 확인·연결은 /api/org/join.
 */
import OrgJoinEntry from "@/components/org/OrgJoinEntry";

export const metadata = { title: "경영일지 연결" };

export default function JoinPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 p-6">
      <OrgJoinEntry />
    </main>
  );
}
