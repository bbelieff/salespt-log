/**
 * MCP 로 고객 한 곳을 끝까지 등록(2026-12-29 belie) — add_db → add_contract → update_company_info → save_progress.
 * 준비물은 mcp-register-harness.ts, 끊김·겹침·엇갈린 기록은 mcp-register-safety.pglite.test.ts. 업체·값은 모두 지어냈다.
 * 화면이 읽는 함수(loadContractPayments·loadCompanyInfoByContract·listTodos·loadDbSheet)로 저장된 칸을 확인한다.
 */
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  LAST_WEEK, NO_ID, TODAY, YEAR, YESTERDAY, addDb, book, contact, contractsOf, countsOn, firstContacts, fixture, gone, infoOf, leadOf, me, meet, ok,
  other, pay, post, query, refused, sheet, todos, type Data,
} from "./mcp-register-harness";
import { contractRef } from "@/util/contract-ref";
import { addDays, fmtISO, parseISO } from "@/util/week";

describe("화면 없이 끝까지 등록", () => {
  const company = "달빛상사";
  const s = { leadId: "", row: 0 };

  it("add_db: 새 업체는 「첫 연락하기」에 뜬다", async () => {
    s.leadId = await addDb(company, { owner: "김하늘", phone: "010-0000-1234" });
    expect(await firstContacts()).toEqual([expect.stringContaining(s.leadId)]);
  });

  it("add_contract + leadId: DB 업체와 이어져 「첫 연락하기」가 사라지고 숫자는 컨택·미팅예약 1건씩만 는다", async () => {
    const before = await countsOn(TODAY);
    const d = await ok("add_contract", { contractDate: TODAY, company, fee: 2_000_000, leadId: s.leadId });
    expect(d).toMatchObject({ saved: { company, contractDate: TODAY, fee: 2_000_000, leadId: s.leadId, fromMeeting: false, stage: "진행대기" } }); // 화면의 현재상태와 같은 말
    expect(d.warning).toBeUndefined();
    expect(d.summary).toContain("컨택 1 · 미팅예약 1");
    s.row = (d.saved as { contractRow: number }).contractRow;
    expect(await countsOn(TODAY)).toEqual({ contacts: before.contacts + 1, meetings: before.meetings + 1 });

    expect(await firstContacts()).toEqual([]);
    expect(await contractsOf(company)).toEqual([expect.objectContaining({ row: s.row, 계약일: TODAY, 수임비: 2_000_000, linkedMeetingId: expect.stringMatching(/^[0-9a-f-]{36}$/) })]);
    expect((await ok("find_company", { query: company })).matches).toEqual([expect.objectContaining({ leadId: s.leadId, contractRow: s.row, stage: "진행대기" })]);
    expect(await ok("company_detail", { leadId: s.leadId })).toMatchObject({ stage: "진행대기", contract: { contractRow: s.row, contractDate: TODAY } });
    // 같은 값으로 또 불러도 계약이 늘지 않는다.
    expect(await refused("add_contract", { contractDate: TODAY, company, fee: 2_000_000, leadId: s.leadId })).toMatch(/^duplicate/);
    expect(await contractsOf(company)).toHaveLength(1);
  });

  it("update_company_info: 실무/수납과 DB 목록의 같은 칸에 화면이 저장하는 모양으로 들어간다", async () => {
    const d = await ok("update_company_info", {
      contractRow: s.row,
      ownerName: "김하늘", creditScore: "900/850", ownerPhone: "01000001234(통신사)", ownerEmail: " ceo@example.com ", personalLoans: "가상은행 20백만\n가상캐피탈 5백만",
      homeAddress: "합성시 자택로 1", homeOwnership: "자가", homeArea: 84.5, career: "7년", ownerMemo: "오전 통화 선호",
      openedOn: "2021-03-02", bizType: "개인 · 일반과세", bizNo: "1234567890", industry: "가구", businessCategory: "도소매", mainItem: "원목 책상",
      address: "합성시 사업로 2", siteOwnership: "임차", siteArea: 33, siteDeposit: 10_000_000, siteRent: 500_000, employees: "3명", patents: "없음", companyMemo: "2층",
      sales: [{ year: YEAR, firstHalf: 120.5, secondHalf: 130 }, { year: YEAR - 1, total: 200 }],
      fiscalYear: YEAR - 1, operatingProfit: -3.2, netIncome: 10, interestExpense: 2, totalAssets: 300, totalLiabilities: 120, totalEquity: 100, taxFreeIncome: 0, businessLoans: "가상보증 100백만",
    });
    const saved = {
      대표자이름: "김하늘", 신용점수: "900/850", 연락처통신사: "010-0000-1234(통신사)", 이메일: "ceo@example.com", 기대출개인: "가상은행 20백만\n가상캐피탈 5백만",
      자택주소지: "합성시 자택로 1", 대표소유여부: "자가", 대표임차면적: "84.5", 동종업계경력: "7년", 대표기타메모: "오전 통화 선호",
      개업일: "2021.03.02", 사업자구분: "개인", 과세유형: "일반과세자", 사업자등록번호: "123-45-67890", 업종주생산품목: "가구", 업태: "도소매", 주생산품목: "원목 책상",
      소재지: "합성시 사업로 2", 소유여부: "임차", 임차면적: "33", 임차보증금: "10,000,000", 임차월세: "500,000", 사대보험직원: "3명", 특허및인증: "없음", 업체기타메모: "2층",
      매출기준연도: String(YEAR), 매출Y상: "120.5", 매출Y하: "130", 금년도매출: "250.5", 과년도매출: "200", 매출증가율Y1Y: "+25.3%",
      결산연도: String(YEAR - 1), 영업이익: "-3.2", 당기순이익: "10", 이자비용: "2", 자산총계: "300", 부채총계: "120", 자본총계: "100", 면세수입금액: "0", 기대출사업자: "가상보증 100백만",
      부채비율: "120.0%", 이자보상배율: "-1.6배", 당기순이익률: "5.0%",
    };
    expect(await infoOf(TODAY, company)).toMatchObject(saved); // 실무/수납 화면
    expect((await leadOf(s.leadId)).contact.ci).toMatchObject(saved); // DB 목록 화면
    expect(d.changes).toEqual(expect.arrayContaining([
      { field: "creditScore", label: "신용점수(KCB/NCB)", before: "", after: "900/850" },
      { field: `sales.${YEAR}.total`, label: `${YEAR}년 매출`, before: "", after: "250.5", auto: true },
    ]));
    expect(d).toMatchObject({ saved: { company, contractRow: s.row } });
  });

  it("find_company: 채운 사업자등록번호로 찾는다(하이픈 상관없음)", async () => {
    for (const query of ["123-45-67890", "1234567890"]) {
      expect((await ok("find_company", { query })).matches).toEqual([expect.objectContaining({ leadId: s.leadId })]);
    }
  });

  it("칸 하나만 보내면 그 칸만 바뀌고 이전 값과 새 값을 함께 돌려준다 · 빈 값은 적힌 내용을 지우지 않는다", async () => {
    const before = await infoOf(TODAY, company);
    const d = await ok("update_company_info", { leadId: s.leadId, creditScore: "870/820", ownerName: "", homeAddress: null, companyMemo: "  " });
    expect(d.changes).toEqual([{ field: "creditScore", label: "신용점수(KCB/NCB)", before: "900/850", after: "870/820" }]);
    expect(await infoOf(TODAY, company)).toEqual({ ...before, 신용점수: "870/820" });
    expect((await leadOf(s.leadId)).contact.ci).toMatchObject({ 신용점수: "870/820", 대표자이름: "김하늘", 자택주소지: "합성시 자택로 1", 업체기타메모: "2층" });

    expect(await refused("update_company_info", { leadId: s.leadId, ownerName: "", career: null })).toMatch(/^invalid_input/);
    // 메모는 이어 적고, 같은 말을 두 번 보내도 한 번만 남는다.
    await ok("update_company_info", { leadId: s.leadId, companyMemo: "주차 가능" });
    expect((await ok("update_company_info", { leadId: s.leadId, companyMemo: "주차 가능" })).changes).toEqual([]);
    expect((await infoOf(TODAY, company)).업체기타메모).toBe("2층\n주차 가능");
  });

  it("company_detail: 채운 업체정보를 같은 칸 이름으로 돌려준다", async () => {
    const { companyInfo } = await ok("company_detail", { leadId: s.leadId });
    expect(companyInfo).toMatchObject({ creditScore: "870/820", bizType: "개인 · 일반과세", bizNo: "123-45-67890", siteDeposit: "10,000,000", [`sales.${YEAR}.firstHalf`]: "120.5", 부채비율: "120.0%" });
    expect(companyInfo).not.toHaveProperty("homeRent"); // 안 적힌 칸은 싣지 않는다
  });

  it("save_progress: 진행건과 어제 한 일이 한 번에 실무진행에 들어가고, 같은 진행건을 또 보내면 duplicate", async () => {
    const args = { contractRow: s.row, institution: "가상보증기금", product: "운전자금", status: "접수완료", progress: "20%", memo: "담당 박구름", done: { title: "신청서 접수", date: YESTERDAY, time: "15:30" } };
    const d = await ok("save_progress", args);
    expect(d).toMatchObject({ saved: { slot: 1, institution: "가상보증기금", status: "접수완료", progress: "20%", done: { title: "신청서 접수", date: YESTERDAY, time: "15:30" } } });
    const cp = (await contractsOf(company))[0]!;
    expect(cp.수납1).toMatchObject({ 진행기관: "가상보증기금", 진행상품: "운전자금", 현황: "접수완료", 진행률: "20%", 메모: "담당 박구름" });
    const list = () => todos.listTodos(me, contractRef(TODAY, company));
    expect(await list()).toEqual([expect.objectContaining({ 제목: "신청서 접수", 예정일자: YESTERDAY, 예정시각: "15:30", 기록종류: "history", slot: 1, institutionRef: "가상보증기금", 업체명: company, 완료여부: false })]);

    expect(await refused("save_progress", args)).toMatch(/^duplicate.*진행 1/);
    expect(await refused("save_progress", { contractRow: s.row, institution: "가상 보증기금" })).toMatch(/^duplicate/); // 상품을 비워도, 띄어쓰기가 달라도
    expect((await contractsOf(company))[0]).toEqual(cp);
    expect(await list()).toHaveLength(1);
  });

  it("save_progress + slot: 보낸 칸만 바뀌고 이전 값과 새 값을 돌려준다 · 한 일만 더 남길 수도 있다", async () => {
    const d = await ok("save_progress", { contractRow: s.row, slot: 1, status: "심사중", progress: "40%", memo: "보완 요청", product: "" });
    expect(d.changes).toEqual([
      { field: "status", label: "현황", before: "접수완료", after: "심사중" },
      { field: "progress", label: "진행률", before: "20%", after: "40%" },
      { field: "memo", label: "메모", before: "담당 박구름", after: "담당 박구름\n보완 요청" },
    ]);
    const cp = (await contractsOf(company))[0]!;
    expect(cp.수납1).toMatchObject({ 진행기관: "가상보증기금", 진행상품: "운전자금", 현황: "심사중", 진행률: "40%" });
    expect((await ok("save_progress", { contractRow: s.row, slot: 1, done: { title: "보완 서류 제출" } })).changes).toEqual([]);
    expect((await contractsOf(company))[0]).toEqual(cp);
    expect((await todos.listTodos(me, contractRef(TODAY, company))).map((t) => [t.제목, t.예정일자])).toEqual(expect.arrayContaining([["보완 서류 제출", TODAY]]));
  });

  it("save_progress: 조건 대기·중도중지의 사유 · 하나 더 만들기 · 네 번째 진행건", async () => {
    await ok("save_progress", { contractRow: s.row, institution: "가상보증기금", product: "운전자금", allowDuplicate: true });
    await ok("save_progress", { contractRow: s.row, institution: "가상진흥원", progress: "조건 대기", reason: "공고 열리면 접수" });
    await ok("save_progress", { contractRow: s.row, institution: "가상재단", progress: "중도중지", reason: "대표 요청" });
    const cp = (await contractsOf(company))[0]!;
    expect(cp.수납2).toMatchObject({ 진행기관: "가상보증기금", 진행상품: "운전자금" });
    expect(cp.수납3).toMatchObject({ 진행기관: "가상진흥원", 진행률: "조건 대기", 대기사유: "공고 열리면 접수", 대기기간: "단기" });
    expect(cp.추가진행).toEqual([expect.objectContaining({ 진행기관: "가상재단", 진행률: "중도중지", 메모: "중도중지 사유: 대표 요청" })]);
    const { contracts } = await ok("list_contracts", {});
    expect((contracts as { contractRow: number; slots: Data[] }[]).find((c) => c.contractRow === s.row)!.slots.map((x) => [x.slot, x.progress])).toEqual([[1, "40%"], [2, ""], [3, "조건 대기"], [4, "중도중지"]]);
  });

  it("save_progress: 맞지 않는 요청은 아무것도 바꾸지 않는다", async () => {
    const cp = (await contractsOf(company))[0];
    const base = { contractRow: s.row };
    expect(await refused("save_progress", { ...base, status: "접수완료" })).toContain("institution");
    expect(await refused("save_progress", { ...base, slot: 9, status: "접수완료" })).toContain("없는 진행건");
    expect(await refused("save_progress", { ...base, slot: 1, reason: "사유만" })).toContain("reason");
    expect(await refused("save_progress", { ...base, slot: 1 })).toMatch(/^invalid_input/);
    expect(await refused("save_progress", { ...base, slot: 1, progress: "30%" })).toMatch(/^invalid_input.*progress/);
    expect(await refused("save_progress", { ...base, slot: 1, status: "심사", done: { title: "내일 일", date: fmtISO(addDays(parseISO(TODAY), 1)) } })).toContain("add_todo");
    expect(await refused("save_progress", { ...base, slot: 1, memo: `대표 ${NO_ID}` })).toContain("memo: 주민등록번호");
    expect(await refused("save_progress", { ...base, slot: 1, 수납액: 100 })).toContain("받지 않는 칸");
    expect(await refused("save_progress", { contractRow: s.row + 900, institution: "가상보증기금" })).toMatch(/^not_found/);
    expect((await contractsOf(company))[0]).toEqual(cp);
  });
});

