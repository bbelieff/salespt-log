import SimpleAuthScreen from "@/components/simple-auth/SimpleAuthScreen";

export const metadata = { title: "공동인증 서류 조회" };

/** 업무도구 — 공동인증 서류 조회(계약 후 실무). 간편인증 서류 조회와 같은 화면을 공동인증서 탭으로 연다(belie 2026-12-04). */
export default function CertDocsPage() {
  return <SimpleAuthScreen initialMode="cert" />;
}
