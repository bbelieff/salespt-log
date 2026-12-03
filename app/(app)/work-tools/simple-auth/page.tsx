import SimpleAuthScreen from "@/components/simple-auth/SimpleAuthScreen";

export const metadata = { title: "간편인증 서류 조회" };

/** 업무도구 — 간편인증 서류 조회(docs/plans/active/simple-auth-scraping.md). 로그인은 middleware, 권한은 API 가 본다. 공동인증(/work-tools/cert-docs)과 같은 화면. */
export default function SimpleAuthPage() {
  return <SimpleAuthScreen initialMode="simple" />;
}
