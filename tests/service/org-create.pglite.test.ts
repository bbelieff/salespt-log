/**
 * 상시형 조직 만들기(ADR-0044) — 시트 없이 DB 명단 사전등록 + 운영폴더 › 조직 › 부서 › 이름 › 01 피드백업체,
 * 명단 행에 계정이 붙는지까지 실제 SQL(PGlite)로 확인. 합성 이름·이메일만.
 * 화면에서 「조직 이름 + 이름」으로 잇는 길은 3단계에서 닫았다 — 연결 링크만(org-manage.pglite.test.ts, ADR-0046).
 */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const fx = vi.hoisted(() => ({
  db: null as unknown as import("@electric-sql/pglite").PGlite,
  sheetWrites: 0,
  folders: new Map<string, string>(), // "부모id/이름" → id
  made: [] as string[],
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
vi.mock("@/config", async (orig) => ({
  ...(await orig<object>()),
  registry: () => ({ spreadsheetId: "reg-sheet", tab: "users" }),
  adminEmails: () => [],
  adminNames: () => ({}),
}));
vi.mock("@/repo/sheets-client", () => {
  const write = async () => { fx.sheetWrites += 1; return { data: {} }; };
  return {
    readRange: async () => [],
    appendRows: write,
    ensureGridColumns: async () => {},
    sheetsClient: () => ({
      spreadsheets: { values: { update: write, batchUpdate: write, append: write, get: async () => ({ data: { values: [] } }) }, batchUpdate: write, get: async () => ({ data: { sheets: [] } }) },
    }),
  };
});
// 드라이브: 메모리 폴더 나무(찾고 없으면 만들기가 겹치지 않는지 본다).
vi.mock("@/repo/drive-ops-folders", () => ({
  findOpsRootFolder: async () => fx.folders.get("/ROOT") ?? null,
  findChildFolder: async (name: string, parent: string) => fx.folders.get(`${parent}/${name}`) ?? null,
}));
vi.mock("@/repo/drive-client", () => ({
  createOpsRootFolder: async () => { fx.folders.set("/ROOT", "root"); fx.made.push("ROOT"); return "root"; },
  createFolder: async (name: string, parent: string) => {
    const id = `${parent}>${name}`;
    fx.folders.set(`${parent}/${name}`, id);
    fx.made.push(id);
    return id;
  },
}));
async function query(sql: string | { text: string; values?: unknown[] }, params: unknown[] = []) {
  if (typeof sql !== "string") { params = sql.values ?? []; sql = sql.text; }
  const r = params.length ? await fx.db.query(sql, params) : await fx.db.exec(sql).then((rs) => rs[rs.length - 1] ?? { rows: [], affectedRows: 0 });
  return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
}

import { createOrgMembers, orgAnchorISO, parseOrgMembers } from "@/service/org-create";
import { claimRegistry } from "@/repo/users-claim";
import { findExistingSheetIdByCohortName, findUserByEmail } from "@/repo/users";
import { isSheetlessTenantKey } from "@/util/tenant-key";

const LABEL = "한빛영업(조직)";
const rows = async () =>
  (await fx.db.query<Record<string, string>>("select * from users where cohort = $1 order by name", [LABEL])).rows;

beforeAll(async () => {
  process.env.REGISTRY_DB_READ = "1";
  process.env.DATABASE_URL = "postgres://synthetic.invalid/sandbox";
  fx.db = new PGlite();
  await fx.db.exec(readFileSync("lib/repo/db/migrations/0001_users_cohorts.sql", "utf8"));
  await fx.db.exec(readFileSync("lib/repo/db/migrations/0002_users_natural_key.sql", "utf8"));
}, 60000);
afterAll(async () => {
  delete process.env.REGISTRY_DB_READ;
  delete process.env.DATABASE_URL;
  await fx.db?.close();
});

describe("명단 글 읽기", () => {
  it("「이름 부서」·「이름, 부서」·탭·이름만 — 띄어 쓴 부서도 하나로", () => {
    const { members, problems } = parseOrgMembers("김하늘 영업 1부\n박서준, 영업2부\n이도윤\t관리\n\n최가온");
    expect(problems).toEqual([]);
    expect(members).toEqual([
      { name: "김하늘", department: "영업 1부" },
      { name: "박서준", department: "영업2부" },
      { name: "이도윤", department: "관리" },
      { name: "최가온", department: "" },
    ]);
  });
  it("한 글자 이름·너무 긴 부서는 문제로 알린다", () => {
    const { problems } = parseOrgMembers(`김 영업\n박서준 ${"부".repeat(21)}`);
    expect(problems).toHaveLength(2);
  });
  it("내부 기준일 = 그 금~목 주의 금요일(ADR-0045)", () => {
    expect(orgAnchorISO("2026-12-17")).toBe("2026-12-11"); // 목 → 지난 금
    expect(orgAnchorISO("2026-12-18")).toBe("2026-12-18"); // 금 당일
    expect(orgAnchorISO("2026-12-21")).toBe("2026-12-18"); // 월 → 지난 금
  });
});

describe("새 조직 만들기", () => {
  it("DB 명단 사전등록 + 부서별 폴더, 시트 쓰기 0", async () => {
    const r = await createOrgMembers({
      orgName: "한빛영업",
      members: [
        { name: "김하늘", department: "영업1부" },
        { name: "박서준", department: "영업1부" },
        { name: "최가온", department: "" },
        { name: "김하늘", department: "영업2부" },
      ],
      todayISO: "2026-12-17",
    });
    expect(r.label).toBe(LABEL);
    expect(r.created.map((c) => c.name)).toEqual(["김하늘", "박서준", "최가온"]);
    expect(r.skipped).toEqual([{ name: "김하늘", reason: "명단에 두 번 적혀 있어요." }]);
    expect(r.failed).toEqual([]);
    expect(r.createdFolders).toEqual(["경영일지 운영폴더", "한빛영업", "한빛영업 › 영업1부"]);
    const list = await rows();
    expect(list).toHaveLength(3);
    const sky = list.find((x) => x.name === "김하늘")!;
    expect(sky).toMatchObject({
      email: "", team: "영업1부", course_start_iso: "2026-12-11", graduation_iso: "",
      feedback_folder_id: "root>한빛영업>영업1부>김하늘>01 피드백업체", drive_link_status: "ok",
      drive_parent_path: "경영일지 운영폴더 › 한빛영업 › 영업1부 › 김하늘",
    });
    expect(isSheetlessTenantKey(sky.spreadsheet_id)).toBe(true);
    // 부서 없는 사람은 조직 폴더 바로 아래
    expect(list.find((x) => x.name === "최가온")!.feedback_folder_id).toBe("root>한빛영업>최가온>01 피드백업체");
    expect(fx.sheetWrites).toBe(0);
  });

  it("같은 조직에 다시 넣으면 있는 사람은 건너뛰고 새 사람만 더한다(폴더도 겹치지 않음)", async () => {
    const before = fx.made.length;
    const r = await createOrgMembers({
      orgName: "한빛영업",
      members: [{ name: "김하늘", department: "영업1부" }, { name: "정하린", department: "영업1부" }],
      todayISO: "2026-12-21",
    });
    expect(r.created.map((c) => c.name)).toEqual(["정하린"]);
    expect(r.skipped.map((s) => s.name)).toEqual(["김하늘"]);
    expect(fx.made.length - before).toBe(2); // 정하린 폴더 + 01 피드백업체
    expect((await rows()).find((x) => x.name === "정하린")!.course_start_iso).toBe("2026-12-18");
  });
});

describe("명단 행에 계정 붙이기(레포 수준)", () => {
  it("사전등록 행에 이메일이 채워지고 로그인 조회가 된다", async () => {
    const sid = await findExistingSheetIdByCohortName(LABEL, "김하늘");
    expect(sid && isSheetlessTenantKey(sid)).toBe(true);
    await claimRegistry("sky@example.test", LABEL, "김하늘", sid!, "trainee", "active");
    const u = await findUserByEmail("sky@example.test", { fresh: true });
    expect(u).toMatchObject({ cohort: LABEL, name: "김하늘", team: "영업1부", spreadsheetId: sid });
    expect((await rows()).filter((x) => x.name === "김하늘")).toHaveLength(1);
    expect(fx.sheetWrites).toBe(0);
  });
  it("다른 조직 이름으로는 연결되지 않는다", async () => {
    expect(await findExistingSheetIdByCohortName("다른회사(조직)", "박서준")).toBeNull();
  });
});
