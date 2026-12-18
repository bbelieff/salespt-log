/**
 * PendingApprovalScreen — 승인 대기 안내 화면 (트레이너·수강생 공용).
 *
 * 사용처:
 *   - app/trainer/page.tsx : trainer + status=pending
 *   - app/page.tsx         : trainee + status=pending
 *   - 보관(퇴사)된 조직원 — title·icon 만 바꿔 같은 화면(ADR-0046)
 *
 * 사용자 액션: 로그아웃만 가능 (다른 진입 차단).
 */
import LogoutButton from "./LogoutButton";

export default function PendingApprovalScreen({
  subtitle = "관리자 승인 후 이용할 수 있습니다.",
  title = "승인 대기 중",
  icon = "⏳",
}: {
  /** 역할별 추가 안내 한 줄 (수강생/트레이너 등). */
  subtitle?: string;
  /** 보관(퇴사)된 조직원 화면은 「접속이 멈춘 계정」(ADR-0046). */
  title?: string;
  icon?: string;
}) {
  return (
    <main className="min-h-dvh bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <div className="mb-4 text-4xl">{icon}</div>
        <h1 className="text-2xl font-black text-slate-900 mb-2">{title}</h1>
        <p className="text-sm text-slate-500">{subtitle}</p>
        <div className="mt-6">
          <LogoutButton
            className="text-sm text-slate-700 underline-offset-2 hover:underline"
            label="로그아웃"
          />
        </div>
      </div>
    </main>
  );
}
