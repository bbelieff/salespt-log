/**
 * 조직 관리 화면(새 조직 도입 3단계, ADR-0046) — 실제 SQL(PGlite)로 권한·동작·연결 링크를 확인한다.
 * 조직 관리자는 자기 조직만(주소로 다른 조직을 적어도 막힌다), 관리자 지정·관리자 보관·관리자 연결 링크는 마스터만.
 * 드라이브는 메모리 폴더 나무. 합성 이름·이메일만.
 */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const fx = vi.hoisted(() => ({
  db: null as unknown as import("@electric-sql/pglite").PGlite,
  byPath: new Map<string, string>(), // "부모id/이름" → id
  parent: new Map<string, string>(), // id → 부모 id
  name: new Map<string, string>(), // id → 이름
}));
vi.mock("pg", () => {
  class Pool {
    query = query;
    async connect() { return { query, release() {} }; }
    on() { return this; }
    async end() {}
  }
  return { Pool, default: { Pool } };
});
vi.mock("next/cache", () => ({ unstable_cache: <T,>(fn: T) => fn, revalidateTag: () => {}, revalidatePath: () => {} }));
vi.mock("@/repo/db/trainer-recruitment", () => ({ listTrainerQualifications: async () => [] }));
vi.mock("@/repo/db/profile-stats", () => ({ readProfileStatsRowsFromDbBatch: async () => new Map() }));
vi.mock("@/config", async (orig) => ({
  ...(await orig<object>()),
  registry: () => ({ spreadsheetId: "reg-sheet", tab: "users" }),
  adminEmails: () => [],
  adminNames: () => ({}),
  appBaseUrl: () => "https://app.example.test",
}));
vi.mock("@/repo/sheets-client", () => {
  const write = async () => ({ data: {} });
  return {
    readRange: async () => [],
    appendRows: write,
    ensureGridColumns: async () => {},
    sheetsClient: () => ({
      spreadsheets: { values: { update: write, batchUpdate: write, append: write, get: async () => ({ data: { values: [] } }) }, batchUpdate: write, get: async () => ({ data: { sheets: [] } }) },
    }),
  };
});
function put(id: string, name: string, parent: string) {
  fx.byPath.set(`${parent}/${name}`, id);
  fx.parent.set(id, parent);
  fx.name.set(id, name);
}
vi.mock("@/repo/drive-ops-folders", () => ({
  findOpsRootFolder: async () => fx.byPath.get("/ROOT") ?? null,
  findChildFolder: async (name: string, parent: string) => fx.byPath.get(`${parent}/${name}`) ?? null,
}));
vi.mock("@/repo/drive-client", () => ({
  createOpsRootFolder: async () => { put("root", "ROOT", ""); return "root"; },
  createFolder: async (name: string, parent: string) => {
    const id = `${parent}>${name}`;
    put(id, name, parent);
    return id;
  },
}));
vi.mock("@/repo/drive-ops-move", () => ({
  parentFolderOf: async (id: string) => fx.parent.get(id) ?? null,
  moveFolder: async (id: string, to: string) => {
    const name = fx.name.get(id)!;
    fx.byPath.delete(`${fx.parent.get(id)}/${name}`);
    put(id, name, to);
  },
  renameFolder: async (id: string, to: string) => {
    fx.byPath.delete(`${fx.parent.get(id)}/${fx.name.get(id)}`);
    put(id, to, fx.parent.get(id)!);
  },
}));
async function query(sql: string | { text: string; values?: unknown[] }, params: unknown[] = []) {
  if (typeof sql !== "string") { params = sql.values ?? []; sql = sql.text; }
  const r = params.length ? await fx.db.query(sql, params) : await fx.db.exec(sql).then((rs) => rs[rs.length - 1] ?? { rows: [], affectedRows: 0 });
  return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
}

