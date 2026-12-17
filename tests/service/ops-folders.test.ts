/**
 * 운영폴더 폴더 준비(ADR-0043) — 「찾고 없으면 만들기」와 운영폴더 표식, 조직 폴더 이름 정리.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({
  findOpsRootFolder: vi.fn(),
  createOpsRootFolder: vi.fn(),
  findChildFolder: vi.fn(),
  createChildFolder: vi.fn(),
}));
vi.mock("@/repo/drive-ops-folders", () => ({
  findOpsRootFolder: repo.findOpsRootFolder,
  findChildFolder: repo.findChildFolder,
}));
vi.mock("@/repo/drive-client", () => ({
  createOpsRootFolder: repo.createOpsRootFolder,
  createFolder: repo.createChildFolder,
}));

import { ensureCohortRootInOps, ensureMemberFolder, normalizeOrgFolderName } from "@/service/ops-folders";

describe("ensureCohortRootInOps", () => {
  beforeEach(() => vi.clearAllMocks());

  it("처음이면 운영폴더·조직·기수 폴더를 모두 만들고 만든 경로를 돌려준다", async () => {
    repo.findOpsRootFolder.mockResolvedValue(null);
    repo.createOpsRootFolder.mockResolvedValue("root");
    repo.findChildFolder.mockResolvedValue(null);
    repo.createChildFolder.mockResolvedValueOnce("org").mockResolvedValueOnce("cohort");
    const r = await ensureCohortRootInOps("세일즈PT", "15기");
    expect(r).toEqual({
      opsRootId: "root",
      orgFolderId: "org",
      cohortFolderId: "cohort",
      created: ["경영일지 운영폴더", "세일즈PT", "세일즈PT › 15기"],
    });
    expect(repo.createChildFolder).toHaveBeenNthCalledWith(1, "세일즈PT", "root");
    expect(repo.createChildFolder).toHaveBeenNthCalledWith(2, "15기", "org");
  });

  it("이미 있으면 아무것도 만들지 않는다(같은 기수를 다시 만들어도 폴더가 겹치지 않음)", async () => {
    repo.findOpsRootFolder.mockResolvedValue("root");
    repo.findChildFolder.mockResolvedValueOnce("org").mockResolvedValueOnce("cohort");
    const r = await ensureCohortRootInOps("세일즈PT", "15기");
    expect(r.cohortFolderId).toBe("cohort");
    expect(r.created).toEqual([]);
    expect(repo.createOpsRootFolder).not.toHaveBeenCalled();
    expect(repo.createChildFolder).not.toHaveBeenCalled();
  });
});

describe("ensureMemberFolder", () => {
  beforeEach(() => vi.clearAllMocks());

  it("이름 폴더와 그 안의 01 피드백업체를 만들고 이름 폴더 id 를 돌려준다", async () => {
    repo.findChildFolder.mockResolvedValue(null);
    repo.createChildFolder.mockResolvedValueOnce("name").mockResolvedValueOnce("fb");
    await expect(ensureMemberFolder("가나다", "cohort")).resolves.toBe("name");
    expect(repo.createChildFolder).toHaveBeenNthCalledWith(1, "가나다", "cohort");
    expect(repo.createChildFolder).toHaveBeenNthCalledWith(2, "01 피드백업체", "name");
  });

  it("이미 있는 이름 폴더·업체 폴더는 다시 만들지 않는다", async () => {
    repo.findChildFolder.mockResolvedValueOnce("name").mockResolvedValueOnce("fb");
    await expect(ensureMemberFolder("가나다", "cohort")).resolves.toBe("name");
    expect(repo.createChildFolder).not.toHaveBeenCalled();
  });
});

describe("normalizeOrgFolderName", () => {
  it("공백·제어 문자를 정리하고 길이를 자른다", () => {
    expect(normalizeOrgFolderName("  세일즈PT  ")).toBe("세일즈PT");
    expect(normalizeOrgFolderName("한빛\t영업\n본부")).toBe("한빛영업본부");
    expect(normalizeOrgFolderName("가  나")).toBe("가 나");
    expect(normalizeOrgFolderName(undefined)).toBe("");
    expect(normalizeOrgFolderName("   ")).toBe("");
    expect(normalizeOrgFolderName("가".repeat(60))).toHaveLength(40);
  });
});
