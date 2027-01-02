/**
 * MCP 등록 — 기록이 엇갈리거나, 한꺼번에 부르거나, 저장 도중 끊겨도 적은 내용과 매출이 어긋나지 않는다(2026-12-29 belie).
 * 준비물은 mcp-register-harness.ts. 업체·값은 모두 지어냈다.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  LAST_WEEK, NO_ID, TODAY, YESTERDAY, addDb, book, call, contact, contractsOf, fixture, infoOf, leadOf, me, meet, ok, pay, query, refused, sheet, type Data,
} from "./mcp-register-harness";
import { getMeetingRecord, patchMeetingRecord } from "@/service/meetings-write";
import { DbSheetLeadInput } from "@/types/db-sheet";
import { COMPANY_INFO_PROPS } from "@/types/mcp-company-info";

const rowOf = (d: Data) => (d.saved as { contractRow: number }).contractRow;
const contract = async (company: string, contractDate: string, fee = 1_000_000) => rowOf(await ok("add_contract", { contractDate, company, fee }));
const meetingOf = async (id: string) => (await getMeetingRecord(await contact.resolveCtx(me), id))!;
/** 화면에서 DB 목록 한 줄의 컨택 칸을 고친 것처럼. */
async function saveContact(leadId: string, contactPart: Data) {
  const lead = await leadOf(leadId);
  await sheet.executeDbSheet(await sheet.resolveDbSheetContext(me), { action: "save", revision: lead.revision, lead: DbSheetLeadInput.parse({ ...lead, contact: { ...lead.contact, ...contactPart } }) });
}
/** 실무/수납 카드와 DB 목록에 같은 내용이 보이나. */
async function bothShow(leadId: string, company: string, contractDate: string, info: Data) {
  expect(await infoOf(contractDate, company)).toMatchObject(info);
  expect((await leadOf(leadId)).contact.ci).toMatchObject(info);
}

