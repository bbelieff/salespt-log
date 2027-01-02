/**
 * MCP 등록 — 계약을 DB 업체와 이을 때 매출이 두 번 잡히지 않고, 거절하며 알려 준 대로 하면 실제로 된다(2026-12-29 belie).
 * 준비물은 mcp-register-harness.ts. 업체·값은 모두 지어냈다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LAST_WEEK, TODAY, YESTERDAY, addDb, book, contact, contractsOf, fixture, leadOf, leadsOf, me, meet, ok, pay, query, refused, sheet, sheetUser, type Data,
} from "./mcp-register-harness";
import { getMeetingRecord, patchMeetingRecord } from "@/service/meetings-write";
import { DbSheetLeadInput } from "@/types/db-sheet";
import { addDays, fmtISO, parseISO } from "@/util/week";

const rowOf = (d: Data) => (d.saved as { contractRow: number }).contractRow;
const contract = async (company: string, contractDate: string, fee: number) => rowOf(await ok("add_contract", { contractDate, company, fee }));
const signed = async (meetingId: string, company: string, fee: number) => rowOf(await ok("meeting_result", { meetingId, company, status: "계약", fee }));
const all = async (...names: string[]) => (await Promise.all(names.map(contractsOf))).flat();
const meetingOf = async (id: string) => (await getMeetingRecord(await contact.resolveCtx(me), id))!;
afterEach(() => { fixture.failOn = null; });

describe("이미 넣은 계약이면 하나 더 만들지 않는다", () => {
  it("일정 미팅에서 나온 계약의 이름이 DB 목록과 조금 다르면 묻고, 알려 준 날짜와 이름으로 부르면 이어진다", async () => {
    const leadId = await addDb("한울건설산업");
    const meetingId = await meet("한울건설", YESTERDAY);
    const contractRow = await signed(meetingId, "한울건설", 1_510_000);
    for (const contractDate of [YESTERDAY, TODAY]) {
      expect(await refused("add_contract", { contractDate, company: "한울건설산업", fee: 1_510_000, leadId })).toMatch(/^duplicate.*한울건설 .*그 계약의 날짜와 이름을 넣어 다시/);
    }
    expect(rowOf(await ok("add_contract", { contractDate: YESTERDAY, company: "한울건설", fee: 1_510_000, leadId }))).toBe(contractRow);
    expect(await leadOf(leadId)).toMatchObject({ contractRow, meetingId });
    expect(await all("한울건설", "한울건설산업")).toHaveLength(1);
  });

  it("일정 미팅에서 나온 계약의 이름이 전혀 다르면 이름부터 고치게 하고, 어느 이름으로 불러도 하나 더 만들지 않는다", async () => {
    const leadId = await addDb("문라이트상사");
    const contractRow = await signed(await meet("별빛디자인", YESTERDAY), "별빛디자인", 1_520_000);
    const args = { contractDate: YESTERDAY, fee: 1_520_000, leadId };
    for (const contractDate of [YESTERDAY, TODAY]) {
      expect(await refused("add_contract", { ...args, contractDate, company: "별빛디자인" })).toMatch(/^invalid_input.*문라이트상사.*update_company.*「별빛디자인」/);
    }
    expect(await refused("add_contract", { ...args, company: "문라이트상사" })).toMatch(/^duplicate.*별빛디자인/);
    await ok("update_company", { leadId, company: "별빛디자인" });
    expect(await refused("add_contract", { ...args, contractDate: TODAY, company: "별빛디자인" })).toMatch(/^duplicate.*그 계약의 날짜와 이름을 넣어 다시/);
    expect(rowOf(await ok("add_contract", { ...args, company: "별빛디자인" }))).toBe(contractRow);
    expect(await all("문라이트상사", "별빛디자인")).toHaveLength(1);
  });

  it("다른 DB 업체의 계약과 날짜·금액이 우연히 같은 것은 묻지 않는다", async () => {
    for (const company of ["가온문구", "노을철물"]) await ok("add_contract", { contractDate: TODAY, company, fee: 1_530_000, leadId: await addDb(company) });
    expect(await all("가온문구", "노을철물")).toHaveLength(2);
  });

  it("연결 표시가 없는 옛 계약은 이을 수 없다고 알려 주고 같은 안내를 되풀이하지 않는다 · 따로 한 계약은 안내대로 넣어 잇는다", async () => {
    const company = "해묵은가구";
    const leadId = await addDb(company);
    await contract(company, LAST_WEEK, 1_540_000);
    await query("update sheet_rows set payload = payload - 'meetingId' where tab = 'contracts' and payload->>'업체명' = $1", [company]);
    const args = { contractDate: TODAY, company, fee: 1_550_000 };
    const asked = await refused("add_contract", { ...args, leadId });
    expect(asked).toMatch(/^duplicate.*새로 넣지 마세요.*이을 수 없으니/);
    expect(asked).not.toContain("그 계약의 날짜와 이름을 넣어");
    expect(await refused("add_contract", { ...args, contractDate: LAST_WEEK, leadId })).toMatch(/^duplicate.*이을 수 없으니/);
    expect(await refused("add_contract", { ...args, contractDate: LAST_WEEK, leadId: await addDb("새뜻한목재") })).toMatch(/^duplicate.*새뜻한목재.*이을 수 없으니/);
    expect(await contractsOf(company)).toHaveLength(1);

    const contractRow = rowOf(await ok("add_contract", args));
    expect(rowOf(await ok("add_contract", { ...args, leadId }))).toBe(contractRow);
    expect(await contractsOf(company)).toHaveLength(2);
  });
});

describe("이 업체 것일 수 있는 계약이면 먼저 묻는다", () => {
  it("같은 업체가 DB 목록에 두 줄이면, 다른 줄에 이어진 계약은 이을 수 없다고 알려 준다", async () => {
    await ok("add_contract", { contractDate: YESTERDAY, company: "쌍둥이상사", fee: 1_660_000, leadId: await addDb("쌍둥이상사") });
    const leadId = await addDb("(주)쌍둥이상사");
    for (const contractDate of [YESTERDAY, TODAY]) {
      expect(await refused("add_contract", { contractDate, company: "(주)쌍둥이상사", fee: 1_660_000, leadId })).toMatch(/^duplicate.*이을 수 없으니/);
    }
    expect(await all("쌍둥이상사", "(주)쌍둥이상사")).toHaveLength(1);
  });

  it("실무/수납에서 이름을 바꾼 계약도 이 업체의 미팅에서 나왔으면 묻는다", async () => {
    const leadId = await addDb("옛간판상회");
    await signed(await meet("옛간판상회", LAST_WEEK), "옛간판상회", 1_670_000);
    await query("update sheet_rows set payload = payload || '{\"업체명\":\"새간판\"}' where tab = 'contracts' and payload->>'업체명' = '옛간판상회'");
    expect(await refused("add_contract", { contractDate: TODAY, company: "옛간판상회", fee: 1_680_000, leadId })).toMatch(/^duplicate.*새간판 /);
  });
});

describe("거절하며 알려 준 대로 하면 실제로 된다", () => {
  it("DB 목록에 이름이 비어 있으면 이름부터 적게 하고, 이어진 미팅의 이름으로 불러도 받는다", async () => {
    const leadId = await addDb("이름 없는 줄");
    const lead = await leadOf(leadId);
    await sheet.executeDbSheet(await sheet.resolveDbSheetContext(me), { action: "save", revision: lead.revision, lead: DbSheetLeadInput.parse({ ...lead, company: "" }) });
    const args = { contractDate: TODAY, company: "소나무목공", fee: 1_560_000, leadId };
    expect(await refused("add_contract", args)).toMatch(/^invalid_input.*이름이 비어 있어요.*update_company.*「소나무목공」/);
    expect(await all("소나무목공")).toHaveLength(0);
    await ok("update_company", { leadId, company: "소나무목공" });
    await ok("add_contract", args);

    const renamed = await addDb("가랑비상사");
    await book(renamed, "가랑비상사", TODAY);
    await patchMeetingRecord(await contact.resolveCtx(me), (await leadOf(renamed)).meetingId!, { 업체명: "나래상사" });
    const contractRow = rowOf(await ok("add_contract", { ...args, company: "나래상사", leadId: renamed }));
    expect((await leadOf(renamed)).contractRow).toBe(contractRow);
  });

  it("이미 계약이 이어진 업체의 두 번째 계약은 leadId 없이 들어간다", async () => {
    const company = "겹경사공방";
    const leadId = await addDb(company);
    const args = { company, fee: 1_570_000 };
    const first = rowOf(await ok("add_contract", { ...args, contractDate: YESTERDAY, leadId }));
    expect(await refused("add_contract", { ...args, contractDate: TODAY, leadId })).toMatch(/^duplicate.*leadId 없이 넣어/);
    const d = await ok("add_contract", { ...args, contractDate: TODAY });
    expect(d.linkCandidate).toBeUndefined();
    expect((await leadOf(leadId)).contractRow).toBe(first);
    expect(await contractsOf(company)).toHaveLength(2);
  });

  it("이어진 미팅이 취소된 업체는 leadId 없이 넣게 하고, 이을 수 없는 업체를 이을 후보로 권하지 않는다", async () => {
    const company = "접힌우산";
    const leadId = await addDb(company);
    await book(leadId, company, LAST_WEEK);
    await ok("meeting_result", { meetingId: (await leadOf(leadId)).meetingId, company, status: "취소", reason: "합성 사유" });
    const args = { contractDate: TODAY, company, fee: 1_580_000 };
    expect(await refused("add_contract", { ...args, leadId })).toMatch(/^conflict.*취소.*leadId 없이 넣어/);
    expect((await ok("add_contract", args)).linkCandidate).toBeUndefined();
    expect(await contractsOf(company)).toHaveLength(1);
  });

  it("계약일에 있던 다른 미팅에서 계약했다면 meeting_result 로 들어가고, 지금 미팅이 이어진 업체는 권하지 않는다", async () => {
    const company = "두갈래길";
    const leadId = await addDb(company);
    await book(leadId, company, LAST_WEEK);
    const meetingId = await meet(company, YESTERDAY);
    expect(await refused("add_contract", { contractDate: YESTERDAY, company, fee: 1_590_000, leadId })).toMatch(/^conflict.*meeting_result/);
    await signed(meetingId, company, 1_590_000);
    expect(await contractsOf(company)).toEqual([expect.objectContaining({ linkedMeetingId: meetingId })]);
    const again = await ok("add_contract", { contractDate: TODAY, company: "두갈래길", fee: 1_600_000 }); // 미팅 없이 넣은 계약은 이을 수 있다
    expect(again.linkCandidate).toMatchObject({ leadId });
    await meet(company, LAST_WEEK);
    expect((await ok("add_contract", { contractDate: LAST_WEEK, company, fee: 1_610_000 })).linkCandidate).toBeUndefined();
  });

  it("업체정보 사본만 못 적고 끝난 계약은 같은 말로 다시 부르면 채워진다", async () => {
    const company = "반쪽사본";
    const leadId = await addDb(company);
    await ok("update_company_info", { leadId, ownerName: "강겨울" });
    const args = { contractDate: TODAY, company, fee: 1_620_000, leadId };
    const cards = async () => (await query("select payload from sheet_rows where tab = 'company_archive' and payload::text like $1", [`%${company}%`])).rows as { payload: Data }[];
    fixture.failOn = (sql, params) => params.includes("company_archive") && /insert|update/i.test(sql);
    expect((await ok("add_contract", args)).warning).toContain("업체정보");
    expect(await cards()).toEqual([]);
    expect(await refused("add_contract", args)).toMatch(/^duplicate/); // 아직도 못 적으면 그대로
    fixture.failOn = null;
    expect(await refused("add_contract", args)).toMatch(/^duplicate/);
    expect(JSON.stringify(await cards())).toContain("강겨울");
    expect(await contractsOf(company)).toHaveLength(1);
  });
});

describe("말없이 계약으로 바꾸는 미팅은 계약일과 그 앞 60일까지다", () => {
  it.each([[7, false], [1, false], [0, true], [-60, true], [-61, false]])("계약일에서 %i일 떨어진 일정 미팅 — 쓰나: %s", async (days, used) => {
    const company = `간격${days < 0 ? "앞" : "뒤"}${Math.abs(days)}호점`;
    const leadId = await addDb(company);
    const day = fmtISO(addDays(parseISO(YESTERDAY), days));
    const before = days < 0 ? "완료" : "예약";
    const meetingId = await meet(company, day, { 상태: before });
    const d = await ok("add_contract", { contractDate: YESTERDAY, company, fee: 1_630_000, leadId });
    expect(await contractsOf(company)).toHaveLength(1);
    expect((await leadOf(leadId)).meetingId === meetingId).toBe(used);
    expect((await meetingOf(meetingId)).상태).toBe(used ? "계약" : before);
    if (used) expect(d.summary).not.toContain("그대로 뒀어요");
    else expect(d.summary).toContain(`일정에 따로 있는 이 업체 미팅(${day})은 그대로 뒀어요`);
  });
});

describe("일정에 같은 업체의 미팅이 여럿이면", () => {
  it("계약일의 미팅을 쓰고, 계약일에 없으면 고르지 않고 묻는다", async () => {
    for (const [company, onDay] of [["여러만남상사", true], ["거듭만남공방", false]] as const) {
      const leadId = await addDb(company);
      const before = await meet(company, LAST_WEEK);
      const last = await meet(company, YESTERDAY);
      const args = { contractDate: onDay ? YESTERDAY : TODAY, company, fee: 1_690_000 + (onDay ? 0 : 1), leadId };
      if (onDay) {
        await ok("add_contract", args);
        expect((await leadOf(leadId)).meetingId).toBe(last);
        expect((await meetingOf(before)).상태).toBe("예약");
      } else {
        const asked = await refused("add_contract", args);
        expect(asked).toMatch(/^conflict/);
        for (const id of [before, last]) expect(asked).toContain(id);
        expect(await contractsOf(company)).toEqual([]);
      }
    }
  });
});

describe("시트가 붙은 계정은 계약 줄이 DB 에 조금 늦게 들어온다", () => {
  /** 가짜 시트의 계약 탭 — 줄 번호 → A열부터의 칸. */
  const grid: unknown[][] = [];
  const col = (name: string) => [...name].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const wait = globalThis.setTimeout;
  /** 켜면 계약 줄의 DB 쓰기만 실패한다. */
  let late = false;
  const list = () => pay.loadContractPayments(sheetUser);
  const named = async (company: string) => (await list()).filter((c) => c.업체명 === company);
  const shown = (row: number) => vi.waitFor(async () => expect((await list()).some((c) => c.row === row)).toBe(true), 5_000);
  beforeEach(async () => {
    fixture.sheet = (op, params) => {
      const p = params as { range?: string; requestBody?: { data?: { range: string; values: unknown[][] }[] } };
      for (const { range, values } of p.requestBody?.data ?? []) {
        const [, from, row] = /계약.*!([A-Z]+)(\d+)/.exec(range) ?? [];
        if (row) values[0]!.forEach((v, i) => { (grid[Number(row)] ??= [])[col(from!) + i] = typeof v === "string" ? v.replace(/^'/, "") : v; });
      }
      const [, from, row, to, end] = (op === "get" && /계약.*!([A-Z]+)(\d+):([A-Z]+)(\d*)$/.exec(p.range ?? "")) || [];
      if (!row) return undefined;
      const width = col(to!) - col(from!) + 1;
      return { values: Array.from(grid.slice(Number(row), end ? Number(end) + 1 : undefined), (cells) => Array.from({ length: width }, (_, i) => cells?.[col(from!) + i] ?? "")) };
    };
    vi.stubGlobal("setTimeout", (fn: () => void, ms = 0) => wait(fn, ms > 10_000 ? ms : ms / 20)); // 기다림(3초)과 사본 재시도(25초)를 같은 비율로 줄인다
    late = false;
    fixture.failOn = (sql, params) => late && params.includes("contracts") && /insert into sheet_rows/i.test(sql);
    await list(); // 시트와 DB 를 맞춰 본 뒤 10분은 DB 만 읽는다
  });
  afterEach(() => { fixture.sheet = null; vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("방금 넣은 계약이 보일 때까지 기다렸다가 잇고, 끝내 안 보이면 하나 더 만들지 않고 다시 부르게 한다", async () => {
    for (const [company, seen] of [["느린등기소", true], ["아주느린등기소", false]] as const) {
      const leadId = await addDb(company, {}, sheetUser);
      const args = { contractDate: TODAY, company, fee: 1_640_000 + (seen ? 0 : 1) };
      late = true;
      const contractRow = rowOf(await ok("add_contract", args, sheetUser));
      expect((await list()).some((c) => c.row === contractRow)).toBe(false);
      if (seen) wait(() => { late = false; }, 20);
      else expect(await refused("add_contract", { ...args, leadId }, sheetUser)).toMatch(/^unavailable.*잠시 뒤/);
      late = seen;
      if (!seen) await shown(contractRow);
      expect(rowOf(await ok("add_contract", { ...args, leadId }, sheetUser))).toBe(contractRow);
      expect(await named(company)).toHaveLength(1);
      expect((await leadsOf(sheetUser)).find((l) => l.id === leadId)).toMatchObject({ contractRow });
    }

    // 미팅에서 나온 계약도 같다 — 이름이 조금 다르면 아직 안 보이는 계약과 견주지 못해 하나 더 만들 뻔한다.
    const leadId = await addDb("느린항구물산", {}, sheetUser);
    await meet("느린항구", TODAY, {}, sheetUser);
    late = true;
    await ok("add_contract", { contractDate: TODAY, company: "느린항구", fee: 1_650_000 }, sheetUser);
    wait(() => { late = false; }, 20);
    expect(await refused("add_contract", { contractDate: TODAY, company: "느린항구물산", fee: 1_650_000, leadId }, sheetUser)).toMatch(/^duplicate.*느린항구 /);
  }, 30_000);

  it("leadId 없이 같은 계약을 연달아 말해도 한 건이다", async () => {
    const args = { contractDate: TODAY, company: "두번말한상사", fee: 1_660_000 };
    late = true;
    const contractRow = rowOf(await ok("add_contract", args, sheetUser));
    expect(await refused("add_contract", args, sheetUser)).toMatch(/^unavailable/);
    late = false;
    await shown(contractRow);
    expect(await refused("add_contract", args, sheetUser)).toMatch(/^duplicate/);
    expect(await named(args.company)).toHaveLength(1);
  }, 30_000);

  it("방금 넣은 계약을 화면에서 지우고 곧바로 다시 말하면 기다리지 않고 들어간다", async () => {
    const leadId = await addDb("지웠다다시상사", {}, sheetUser);
    const args = { contractDate: TODAY, company: "지웠다다시상사" };
    const wrong = rowOf(await ok("add_contract", { ...args, fee: 1_670_000 }, sheetUser));
    await shown(wrong);
    await pay.removeContractPaymentWithCascade(sheetUser, wrong);
    await ok("add_contract", { ...args, fee: 1_680_000, leadId }, sheetUser);
    expect((await named(args.company)).map((c) => c.수임비)).toEqual([1_680_000]);
  }, 30_000);

  it("계약 줄이 끝내 DB 에 못 들어가도 하나 더 만들지 않고, 시트에서 찾으면 그 계약에 잇는다", async () => {
    const leadId = await addDb("시트에만남은상사", {}, sheetUser);
    const args = { contractDate: TODAY, company: "시트에만남은상사", fee: 1_690_000 };
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    late = true;
    const contractRow = rowOf(await ok("add_contract", args, sheetUser));
    await vi.waitFor(() => expect(warned.mock.calls.join()).toContain("최종 실패"), 5_000);
    late = false;
    const now = Date.now;
    let later = 61_000;
    vi.spyOn(Date, "now").mockImplementation(() => now() + later);
    expect(await refused("add_contract", { ...args, leadId }, sheetUser)).toMatch(/^unavailable/);
    later = 11 * 60_000; // 시트를 다시 맞춰 볼 때
    expect(rowOf(await ok("add_contract", { ...args, leadId }, sheetUser))).toBe(contractRow);
    expect(await named(args.company)).toMatchObject([{ row: contractRow, 계약일: TODAY, 수임비: 1_690_000 }]);
    expect((await leadsOf(sheetUser)).find((l) => l.id === leadId)).toMatchObject({ contractRow });
  }, 30_000);
});
