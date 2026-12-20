/**
 * POST /api/company-drive/file (multipart: 업체명, file) — 서류 자동입력에서 「드라이브 업체 폴더에도 저장」을
 * 켠 서류 원본을 업체 폴더에 새 파일로 올린다(ADR-0047). 자동입력과 같은 종류·크기 한도.
 */
import { NextRequest, NextResponse } from "next/server";
import { validateOcrFile } from "@/lib/document-ocr/limits";
import { saveCompanyDocToDrive } from "@/service/company-drive";
import { withApiTiming } from "@/lib/analytics/api-timing";
import { companyDriveFailure, writableStudentEmail } from "../_shared";

async function POST_handler(req: NextRequest) {
  try {
    const email = await writableStudentEmail();
    if (typeof email !== "string") return email;
    const form = await req.formData();
    const 업체명 = String(form.get("업체명") ?? "").trim();
    const file = form.get("file");
    if (!업체명 || !(file instanceof File)) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
    if ("error" in validateOcrFile({ size: file.size, type: file.type, name: file.name }))
      return NextResponse.json({ error: "invalid_file" }, { status: 400 });
    const data = Buffer.from(await file.arrayBuffer());
    const { url } = await saveCompanyDocToDrive(email, 업체명, { name: file.name, type: file.type, data });
    return NextResponse.json({ folderUrl: url });
  } catch (e) {
    return companyDriveFailure(e);
  }
}

export const POST = withApiTiming("api/company-drive/file:POST", POST_handler);