describe("따로 적은 업체정보를 잃지 않는다", () => {
  it("계약과 DB 업체에 다르게 적었으면 나중에 적은 값이 남고, 빠진 값을 알려 준다 · 메모는 둘 다 남는다", async () => {
    const company = "호수상회";
    const leadId = await addDb(company);
    await ok("update_company_info", { leadId, creditScore: "700/700", ownerName: "김바람", companyMemo: "창고 있음" });
    const contractRow = await contract(company, LAST_WEEK);
    await ok("update_company_info", { contractRow, creditScore: "900/900", address: "합성시 호수로 1", companyMemo: "2층" });
    // 그 뒤 전화만 한 것은 업체정보를 새로 적은 것이 아니다.
    await ok("log_contact", { leadId, date: TODAY, result: "부재" });

    const d = await ok("add_contract", { contractDate: LAST_WEEK, company, fee: 1_000_000, leadId });
    expect(d.replaced).toEqual([{ field: "creditScore", label: "신용점수(KCB/NCB)", kept: "900/900", dropped: "700/700" }]);
    expect(d.summary).toContain("다르게 적혀 있던 칸은 나중에 적은 값으로 맞췄어요(신용점수(KCB/NCB))");
    await bothShow(leadId, company, LAST_WEEK, { 신용점수: "900/900", 대표자이름: "김바람", 소재지: "합성시 호수로 1", 업체기타메모: "창고 있음\n2층" });
  });

  it("DB 업체에 나중에 적었으면 그 값이 남는다", async () => {
    const company = "언덕상회";
    const leadId = await addDb(company);
    const contractRow = await contract(company, LAST_WEEK);
    await ok("update_company_info", { contractRow, creditScore: "900/900" });
    await ok("update_company_info", { leadId, creditScore: "700/700" });
    const d = await ok("add_contract", { contractDate: LAST_WEEK, company, fee: 1_000_000, leadId });
    expect(d.replaced).toEqual([expect.objectContaining({ kept: "700/700", dropped: "900/900" })]);
    await bothShow(leadId, company, LAST_WEEK, { 신용점수: "700/700" });
  });

  it("일정에 따로 있던 미팅으로 계약해도 DB 업체에 적은 업체정보가 두 화면에 보인다", async () => {
    const company = "개울목공";
    const leadId = await addDb(company);
    await meet(company, TODAY, { 업체정보: { 신용점수: "500/500", 대표자이름: "옛이름", 업태: "제조업" } });
    await ok("update_company_info", { leadId, creditScore: "800/790", ownerName: "이구름", bizNo: "1112233333" });
    const d = await ok("add_contract", { contractDate: TODAY, company, fee: 1_000_000, leadId });
    expect((d.replaced as Data[]).map((r) => [r.field, r.kept, r.dropped])).toEqual([["ownerName", "이구름", "옛이름"], ["creditScore", "800/790", "500/500"]]);
    const info = { 신용점수: "800/790", 대표자이름: "이구름", 사업자등록번호: "111-22-33333", 업태: "제조업" };
    await bothShow(leadId, company, TODAY, info);
    // 그 뒤 한 칸만 고쳐도 나머지는 그대로.
    await ok("update_company_info", { contractRow: rowOf(d), employees: "3명" });
    await bothShow(leadId, company, TODAY, { ...info, 사대보험직원: "3명" });
  });

  it("미팅 없이 넣은 계약 · 안 이어진 미팅 · DB 업체 세 곳에 적힌 것을 모두 합친다", async () => {
    const company = "들꽃제과";
    const leadId = await addDb(company);
    const contractRow = await contract(company, YESTERDAY);
    await ok("update_company_info", { contractRow, ownerName: "박이슬" });
    const meetingId = await meet(company, LAST_WEEK, { 업체정보: { 업태: "제과업" } });
    await ok("update_company_info", { leadId, creditScore: "810/800" });
    const d = await ok("add_contract", { contractDate: YESTERDAY, company, fee: 1_000_000, leadId });
    expect(d).toMatchObject({ saved: { contractRow, contractDate: YESTERDAY } });
    expect(d.replaced).toBeUndefined();
    expect(await leadOf(leadId)).toMatchObject({ meetingId, contractRow });
    await bothShow(leadId, company, YESTERDAY, { 대표자이름: "박이슬", 업태: "제과업", 신용점수: "810/800" });
  });

  it("주민등록번호 앞자리만 나중에 적힌 미팅과 이어도 전체 번호가 남고, 빠진 값으로 알리지 않는다", async () => {
    const company = "돌담서점";
    const leadId = await addDb(company);
    const { ci } = (await leadOf(leadId)).contact;
    await saveContact(leadId, { ci: { ...ci, 대표자이름: "이구름", 주민등록번호: NO_ID } });
    await meet(company, TODAY, { 업체정보: { 대표자이름: "이구름", 주민등록번호: NO_ID.slice(0, 7) } });
    const d = await ok("add_contract", { contractDate: TODAY, company, fee: 1_030_000, leadId });
    await bothShow(leadId, company, TODAY, { 주민등록번호: NO_ID });
    expect(JSON.stringify(d)).not.toMatch(/주민등록번호|000101/);
  });

  it("전부터 카드와 미팅에 다르게 적힌 계약은 한 칸을 고쳐도 다른 칸이 바뀌지 않고, 바뀐 값은 모두 알려 준다", async () => {
    const company = "두레상사";
    const leadId = await addDb(company);
    const contractRow = rowOf(await ok("add_contract", { contractDate: TODAY, company, fee: 1_000_000, leadId }));
    await ok("update_company_info", { contractRow, creditScore: "700/700", address: "합성시 2", businessCategory: "제조업" });
    const { 업체정보, id } = await meetingOf((await leadOf(leadId)).meetingId!);
    await patchMeetingRecord(await contact.resolveCtx(me), id, { 업체정보: { ...업체정보!, 신용점수: "600/600", 업태: "도소매", 소재지: "" } });

    const d = await ok("update_company_info", { contractRow, creditScore: "900/900" });
    expect(d.changes).toEqual([expect.objectContaining({ field: "creditScore", before: "700/700", after: "900/900" })]);
    expect(d.replaced).toEqual([expect.objectContaining({ field: "creditScore", kept: "900/900", dropped: "600/600" })]);
    expect(await infoOf(TODAY, company)).toMatchObject({ 신용점수: "900/900", 업태: "제조업", 소재지: "합성시 2" });
    expect((await leadOf(leadId)).contact.ci).toMatchObject({ 신용점수: "900/900", 업태: "도소매", 소재지: "합성시 2" });

    // DB 목록에 없는 업체의 계약이면 「DB 목록」이라고 말하지 않는다.
    const alone = await meet("은하상사", TODAY, { 업체정보: { 신용점수: "500/500" } });
    const row = rowOf(await ok("meeting_result", { meetingId: alone, company: "은하상사", status: "계약", fee: 1_020_000 }));
    await patchMeetingRecord(await contact.resolveCtx(me), alone, { 업체정보: { ...(await meetingOf(alone)).업체정보!, 신용점수: "600/600" } });
    expect((await ok("update_company_info", { contractRow: row, creditScore: "900/900" })).summary).toContain("이어진 미팅에 다르게 적혀 있던 값도 함께 바꿨어요(신용점수(KCB/NCB))");
  });

  it("이름·주소를 고쳐도 거기 딸린 칸(생년월일·지역·보증금)은 미팅에 적힌 그대로다", async () => {
    const company = "보금자리공방";
    const leadId = await addDb(company);
    const contractRow = rowOf(await ok("add_contract", { contractDate: TODAY, company, fee: 1_000_000, leadId }));
    await ok("update_company_info", { contractRow, creditScore: "900/850" }); // 카드에는 딸린 칸이 없다
    const ctx = await contact.resolveCtx(me);
    const { 업체정보, id } = await meetingOf((await leadOf(leadId)).meetingId!);
    const kept = { 대표자생년월일: "2000-01-01", 지역시도: "서울", 지역시군구: "가상구", 임차보증금: "10,000,000", 임차월세: "500,000" };
    await patchMeetingRecord(ctx, id, { 업체정보: { ...업체정보!, ...kept, 대표자이름: "김바람", 소재지: "합성시 옛길 1", 소유여부: "임차" } });
    const edited = { ownerName: "이구름", address: "합성시 새길 2", siteOwnership: "자가" };
    await ok("update_company_info", { contractRow, ...edited });
    expect((await meetingOf(id)).업체정보).toMatchObject({ ...kept, 대표자이름: "이구름", 소재지: "합성시 새길 2", 소유여부: "자가" });
  });
});

