/**
 * /api/org — 조직 관리 화면(새 조직 도입 3단계, ADR-0046).
 *
 * GET  ?org=<조직 라벨>(마스터 관리자만) & q=<분기 번호> | from=YYYY-MM-DD&to=YYYY-MM-DD → OrgManageView
 * POST ?org=… body = OrgAction → OrgActionResult(새 화면 값, 인원 추가·연결 링크는 inviteUrl 한 번)
 * 조직 관리자는 자기 조직만 — `org` 가 다른 조직이면 403. 보는 사람은 로그인한 본인(대리 보기 쿠키와 무관).
 * 오류: 401 · 403 forbidden · 404 not_found · 400 bad_request · 502 unavailable — { error, message }
 */
import { NextResponse } from "next/server";
import { withApiTiming } from "@/lib/analytics/api-timing";
import { applyOrgAction, loadOrgManage } from "@/service/org-manage";
import { orgPeriodPickFromParams } from "@/types";
import { orgErrorResponse, orgViewer } from "./respond";

async function GET_handler(req: Request) {
  const viewer = await orgViewer();
  if (!viewer) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const url = new URL(req.url);
  try {
    const view = await loadOrgManage(viewer, url.searchParams.get("org") ?? undefined, orgPeriodPickFromParams(url.searchParams));
    return NextResponse.json(view, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return orgErrorResponse(e);
  }
}

async function POST_handler(req: Request) {
  const viewer = await orgViewer();
  if (!viewer) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const url = new URL(req.url);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request", message: "요청 형식이 올바르지 않아요." }, { status: 400 });
  }
  try {
    const result = await applyOrgAction(viewer, url.searchParams.get("org") ?? undefined, body);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return orgErrorResponse(e);
  }
}

export const GET = withApiTiming("api/org:GET", GET_handler);
export const POST = withApiTiming("api/org:POST", POST_handler);
