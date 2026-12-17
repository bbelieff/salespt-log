/**
 * 공지는 세일즈PT 수강생 대상 — 상시형 조직(ADR-0044) 사람은 팝업·지난 공지 모두 받지 않는다(ADR-0045).
 * 명단·공지 탭은 가짜, 이름·내용은 모두 가상.
 */
import { describe, expect, it, vi } from "vitest";
import { Notice } from "@/types";

const users: Record<string, { email: string; cohort: string }> = {
  "t@example.com": { email: "t@example.com", cohort: "15" },
  "o@example.com": { email: "o@example.com", cohort: "합성영업(조직)" },
};
vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn, revalidateTag: () => {} }));
vi.mock("@/repo/announcements", () => ({
  readNotices: async () => [Notice.parse({ id: "n1", title: "합성 공지", audience: "all" })],
  readUpdates: async () => [],
  patchUpdateRow: async () => {}, upsertNotice: async () => {},
}));
vi.mock("@/repo/drive-txt", () => ({ uploadNoticeImage: async () => "" }));
vi.mock("@/repo/users", () => ({ findUserByEmail: async (email: string) => users[email] ?? null }));

describe("상시형 조직은 세일즈PT 공지를 받지 않는다", () => {
  it("팝업 공지 — 수강생은 받고 조직 사람은 0건", async () => {
    const { getAnnouncementsFor } = await import("@/service/announcements");
    expect((await getAnnouncementsFor("t@example.com")).notices.map((n) => n.id)).toEqual(["n1"]);
    expect((await getAnnouncementsFor("o@example.com")).notices).toEqual([]);
  }, 20_000); // 첫 import(서비스 전체 불러오기)가 느린 PC 에서 5초를 넘는다 — 확인 내용은 그대로
  it("지난 공지 다시보기도 0건", async () => {
    const { listNoticesArchiveFor } = await import("@/service/announcements");
    expect(await listNoticesArchiveFor("t@example.com")).toHaveLength(1);
    expect(await listNoticesArchiveFor("o@example.com")).toEqual([]);
  });
});