describe("같은 계약이 두 번 잡히지 않는다", () => {
  const all = async (...names: string[]) => (await Promise.all(names.map(contractsOf))).flat();

  it("(주)만 다른 이름은 같은 업체로 보고 후보로 알려 준 뒤 그 계약에 잇는다", async () => {
    const leadId = await addDb("(주)달빛목재");
    const first = await ok("add_contract", { contractDate: YESTERDAY, company: "달빛목재", fee: 2_000_000 });
    expect(first.linkCandidate).toMatchObject({ leadId, company: "(주)달빛목재" });
    const d = await ok("add_contract", { contractDate: YESTERDAY, company: "달빛목재", fee: 2_000_000, leadId });
    expect(rowOf(d)).toBe(rowOf(first));
    expect(await all("달빛목재", "(주)달빛목재")).toHaveLength(1);
  });

  it("이름이 전혀 다른 계약은 DB 목록의 이름을 고쳐 잇게 하고, DB 이름으로 다시 불러도 하나 더 만들지 않는다", async () => {
    const leadId = await addDb("하늘가구");
    const contractRow = await contract("별빛공방", YESTERDAY, 1_700_000);
    const args = { contractDate: YESTERDAY, fee: 1_700_000, leadId };
    expect(await refused("add_contract", { ...args, company: "별빛공방" })).toMatch(/^invalid_input.*하늘가구.*update_company.*별빛공방/);
    expect(await refused("add_contract", { ...args, company: "하늘가구" })).toMatch(/^duplicate.*별빛공방/);
    await ok("update_company", { leadId, company: "별빛공방" });
    expect(rowOf(await ok("add_contract", { ...args, company: "별빛공방" }))).toBe(contractRow);
    expect(await all("하늘가구", "별빛공방")).toHaveLength(1);
  });

  it("한쪽 이름이 다른 쪽에 들어가는 계약이 있으면 묻고, 따로 한 계약이면 안내대로 둘 다 넣을 수 있다", async () => {
    const leadId = await addDb("한마루건설산업");
    await contract("한마루건설", LAST_WEEK, 1_100_000);
    const args = { contractDate: TODAY, company: "한마루건설산업", fee: 1_300_000 };
    expect(await refused("add_contract", { ...args, leadId })).toMatch(/^duplicate.*한마루건설 /);
    expect(await all("한마루건설", "한마루건설산업")).toHaveLength(1);
    const contractRow = rowOf(await ok("add_contract", args));
    expect(rowOf(await ok("add_contract", { ...args, leadId }))).toBe(contractRow);
    expect(await all("한마루건설", "한마루건설산업")).toHaveLength(2);
  });

  it("그 업체 계약이 다른 미팅에 이어져 있으면 새로 만들지 않고 알려 준다", async () => {
    const company = "새벽인쇄";
    const leadId = await addDb(company);
    await book(leadId, company, LAST_WEEK);
    await ok("meeting_result", { meetingId: await meet(company, YESTERDAY), company, status: "계약", fee: 900_000 });
    for (const contractDate of [YESTERDAY, TODAY]) expect(await refused("add_contract", { contractDate, company, fee: 900_000, leadId })).toMatch(/^duplicate.*이을 수 없으니/);
    expect(await all(company)).toHaveLength(1);
  });
});