import { createOrgMembers } from "@/service/org-create";
import { claimAccount, ClaimError } from "@/service/auth";
import { isClaimableCohort } from "@/service/cohort-token";
import {
  applyOrgAction, connectOrgInvite, isOrgManageOnly, isOrgManager, loadOrgManage, OrgManageError, peekOrgInvite, resolveOrgViewTarget,
} from "@/service/org-manage";
import { blocksOrgViewWrite } from "@/auth/org-view";
import { findOrgManagerByEmail, readOrgStartISO } from "@/repo/db/org-manage";
import { isPausedOrgMember } from "@/types";

const A = "한빛영업(조직)";
const B = "다른회사(조직)";
const TODAY = "2026-12-21";
const MASTER = { email: "master@example.test", isAdmin: true };
const MGR = { email: "sky@example.test", isAdmin: false };
const OTHER = { email: "nobody@example.test", isAdmin: false };

const tokenOf = (url: string | undefined) => (url ?? "").split("#")[1] ?? "";
const keyOf = async (name: string, label = A) =>
  (await fx.db.query<{ spreadsheet_id: string }>("select spreadsheet_id from users where cohort = $1 and name = $2", [label, name])).rows[0]!.spreadsheet_id;
const row = async (name: string, label = A) =>
  (await fx.db.query<Record<string, string>>("select * from users where cohort = $1 and name = $2", [label, name])).rows[0]!;
const act = (viewer: { email: string; isAdmin: boolean }, body: unknown, label?: string) => applyOrgAction(viewer, label, body, { quarter: 0 }, TODAY);
async function rejects(p: Promise<unknown>, code: string) {
  const e = await p.then(() => null, (err: unknown) => err);
  expect(e).toBeInstanceOf(OrgManageError);
  expect((e as OrgManageError).code).toBe(code);
}

beforeAll(async () => {
  process.env.REGISTRY_DB_READ = "1";
  process.env.DATABASE_URL = "postgres://synthetic.invalid/sandbox";
  fx.db = new PGlite();
  for (const f of ["0001_users_cohorts", "0002_users_natural_key", "0024_org_manage"]) {
    await fx.db.exec(readFileSync(`lib/repo/db/migrations/${f}.sql`, "utf8"));
  }
  await createOrgMembers({
    orgName: "한빛영업",
    members: [
      { name: "김하늘", department: "영업1부" },
      { name: "박서준", department: "영업1부" },
      { name: "최가온", department: "영업2부" },
    ],
    todayISO: "2026-12-10", // 기준일 12/04(금)
  });
  await createOrgMembers({ orgName: "다른회사", members: [{ name: "이도윤", department: "" }], todayISO: TODAY });
  // 김하늘 = 영업도 하는 관리자. 마스터가 지정하고 연결 링크로 구글 계정을 잇는다.
  await act(MASTER, { action: "setManager", key: await keyOf("김하늘"), on: true }, A);
  const r = await act(MASTER, { action: "invite", key: await keyOf("김하늘") }, A);
  expect(await connectOrgInvite(tokenOf(r.inviteUrl), MGR.email, false)).toBe("ok");
}, 60000);
afterAll(async () => {
  delete process.env.REGISTRY_DB_READ;
  delete process.env.DATABASE_URL;
  await fx.db?.close();
});