describe("업체정보 — 형식이 틀리면 아무것도 저장하지 않는다", () => {
  const company = "푸른언덕";
  let leadId = "";

  it("계약 전 업체는 DB 목록에 저장되고, 컨택 숫자와 「첫 연락하기」는 그대로다", async () => {
    leadId = await addDb(company);
    const before = await countsOn(TODAY);
    const { stage } = await leadOf(leadId);
    await ok("update_company_info", { leadId, ownerName: "이노을", siteOwnership: "자가" });
    const lead = await leadOf(leadId);
    expect(lead.contact.ci).toMatchObject({ 대표자이름: "이노을", 소유여부: "자가" });
    expect(lead).toMatchObject({ stage, result: "미컨택" });
    expect(await countsOn(TODAY)).toEqual(before);
    expect(await firstContacts()).toEqual([expect.stringContaining(leadId)]);
  });

  it("틀린 칸과 이유를 알려 주고 맞는 칸도 저장하지 않는다", async () => {
    const before = (await leadOf(leadId)).contact.ci;
    const cases: [Data, string][] = [
      [{ bizNo: "123-45-678" }, "bizNo: 사업자등록번호는 숫자 10자리"],
      [{ openedOn: "2021-02-30" }, "openedOn: 있는 날짜"],
      [{ ownerEmail: "ceo_example.com" }, "ownerEmail: 이메일 모양"],
      [{ bizType: "개인" }, "bizType: 개인 · 일반과세 /"],
      [{ totalAssets: 300_000_000 }, "totalAssets: 백만원 단위"],
      [{ totalAssets: -1 }, "totalAssets: 0 이상"],
      [{ operatingProfit: 1.25 }, "operatingProfit: 소수 한 자리"],
      [{ siteArea: "33평" }, "siteArea: ㎡ 숫자"],
      [{ siteRent: 500_000 }, "siteRent: 소유여부가 임차일 때만"],
      [{ sales: [{ year: YEAR - 4, total: 10 }] }, `${YEAR - 3}~${YEAR}년만`],
      [{ sales: [{ year: YEAR, total: 10 }, { year: YEAR, total: 20 }] }, "같은 해가 두 번"],
      [{ sales: [{ year: YEAR, total: 100, firstHalf: 40, secondHalf: 50 }] }, "상·하반기를 더한 값"],
      [{ residentNumber: "1" }, "받지 않는 칸이에요(residentNumber)"],
      [{ 주민등록번호: NO_ID }, "주민등록번호"],
      [{ ownerMemo: `주민번호 ${NO_ID}` }, "ownerMemo: 주민등록번호"],
      [{ ownerMemo: "주민번호 ０００１０１―０００００００" }, "ownerMemo: 주민등록번호"], // 전각 숫자·긴 줄표
    ];
    for (const [bad, why] of cases) {
      const message = await refused("update_company_info", { leadId, creditScore: "700/700", ...bad });
      expect(message, JSON.stringify(bad)).toMatch(/^invalid_input: 아무것도 저장하지 않았어요/);
      expect(message).toContain(why);
    }
    expect((await leadOf(leadId)).contact.ci).toEqual(before);
    expect(await refused("update_company_info", { creditScore: "700/700" })).toContain("leadId 와 contractRow 중 하나만");
  });

  it("목록 밖 옛 글과 합계는 기타메모로 옮기고, 적힌 매출의 기준 연도는 바꾸지 않는다", async () => {
    const lead = await leadOf(leadId);
    await sheet.executeDbSheet(await sheet.resolveDbSheetContext(me), {
      action: "save", revision: lead.revision,
      lead: { ...lead, contact: { ...lead.contact, ci: { ...lead.contact.ci, 소유여부: "월세 보 1000만", 사업자구분: "개인(확인 필요)", 금년도매출: "90", 매출기준연도: String(YEAR) } } } as never,
    });
    await ok("update_company_info", { leadId, siteOwnership: "임차", siteRent: 0, bizType: "법인 · 면세", sales: [{ year: YEAR, firstHalf: 40 }] });
    expect((await leadOf(leadId)).contact.ci).toMatchObject({
      소유여부: "임차", 임차월세: "0", 사업자구분: "법인", 과세유형: "면세사업자", 매출Y상: "40", 금년도매출: "40",
      업체기타메모: `이전 사업자구분: 개인(확인 필요)\n소유여부 이전 내용: 월세 보 1000만\n매출 Y(${YEAR}) 이전 합계: 90`,
    });
    expect(await refused("update_company_info", { leadId, salesBaseYear: YEAR - 1 })).toContain("기준 연도는 경영일지 화면에서");
    expect(await refused("update_company_info", { leadId, sales: [{ year: YEAR, total: 95 }] })).toContain("firstHalf·secondHalf");
  });

  it("company_detail 은 화면에서 적은 주민등록번호를 싣지 않고, 메모에 섞인 번호는 가린다", async () => {
    const lead = await leadOf(leadId);
    await sheet.executeDbSheet(await sheet.resolveDbSheetContext(me), {
      action: "save", revision: lead.revision,
      lead: { ...lead, contact: { ...lead.contact, ci: { ...lead.contact.ci, 주민등록번호: NO_ID, 대표자생년월일: "00.01.01", 대표기타메모: `확인 ${NO_ID} 끝` } } } as never,
    });
    const shown = JSON.stringify(await ok("company_detail", { leadId }));
    expect(shown).toContain("확인 ******-******* 끝");
    const changed = JSON.stringify(await ok("update_company_info", { leadId, ownerMemo: "오후 통화" }));
    for (const s of [shown, changed]) for (const secret of [NO_ID, "0000000", "000101", "00.01.01"]) expect(s).not.toContain(secret);
    expect((await leadOf(leadId)).contact.ci).toMatchObject({ 주민등록번호: NO_ID, 대표기타메모: `확인 ${NO_ID} 끝\n오후 통화` });
  });
});

