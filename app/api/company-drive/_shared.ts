/** /api/company-drive 두 라우트 공용 — 학생 쓰기 대상 확인, 오류 응답(라우트 파일은 핸들러 외 export 금지). */
import { NextResponse } from "next/server";
import { getWritableUserEmail, requireStudentViewContext, StudentViewContextError } from "@/auth/identity";
import { CompanyDriveError } from "@/service/company-drive";

export function companyDriveFailure(e: unknown): NextResponse {
  if (e instanceof StudentViewContextError) return NextResponse.json({ error: e.code, code: e.code }, { status: e.status });
  if (e instanceof CompanyDriveError) {
    const status = e.code === "invalid_name" ? 400 : e.code === "not_linked" ? 409 : 403;
    return NextResponse.json({ error: e.code, code: e.code }, { status });
  }
  return NextResponse.json({ error: e instanceof Error ? e.message : "unknown" }, { status: 500 });
}

export async function writableStudentEmail(): Promise<string | NextResponse> {
  const { email } = await requireStudentViewContext();
  const writable = await getWritableUserEmail();
  if (writable.trim().toLowerCase() !== email.trim().toLowerCase())
    return NextResponse.json({ error: "student_write_target_mismatch", code: "student_write_target_mismatch" }, { status: 403 });
  return email;
}

