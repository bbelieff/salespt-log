/**
 * POST /api/oauth/authorize — 동의 화면의 [연결 허용]·[취소](mcp-connector PR-2).
 * 로그인한 본인만, 같은 사이트에서 보낸 폼만(CSRF) 받는다. 요청 값은 처음부터 다시 검증하고 303 으로 앱에 돌려보낸다.
 */
import { NextResponse } from "next/server";
import { getSessionEmail } from "@/auth/identity";
import { appBaseUrl } from "@/config";
import { approveAuthorization, checkAuthorizeRequest, errorRedirect, type AuthorizeParams } from "@/service/mcp-oauth";
import { withApiTiming } from "@/lib/analytics/api-timing";

const FIELDS = ["client_id", "redirect_uri", "response_type", "state", "code_challenge", "code_challenge_method", "scope", "resource"] as const;

function sameSite(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (origin) return origin === new URL(appBaseUrl()).origin;
  return req.headers.get("sec-fetch-site") === "same-origin";
}

async function POST_handler(req: Request) {
  if (!sameSite(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const email = await getSessionEmail();
  if (!email) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const fd = await req.formData();
  const params: AuthorizeParams = {};
  for (const k of FIELDS) { const v = fd.get(k); if (typeof v === "string") params[k] = v; }
  const check = await checkAuthorizeRequest(params);
  if (check.kind === "fatal") return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  if (check.kind === "redirect") return NextResponse.redirect(check.url, 303);
  const url = fd.get("decision") === "allow"
    ? await approveAuthorization(email, check.req)
    : errorRedirect(check.req.redirectUri, check.req.state, "access_denied");
  return NextResponse.redirect(url, 303);
}

export const POST = withApiTiming("api/oauth/authorize:POST", POST_handler);
