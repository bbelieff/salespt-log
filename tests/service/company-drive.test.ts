/** 업체 드라이브 폴더 서비스(ADR-0047) — 이름 정리, 연결 없음, 폴더 보장 후 TXT 덮어쓰기·서류 추가, 403 묶기. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CompanyInfo } from "@/types";

const user = { feedbackFolderId: "parent1" };
vi.mock("@/repo/users", () => ({ findUserByEmail: vi.fn(async () => user) }));
const findOrCreateFolder = vi.fn(async (_n: string, _p: string) => ({ id: "f1", created: true }));
vi.mock("@/repo/drive-client", () => ({ findOrCreateFolder: (n: string, p: string) => findOrCreateFolder(n, p) }));
const upsertTextFile = vi.fn(async (..._a: unknown[]) => "t1");
const uploadFileToFolder = vi.fn(async (..._a: unknown[]) => "d1");
vi.mock("@/repo/drive-txt", () => ({
  upsertTextFile: (...a: unknown[]) => upsertTextFile(...a),
  uploadFileToFolder: (...a: unknown[]) => uploadFileToFolder(...a),
}));

import { CompanyDriveError, safeDriveName, saveCompanyDocToDrive, saveCompanyInfoToDrive } from "@/service/company-drive";

beforeEach(() => {
  user.feedbackFolderId = "parent1";
  findOrCreateFolder.mockClear();
  upsertTextFile.mockClear();
  uploadFileToFolder.mockReset();
  uploadFileToFolder.mockResolvedValue("d1");
});

describe("company-drive", () => {
  it("이름 정리 — 경로 구분자·줄바꿈·앞뒤 공백", () => {
    expect(safeDriveName("  가상/상사\n(주) ")).toBe("가상_상사 (주)");
    expect(safeDriveName("   ")).toBe("");
  });
  it("폴더생성: 01 피드백업체 안 업체명 폴더 보장 + 업체정보 TXT 덮어쓰기", async () => {
    const r = await saveCompanyInfoToDrive("a@test.local", " 가상상사 ", CompanyInfo.parse({}), new Date("2026-12-21T01:00:00Z"));
    expect(findOrCreateFolder).toHaveBeenCalledWith("가상상사", "parent1");
    const [folder, name, content] = upsertTextFile.mock.calls[0] as [string, string, string];
    expect([folder, name]).toEqual(["f1", "업체정보_가상상사.txt"]);
    expect(content.startsWith("\uFEFF")).toBe(true);
    expect(r.url).toBe("https://drive.google.com/drive/folders/f1");
  });
  it("드라이브 연결이 없으면 not_linked", async () => {
    user.feedbackFolderId = "";
    await expect(saveCompanyInfoToDrive("a@test.local", "가상상사", CompanyInfo.parse({}))).rejects.toMatchObject({ code: "not_linked" });
    expect(findOrCreateFolder).not.toHaveBeenCalled();
  });
  it("서류: 원본 이름으로 새 파일, 403 은 drive_denied", async () => {
    await saveCompanyDocToDrive("a@test.local", "가상상사", { name: "재무제표.pdf", type: "application/pdf", data: Buffer.from("x") });
    expect(uploadFileToFolder).toHaveBeenCalledWith("f1", "재무제표.pdf", "application/pdf", expect.any(Buffer));
    uploadFileToFolder.mockRejectedValueOnce(Object.assign(new Error("forbidden"), { code: 403 }));
    const err = await saveCompanyDocToDrive("a@test.local", "가상상사", { name: "a.pdf", type: "application/pdf", data: Buffer.from("x") }).catch((e) => e);
    expect(err).toBeInstanceOf(CompanyDriveError);
    expect(err.code).toBe("drive_denied");
  });
});
