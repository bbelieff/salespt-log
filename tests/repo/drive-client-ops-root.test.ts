/**
 * 운영폴더 만들기(ADR-0043) — 관리자 OAuth 로 「내 드라이브」 맨 위에 앱 표식과 함께 만들고,
 * 서비스계정에만 편집자로 공유한다. 링크 공유(anyone)는 걸지 않는다.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn(async (_arg: { requestBody: Record<string, unknown> }) => ({ data: { id: "ops-root" } as { id?: string } }));
const permissionsCreate = vi.fn(async (_arg: { requestBody: Record<string, unknown> }) => ({ data: {} }));

vi.mock("googleapis", () => ({
  google: {
    drive: () => ({ files: { create }, permissions: { create: permissionsCreate } }),
    auth: { JWT: class {}, OAuth2: class { setCredentials() {} } },
  },
}));
vi.mock("@/config", () => ({
  serviceAccount: () => ({ client_email: "sa@project.iam.gserviceaccount.com", private_key: "k" }),
  authConfig: () => ({ googleId: "id", googleSecret: "secret" }),
  adminDriveRefreshToken: () => "refresh-token",
}));

import { createFolder, createOpsRootFolder } from "@/repo/drive-client";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("createOpsRootFolder", () => {
  it("부모 없이(내 드라이브 맨 위) 표식을 붙여 만들고 서비스계정에만 공유한다", async () => {
    await expect(createOpsRootFolder()).resolves.toBe("ops-root");
    expect(create.mock.calls[0]![0].requestBody).toEqual({
      name: "경영일지 운영폴더",
      mimeType: "application/vnd.google-apps.folder",
      appProperties: { gyeongyeongOps: "root" },
    });
    expect(permissionsCreate).toHaveBeenCalledTimes(1);
    expect(permissionsCreate.mock.calls[0]![0].requestBody).toEqual({
      type: "user",
      role: "writer",
      emailAddress: "sa@project.iam.gserviceaccount.com",
    });
  });

  it("id 없이 돌아오면 실패로 알리고 공유하지 않는다", async () => {
    create.mockResolvedValueOnce({ data: {} });
    await expect(createOpsRootFolder()).rejects.toThrow("id 없음");
    expect(permissionsCreate).not.toHaveBeenCalled();
  });
});

describe("createFolder", () => {
  it("하위 폴더는 부모를 지정해 만들고 따로 공유하지 않는다(운영폴더 공유를 물려받음)", async () => {
    create.mockResolvedValueOnce({ data: { id: "child" } });
    await expect(createFolder("15기", "org")).resolves.toBe("child");
    expect(create.mock.calls[0]![0].requestBody).toEqual({
      name: "15기",
      mimeType: "application/vnd.google-apps.folder",
      parents: ["org"],
    });
    expect(permissionsCreate).not.toHaveBeenCalled();
  });
});
