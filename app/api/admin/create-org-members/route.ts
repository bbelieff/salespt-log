/**
 * POST /api/admin/create-org-members — 상시형 조직 만들기·조직원 추가(ADR-0044). 마스터 관리자 전용.
 *
 * Request:  { orgName: string, members: string }   members = 한 줄에 한 사람 「이름 부서」
 * Response:
 *   200 OrgCreateResult                           — 사람마다 created / skipped / failed
 *   400 { error: "invalid_org_name" | "no_members" | "invalid_members" | "org_create_blocked", message }
 *   401 / 403
 *   502 { error: "drive_failed", message }        — 운영폴더·조직 폴더를 못 만듦(명단은 만들지 않음)
 * 같은 조직 이름으로 다시 보내면 조직원 추가가 된다(이미 있는 이름은 건너뜀).
 */
import { NextResponse } from "next/server";
import { getSessionEmail, isAdminEmail } from "@/auth/identity";
import { revalidateAdminPages } from "@/auth/revalidate-admin";
import { withApiTiming } from "@/lib/analytics/api-timing";
import { createOrgMembers, orgCreateBlocker, parseOrgMembers } from "@/service/org-create";
import { orgNameProblem } from "@/types";
import { todayKST } from "@/util/week";

async function POST_handler(req: Request) {
  const sessionEmail = await getSessionEmail();
  if (!sessionEmail) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!isAdminEmail(sessionEmail)) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  let body: { orgName?: unknown; members?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_input", message: "요청 형식이 올바르지 않아요." }, { status: 400 });
  }
  const orgName = String(body.orgName ?? "");
  const nameProblem = orgNameProblem(orgName);
  if (nameProblem) return NextResponse.json({ error: "invalid_org_name", message: nameProblem }, { status: 400 });

  const { members, problems } = parseOrgMembers(String(body.members ?? ""));
  if (problems.length > 0) {
    return NextResponse.json({ error: "invalid_members", message: problems.join("\n") }, { status: 400 });
  }
  if (members.length === 0) {
    return NextResponse.json({ error: "no_members", message: "명단에 한 사람 이상 적어 주세요." }, { status: 400 });
  }
  const blocker = orgCreateBlocker();
  if (blocker) return NextResponse.json({ error: "org_create_blocked", message: blocker }, { status: 400 });

  let result;
  try {
    result = await createOrgMembers({ orgName, members, todayISO: todayKST() });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error("[create-org-members] 드라이브 폴더 준비 실패:", message);
    return NextResponse.json(
      { error: "drive_failed", message: "운영폴더에 조직 폴더를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요." },
      { status: 502 },
    );
  }
  if (result.created.length > 0) revalidateAdminPages();
  return NextResponse.json(result);
}

export const POST = withApiTiming("api/admin/create-org-members:POST", POST_handler);
