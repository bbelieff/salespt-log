/**
 * 보관(퇴사)한 조직원은 기록만 남고 접속이 멈춘다(ADR-0046 결정 9).
 * 화면(layout)만 막던 때는 주소로 저장·내보내기가 그대로 됐다(2026-12-26) — 신원을 얻는 getSessionEmail 에서 함께 멈춘다.
 * 수료생(숫자 기수의 보관)은 계속 쓴다(ADR-0031). 합성 이메일만.
 * 명단 줄만 가짜고 사람 찾기(users·users-arena)는 진짜다 — 아레나 찾기를 흉내 냈을 때 멈춘 기록이 열리는 길을 놓쳤다.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ rows: [] as string[][], trainers: [] as string[], down: false }));
const jar = vi.hoisted(() => ({}) as Record<string, string>);
const auth = vi.fn();
const rosterRows = async () => { if (db.down) throw new Error("registry down"); return db.rows; };
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (k: string) => (jar[k] ? { value: jar[k] } : undefined) }),
  headers: async () => new Headers(),
}));
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("@/auth/dev-stub", () => ({ isDevStubAuthed: () => false }));
vi.mock("@/config", async (real) => ({ ...(await real<object>()), adminEmails: () => ["admin@example.test"], adminNames: () => [] }));
vi.mock("@/repo/users-rows", () => ({
  cachedRegistryRows: () => rosterRows(),
  registryRowsWithSource: async () => ({ rows: await rosterRows(), fromDb: true }),
  invalidateRegistry: () => {},
}));
vi.mock("@/repo/db/trainer-recruitment", () => ({
  listTrainerQualifications: async (email?: string) => db.trainers.filter((t) => !email || t === email)
    .map((t) => ({ email: t, name: "사람 A", status: "active", department: "T" })),
}));
vi.mock("@/repo/db/org-manage", () => ({ findOrgManagerByEmail: async () => null }));

import { inboxRoute } from "@/app/api/inbox/_shared";
import { getActiveUserEmail, getSessionEmail, getSignedInEmail, getWritableUserEmail, resolveStudentViewContext } from "@/auth/identity";

const ME = "member@example.test";
const STUDENT = "student@example.test";
/** 명단 한 줄 — 이메일·기수·이름·시트·역할·상태·담당 트레이너. */
const row = (cohort: string, status: string, email = ME, assigned = "") => [email, cohort, "사람 A", `local:${email}`, "trainee", status, assigned];
const REFUSED = { ok: false, status: 403, code: "student_view_forbidden" };

beforeEach(() => {
  for (const k of Object.keys(jar)) delete jar[k];
  auth.mockReset().mockResolvedValue({ user: { email: ME } });
  Object.assign(db, { rows: [row("한길컨설팅(조직)", "archived")], trainers: [], down: false });
});

describe("보관(퇴사)한 조직원", () => {
  it("읽기·저장 모두 신원이 없는 것과 같고, 안내 화면이 쓸 구글 계정만 남는다", async () => {
    expect(await getSessionEmail()).toBeNull();
    expect(await resolveStudentViewContext()).toEqual({ ok: false, status: 401, code: "unauthenticated" });
    await expect(getWritableUserEmail()).rejects.toThrow("로그인이 필요");
    expect(await getSignedInEmail()).toBe(ME);
  });
  it("되돌리면(active) 다시 들어온다", async () => {
    db.rows = [row("한길컨설팅(조직)", "active")];
    expect(await getSessionEmail()).toBe(ME);
    expect(await getWritableUserEmail()).toBe(ME);
  });
});

describe("트레이너로도 일하는 보관 조직원 — 트레이너 일은 그대로, 멈춘 본인 기록만 닫힌다", () => {
  beforeEach(() => { db.trainers = [ME]; });

  it.each([
    ["아무것도 고르지 않았을 때", {}, { ...REFUSED, code: "student_target_required" }],
    ["「내 기록」으로 바꿨을 때", { salespt_arena_self: "1" }, REFUSED],
    ["대상 쿠키가 본인일 때", { salespt_as: ME }, { ...REFUSED, code: "invalid_student_target" }],
  ])("%s 화면도, 이메일로 읽고 쓰는 길도 거절한다", async (_name, cookies, context) => {
    Object.assign(jar, cookies);
    expect(await getSessionEmail()).toBe(ME);
    expect(await resolveStudentViewContext()).toEqual(context);
    await expect(getActiveUserEmail()).rejects.toMatchObject({ status: 403 });
    await expect(getWritableUserEmail()).rejects.toMatchObject({ status: 403 });
  });
  it("예전에 받은 비서 사서함 글도 주소로 열리지 않는다", async () => {
    const open = vi.fn(async () => new Response("열림"));
    expect((await inboxRoute(open)).ok).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });
  it("담당 수강생 기록은 그대로 보고 고친다", async () => {
    db.rows.push(row("10", "active", STUDENT, ME));
    jar.salespt_as = STUDENT;
    expect(await resolveStudentViewContext()).toEqual({ ok: true, mode: "assigned", email: STUDENT });
    expect(await getWritableUserEmail()).toBe(STUDENT);
  });
  it("되돌리면 본인 기록도 다시 열린다", async () => {
    db.rows = [row("한길컨설팅(조직)", "active")];
    jar.salespt_arena_self = "1";
    expect(await resolveStudentViewContext()).toEqual({ ok: true, mode: "own", email: ME });
    expect(await getWritableUserEmail()).toBe(ME);
  });
});

describe("막지 않는 사람", () => {
  it.each([["수료생(숫자 기수 보관)", [row("9", "archived")]], ["조직에서 보관됐지만 재원 중", [row("한길컨설팅(조직)", "archived"), row("10", "active")]], ["미등록", []]])("%s", async (_name, rows) => {
    db.rows = rows;
    expect(await getSessionEmail()).toBe(ME);
    expect(await getWritableUserEmail()).toBe(ME);
  });
  it("마스터 관리자는 명단을 보지 않고 통과한다", async () => {
    auth.mockResolvedValue({ user: { email: "admin@example.test" } });
    db.down = true;
    expect(await getSessionEmail()).toBe("admin@example.test");
  });
  it("명단을 못 읽었다고 모두를 내보내지 않는다", async () => {
    db.down = true;
    expect(await getSessionEmail()).toBe(ME);
  });
});
