/**
 * GET /api/org/dashboard — 조직 관리 「현황」 탭(조직 관리자 대시보드, ADR-0046).
 *
 * ?org=<조직 라벨>(마스터 관리자만) & q=<분기 번호> | from=YYYY-MM-DD&to=YYYY-MM-DD → OrgDashboardView(사람마다의 숫자).
 * 조직 관리자는 자기 조직만 — `org` 가 다른 조직이면 403. 보는 사람은 로그인한 본인(대리 보기 쿠키와 무관).
 * 오류: 401 · 403 forbidden · 404 not_found · 400 bad_request — { error, message }
 */
import { NextResponse } from "next/server";
import { withApiTiming } from "@/lib/analytics/api-timing";
import { loadOrgDashboard } from "@/service/org-dashboard";
import { orgPeriodPickFromParams } from "@/types";
import { orgErrorResponse, orgViewer } from "../respond";

async function GET_handler(req: Request) {
  const viewer = await orgViewer();
  if (!viewer) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const url = new URL(req.url);
  try {
    const view = await loadOrgDashboard(viewer, url.searchParams.get("org") ?? undefined, orgPeriodPickFromParams(url.searchParams));
    return NextResponse.json(view, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return orgErrorResponse(e);
  }
}

export const GET = withApiTiming("api/org/dashboard:GET", GET_handler);