describe("계약과 DB 업체 잇기", () => {
  it("leadId 없이 넣으면 연결 후보를 알려 주고, leadId 를 더해 다시 부르면 그 계약이 이어진다(매출은 한 번)", async () => {
    const company = "은하목재";
    const leadId = await addDb(company);
    const first = await ok("add_contract", { contractDate: LAST_WEEK, company, fee: 1_500_000 });
    expect(first).toMatchObject({ saved: { fromMeeting: false }, linkCandidate: { leadId, company } });
    const row = (first.saved as { contractRow: number }).contractRow;
    expect((await leadOf(leadId)).contractRow).toBeUndefined(); // 자동으로 잇지 않는다
    expect(await firstContacts()).toContainEqual(expect.stringContaining(leadId));

    // 이어지기 전에 계약 쪽과 DB 쪽에 따로 적은 것도 잃지 않는다.
    await ok("update_company_info", { contractRow: row, ownerName: "최바다" });
    expect((await ok("update_company_info", { leadId, creditScore: "800/790" })).next).toContain("add_contract");
    await ok("save_progress", { contractRow: row, institution: "가상보증기금", status: "접수완료", done: { title: "상담", date: LAST_WEEK } });

    const linked = await ok("add_contract", { contractDate: LAST_WEEK, company, fee: 9_999_999, leadId });
    expect(linked).toMatchObject({ saved: { contractRow: row, leadId, fee: 1_500_000, stage: "진행" } }); // 진행건이 이미 있다
    expect(linked.warning).toBeUndefined();
    expect(linked.summary).toContain("이미 있던 계약");
    expect(await contractsOf(company)).toEqual([expect.objectContaining({ row, 계약일: LAST_WEEK, 수임비: 1_500_000, 수납1: expect.objectContaining({ 현황: "접수완료" }) })]);
    expect(await leadOf(leadId)).toMatchObject({ contractRow: row, contact: { ci: { 대표자이름: "최바다", 신용점수: "800/790" } } });
    expect(await infoOf(LAST_WEEK, company)).toMatchObject({ 대표자이름: "최바다", 신용점수: "800/790" });
    expect(await todos.listTodos(me, contractRef(LAST_WEEK, company))).toHaveLength(1);
    expect(await firstContacts()).not.toContainEqual(expect.stringContaining(leadId));
  });

  it("잡힌 미팅과 다른 날 계약해도 계약일은 말한 날, 미팅 날짜는 그대로 · 그 뒤 업체정보도 두 화면에 함께", async () => {
    const company = "바람개비";
    const leadId = await addDb(company);
    await book(leadId, company, LAST_WEEK);
    const counts = await countsOn(TODAY);
    const d = await ok("add_contract", { contractDate: YESTERDAY, company, fee: 3_000_000, leadId });
    expect(d).toMatchObject({ saved: { contractDate: YESTERDAY, fromMeeting: true, stage: "진행대기" } });
    expect(d.warning).toBeUndefined();
    expect(await countsOn(TODAY)).toEqual(counts); // 새 미팅을 만들지 않는다
    const row = (d.saved as { contractRow: number }).contractRow;
    expect(await contractsOf(company)).toEqual([expect.objectContaining({ row, 계약일: YESTERDAY, 수임비: 3_000_000 })]);
    expect((await leadOf(leadId)).contact.meetingDate).toBe(LAST_WEEK);

    await ok("update_company_info", { contractRow: row, bizNo: "222-22-22222" });
    expect((await infoOf(YESTERDAY, company)).사업자등록번호).toBe("222-22-22222");
    expect((await leadOf(leadId)).contact.ci.사업자등록번호).toBe("222-22-22222");
    expect((await ok("find_company", { query: "2222222222" })).matches).toEqual([expect.objectContaining({ leadId })]);
  });

  it("다른 날짜로 넣어 둔 안 이어진 계약이 있으면 새로 만들지 않고 그 계약을 알려 준다", async () => {
    const company = "물결문구";
    const leadId = await addDb(company);
    const first = await ok("add_contract", { contractDate: LAST_WEEK, company, fee: 1_200_000 });
    const asked = await refused("add_contract", { contractDate: TODAY, company, fee: 1_200_000, leadId });
    expect(asked).toMatch(/^duplicate/);
    expect(asked).toContain(JSON.stringify({ contracts: [{ contractRow: (first.saved as { contractRow: number }).contractRow, contractDate: LAST_WEEK, company, fee: 1_200_000 }] }));
    expect(await contractsOf(company)).toHaveLength(1);
    expect((await leadOf(leadId)).meetingId ?? null).toBeNull(); // 미팅도 만들지 않는다
  });

  it("DB 목록에 안 이어 둔 같은 이름 미팅이 하나면 그 미팅으로 계약하고, 여럿이면 고르게 한다", async () => {
    const one = await addDb("조약돌");
    const meetingId = await meet("조약돌", TODAY);
    const counts = await countsOn(TODAY);
    expect(await ok("add_contract", { contractDate: TODAY, company: "조약돌", fee: 1_000_000, leadId: one })).toMatchObject({ saved: { fromMeeting: true, leadId: one, stage: "진행대기" } });
    expect(await leadOf(one)).toMatchObject({ meetingId, contractRow: expect.any(Number) });
    expect(await contractsOf("조약돌")).toEqual([expect.objectContaining({ linkedMeetingId: meetingId })]);
    expect((await countsOn(TODAY)).meetings).toBe(counts.meetings); // 있던 미팅이라 미팅예약이 또 늘지 않는다

    const many = await addDb("쌍둥이네");
    const ids = [await meet("쌍둥이네", LAST_WEEK), await meet("쌍둥이네", YESTERDAY)];
    const asked = await refused("add_contract", { contractDate: TODAY, company: "쌍둥이네", fee: 1_000_000, leadId: many });
    expect(asked).toMatch(/^conflict/);
    for (const id of ids) expect(asked).toContain(id);
    expect(await contractsOf("쌍둥이네")).toEqual([]);
  });

  it("미팅만 잡힌 업체의 업체정보는 그 미팅에 저장된다", async () => {
    const company = "솔잎공방";
    const leadId = await addDb(company);
    await book(leadId, company, TODAY);
    await ok("update_company_info", { leadId, mainItem: "나무 그릇" });
    const lead = await leadOf(leadId);
    expect(lead.contact.ci.주생산품목).toBe("나무 그릇");
    const { getMeetingRecord } = await import("@/service/meetings-write");
    expect((await getMeetingRecord(await contact.resolveCtx(me), lead.meetingId!))!.업체정보?.주생산품목).toBe("나무 그릇");
  });

  it("이름이 다르거나, 미팅이 취소됐거나, 해지한 계약이 있으면 잇지 않고 알려 준다", async () => {
    const canceled = await addDb("모래시계");
    expect(await refused("add_contract", { contractDate: TODAY, company: "전혀다른상호", fee: 1_000_000, leadId: canceled })).toMatch(/^invalid_input.*모래시계/);
    await book(canceled, "모래시계", TODAY);
    await contact.patchMeeting(me, (await leadOf(canceled)).meetingId!, { 상태: "취소" });
    expect(await refused("add_contract", { contractDate: TODAY, company: "모래시계", fee: 1_000_000, leadId: canceled })).toMatch(/^conflict.*취소/);

    const ended = await addDb("종이배");
    const d = await ok("add_contract", { contractDate: TODAY, company: "종이배", fee: 1_000_000, leadId: ended });
    await query("update sheet_rows set payload = payload || $1::jsonb where tab='contracts' and email=$2 and row_key=$3",
      [JSON.stringify({ 해지일: TODAY, 해지사유: "합성 해지" }), me, `r${(d.saved as { contractRow: number }).contractRow}`]);
    expect(await refused("add_contract", { contractDate: TODAY, company: "종이배", fee: 1_000_000, leadId: ended })).toMatch(/^conflict.*해지/);
    expect(await refused("add_contract", { contractDate: "2026-02-30", company: "종이배", fee: 1_000_000, leadId: ended })).toMatch(/^invalid_input/);
    expect(await contractsOf("모래시계")).toEqual([]);
    expect(await contractsOf("종이배")).toHaveLength(1);
  });
});