describe("어느 미팅에서 계약했는지 섞이지 않는다", () => {
  it("계약일에 같은 업체의 다른 미팅이 있으면 묻고, 그 미팅을 취소하면 이어진 미팅으로 계약한다", async () => {
    const company = "모퉁이서점";
    const leadId = await addDb(company);
    await book(leadId, company, LAST_WEEK);
    const { meetingId } = await leadOf(leadId);
    const otherId = await meet(company, YESTERDAY, { 업체정보: { 대표자이름: "정노을" } });
    const args = { contractDate: YESTERDAY, company, fee: 1_000_000, leadId };
    const asked = await refused("add_contract", args);
    expect(asked).toMatch(/^conflict/);
    for (const id of [meetingId!, otherId]) expect(asked).toContain(id);
    expect(await contractsOf(company)).toEqual([]);
    expect([(await meetingOf(meetingId!)).상태, (await meetingOf(otherId)).상태]).toEqual(["예약", "예약"]);

    await ok("meeting_result", { meetingId: otherId, company, status: "취소", reason: "합성 사유" });
    const contractRow = rowOf(await ok("add_contract", args));
    expect(await contractsOf(company)).toEqual([expect.objectContaining({ row: contractRow, 계약일: YESTERDAY, linkedMeetingId: meetingId })]);
    // 계약일·이름이 같은 다른 미팅의 업체정보는 건드리지 않고, 이어진 미팅(DB 목록)에 적는다.
    await ok("update_company_info", { contractRow, creditScore: "880/870" });
    await bothShow(leadId, company, YESTERDAY, { 신용점수: "880/870" });
    expect((await meetingOf(otherId)).업체정보).toMatchObject({ 대표자이름: "정노을", 신용점수: "" });
  });

  it("같은 날 시각만 옮긴 미팅으로 계약하면 옮긴 미팅에 이어지고 업체정보도 함께 보인다", async () => {
    const company = "나루터식당";
    const leadId = await addDb(company);
    await ok("update_company_info", { leadId, ownerName: "최가람" });
    await book(leadId, company, TODAY);
    const before = (await leadOf(leadId)).meetingId!;
    await ok("reschedule_meeting", { meetingId: before, company, meetingDate: TODAY, time: "16:00" });
    const { effectiveMeetingId } = await leadOf(leadId);
    expect(effectiveMeetingId).not.toBe(before);
    await ok("add_contract", { contractDate: TODAY, company, fee: 1_000_000 });
    expect(await contractsOf(company)).toEqual([expect.objectContaining({ linkedMeetingId: effectiveMeetingId })]);
    await bothShow(leadId, company, TODAY, { 대표자이름: "최가람" });
  });

  it("같은 날 취소한 미팅이 있어도 살아 있는 미팅에 이어진다", async () => {
    const company = "솔바람카페";
    await meet(company, TODAY, { 상태: "취소" });
    const alive = await meet(company, TODAY, { 미팅시간: "17:00" });
    await ok("add_contract", { contractDate: TODAY, company, fee: 1_010_000 });
    expect(await contractsOf(company)).toEqual([expect.objectContaining({ linkedMeetingId: alive })]);
  });

  it("지난 날짜로 계약을 넣어도 그 뒤에 한 컨택의 날짜는 그대로다", async () => {
    const company = "여울정비";
    const leadId = await addDb(company);
    await ok("log_contact", { leadId, date: TODAY, result: "부재" });
    await ok("add_contract", { contractDate: LAST_WEEK, company, fee: 1_000_000, leadId });
    expect((await leadOf(leadId)).contact).toMatchObject({ date: TODAY, meetingDate: LAST_WEEK });

    // 컨택 결과 없이 컨택일만 적어 둔 것도 그대로다.
    const typed = await addDb("여울목수");
    await saveContact(typed, { date: TODAY });
    await ok("add_contract", { contractDate: LAST_WEEK, company: "여울목수", fee: 1_000_000, leadId: typed });
    expect((await leadOf(typed)).contact).toMatchObject({ date: TODAY, meetingDate: LAST_WEEK });
  });
});

