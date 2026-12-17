/**
 * GET   /api/contract-payment   → ContractPayment[] (모든 row)
 * POST  /api/contract-payment   → 새 row append (자동 연동: 계약일/업체명/수임비)
 * PATCH /api/contract-payment   → 매칭 row(계약일+업체명)의 E열(수임비) sync update.
 *                                 매칭 row 없으면 { synced: false } 반환 (신규 row 생성 X).
 *
 * 일정·계약 탭에서 계약 액션 시:
 *  - 예약 → 계약 (신규):       POST  (row 생성)
 *  - 계약 → 계약 (수임비 수정): PATCH (기존 row의 E열만 sync)
 *  - 계약 → 계약 (메모 수정):   PATCH { 계약비고 } (기존 row의 계약 메모만 sync — contract-memo-sync)
 */
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  addFromContract,
  attachMeetingTerms,
  loadContractPayments,
  syncContractFee,
  syncContractMemoFor,
} from "@/service";
import {
  getWritableUserEmail,
  requireStudentViewContext,
  StudentViewContextError,
} from "@/auth/identity";
import { withApiTiming } from "@/lib/analytics/api-timing";

// 학생 컨텍스트 오류와 기존 쓰기 권한 결정은 각각 보존한다.
function studentContextFailure(error: unknown) {
  return error instanceof StudentViewContextError
    ? NextResponse.json(
        { error: error.code, code: error.code },
        { status: error.status },
      )
    : null;
}

const ContractFeeBody = z.object({
  계약일: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD"),
  업체명: z.string().min(1, "업체명 필수"),
  수임비: z.number().nonnegative(),
});

const ContractMemoBody = z.object({
  계약일: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD"),
  업체명: z.string().min(1, "업체명 필수"),
  meetingId: z.string().optional(),
  계약비고: z.string().max(2000),
});

async function GET_handler() {
  try {
    const { email } = await requireStudentViewContext();
    let linkedRecords = true;
    const contracts = await loadContractPayments(email, () => { linkedRecords = false; });
    const rows = await attachMeetingTerms(email, contracts);
    return NextResponse.json(linkedRecords ? { rows } : { rows, linkedRecords: false });
  } catch (e) {
    const denied = studentContextFailure(e);
    if (denied) return denied;
    const msg = e instanceof Error ? e.message : "unknown";
    if (msg.startsWith("[no-sheet]")) {
      return NextResponse.json({ error: "no_sheet" }, { status: 404 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

async function POST_handler(req: NextRequest) {
  try {
    const { email } = await requireStudentViewContext();
    const writableEmail = await getWritableUserEmail();
    if (writableEmail.trim().toLowerCase() !== email.trim().toLowerCase()) {
      return NextResponse.json(
        { error: "student_write_target_mismatch", code: "student_write_target_mismatch" },
        { status: 403 },
      );
    }
    const body = await req.json();
    const parsed = ContractFeeBody.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.message },
        { status: 400 },
      );
    }
    const result = await addFromContract(email, parsed.data);
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    const denied = studentContextFailure(e);
    if (denied) return denied;
    const msg = e instanceof Error ? e.message : "unknown";
    if (msg.startsWith("[no-sheet]")) {
      return NextResponse.json({ error: "no_sheet" }, { status: 404 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

async function PATCH_handler(req: NextRequest) {
  try {
    const { email } = await requireStudentViewContext();
    const writableEmail = await getWritableUserEmail();
    if (writableEmail.trim().toLowerCase() !== email.trim().toLowerCase()) {
      return NextResponse.json(
        { error: "student_write_target_mismatch", code: "student_write_target_mismatch" },
        { status: 403 },
      );
    }
    const body = await req.json();
    if (body && typeof body === "object" && "계약비고" in body) {
      const memo = ContractMemoBody.safeParse(body);
      if (!memo.success) return NextResponse.json({ error: memo.error.message }, { status: 400 });
      const { 계약비고, ...key } = memo.data;
      const synced = await syncContractMemoFor(email, key, 계약비고);
      return NextResponse.json(synced ? { ok: true, synced: true, row: synced.row } : { ok: true, synced: false });
    }
    const parsed = ContractFeeBody.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.message },
        { status: 400 },
      );
    }
    const result = await syncContractFee(email, parsed.data);
    if (!result) {
      return NextResponse.json({ ok: true, synced: false });
    }
    return NextResponse.json({ ok: true, synced: true, row: result.row });
  } catch (e) {
    const denied = studentContextFailure(e);
    if (denied) return denied;
    const msg = e instanceof Error ? e.message : "unknown";
    if (msg.startsWith("[no-sheet]")) {
      return NextResponse.json({ error: "no_sheet" }, { status: 404 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

// API 타이밍 계측 (db-migration-pilot §1 P0)
export const GET = withApiTiming("api/contract-payment:GET", GET_handler);
export const POST = withApiTiming("api/contract-payment:POST", POST_handler);
export const PATCH = withApiTiming("api/contract-payment:PATCH", PATCH_handler);
