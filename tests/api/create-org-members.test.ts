/**
 * POST /api/admin/create-org-members — 상시형 조직 만들기(ADR-0044) 문지기.
 *  ① 로그인 안 함 401 · 관리부서·트레이너 등 마스터 관리자 아님 403 (서비스 호출 0)
 *  ② 조직 이름·명단 검사 실패는 400, 서비스 호출 0
 *  ③ 드라이브 준비 실패는 502 로 알리고 명단은 만들지 않음
 *  ④ 정상이면 오늘(KST) 기준으로 서비스에 넘기고 결과를 그대로 돌려준다
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getSessionEmail: vi.fn(),
  isAdminEmail: vi.fn(),
  createOrgMembers: vi.fn(),
  blocker: vi.fn(),
}));
vi.mock("@/auth/identity", () => ({ getSessionEmail: api.getSessionEmail, isAdminEmail: api.isAdminEmail }));
vi.mock("@/auth/revalidate-admin", () => ({ revalidateAdminPages: vi.fn() }));
vi.mock("@/lib/analytics/api-timing", () => ({ withApiTiming: (_: string, fn: unknown) => fn }));
vi.mock("@/service/org-create", async (orig) => ({
  ...(await orig<typeof import("@/service/org-create")>()),
  createOrgMembers: api.createOrgMembers,
  orgCreateBlocker: api.blocker,
}));

import { POST } from "@/app/api/admin/create-org-members/route";

const post = (body: unknown) =>
  POST(new Request("http://local.test/api/admin/create-org-members", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.clearAllMocks();
  api.getSessionEmail.mockResolvedValue("admin@example.test");
  api.isAdminEmail.mockReturnValue(true);
  api.blocker.mockReturnValue(null);
});

describe("create-org-members", () => {
  it("로그인 안 하면 401, 마스터 관리자가 아니면 403", async () => {
    api.getSessionEmail.mockResolvedValue(null);
    expect((await post({ orgName: "한빛영업", members: "김하늘" })).status).toBe(401);
    api.getSessionEmail.mockResolvedValue("staff@example.test");
    api.isAdminEmail.mockReturnValue(false);
    expect((await post({ orgName: "한빛영업", members: "김하늘" })).status).toBe(403);
    expect(api.createOrgMembers).not.toHaveBeenCalled();
  });

  it("조직 이름·명단이 잘못되면 400", async () => {
    expect((await post({ orgName: "가", members: "김하늘" })).status).toBe(400);
    expect((await post({ orgName: "한빛영업", members: "  \n " })).status).toBe(400);
    expect((await post({ orgName: "한빛영업", members: "김" })).status).toBe(400);
    api.blocker.mockReturnValue("꺼져 있어요");
    expect((await post({ orgName: "한빛영업", members: "김하늘" })).status).toBe(400);
    expect(api.createOrgMembers).not.toHaveBeenCalled();
  });

  it("드라이브 준비 실패는 502", async () => {
    api.createOrgMembers.mockRejectedValue(new Error("drive down"));
    const res = await post({ orgName: "한빛영업", members: "김하늘 영업1부" });
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe("drive_failed");
  });

  it("정상이면 명단을 읽어 서비스에 넘긴다", async () => {
    api.createOrgMembers.mockResolvedValue({ label: "한빛영업(조직)", created: [{ name: "김하늘", department: "영업1부" }], skipped: [], failed: [] });
    const res = await post({ orgName: "한빛영업", members: "김하늘 영업1부" });
    expect(res.status).toBe(200);
    expect(api.createOrgMembers).toHaveBeenCalledWith({
      orgName: "한빛영업",
      members: [{ name: "김하늘", department: "영업1부" }],
      todayISO: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
    expect((await res.json()).created).toHaveLength(1);
  });
});