describe("누가 어느 조직을 보나", () => {
  it("조직 관리자는 자기 조직만 — 주소로 다른 조직을 적어도 막힌다", async () => {
    expect(await isOrgManager(MGR.email)).toBe(true);
    const v = await loadOrgManage(MGR, undefined, { quarter: 0 }, TODAY);
    expect(v.label).toBe(A);
    expect(v.canSetManager).toBe(false);
    expect(v.members.map((m) => m.name)).toEqual(["김하늘", "박서준", "최가온"]);
    expect(v.meKey).toBe(await keyOf("김하늘"));
    await rejects(loadOrgManage(MGR, B, { quarter: 0 }, TODAY), "forbidden");
    await rejects(act(MGR, { action: "archive", key: await keyOf("이도윤", B) }, B), "forbidden");
    // 다른 조직 사람 번호를 자기 조직 주소로 보내도 명단에 없다
    await rejects(act(MGR, { action: "archive", key: await keyOf("이도윤", B) }), "not_found");
  });
  it("관리자가 아니면 아무 조직도 못 본다, 마스터는 조직을 골라야 한다", async () => {
    expect(await isOrgManager(OTHER.email)).toBe(false);
    await rejects(loadOrgManage(OTHER, undefined), "forbidden");
    await rejects(loadOrgManage(MASTER, undefined), "bad_request");
    expect((await loadOrgManage(MASTER, B, { quarter: 0 }, TODAY)).members.map((m) => m.name)).toEqual(["이도윤"]);
  });
  it("통계 기간 — 조직 시작 금요일부터 12주씩, 직접 설정이 틀리면 막는다", async () => {
    expect(await readOrgStartISO(A)).toBe("2026-12-04");
    const v = await loadOrgManage(MGR, undefined, { quarter: 0 }, TODAY);
    expect(v).toMatchObject({ orgStartISO: "2026-12-04", periodFrom: "2026-12-04", periodTo: "2027-02-25", quarterNo: 1, currentQuarterNo: 1 });
    await rejects(loadOrgManage(MGR, undefined, { from: "2026-12-20", to: "2026-12-01" }, TODAY), "bad_request");
  });
});

