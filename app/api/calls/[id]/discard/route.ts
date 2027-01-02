/** 통화 정리 삭제 — 받아쓴 글·정리 내용·남은 녹음을 지운다. 처리 중·확정된 통화는 못 지운다. */
import type { NextRequest } from "next/server";
import { z } from "zod";
import { discardCall } from "@/service/call-summary";
import { callResponse } from "../../response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => callResponse(req, true, async (who) => {
  await discardCall(who.email, z.string().uuid().parse((await params).id));
});