describe("본인 기록만", () => {
  it("다른 사용자의 업체·계약은 읽지도 고치지도 못한다", async () => {
    const leadId = await addDb("내업체");
    const d = await ok("add_contract", { contractDate: TODAY, company: "내업체", fee: 1_000_000, leadId });
    const contractRow = (d.saved as { contractRow: number }).contractRow;
    const before = [await contractsOf("내업체"), await leadOf(leadId)];
    expect(await refused("update_company_info", { leadId, ownerName: "침입" }, other)).toMatch(/^not_found/);
    expect(await refused("update_company_info", { contractRow, ownerName: "침입" }, other)).toMatch(/^not_found/);
    expect(await refused("save_progress", { contractRow, institution: "침입" }, other)).toMatch(/^not_found/);
    expect(await refused("add_contract", { contractDate: TODAY, company: "내업체", fee: 1, leadId }, other)).toMatch(/^not_found/);
    expect(await refused("company_detail", { leadId }, other)).toMatch(/^not_found/);
    expect((await ok("find_company", { query: "내업체" }, other)).count).toBe(0);
    expect([await contractsOf("내업체"), await leadOf(leadId)]).toEqual(before);
  });

  it("보관한 조직원은 새 도구도 403", async () => {
    for (const name of ["save_progress", "update_company_info"]) expect((await post(name, { contractRow: 3 }, gone)).status).toBe(403);
  });

  it("구글 시트는 한 번도 부르지 않는다", () => expect(fixture.google).toBe(0));
});
