/** 한 업체의 업체정보가 여러 곳에 다르게 적혀 있을 때 합치기(2026-12-29). 값은 모두 지어냈다. */
import { describe, expect, it } from "vitest";
import { deriveCompanyInfo } from "@/service/company-finance";
import { mergeCompanyInfo } from "@/service/company-info-merge";
import { CompanyInfo } from "@/types";

const NOW = new Date("2026-12-29T00:00:00");
const info = (part: Partial<CompanyInfo>) => CompanyInfo.parse(part);
const merge = (newer: Partial<CompanyInfo>, older: Partial<CompanyInfo>) =>
  mergeCompanyInfo([{ info: info(older), at: "2026-12-01T00:00:00Z" }, { info: info(newer), at: "2026-12-02T00:00:00Z" }], NOW);

describe("mergeCompanyInfo", () => {
  it("빈칸은 서로 채우고, 다르면 나중 것, 메모는 앞뒤로 이어 적는다", () => {
    expect(merge(
      { 대표자이름: "이구름", 신용점수: "900/850", 업체기타메모: "2층\n주차 가능", 커스텀: { 업체: { 간판: "있음" }, 대표자: {} } },
      { 신용점수: "700/700", 소재지: "합성시 1", 업체기타메모: "창고 있음\n2층", 커스텀: { 업체: { 간판: "없음", 층수: "3" }, 대표자: {} } },
    )).toMatchObject({ 대표자이름: "이구름", 신용점수: "900/850", 소재지: "합성시 1", 업체기타메모: "창고 있음\n2층\n주차 가능", 커스텀: { 업체: { 간판: "있음", 층수: "3" } } });
  });

  it("앞 칸이 다르게 적힌 곳의 딸린 칸은 가져오지 않는다 — 없는 조합이나 다른 사람의 번호를 만들지 않는다", () => {
    const older = {
      사업자구분: "개인", 과세유형: "간이과세자", 소재지: "합성시 옛길 1", 지역시도: "서울", 지역시군구: "가상구", 소유여부: "임차", 임차보증금: "10,000,000", 임차월세: "500,000",
      대표소유여부: "임차", 대표임차보증금: "20,000,000", 대표임차월세: "700,000", 대표자이름: "김바람", 대표자생년월일: "2000-01-01", 주민등록번호: "000101-0000000",
      업태: "도소매", 대분류: "유통", 제외업종: "없음", 업종주생산품목: "문구", 표준산업분류: "00000",
    };
    const newer = { 사업자구분: "법인", 소재지: "합성시 새길 2", 소유여부: "자가", 대표소유여부: "자가", 대표자이름: "이구름", 업태: "제조업", 업종주생산품목: "가구" };
    const blank = Object.fromEntries(Object.keys(older).filter((k) => !(k in newer)).map((k) => [k, ""]));
    expect(merge(newer, older)).toMatchObject({ ...newer, ...blank });
    // 비었거나 같은 말을 길고 짧게 적은 것이면 그대로 채운다.
    expect(merge({ 신용점수: "900/850" }, older)).toMatchObject(older);
    expect(merge({ 사업자구분: "개인사업자", 소재지: "합성시  옛길 1, 2층", 대표자이름: "김바람(공동)" }, older)).toMatchObject({ 과세유형: "간이과세자", 지역시도: "서울", 지역시군구: "가상구", 주민등록번호: "000101-0000000" });
    // 업태나 업종 하나만 달라도 옛 대분류는 다른 일의 것이다.
    for (const part of [{ 업종주생산품목: "소프트웨어 개발" }, { 업태: "정보통신" }]) expect(merge(part, older)).toMatchObject({ ...part, 대분류: "", 제외업종: "" });
    // 시·도를 다르게 골랐으면 시·군·구도 그쪽 것만.
    expect(merge({ 지역시도: "부산" }, older)).toMatchObject({ 지역시도: "부산", 지역시군구: "" });
  });

  it("주민등록번호 앞자리만 나중에 적혔으면 같은 앞자리의 전체 번호를 남긴다", () => {
    expect(merge({ 주민등록번호: "000101-" }, { 주민등록번호: "000101-0000000" }).주민등록번호).toBe("000101-0000000");
    expect(merge({ 주민등록번호: "000102-" }, { 주민등록번호: "000101-0000000" }).주민등록번호).toBe("000102-");
  });

  it("시각을 모르는 쪽은 오래된 것으로 보고, 한 곳에만 적혀 있으면 그대로 돌려준다", () => {
    const [known, unknown] = [info({ 업태: "제조업" }), info({ 업태: "도소매" })];
    expect(mergeCompanyInfo([{ info: unknown }, { info: known, at: "2020-01-01T00:00:00Z" }], NOW).업태).toBe("제조업");
    expect(mergeCompanyInfo([{ info: null }, { info: info({}) }, { info: unknown }], NOW)).toEqual(unknown);
    expect(mergeCompanyInfo([], NOW)).toEqual(info({}));
  });

  it("매출은 칸이 아니라 해로 맞춘다 — 기준 연도가 달라도 다른 해의 매출이 섞이지 않는다", () => {
    const merged = merge(
      { 매출기준연도: "2025", 금년도매출: "250", 과년도매출: "240" }, // 2025 · 2024
      { 매출기준연도: "2026", 금년도매출: "360", 과년도매출: "350", 과년도매출Y3: "330" }, // 2026 · 2025 · 2023
    );
    expect(merged).toMatchObject({ 매출기준연도: "2026", 금년도매출: "360", 과년도매출: "250", 과년도매출Y2: "240", 과년도매출Y3: "330", 매출증가율Y1Y: "+44.0%" });
  });

  it("반기는 빈 반기만 채워 합계를 다시 내고, 나중 쪽이 합계만 적었으면 그 합계를 쓴다", () => {
    const halves = merge({ 매출기준연도: "2026", 매출Y상: "40", 금년도매출: "40" }, { 매출기준연도: "2026", 매출Y상: "10", 매출Y하: "60", 금년도매출: "70" });
    expect(halves).toMatchObject({ 매출Y상: "40", 매출Y하: "60", 금년도매출: "100" });
    const total = merge({ 매출기준연도: "2026", 금년도매출: "95" }, { 매출기준연도: "2026", 매출Y상: "10", 매출Y하: "60", 금년도매출: "70" });
    expect(total).toMatchObject({ 매출Y상: "", 매출Y하: "", 금년도매출: "95" });
    // 숫자로 읽을 수 없는 옛 반기 글이면 합계를 다시 낼 수 없다 — 적혀 있던 합계를 지우지 않는다.
    const legacy = merge({ 매출기준연도: "2026", 매출Y상: "보통", 금년도매출: "40" }, { 매출기준연도: "2026", 매출Y하: "60", 금년도매출: "60" });
    expect(legacy).toMatchObject({ 매출Y상: "보통", 매출Y하: "60", 금년도매출: "40" });
  });

  it("반기 합과 달라 메모로 옮긴 옛 합계는 한 번만 적는다", () => {
    for (const 업체기타메모 of ["", "2층"]) {
      const old = info({ 매출기준연도: "2026", 매출Y상: "40", 매출Y하: "60", 금년도매출: "130", 업체기타메모 });
      const card = deriveCompanyInfo(old, info({ ...old, 업태: "제조업" }), NOW); // 카드는 한 칸을 고치며 먼저 옮겨 적었다
      expect(card).toMatchObject({ 금년도매출: "100", 업체기타메모: expect.stringMatching(/이전 합계: 130$/) });
      expect(merge(old, card)).toMatchObject({ 업태: "제조업", 금년도매출: "100", 업체기타메모: card.업체기타메모 });
      expect(merge(old, { 업태: "제조업" }).업체기타메모).toBe(card.업체기타메모); // 옮긴 적이 없으면 여기서 옮긴다
    }
  });

  it("결산연도가 다른 재무제표 숫자는 섞지 않는다", () => {
    const merged = merge({ 결산연도: "2025", 부채총계: "120", 자본총계: "100" }, { 결산연도: "2024", 부채총계: "900", 자산총계: "999" });
    expect(merged).toMatchObject({ 결산연도: "2025", 부채총계: "120", 자산총계: "", 부채비율: "120.0%" });
    expect(merge({ 부채총계: "120" }, { 결산연도: "2024", 자산총계: "999" })).toMatchObject({ 결산연도: "2024", 부채총계: "120", 자산총계: "999" });
  });
});
