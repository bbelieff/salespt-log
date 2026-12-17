/**
 * 운영폴더 찾기 repo(ADR-0043) — 관리자 OAuth 로 찾는다, 운영폴더는 표식으로 찾는다,
 * 하위 폴더는 이름 정확 일치만, 검색식의 작은따옴표를 이스케이프한다. (만들기는 drive-client-ops-root.test.ts)
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const drive = vi.hoisted(() => ({ files: { list: vi.fn() } }));
vi.mock("@/repo/drive-client", () => ({ driveCreatorClient: () => drive }));

import { escapeDriveQuery, findChildFolder, findOpsRootFolder } from "@/repo/drive-ops-folders";

describe("drive-ops-folders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("운영폴더는 이름이 아니라 앱 표식으로 찾고, 여러 개면 가장 먼저 만든 것을 쓴다", async () => {
    drive.files.list.mockResolvedValue({ data: { files: [{ id: "first" }, { id: "second" }] } });
    await expect(findOpsRootFolder()).resolves.toBe("first");
    const arg = drive.files.list.mock.calls[0]![0];
    expect(arg.q).toContain("appProperties has { key='gyeongyeongOps' and value='root' }");
    expect(arg.q).toContain("trashed = false");
    expect(arg.orderBy).toBe("createdTime");
  });

  it("운영폴더가 없으면 null", async () => {
    drive.files.list.mockResolvedValue({ data: { files: [] } });
    await expect(findOpsRootFolder()).resolves.toBeNull();
  });

  it("하위 폴더는 이름이 정확히 같은 것만 찾고, 작은따옴표를 이스케이프한다", async () => {
    drive.files.list.mockResolvedValue({ data: { files: [{ id: "x", name: "O'Neil 팀 2" }, { id: "y", name: "O'Neil 팀" }] } });
    await expect(findChildFolder("O'Neil 팀", "parent")).resolves.toBe("y");
    expect(drive.files.list.mock.calls[0]![0].q).toContain("name = 'O\\'Neil 팀'");
    expect(drive.files.list.mock.calls[0]![0].q).toContain("'parent' in parents");
  });

  it("escapeDriveQuery 는 역슬래시와 작은따옴표를 이스케이프한다", () => {
    expect(escapeDriveQuery("a\\b'c")).toBe("a\\\\b\\'c");
  });
});
