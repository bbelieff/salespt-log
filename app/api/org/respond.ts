/** /api/org·/api/org/view·/api/org/join 공용 — 보는 사람(로그인한 본인)과 오류 응답(join 은 오류 응답만). */
import { NextResponse } from "next/server";
import { getSessionEmail, isAdminEmail } from "@/auth/identity";
import { OrgManageError, type OrgViewer } from "@/service/org-manage";

const STATUS = { forbidden: 403, not_found: 404, bad_request: 400, unavailable: 502 } as const;

export async function orgViewer(): Promise<OrgViewer | null> {
  const email = await getSessionEmail();
  return email ? { email, isAdmin: isAdminEmail(email) } : null;
}

export function orgErrorResponse(e: unknown) {
  if (e instanceof OrgManageError) {
    return NextResponse.json({ error: e.code, message: e.message }, { status: STATUS[e.code] });
  }
  console.error("[api/org]", e instanceof Error ? e.message : e);
  return NextResponse.json({ error: "server_error", message: "잠시 뒤 다시 해 주세요." }, { status: 500 });
}
