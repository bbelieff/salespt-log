/**
 * 보관(퇴사)한 조직원은 기록만 남고 접속이 멈춘다(ADR-0046 결정 9).
 * 화면(layout)만 막던 때는 주소로 저장·내보내기가 그대로 됐다(2026-12-26) — 신원을 얻는 getSessionEmail 에서 함께 멈춘다.
 * 수료생(숫자 기수의 보관)은 계속 쓴다(ADR-0031). 합성 이메일만.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
const findUserByEmail = vi.fn();
const findTrainerByEmail = vi.fn();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (k: string) => (k === "salespt_arena_self" ? { value: "1" } : undefined) }),
  headers: async () => new Headers(),
}));
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("@/auth/dev-stub", () => ({ isDevStubAuthed: () => false }));
vi.mock("@/config", () => ({ adminEmails: () => ["admin@x.y"] }));
vi.mock("@/repo/users", () => ({
  findUserByEmail: (...a: unknown[]) => findUserByEmail(...a),
  findTrainerByEmail: (...a: unknown[]) => findTrainerByEmail(...a),
  parseAssignedTrainers: () => [],
}));
vi.mock("@/repo/users-arena", () => ({ resolveOwnArenaIdentity: async () => null }));
vi.mock("@/repo/db/org-manage", () => ({ findOrgManagerByEmail: async () => null }));

import { getSessionEmail, getSignedInEmail, getWritableUserEmail, resolveStudentViewContext } from "@/auth/identity";

const ME = "member@x.y";
const row = (cohort: string, status: string) => ({ email: ME, role: "trainee", status, cohort, spreadsheetId: "local:1" });

beforeEach(() => {
  auth.mockReset().mockResolvedValue({ user: { email: ME } });
  findUserByEmail.mockReset().mockResolvedValue(row("한길컨설팅(조직)", "archived"));
  findTrainerByEmail.mockReset().mockResolvedValue(null);
});

describe("보관(퇴사)한 조직원", () => {
  it("읽기·저장 모두 신원이 없는 것과 같고, 안내 화면이 쓸 구글 계정만 남는다", async () => {
    expect(await getSessionEmail()).toBeNull();
    expect(await resolveStudentViewContext()).toEqual({ ok: false, status: 401, code: "unauthenticated" });
    await expect(getWritableUserEmail()).rejects.toThrow("로그인이 필요");
    expect(await getSignedInEmail()).toBe(ME);
  });
  it("되돌리면(active) 다시 들어온다", async () => {
    findUserByEmail.mockResolvedValue(row("한길컨설팅(조직)", "active"));
    expect(await getSessionEmail()).toBe(ME);
    expect(await getWritableUserEmail()).toBe(ME);
  });
});

describe("막지 않는 사람", () => {
  it.each([["수료생(숫자 기수 보관)", row("9", "archived")], ["미등록", null]])("%s", async (_name, user) => {
    findUserByEmail.mockResolvedValue(user);
    expect(await getSessionEmail()).toBe(ME);
  });
  it("트레이너로도 일하면 로그인은 그대로, 멈춘 본인 기록만 「내 기록」으로 열리지 않는다", async () => {
    findTrainerByEmail.mockResolvedValue({ ...row("GM", "active"), role: "trainer" });
    expect(await getSessionEmail()).toBe(ME);
    expect(await resolveStudentViewContext()).toEqual({ ok: false, status: 403, code: "student_view_forbidden" });
  });
  it("마스터 관리자는 명단을 보지 않고 통과한다", async () => {
    auth.mockResolvedValue({ user: { email: "admin@x.y" } });
    expect(await getSessionEmail()).toBe("admin@x.y");
    expect(findUserByEmail).not.toHaveBeenCalled();
  });
  it("명단을 못 읽었다고 모두를 내보내지 않는다", async () => {
    findUserByEmail.mockRejectedValue(new Error("registry down"));
    expect(await getSessionEmail()).toBe(ME);
  });
});
