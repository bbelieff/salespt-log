/**
 * /api/contract-presets — 미팅 창 「계약」의 자주 쓰는 금액·첫 할 일 단추(사람마다 하나).
 * GET → ContractPresetsView · PUT { fees?, firsts? } → 바뀐 뒤의 ContractPresetsView
 * 읽기·쓰기 대상은 보고 있는 기록의 주인. 남의 기록을 볼 때(mode "assigned")는 쓰기 권한이 있어도 고치지 못한다 —
 * getWritableUserEmail 을 쓰면 트레이너가 수강생의 단추를 바꾸거나 자기 이름으로 저장하게 된다.
 */
import { NextRequest, NextResponse } from "next/server";
import { assertTabIdentity, requireStudentViewContext, StudentViewContextError, TabIdentityMismatchError } from "@/auth/identity";
import { withApiTiming } from "@/lib/analytics/api-timing";
import { canSaveFirstTodo, getContractPresets, saveContractPresets } from "@/service";
import { ContractPresetsPut, type ContractPresets, type ContractPresetsView } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function reply(email: string, presets: ContractPresets, editable: boolean) {
  const body: ContractPresetsView = { ...presets, editable, firstTodo: await canSaveFirstTodo(email) };
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
function fail(e: unknown) {
  if (e instanceof StudentViewContextError) return NextResponse.json({ error: e.code, code: e.code }, { status: e.status });
  if (e instanceof TabIdentityMismatchError) return NextResponse.json({ error: e.message, code: e.message }, { status: e.status });
  return NextResponse.json({ error: "unavailable" }, { status: 503 });
}

async function GET_handler() {
  try {
    const context = await requireStudentViewContext();
    return await reply(context.email, await getContractPresets(context.email), context.mode !== "assigned");
  } catch (e) {
    return fail(e);
  }
}

async function PUT_handler(req: NextRequest) {
  const parsed = ContractPresetsPut.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  try {
    await assertTabIdentity();
    const context = await requireStudentViewContext();
    if (context.mode === "assigned") return NextResponse.json({ error: "read_only", code: "read_only" }, { status: 403 });
    return await reply(context.email, await saveContractPresets(context.email, parsed.data), true);
  } catch (e) {
    return fail(e);
  }
}

export const GET = withApiTiming("api/contract-presets:GET", GET_handler);
export const PUT = withApiTiming("api/contract-presets:PUT", PUT_handler);