describe("조직 관리자가 하는 일", () => {
  it("사람 추가 — 명단·폴더가 생기고 한 번 쓰는 연결 링크를 준다", async () => {
    const r = await act(MGR, { action: "add", name: "정하린", department: "영업2부" });
    expect(r.members.map((m) => m.name)).toContain("정하린");
    expect(r.inviteUrl).toMatch(/^https:\/\/app\.example\.test\/join#oi_[A-Za-z0-9_-]{32}$/);
    expect((await row("정하린")).feedback_folder_id).toBe("root>한빛영업>영업2부>정하린>01 피드백업체");
    expect(await peekOrgInvite(tokenOf(r.inviteUrl))).toEqual({ ok: true, orgName: "한빛영업", name: "정하린" });
    await rejects(act(MGR, { action: "add", name: "정하린", department: "영업1부" }), "bad_request");
  });
  it("부서 이동 — 명단과 드라이브 이름 폴더가 같이 옮겨 간다", async () => {
    const key = await keyOf("박서준");
    const r = await act(MGR, { action: "move", key, department: "영업2부" });
    expect(r.warning).toBeUndefined();
    expect(await row("박서준")).toMatchObject({ team: "영업2부", drive_parent_path: "경영일지 운영폴더 › 한빛영업 › 영업2부 › 박서준" });
    const nameFolder = fx.parent.get((await row("박서준")).feedback_folder_id ?? "")!;
    expect(fx.parent.get(nameFolder)).toBe("root>한빛영업>영업2부");
    // 운영폴더 밖에 있는 폴더는 건드리지 않고 경고만
    await fx.db.query("update users set feedback_folder_id = 'elsewhere' where cohort = $1 and name = '최가온'", [A]);
    put("elsewhere", "01 피드백업체", "outside");
    const w = await act(MGR, { action: "move", key: await keyOf("최가온"), department: "영업1부" });
    expect(w.warning).toMatch(/드라이브 폴더는 옮기지 못했어요/);
    expect((await row("최가온")).team).toBe("영업1부");
  });
  it("담당 관리자 — 관리자만 고를 수 있고 자기 자신은 안 된다", async () => {
    const mgrKey = await keyOf("김하늘");
    await act(MGR, { action: "assign", key: await keyOf("박서준"), managerKey: mgrKey });
    expect((await row("박서준")).assigned_trainer).toBe(mgrKey);
    await rejects(act(MGR, { action: "assign", key: await keyOf("박서준"), managerKey: await keyOf("최가온") }), "bad_request");
    await rejects(act(MGR, { action: "assign", key: mgrKey, managerKey: mgrKey }), "bad_request");
  });
  it("부서 이름 바꾸기 — 그 부서 사람 모두와 드라이브 부서 폴더 이름", async () => {
    await act(MGR, { action: "renameDept", from: "영업2부", to: "영업3부" });
    expect((await row("박서준")).team).toBe("영업3부");
    expect((await row("정하린")).team).toBe("영업3부");
    expect(fx.byPath.get("root>한빛영업/영업3부")).toBe("root>한빛영업>영업2부");
    await rejects(act(MGR, { action: "renameDept", from: "영업3부", to: "영업1부" }), "bad_request");
    await rejects(act(MGR, { action: "renameDept", from: "없는부서", to: "새부서" }), "not_found");
  });
  it("보관·되돌림 — 보관한 사람은 로그인이 멈추고 연결 링크도 못 쓴다, 자기 자신은 보관 못 한다", async () => {
    const add = await act(MGR, { action: "add", name: "한지우", department: "영업1부" });
    const key = await keyOf("한지우");
    await act(MGR, { action: "archive", key });
    expect((await row("한지우")).status).toBe("archived");
    expect(await peekOrgInvite(tokenOf(add.inviteUrl))).toEqual({ ok: false, reason: "archived" });
    expect(await connectOrgInvite(tokenOf(add.inviteUrl), "jiwoo@example.test", false)).toBe("archived");
    await rejects(act(MGR, { action: "invite", key }), "bad_request");
    await act(MGR, { action: "restore", key });
    expect((await row("한지우")).status).toBe("active");
    await rejects(act(MGR, { action: "archive", key: await keyOf("김하늘") }), "bad_request");
  });
  it("변경 기록이 남는다(누가·무엇을)", async () => {
    const v = await loadOrgManage(MGR, undefined, { quarter: 0 }, TODAY);
    const texts = v.changes.map((c) => `${c.actor}: ${c.text}`);
    expect(texts).toContain("김하늘: 정하린 추가(영업2부)");
    expect(texts).toContain("김하늘: 부서 이름 영업2부 → 영업3부");
    expect(texts).toContain("마스터: 김하늘 관리자 지정");
  });
});

describe("마스터만 하는 일", () => {
  it("관리자 지정·관리자 보관·관리자 연결 링크는 조직 관리자가 못 한다", async () => {
    await rejects(act(MGR, { action: "setManager", key: await keyOf("박서준"), on: true }), "forbidden");
    await act(MASTER, { action: "setManager", key: await keyOf("박서준"), on: true, manageOnly: true }, A);
    await rejects(act(MGR, { action: "archive", key: await keyOf("박서준") }), "forbidden");
    await rejects(act(MGR, { action: "invite", key: await keyOf("박서준") }), "forbidden");
  });
  it("관리만 하는 관리자 — 담당 관리자가 비고, 로그인하면 관리만 한다", async () => {
    expect(await row("박서준")).toMatchObject({ captain_of: A, org_manage_only: true, assigned_trainer: "" });
    const r = await act(MASTER, { action: "invite", key: await keyOf("박서준") }, A);
    expect(await connectOrgInvite(tokenOf(r.inviteUrl), "seojun@example.test", false)).toBe("ok");
    expect(await isOrgManageOnly("seojun@example.test")).toBe(true);
    expect(await isOrgManageOnly(MGR.email)).toBe(false);
    await rejects(act(MASTER, { action: "assign", key: await keyOf("박서준"), managerKey: await keyOf("김하늘") }, A), "bad_request");
  });
  it("관리자를 보관하면 관리 권한과 담당이 같이 풀린다", async () => {
    await act(MGR, { action: "assign", key: await keyOf("정하린"), managerKey: await keyOf("박서준") });
    await act(MASTER, { action: "archive", key: await keyOf("박서준") }, A);
    expect(await row("박서준")).toMatchObject({ status: "archived", captain_of: "", org_manage_only: false });
    expect((await row("정하린")).assigned_trainer).toBe("");
    expect(await findOrgManagerByEmail("seojun@example.test")).toBeNull();
    const left = await row("박서준");
    expect(isPausedOrgMember({ cohort: left.cohort!, status: left.status! })).toBe(true);
  });
});

describe("연결 링크", () => {
  it("한 번만 쓴다 — 다시 쓰면 invalid, 새 링크를 만들면 앞 링크는 못 쓴다", async () => {
    const key = await keyOf("최가온");
    const first = await act(MGR, { action: "invite", key });
    const second = await act(MGR, { action: "invite", key });
    expect(await connectOrgInvite(tokenOf(first.inviteUrl), "gaon@example.test", false)).toBe("invalid");
    expect(await connectOrgInvite(tokenOf(second.inviteUrl), "gaon@example.test", false)).toBe("ok");
    expect(await connectOrgInvite(tokenOf(second.inviteUrl), "gaon@example.test", false)).toBe("invalid");
    expect((await row("최가온")).email).toBe("gaon@example.test");
  });
  it("다른 기록에 쓰인 계정·마스터 계정은 연결되지 않는다, 엉터리 링크는 invalid", async () => {
    const r = await act(MGR, { action: "invite", key: await keyOf("정하린") });
    expect(await connectOrgInvite(tokenOf(r.inviteUrl), "GAON@example.test", false)).toBe("taken");
    expect(await connectOrgInvite(tokenOf(r.inviteUrl), MASTER.email, true)).toBe("taken");
    expect(await peekOrgInvite("oi_short")).toEqual({ ok: false, reason: "invalid" });
    expect(await connectOrgInvite(`oi_${"x".repeat(32)}`, "harin@example.test", false)).toBe("invalid");
    expect(await connectOrgInvite(tokenOf(r.inviteUrl), "harin@example.test", false)).toBe("ok");
  });
  it("연결된 사람 계정 바꾸기 — 새 계정이 그 기록을 잇고 앞 계정은 더는 그 기록이 아니다", async () => {
    const r = await act(MGR, { action: "invite", key: await keyOf("최가온") });
    expect(await connectOrgInvite(tokenOf(r.inviteUrl), "gaon2@example.test", false)).toBe("ok");
    expect((await row("최가온")).email).toBe("gaon2@example.test");
    const v = await loadOrgManage(MGR, undefined, { quarter: 0 }, TODAY);
    expect(v.changes.map((c) => c.text)).toContain("최가온 구글 계정 바꾸기 링크 만듦");
  });
});

describe("기록 보기(보기 전용)", () => {
  it("같은 조직의 연결된 사람만 — 자기 자신·미연결·다른 조직은 안 된다", async () => {
    expect(await resolveOrgViewTarget(MGR, undefined, await keyOf("최가온"))).toEqual({ email: "gaon2@example.test", name: "최가온" });
    await rejects(resolveOrgViewTarget(MGR, undefined, await keyOf("김하늘")), "bad_request");
    await rejects(resolveOrgViewTarget(MGR, undefined, await keyOf("한지우")), "bad_request");
    await rejects(resolveOrgViewTarget(MGR, B, await keyOf("이도윤", B)), "forbidden");
  });
  it("보기 중에는 조직 관리·로그인 말고 모든 쓰기 요청을 막는다", () => {
    expect(blocksOrgViewWrite("POST", "/api/daily", true)).toBe(true);
    expect(blocksOrgViewWrite("DELETE", "/api/meeting/1", true)).toBe(true);
    expect(blocksOrgViewWrite("GET", "/api/daily", true)).toBe(false);
    expect(blocksOrgViewWrite("POST", "/api/org/view", true)).toBe(false);
    expect(blocksOrgViewWrite("POST", "/api/auth/signout", true)).toBe(false);
    expect(blocksOrgViewWrite("POST", "/api/daily", false)).toBe(false);
  });
});

describe("조직은 이름으로 연결하지 않는다", () => {
  it("연결 화면의 「조직 이름 + 이름」 길은 닫혀 있다", async () => {
    expect(isClaimableCohort(A)).toBe(false);
    const e = await claimAccount("stranger@example.test", A, "정하린").then(() => null, (err: unknown) => err);
    expect(e).toBeInstanceOf(ClaimError);
    expect((e as ClaimError).reason).toBe("not_found");
  });
});
