/** POST /api/research — 맞춤검색엔진 분야 하나(읽기 전용, 저장 없음). body = { fetch, query } (lib/types/research.ts). */
import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireStudentViewContext, StudentViewContextError } from "@/auth/identity";
import { runResearch } from "@/service/research";
import { ResearchRequest } from "@/types/research";
import { todayKST } from "@/util/week";
import { withApiTiming } from "@/lib/analytics/api-timing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function post(req: NextRequest) {
  try {
    await requireStudentViewContext();
    const body = ResearchRequest.parse(await req.json());
    return NextResponse.json(await runResearch(body.fetch, body.query, todayKST()), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof StudentViewContextError) return NextResponse.json({ error: error.code }, { status: error.status });
    if (error instanceof ZodError || error instanceof SyntaxError) return NextResponse.json({ error: "검색 조건을 확인해 주세요." }, { status: 400 });
    return NextResponse.json({ status: "error" }, { status: 200 });
  }
}
export const POST = withApiTiming("api/research:POST", post);
