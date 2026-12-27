/**
 * POST /api/org/join — 조직 연결 링크(ADR-0046). 링크 글자는 주소 뒤 # 에만 실려 서버 기록에 남지 않고, 여기로 본문으로 온다.
 *
 * { token, mode: "peek" }    → { ok: true, orgName, name, email|null } | 410 { error: "invalid"|"archived" }  (로그인 없이)
 * { token, mode: "connect" } → { ok: true, next } | 401 | 409 { error: "taken" } | 410 { error: "invalid"|"archived" }
 * 연결 = 그 조직원 행에 지금 로그인한 구글 계정을 잇는다(한 번만). 다른 기록에 쓰인 계정·마스터 관리자 계정은 taken.
 */
import { NextResponse } from "next/server";
import { withApiTiming } from "@/lib/analytics/api-timing";
import { getSignedInEmail, isAdminEmail } from "@/auth/identity";
import { connectOrgInvite, isOrgManageOnly, peekOrgInvite } from "@/service/org-manage";
import { orgErrorResponse } from "../respond";

async function POST_handler(req: Request) {
  let body: { token?: unknown; mode?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const token = typeof body.token === "string" ? body.token.trim() : "";
  // 접속이 멈춘 조직원도 로그인한 계정 그대로 — getSessionEmail 이면 로그인 버튼만 되풀이된다. 연결은 그대로 taken 으로 거절한다.
  const email = await getSignedInEmail();
  try {
    if (body.mode === "connect") {
      if (!email) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
      const r = await connectOrgInvite(token, email, isAdminEmail(email));
      if (r === "ok") return NextResponse.json({ ok: true, next: (await isOrgManageOnly(email)) ? "/org" : "/dashboard" });
      return NextResponse.json({ error: r }, { status: r === "taken" ? 409 : 410 });
    }
    const peek = await peekOrgInvite(token);
    if (!peek.ok) return NextResponse.json({ error: peek.reason }, { status: 410 });
    return NextResponse.json({ ok: true, orgName: peek.orgName, name: peek.name, email });
  } catch (e) {
    return orgErrorResponse(e);
  }
}

export const POST = withApiTiming("api/org/join:POST", POST_handler);