describe("한꺼번에 불러도 먼저 저장한 것이 사라지지 않는다", () => {
  it("진행건 둘 · 수납과 진행건 · 업체정보 두 칸을 동시에", async () => {
    const company = "물레방아";
    const leadId = await addDb(company);
    const contractRow = rowOf(await ok("add_contract", { contractDate: TODAY, company, fee: 1_000_000, leadId }));
    await Promise.all([ok("save_progress", { contractRow, institution: "가상보증기금" }), ok("save_progress", { contractRow, institution: "가상진흥원" })]);
    await Promise.all([
      ok("add_payment", { contractRow, amount: 300_000, paidAt: TODAY, institution: "가상보증기금" }), ok("save_progress", { contractRow, slot: 2, status: "접수완료" }),
      refused("save_progress", { contractRow, slot: 9, status: "없는 진행건" }), // 앞의 것이 거절돼도 다음 차례가 온다
      ok("update_company_info", { contractRow, creditScore: "900/850" }), ok("update_company_info", { contractRow, ownerName: "한여름" }),
    ]);
    const [cp] = await contractsOf(company);
    expect(cp).toMatchObject({ 수납1: { 진행기관: "가상보증기금", 수납액: 300_000 }, 수납2: { 진행기관: "가상진흥원", 현황: "접수완료" } });
    await bothShow(leadId, company, TODAY, { 신용점수: "900/850", 대표자이름: "한여름" });
  });

  it("계약을 잇는 것과 업체정보 채우기를 동시에 · 같은 계약을 두 번 동시에", async () => {
    const company = "징검다리";
    const leadId = await addDb(company);
    const args = { contractDate: TODAY, company, fee: 1_000_000, leadId };
    const replies = await Promise.all([call("add_contract", args), call("update_company_info", { leadId, ownerName: "오가을" }), call("add_contract", args)]);
    expect(replies.map((r) => r.isError)).toEqual([false, false, true]);
    expect(await contractsOf(company)).toHaveLength(1);
    await bothShow(leadId, company, TODAY, { 대표자이름: "오가을" });
  });
});

