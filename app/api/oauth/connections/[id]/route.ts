/** DELETE /api/oauth/connections/:id — 연결 끊기 = 그 연결의 모든 토큰 폐기(ADR-0041). 내 연결만. */
import { NextResponse } from "next/server";
import { getSessionEmail } from "@/auth/identity";
import { disconnect } from "@/service/mcp-oauth";
import { withApiTiming } from "@/lib/analytics/api-timing";

async function DELETE_handler(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const email = await getSessionEmail();
  if (!email) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const removed = await disconnect(email, id);
  return removed ? NextResponse.json({ removed: true }) : NextResponse.json({ error: "not_found" }, { status: 404 });
}

export const DELETE = withApiTiming("api/oauth/connections/[id]:DELETE", DELETE_handler);
