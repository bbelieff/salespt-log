/**
 * POST /api/admin/create-cohort-members — 운영폴더 자동 생성(ADR-0043).
 *
 * 무엇을 지키는가:
 *  ① 루트 폴더가 입력·저장 둘 다 없고 조직 폴더 이름이 오면 「운영폴더 › 조직 › N기」를 만들어 루트로 저장한다.
 *  ② 저장된 루트 폴더가 있는 기수는 운영폴더를 만들지 않는다(지난 기수 루트를 몰래 바꾸지 않게).
 *  ③ 빈 칸으로 보낸 루트 폴더가 저장된 루트를 지우지 않는다.
 *  ④ 이름 폴더가 없으면 이름 폴더(+01 피드백업체)를 만들고 그 안에 시트를 복제한다. 있으면 그대로 쓴다.
 *  ⑤ 조직 폴더 이름이 없으면 예전처럼 「루트 폴더 미등록」으로 막는다.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getSessionEmail: vi.fn(),
  isAdminEmail: vi.fn(),
  listCohorts: vi.fn(),
  upsertCohortConfig: vi.fn(),
  copyTemplateSheet: vi.fn(),
  findFolderContainingName: vi.fn(),
  addTraineePrepRow: vi.fn(),
  findExistingSheetIdByCohortName: vi.fn(),
  ensureCohortRootInOps: vi.fn(),
  ensureMemberFolder: vi.fn(),
}));

vi.mock("@/auth/identity", () => ({ getSessionEmail: api.getSessionEmail, isAdminEmail: api.isAdminEmail }));
vi.mock("@/auth/revalidate-admin", () => ({ revalidateAdminPages: vi.fn() }));
vi.mock("@/repo/cohorts", () => ({
  listCohorts: api.listCohorts,
  appendArenaRoster: vi.fn(),
  upsertCohortConfig: api.upsertCohortConfig,
}));
vi.mock("@/repo/drive-client", () => ({
  copyTemplateSheet: api.copyTemplateSheet,
  findFolderContainingName: api.findFolderContainingName,
}));
vi.mock("@/repo/users-prep", () => ({
  addTraineePrepRow: api.addTraineePrepRow,
  extractSpreadsheetId: (s: string) => String(s).trim(),
}));
vi.mock("@/repo/users", () => ({ findExistingSheetIdByCohortName: api.findExistingSheetIdByCohortName }));
vi.mock("@/repo/course-dates", () => ({ writeCourseDates: vi.fn(), readCourseDateCells: vi.fn() }));
vi.mock("@/repo/db/client", () => ({ dbEnabled: () => false }));
vi.mock("@/repo/sales", () => ({ writeProfile: vi.fn() }));
vi.mock("@/repo/db/cohort-pending", () => ({ enqueueCohortCreate: vi.fn(), buildPendingCohortJob: vi.fn() }));
vi.mock("@/lib/analytics/api-timing", () => ({ withApiTiming: (_l: string, h: unknown) => h }));
vi.mock("@/service/ops-folders", async (orig) => ({
  ...(await orig<typeof import("@/service/ops-folders")>()),
  ensureCohortRootInOps: api.ensureCohortRootInOps,
  ensureMemberFolder: api.ensureMemberFolder,
}));

import { POST } from "@/app/api/admin/create-cohort-members/route";

const NEW_SHEET = "1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const TEMPLATE = "1TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT";

async function post(config: Record<string, unknown>, members = [{ name: "가나다" }]) {
  const res = await POST(
    new Request("http://localhost/api/admin/create-cohort-members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "15", mode: "create", courseStartISO: "2027-01-08", members, config }),
    }),
  );
  return { status: res.status, body: await res.json() };
}

describe("POST /api/admin/create-cohort-members — 운영폴더", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    api.getSessionEmail.mockResolvedValue("admin@example.com");
    api.isAdminEmail.mockReturnValue(true);
    api.listCohorts.mockResolvedValue([]);
    api.findExistingSheetIdByCohortName.mockResolvedValue(null);
    api.findFolderContainingName.mockResolvedValue({ id: null, matchedNames: [] });
    api.copyTemplateSheet.mockResolvedValue(NEW_SHEET);
    api.ensureCohortRootInOps.mockResolvedValue({
      opsRootId: "ops-root",
      orgFolderId: "org-folder",
      cohortFolderId: "cohort-folder",
      created: ["경영일지 운영폴더", "세일즈PT", "세일즈PT › 15기"],
    });
    api.ensureMemberFolder.mockResolvedValue("name-folder");
  });

  it("① 루트가 없고 조직 폴더 이름이 오면 운영폴더 › 조직 › N기 를 만들어 루트로 저장한다", async () => {
    const { status, body } = await post({ templateSheetId: TEMPLATE, rootFolderId: "", orgFolderName: "  세일즈PT  " });
    expect(status).toBe(200);
    expect(api.ensureCohortRootInOps).toHaveBeenCalledWith("세일즈PT", "15기");
    expect(api.upsertCohortConfig).toHaveBeenLastCalledWith("15", { type: "cohort", rootFolderId: "cohort-folder" });
    expect(api.ensureMemberFolder).toHaveBeenCalledWith("가나다", "cohort-folder");
    expect(api.copyTemplateSheet).toHaveBeenCalledWith(TEMPLATE, expect.any(String), "name-folder");
    expect(body.created).toEqual([{ name: "가나다", sheetId: NEW_SHEET }]);
    expect(body.folders).toEqual({
      cohortFolderUrl: "https://drive.google.com/drive/folders/cohort-folder",
      orgFolderUrl: "https://drive.google.com/drive/folders/org-folder",
      created: ["경영일지 운영폴더", "세일즈PT", "세일즈PT › 15기"],
    });
  });

  it("② 저장된 루트가 있는 기수는 운영폴더를 만들지 않고, ③ 빈 칸이 저장된 루트를 지우지 않는다", async () => {
    api.listCohorts.mockResolvedValue([
      { label: "15", status: "active", type: "cohort", templateSheetId: TEMPLATE, rootFolderId: "old-root", rosterSheetId: "" },
    ]);
    const { status, body } = await post({ templateSheetId: TEMPLATE, rootFolderId: "", orgFolderName: "세일즈PT" });
    expect(status).toBe(200);
    expect(api.ensureCohortRootInOps).not.toHaveBeenCalled();
    expect(api.upsertCohortConfig).toHaveBeenCalledWith("15", expect.objectContaining({ rootFolderId: "old-root" }));
    expect(api.findFolderContainingName).toHaveBeenCalledWith("가나다", "old-root");
    expect(api.ensureMemberFolder).toHaveBeenCalledWith("가나다", "old-root");
    expect(body.folders).toBeUndefined();
  });

  it("④ 이름 폴더가 이미 하나 있으면 새로 만들지 않고 그 폴더에 복제한다", async () => {
    api.listCohorts.mockResolvedValue([{ label: "15", status: "active", type: "cohort", rootFolderId: "old-root" }]);
    api.findFolderContainingName.mockResolvedValue({ id: "hand-made", matchedNames: ["[부산 15기] 가나다"] });
    const { status } = await post({ templateSheetId: TEMPLATE, rootFolderId: "" });
    expect(status).toBe(200);
    expect(api.ensureMemberFolder).not.toHaveBeenCalled();
    expect(api.copyTemplateSheet).toHaveBeenCalledWith(TEMPLATE, expect.any(String), "hand-made");
  });

  it("⑤ 루트도 조직 폴더 이름도 없으면 예전처럼 막는다", async () => {
    const { status, body } = await post({ templateSheetId: TEMPLATE, rootFolderId: "", orgFolderName: "   " });
    expect(status).toBe(400);
    expect(body.error).toBe("cohort_not_configured");
    expect(api.ensureCohortRootInOps).not.toHaveBeenCalled();
  });

  it("아레나는 예전처럼 이름 폴더 없이 루트에 바로 복제하고 운영폴더도 만들지 않는다", async () => {
    api.listCohorts.mockResolvedValue([
      { label: "A1", status: "active", type: "arena", templateSheetId: TEMPLATE, rootFolderId: "arena-root", rosterSheetId: "roster" },
    ]);
    const res = await POST(
      new Request("http://localhost/api/admin/create-cohort-members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "a1", mode: "create", members: [{ name: "가나다" }], config: { orgFolderName: "세일즈PT" } }),
      }),
    );
    expect(res.status).toBe(200);
    expect(api.ensureCohortRootInOps).not.toHaveBeenCalled();
    expect(api.ensureMemberFolder).not.toHaveBeenCalled();
    expect(api.copyTemplateSheet).toHaveBeenCalledWith(TEMPLATE, expect.any(String), "arena-root");
  });

  it("이름 폴더 만들기가 실패하면 그 사람만 실패로 돌려준다", async () => {
    api.ensureMemberFolder.mockRejectedValueOnce(new Error("drive down"));
    const { status, body } = await post({ templateSheetId: TEMPLATE, orgFolderName: "세일즈PT" }, [{ name: "가나다" }, { name: "라마바" }]);
    expect(status).toBe(200);
    expect(body.failed).toEqual([{ name: "가나다", reason: "drive down" }]);
    expect(body.created).toEqual([{ name: "라마바", sheetId: NEW_SHEET }]);
  });
});