describe("저장 도중 끊겨도 다시 부르면 끝까지 된다", () => {
  const isWrite = (sql: string) => /^\s*(insert into|update)\s/i.test(sql) && !/\bmcp_/i.test(sql); // 로그인·호출 기록은 빼고 영업 기록만
  // 저장 함수 안의 재시도(3번) 간격을 없앤다. 차례를 기다리는 1분은 그대로.
  const wait = globalThis.setTimeout;
  beforeAll(() => { vi.stubGlobal("setTimeout", (fn: () => void, ms = 0) => wait(fn, ms > 1000 ? ms : 0)); });
  afterAll(() => { vi.unstubAllGlobals(); });

  /** 저장 문장마다 끊어 본다 — n 번째 하나만 / n 번째부터 모두 실패시키고, 같은 말로 다시 부른 뒤 check. 돌려주는 것 = 저장 문장 수. */
  async function cutEachWrite(run: (tag: string) => Promise<{ act: () => Promise<unknown>; check: () => Promise<void> }>) {
    let total = 0;
    for (const rest of [false, true]) {
      for (let n = 1, cut = true; cut; n++) {
        await query("truncate sheet_rows, db_sheet_leads, db_sheet_contacts, db_sheet_history cascade"); // 쌓이면 갈수록 느려진다
        const { act, check } = await run(`${rest ? "부터" : "하나"}${n}`);
        let writes = 0;
        fixture.failOn = (sql) => isWrite(sql) && (++writes === n || (rest && writes > n));
        await act().catch(() => null); // 저장 오류는 HTTP 500 으로 나간다
        fixture.failOn = null;
        cut = writes >= n;
        if (cut) await act();
        await check();
        total = n - 1;
      }
    }
    return total;
  }
  const linked = async (company: string, leadId: string, contractDate: string, info: Data) => {
    const rows = await contractsOf(company);
    expect(rows, company).toEqual([expect.objectContaining({ 계약일: contractDate, 수임비: 1_000_000 })]);
    expect(await leadOf(leadId), company).toMatchObject({ contractRow: rows[0]!.row, stage: "진행대기" });
    await bothShow(leadId, company, contractDate, info);
  };

  it("새 계약: 미팅이 없던 업체 · 미팅이 이어진 업체 · 일정에만 미팅이 있던 업체", async () => {
    for (const before of ["새로", "미팅", "일정"]) {
      const cuts = await cutEachWrite(async (tag) => {
        const company = `끊김${before}${tag}호`;
        const leadId = await addDb(company);
        await ok("update_company_info", { leadId, ownerName: "강겨울" });
        if (before === "미팅") await book(leadId, company, LAST_WEEK);
        if (before === "일정") await meet(company, LAST_WEEK);
        let warning: unknown;
        return {
          act: async () => { warning ??= (await call("add_contract", { contractDate: YESTERDAY, company, fee: 1_000_000, leadId })).structuredContent?.warning; },
          check: async () => {
            // 계약은 넣고 카드만 못 적었으면 그렇다고 알려 주고, 업체정보를 다시 넣으면 채워진다.
            if (warning) await ok("update_company_info", { leadId, ownerName: "강겨울" });
            await linked(company, leadId, YESTERDAY, { 대표자이름: "강겨울" });
          },
        };
      });
      expect(cuts).toBeGreaterThan(3);
    }
  }, 60_000);

  it("이미 넣은 계약 잇기: 미팅이 없던 업체 · 일정에만 미팅이 있던 업체", async () => {
    for (const scheduled of [false, true]) {
      const cuts = await cutEachWrite(async (tag) => {
        const company = `이음${scheduled ? "일정" : "계약"}${tag}호`;
        const leadId = await addDb(company);
        await ok("update_company_info", { leadId, ownerName: "강겨울" });
        const contractRow = await contract(company, YESTERDAY);
        await ok("update_company_info", { contractRow, creditScore: "820/810" });
        if (scheduled) await meet(company, LAST_WEEK, { 업체정보: { 업태: "제조업" } });
        return {
          act: () => call("add_contract", { contractDate: YESTERDAY, company, fee: 1_000_000, leadId }),
          check: () => linked(company, leadId, YESTERDAY, { 대표자이름: "강겨울", 신용점수: "820/810", 업태: scheduled ? "제조업" : "" }),
        };
      });
      expect(cuts).toBeGreaterThan(3);
    }
  }, 60_000);

  it("지난 날짜의 계약: 그 뒤에 한 컨택의 날짜가 과거로 돌아가지 않는다", async () => {
    const cuts = await cutEachWrite(async (tag) => {
      const company = `되돌림${tag}호`;
      const leadId = await addDb(company);
      await ok("update_company_info", { leadId, ownerName: "강겨울" });
      await ok("log_contact", { leadId, date: TODAY, result: "부재" });
      return {
        act: () => call("add_contract", { contractDate: LAST_WEEK, company, fee: 1_000_000, leadId }),
        check: async () => {
          await linked(company, leadId, LAST_WEEK, {});
          expect((await leadOf(leadId)).contact, company).toMatchObject({ date: TODAY, meetingDate: LAST_WEEK });
        },
      };
    });
    expect(cuts).toBeGreaterThan(5);
  }, 60_000);

  it("업체정보: 카드와 DB 목록 중 한쪽만 바뀐 채 남지 않고, 이전 값도 알려 준다", async () => {
    const cuts = await cutEachWrite(async (tag) => {
      const company = `갈림길${tag}호`;
      const leadId = await addDb(company);
      const contractRow = rowOf(await ok("add_contract", { contractDate: TODAY, company, fee: 1_000_000, leadId }));
      await ok("update_company_info", { contractRow, creditScore: "700/700", ownerName: "강겨울" });
      let changes: unknown;
      return {
        act: async () => { changes ??= (await call("update_company_info", { contractRow, creditScore: "880/870" })).structuredContent?.changes; },
        check: async () => {
          expect(changes).toEqual([expect.objectContaining({ before: "700/700", after: "880/870" })]); // 다시 불러도 이전 값을 알려 준다
          await bothShow(leadId, company, TODAY, { 신용점수: "880/870", 대표자이름: "강겨울" });
        },
      };
    });
    expect(cuts).toBeGreaterThanOrEqual(2); // 미팅 · 카드
  });
});

