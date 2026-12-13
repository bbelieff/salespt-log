/**
 * POST /api/gcal/calendar {name} — 전용 캘린더 만들기(ADR-0042).
 * 구글에 새 캘린더를 만들어 대상 캘린더로 바꾸고, 이미 올린 일정을 옮긴다.
 * 조작은 본인만 — 임퍼스네이션이면 403. 예전 연결(권한 없음)은 409 need_reconnect.
 */
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getActiveUserEmail, getSessionEmail } from "@/auth/identity";
import { gcalActorFrom } from "@/service/gcal-guard";
import { createDedicatedCalendar } from "@/service/gcal-connect";
import { withApiTiming } from "@/lib/analytics/api-timing";

const Body = z.object({ name: z.string().max(200) });

async function POST_handler(req: NextRequest) {
  const session = await getSessionEmail();
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const actor = gcalActorFrom(session, await getActiveUserEmail());
  if (actor.impersonated) return NextResponse.json({ error: "self_only" }, { status: 403 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "invalid_name" }, { status: 400 });
  const result = await createDedicatedCalendar(actor.email, parsed.data.name);
  if (!result.ok) {
    const status = result.reason === "invalid_name" ? 400 : 409;
    return NextResponse.json({ error: result.reason }, { status });
  }
  const res = NextResponse.json(result);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
export const POST = withApiTiming("api/gcal/calendar:POST", POST_handler);
