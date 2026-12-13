/** GET /api/oauth/connections — 내 연결된 AI 앱(mcp-connector PR-2). 대리 보기와 무관하게 로그인한 본인 것만. */
import { NextResponse } from "next/server";
import { getSessionEmail } from "@/auth/identity";
import { connectionsView } from "@/service/mcp-oauth";
import { withApiTiming } from "@/lib/analytics/api-timing";

async function GET_handler() {
  const email = await getSessionEmail();
  if (!email) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  return NextResponse.json(await connectionsView(email), { headers: { "Cache-Control": "no-store" } });
}

export const GET = withApiTiming("api/oauth/connections:GET", GET_handler);