describe("주민등록번호는 어떤 응답에도 나가지 않는다", () => {
  it("화면에서 적은 상담메모·현황에 섞인 번호와, 잘못 보낸 칸 이름에 섞인 번호를 가린다", async () => {
    const company = "참새방앗간";
    const leadId = await addDb(company);
    const contractRow = rowOf(await ok("add_contract", { contractDate: TODAY, company, fee: 1_000_000, leadId }));
    await ok("save_progress", { contractRow, institution: "가상보증기금" });
    const [cp] = await contractsOf(company);
    await pay.patchContractPayment(me, { ...cp!, 수납1: { ...cp!.수납1, 진행상품: `운전 ${NO_ID}`, 현황: `확인 ${NO_ID}` } });
    await saveContact(leadId, { note: `통화 ${NO_ID}` });

    const shown = [
      JSON.stringify(await ok("save_progress", { contractRow, slot: 1, progress: "20%" })),
      await refused("save_progress", { contractRow, institution: "가상보증기금" }),
      JSON.stringify(await ok("company_detail", { leadId })), JSON.stringify(await ok("list_contracts", {})),
      await refused("update_company_info", { leadId, [`주민 ${NO_ID}`]: "1" }), await refused("add_contract", { contractDate: NO_ID, company, fee: 1, leadId }),
    ].join("\n");
    expect(shown).toContain("통화 ******-*******");
    expect(shown).toContain("확인 ******-*******");
    expect(shown).not.toContain(NO_ID);
  });
});

describe("AI 에게 보이는 입력 모양과 실제 검사가 같다", () => {
  it("add_contract 의 빈 leadId 는 안 보낸 것으로 보고, 모양이 틀리면 찾는 법을 알려 준다", async () => {
    for (const [i, leadId] of ["", null].entries()) await ok("add_contract", { contractDate: TODAY, company: `빈칸상사${i}`, fee: 1_000_000, leadId });
    expect(await refused("add_contract", { contractDate: TODAY, company: "빈칸상사", fee: 1_000_000, leadId: "없는-번호" })).toContain("find_company");
  });

  it("면적 0 은 스키마에서도 받지 않는다", () => {
    expect(COMPANY_INFO_PROPS.siteArea).toMatchObject({ type: "number", exclusiveMinimum: 0 });
  });
});
