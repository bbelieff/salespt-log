/** PUT /api/meeting/:id/first-todo { 제목, 예정일자 } → { ok, id } — 계약과 함께 잡는 첫 할 일. 여러 번 보내도 하나만 남는다. */
import { NextRequest, NextResponse } from "next/server";
import { getWritableUserEmail, StudentViewContextError, TabIdentityMismatchError } from "@/auth/identity";
import { withApiTiming } from "@/lib/analytics/api-timing";
import { FirstTodoError, saveFirstTodo } from "@/service";
import { FirstTodoInput } from "@/types";

interface RouteContext { params: Promise<{ id: string }> }

async function PUT_handler(req: NextRequest, ctx: RouteContext) {
  const parsed = FirstTodoInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "할 일과 날짜를 확인해 주세요." }, { status: 400 });
  try {
    const { id } = await ctx.params;
    return NextResponse.json({ ok: true, ...(await saveFirstTodo(await getWritableUserEmail(), id, parsed.data)) });
  } catch (e) {
    if (e instanceof FirstTodoError) return NextResponse.json({ error: e.message }, { status: e.status });
    if (e instanceof StudentViewContextError || e instanceof TabIdentityMismatchError) return NextResponse.json({ error: e.message, code: e.message }, { status: e.status });
    console.error("[first-todo] 저장 실패", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "첫 할 일을 저장하지 못했어요." }, { status: 500 });
  }
}

export const PUT = withApiTiming("api/meeting/[id]/first-todo:PUT", PUT_handler);
