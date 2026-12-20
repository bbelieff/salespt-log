/**
 * /api/company-drive — 업체 드라이브 폴더(ADR-0047).
 *   POST { 업체명, 업체정보 } → { folderUrl }  (폴더 보장 + 업체정보 TXT 덮어쓰기)
 */
import { NextRequest, NextResponse } from "next/server";
import { CompanyInfo } from "@/types";
import { saveCompanyInfoToDrive } from "@/service/company-drive";
import { companyDriveFailure, writableStudentEmail } from "./_shared";
import { withApiTiming } from "@/lib/analytics/api-timing";

async function POST_handler(req: NextRequest) {
  try {
    const email = await writableStudentEmail();
    if (typeof email !== "string") return email;
    const body = await req.json().catch(() => ({}));
    const 업체명 = String(body?.업체명 ?? "").trim();
    const parsed = CompanyInfo.safeParse(body?.업체정보 ?? {});
    if (!업체명 || !parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
    const { url } = await saveCompanyInfoToDrive(email, 업체명, parsed.data);
    return NextResponse.json({ folderUrl: url });
  } catch (e) {
    return companyDriveFailure(e);
  }
}

export const POST = withApiTiming("api/company-drive:POST", POST_handler);
