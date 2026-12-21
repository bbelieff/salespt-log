/**
 * POST /api/org/view — 조직원 「기록 보기」 켜기·끄기(ADR-0046).
 * GET  /api/org/view — 보기 띠의 이전/다음·사람 바꾸기 목록(OrgViewPeople) — 조직 관리자 자기 조직만.
 *
 * body { key: string } → 그 조직원을 대리 조회로 연다. 조직 관리자는 **보기 전용**(보기 쿠키 → 쓰기는 미들웨어가 403),
 *                       마스터 관리자는 원래 대리 접속과 같다.
 * body { key: null }   → 끈다(대리 조회·보기 쿠키 모두 지움).
 * ?org= 는 마스터 관리자만. 조직 관리자는 자기 조직의 연결된 사람만 — 아니면 403/404/400.
 */
import { NextResponse } from "next/server";
import { currentOrgViewTarget, setImpersonation, setOrgView } from "@/auth/identity";
import { withApiTiming } from "@/lib/analytics/api-timing";
import { loadOrgViewPeople } from "@/service/org-dashboard";
import { resolveOrgViewTarget } from "@/service/org-manage";
import { orgErrorResponse, orgViewer } from "../respond";

async function GET_handler(req: Request) {
  const viewer = await orgViewer();
  if (!viewer) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  try {
    const people = await loadOrgViewPeople(viewer, new URL(req.url).searchParams.get("org") ?? undefined, await currentOrgViewTarget());
    return NextResponse.json(people, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return orgErrorResponse(e);
  }
}

async function POST_handler(req: Request) {
  const viewer = await orgViewer();
  if (!viewer) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  let key: unknown;
  try {
    key = ((await req.json()) as { key?: unknown }).key;
  } catch {
    return NextResponse.json({ error: "bad_request", message: "요청 형식이 올바르지 않아요." }, { status: 400 });
  }
  if (key === null) {
    await setOrgView(null);
    return NextResponse.json({ ok: true });
  }
  if (typeof key !== "string" || !key.trim() || key.length > 80) {
    return NextResponse.json({ error: "bad_request", message: "사람을 다시 골라 주세요." }, { status: 400 });
  }
  try {
    const target = await resolveOrgViewTarget(viewer, new URL(req.url).searchParams.get("org") ?? undefined, key.trim());
    if (viewer.isAdmin) await setImpersonation(target.email);
    else await setOrgView(target.email);
    return NextResponse.json({ ok: true, name: target.name });
  } catch (e) {
    return orgErrorResponse(e);
  }
}

export const GET = withApiTiming("api/org/view:GET", GET_handler);
export const POST = withApiTiming("api/org/view:POST", POST_handler);
