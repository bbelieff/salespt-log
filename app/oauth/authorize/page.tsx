/**
 * /oauth/authorize — AI 앱 연결 동의 화면(mcp-connector PR-2, ADR-0041).
 * 로그인은 미들웨어가 확인한다(없으면 구글 로그인 뒤 여기로 돌아옴). client·redirect_uri 를 믿을 수 없으면 앱으로 돌려보내지 않는다.
 */
import { redirect } from "next/navigation";
import { getSessionEmail } from "@/auth/identity";
import { isMcpConnectorUser } from "@/config";
import { checkAuthorizeRequest, type AuthorizeParams } from "@/service/mcp-oauth";
import McpAuthError from "@/components/mcp/McpAuthError";
import McpConsentForm from "@/components/mcp/McpConsentForm";

export const dynamic = "force-dynamic";
// same-origin: 밖으로는 주소(code·state)를 넘기지 않되, [연결 허용] 폼 POST 에는 Origin 이 실린다.
// no-referrer 면 크롬이 Origin: null 을 보내 CSRF 검사(sameSite)에 403 으로 막힌다(2026-12-14 운영 첫 연결).
export const metadata = { title: "AI 앱 연결", referrer: "same-origin" };

const FIELDS = ["client_id", "redirect_uri", "response_type", "state", "code_challenge", "code_challenge_method", "scope", "resource"] as const;

export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const params: AuthorizeParams = {};
  for (const k of FIELDS) { const v = sp[k]; const s = Array.isArray(v) ? v[0] : v; if (typeof s === "string") params[k] = s; }

  const email = await getSessionEmail();
  if (!email) {
    const back = `/oauth/authorize?${new URLSearchParams(params as Record<string, string>).toString()}`;
    redirect(`/?returnTo=${encodeURIComponent(back)}`);
  }

  const check = await checkAuthorizeRequest(params);
  if (check.kind === "fatal") return <McpAuthError title="연결할 수 없어요" message={check.message} />;
  if (check.kind === "redirect") redirect(check.url);
  if (!isMcpConnectorUser(email)) {
    return <McpAuthError title="아직 열리지 않았어요" message="이 계정은 AI 앱 연결을 아직 쓸 수 없어요. 열리면 새소식으로 알려 드릴게요." />;
  }

  const { client, redirectUri } = check.req;
  const host = (() => { try { return new URL(client.clientId.startsWith("https://") ? client.clientId : redirectUri).hostname; } catch { return ""; } })();
  return (
    <McpConsentForm clientName={client.name} clientHost={host} email={email}
      params={Object.fromEntries(Object.entries(params).filter((e): e is [string, string] => typeof e[1] === "string"))} />
  );
}
