/** 맞춤검색엔진 순수 계산(2026-11-30). 업체·공고·뉴스 모두 합성 — 실제 회사·기사 아님. */
import { describe, expect, it } from "vitest";
import {
  EMPTY_QUERY, companyCore, companyLinks, compareGrant, dday, pickWorkplaces, toWorkplace, entityFromBizNo, formatBizNo, grantBucket, isValidBizNo, keywordHit, matchCompany,
  industryNewsPlan, industryQuery, newsItem, pickTopicNews, plainText, queryFromRecord, researchGrants, salesToMillion,
  companyNewsWord, distinctStories, isForeignTitle, pickHeadlines, regionNewsPlan, regionStem, sameStory, topicNewsPlan, topicNewsSince, topicWord, widerWord,
} from "@/lib/analytics/research";
import { toAnnouncement } from "@/lib/analytics/policy-announcement";
import { PolicyNewsRow } from "@/types/policy-news";
import { ResearchQuery } from "@/types/research";

const TODAY = "2026-11-30";
const ann = (o: Record<string, string>) => toAnnouncement(PolicyNewsRow.parse({ 사업명: "가상 자금", 주관기관: "가상재단", 지역: "전국", 성격: "대출(보증서→은행)", 마감일: "2026-12-31", ...o }), "2026-11-27");
const q = (o: Partial<ResearchQuery> = {}): ResearchQuery => ResearchQuery.parse({ ...EMPTY_QUERY, company: "예시정밀(주)", sido: "경기", sigungu: "안산시", industry: "제조업", industryText: "금속 가공·CNC 부품", sales: "18억", entity: "법인", ...o });

describe("사업자번호", () => {
  it("검증식 — 맞는 번호·틀린 번호·자리수", () => {
    expect(isValidBizNo("220-81-62517")).toBe(true);
    expect(isValidBizNo("220-81-62518")).toBe(false);
    expect(isValidBizNo("12345")).toBe(false);
  });
  it("모양·개인/법인 추정", () => {
    expect(formatBizNo("2208162517")).toBe("220-81-62517");
    expect(entityFromBizNo("220-81-62517")).toBe("법인");
    expect(entityFromBizNo("123-45-67890")).toBe("개인");
    expect(entityFromBizNo("123")).toBe("");
  });
});

describe("기업정보", () => {
  it("상호에서 (주)·주식회사·공백을 뗀다", () => {
    expect(companyCore("예시정밀(주)")).toBe("예시정밀");
    expect(companyCore("주식회사 가상 정밀")).toBe("가상정밀");
    expect(companyCore("㈜가상")).toBe("가상");
  });
  it("바로가기는 상호로 검색하는 주소만(이동만)", () => {
    expect(companyLinks("예시정밀(주)")[0]).toEqual({ label: "사람인", url: "https://www.saramin.co.kr/zf_user/search/company?searchword=%EC%98%88%EC%8B%9C%EC%A0%95%EB%B0%80" });
    expect(companyLinks("")).toEqual([]);
  });
  it("사업자번호 앞 6자리 → 가입 중 → 최근 자료, 같은 식별번호는 하나, 최대 3곳", () => {
    const b = (seq: string, no: string, st: string, ym: string) => ({ seq, wkplNm: "가상", bzowrRgstNo: no, wkplStylDvcd: "1", wkplJnngStcd: st, wkplRoadNmDtlAddr: `가상로 ${seq}`, dataCrtYm: ym });
    const list = [b("1", "999999", "1", "202610"), b("2", "123816", "2", "202609"), b("3", "123816", "1", "202608"), b("3", "123816", "1", "202608"), b("4", "111111", "1", "202611")];
    expect(pickWorkplaces(list, "123-81-67899").map((x) => x.seq)).toEqual(["3", "2", "4"]);
    expect(pickWorkplaces(list).map((x) => x.seq)).toEqual(["4", "1", "3"]);
  });
  it("같은 사업장의 달별 줄(식별번호만 다름)은 가장 최근 달 하나 — 최근 달이 탈퇴여도 그 줄", () => {
    const m = (seq: string, ym: string, st = "1", addr = "가상로 1") => ({ seq, wkplNm: "주식회사 가상", bzowrRgstNo: "123816****", wkplStylDvcd: "1", wkplJnngStcd: st, wkplRoadNmDtlAddr: addr, dataCrtYm: ym });
    expect(pickWorkplaces([m("8", "202608"), m("10", "202610"), m("9", "202609")], "123-81-67899").map((x) => x.seq)).toEqual(["10"]);
    expect(pickWorkplaces([m("9", "202609"), m("10", "202610", "2")]).map((x) => [x.seq, x.wkplJnngStcd])).toEqual([["10", "2"]]);
    expect(pickWorkplaces([m("10", "202610"), m("20", "202610", "1", "가상로 2")]).map((x) => x.seq).sort()).toEqual(["10", "20"]);
  });
  it("사업장 + 상세 → 화면 한 줄", () => {
    const w = toWorkplace({ seq: "9", wkplNm: "예시정밀", bzowrRgstNo: "123816", wkplStylDvcd: "2", wkplJnngStcd: "1", wkplRoadNmDtlAddr: "가상로", dataCrtYm: "202610" }, { jnngpCnt: "12", vldtVlKrnNm: "금속 가공", adptDt: "20190401", wkplRoadNmDtlAddr: "" });
    expect(w).toEqual({ name: "예시정밀", kind: "개인", industry: "금속 가공", members: 12, registeredAt: "2019-04-01", address: "가상로", active: true, dataMonth: "2026-10" });
    expect(toWorkplace({ seq: "9", wkplNm: "가상", bzowrRgstNo: "", wkplStylDvcd: "", wkplJnngStcd: "2", wkplRoadNmDtlAddr: "", dataCrtYm: "" }, null)).toMatchObject({ members: null, active: false, kind: "" });
  });
});

describe("매출", () => {
  it.each([["18억", 1800], ["1억 4천만", 140], ["4.5억원", 450], ["1,800", 1800], ["1800000000", 1800], ["", null], ["모름", null]])("%s → %s", (t, m) => {
    expect(salesToMillion(t)).toBe(m);
  });
  it("화면 칸이 불러온 기록보다 앞선다", () => {
    const c = matchCompany(q({ profile: { 과년도매출: "500", 업태: "도매", 사업자구분: "개인" } }));
    expect(c).toMatchObject({ 과년도매출: "1800", 업태: "도매", 사업자구분: "법인", 지역시도: "경기", 대분류: "제조업" });
  });
});

describe("뉴스", () => {
  it("업종이슈 = 업종 앞 낱말 + 키워드, 업종 글이 없으면 대분류", () => {
    expect(industryQuery(q({ keywords: ["스마트공장"] }))).toBe("금속 가공 스마트공장");
    expect(industryQuery(q({ industryText: "" }))).toBe("제조");
    expect(industryQuery(q({ industry: "", industryText: "" }))).toBe("");
  });
  it("아이템이 있으면 업종이슈는 아이템 첫 항목으로", () => {
    expect(industryQuery(q({ item: "자동차 부품, 브래킷", keywords: ["수출"] }))).toBe("자동차 부품 수출");
  });
  it("업종이슈 고르는 말 — 아이템이 있으면 아이템, 모자라면 넓힐 업종 말(+키워드)", () => {
    expect(industryNewsPlan(q({ item: "자동차 브래킷, 하우징", keywords: ["수출"] }))).toEqual({
      query: "자동차 브래킷 수출", phrase: "자동차 브래킷", fill: { query: "금속 가공 수출", phrase: "금속 가공" },
    });
    expect(industryNewsPlan(q())).toEqual({ query: "금속 가공", phrase: "금속 가공", fill: null });
    expect(industryNewsPlan(q({ item: "금속가공" }))?.fill).toBeNull(); // 띄어쓰기만 다르면 같은 말
    expect(industryNewsPlan(q({ industry: "", industryText: "", item: "" }))).toBeNull();
  });
  it("기사 고르기 — 제목에 낱말이 다 든 기사 → 요약에 구절이 그대로 든 기사, 단계마다 최근 것부터 · 둘 다 아니면 뺀다", () => {
    const n = (title: string, date: string, summary = "") => ({ title, source: "a.invalid", date, summary, link: `https://a.invalid/${title}` });
    const items = [
      n("철강값 오른다", "2026-11-30", "자동차 업계와 브래킷 업체가 함께"), // 낱말만 흩어짐 → 뺀다
      n("요약에만 든 기사", "2026-11-29", "자동차 브래킷 수요가 늘었다"),
      n("옛 자동차용 강철 브래킷 소식", "2026-09-01"),
      n("새 자동차 브래킷 수출", "2026-11-20"),
    ];
    expect(pickTopicNews(items, "자동차 브래킷", 10).map((i) => i.title)).toEqual(["새 자동차 브래킷 수출", "옛 자동차용 강철 브래킷 소식", "요약에만 든 기사"]);
    expect(pickTopicNews(items, "자동차 브래킷", 1).map((i) => i.title)).toEqual(["새 자동차 브래킷 수출"]);
    expect(pickTopicNews(items, "자동차 브래킷", 10, [items[3]!]).map((i) => i.title)).toEqual(["옛 자동차용 강철 브래킷 소식", "요약에만 든 기사"]);
    expect(pickTopicNews([...items, items[3]!], "자동차 브래킷", 10)).toHaveLength(3); // 같은 원문은 한 번
    expect(pickTopicNews(items, "", 10)).toEqual([]);
    expect(pickTopicNews([n("美서 자동차 브래킷 공장 착공", "2026-12-01"), ...items], "자동차 브래킷", 1).map((i) => i.title)).toEqual(["새 자동차 브래킷 수출"]); // 해외 소식은 뺀다
  });
  it("<b>·엔티티만 걷고 출처는 원문 주소의 도메인", () => {
    expect(plainText("<b>스마트공장</b> &quot;확대&quot; &amp; 지원")).toBe('스마트공장 "확대" & 지원');
    expect(newsItem({ title: "<b>가상</b> 기사", originallink: "https://www.example.invalid/a/1", link: "https://n.news.example.invalid/1", description: "요약", pubDate: "Mon, 30 Nov 2026 07:30:00 +0900" }))
      .toEqual({ title: "가상 기사", source: "example.invalid", date: "2026-11-30", summary: "요약", link: "https://www.example.invalid/a/1" });
  });
});

describe("미팅 주제 칸(2026-12-03)", () => {
  const n = (title: string, date = "2026-11-30") => ({ title, source: "a.invalid", date, summary: "", link: `https://a.invalid/${title}` });
  it("해외 소식 — 나라·해외·글로벌·한자 약칭, 단 中企·中小·날짜 日·EUV·동네 이름 중동은 국내", () => {
    for (const t of ["中 수출규제에 금속가공 비상", "美서 베이커리 출시", "베트남 공장 증설", "해외 인테리어 박람회", "글로벌 플라스틱 협약", "EU 탄소국경세"]) expect(isForeignTitle(t)).toBe(true);
    for (const t of ["中企 인력난 심화", "中小 제조업 원가 부담", "오는 26日 시행", "EUV 장비 국산화", "부천 중동 상권 살아나", "안산 금속가공 공장 화재"]) expect(isForeignTitle(t)).toBe(false);
  });
  it("업종 말 = 업종 글 앞 낱말 → 아이템 → 대분류 · 이 회사 = 상호 핵심 두 글자 이상", () => {
    expect(topicWord(q())).toBe("금속 가공");
    expect(topicWord(q({ industryText: "", item: "포장용 필름, 비닐" }))).toBe("포장용 필름");
    expect(topicWord(q({ industryText: "", item: "" }))).toBe("제조");
    expect(topicWord(q({ industry: "", industryText: "", item: "" }))).toBe("");
    expect(companyNewsWord(q())).toBe("예시정밀");
    expect(companyNewsWord(q({ company: "(주)가" }))).toBe("");
  });
  it("윗말 — 금속·금형 같은 글은 뿌리산업, 아니면 대분류, 업종 말과 같은 말이면 넓히지 않는다", () => {
    expect(widerWord(q())).toBe("뿌리산업");
    expect(widerWord(q({ industry: "음식·숙박업", industryText: "베이커리" }))).toBe("외식업");
    expect(widerWord(q({ industry: "", industryText: "", item: "" }))).toBe("");
    expect(topicNewsPlan(q(), "costNews")).toEqual({
      word: "금속 가공", queries: ["금속 가공 원자재 가격", "금속 가공 인건비"], hits: expect.arrayContaining(["인건비", "최저임금"]),
      wider: { word: "뿌리산업", queries: ["뿌리산업 원자재 가격", "뿌리산업 인건비"] },
    });
    expect(topicNewsPlan(q({ industryText: "", item: "" }), "riskNews")?.wider).toBeNull(); // 「제조」 ↔ 「제조업」
    expect(topicNewsPlan(q({ industry: "", industryText: "", item: "" }), "policyNews")).toBeNull();
    expect(topicNewsPlan(q({ keywords: ["수출"] }), "policyNews")?.queries).toEqual(["금속 가공 정부 정책", "금속 가공 규제"]); // 키워드는 넣지 않는다
  });
  it("지역 말 — 시·군·구에서 시·군·구를 떼고(두 글자 이상만), 시·도만이면 헷갈리는 이름은 길게", () => {
    expect(regionStem(q())).toBe("안산");
    expect(regionStem(q({ sido: "부산", sigungu: "해운대구" }))).toBe("해운대");
    expect(regionStem(q({ sido: "부산", sigungu: "중구" }))).toBe("중구");
    expect(regionStem(q({ sido: "충북", sigungu: "진천군" }))).toBe("진천");
    expect(regionStem(q({ sigungu: "" }))).toBe("경기도");
    expect(regionStem(q({ sido: "세종", sigungu: "" }))).toBe("세종시");
    expect(regionStem(q({ sido: "부산", sigungu: "" }))).toBe("부산");
    expect(regionStem(q({ sido: "", sigungu: "" }))).toBe("");
  });
  it("지역이슈 계획 — 지역 말 + 업종 말, 모자라면 지역 말 + 윗말·지역 경제 말 · 광역시 구는 시·도를 붙여 찾는다", () => {
    expect(regionNewsPlan(q({ keywords: ["수출"] }))).toEqual({
      main: { word: "안산 금속 가공", hits: [], queries: ["안산 금속 가공"] }, // 키워드는 넣지 않는다
      wider: { word: "안산", hits: expect.arrayContaining(["뿌리산업", "산업단지", "기업"]), queries: ["안산 뿌리산업", "안산 기업", "안산 경제"] },
    });
    expect(regionNewsPlan(q({ sido: "부산", sigungu: "중구", industry: "음식·숙박업", industryText: "베이커리" }))?.main.queries).toEqual(["부산 중구 베이커리"]);
    const noIndustry = regionNewsPlan(q({ industry: "", industryText: "", item: "" }));
    expect(noIndustry).toEqual({ main: { word: "안산", hits: expect.arrayContaining(["기업"]), queries: ["안산 기업", "안산 경제"] }, wider: null });
    expect(noIndustry?.main.hits).not.toContain("");
    expect(regionNewsPlan(q({ sido: "", sigungu: "" }))).toBeNull();
  });
  it("지역이슈 고르기 — 제목에 지역 말과 업종 낱말이 모두 든 기사만", () => {
    const plan = regionNewsPlan(q())!;
    const items = [n("안산 금속가공 업체 인력난"), n("금속 가공 업계 원가 부담"), n("안산 반월산단 주차난"), n("화성 금속 가공 공장 화재")];
    expect(pickHeadlines(items, plan.main.word, plan.main.hits, 5).map((i) => i.title)).toEqual(["안산 금속가공 업체 인력난"]);
    expect(pickHeadlines(items, plan.wider!.word, plan.wider!.hits, 5).map((i) => i.title)).toEqual(["안산 반월산단 주차난"]);
  });
  it("같은 사건 — 언론사만 다른 제목은 하나로, 닮았지만 다른 사건은 따로(2026-12-03 운영 제목 실측 기준)", () => {
    expect(sameStory("가상도 특사경, 대형 빵집 위법행위 무더기 적발", "가상도 특사경, 대형 빵집 업체 불법행위 무더기 적발")).toBe(true);
    expect(sameStory("가상랜드 빵집 OV, 정부 물가 안정 정책 동참 인기제품 가격 인하", "가상랜드 ‘빵집 OV’, 물가 안정 정책 동참 인기 제품 ‘가격 인하’")).toBe(true);
    expect(sameStory("가상소방, 금속가공 공장 긴급 합동점검…총 359건 위반사항 적발", "나라소방, 금속가공 사업장 긴급점검…위반사항 257건 적발")).toBe(false);
    expect(sameStory("원산지 속이고 소비기한 넘기고...대형 빵집 적발", "가상도 특사경, 대형 빵집 위법행위 무더기 적발")).toBe(false);
    expect(sameStory("", "")).toBe(false);
    const a = n("가상도 특사경, 대형 빵집 위법행위 무더기 적발", "2026-07-29"), b = n("가상도 특사경, 대형 빵집 업체 불법행위 무더기 적발", "2026-07-28"), c = n("빵집 원산지 속여 적발", "2026-07-27");
    expect(distinctStories([a, b, c], 5).map((i) => i.title)).toEqual([a.title, c.title]);
    expect(distinctStories([a, b, c], 1)).toEqual([a]);
    expect(distinctStories([b, c], 5, [a])).toEqual([c]); // 이미 고른 기사와 같은 사건도 뺀다
  });
  it("같은 사건 — 날짜가 이틀 안이면 검색어를 뺀 제목이 꽤 닮았거나 같은 숫자가 들어도 하나로, 멀면 따로(2026-12-04 운영 실측)", () => {
    const a = n("가상도 대형 빵집 33곳 적발…불법행위 40건 확인", "2026-07-29");
    const b = n("가상도 특사경, 대형 빵집 위법행위 무더기 적발", "2026-07-29"); // 빵집을 빼고 0.23
    const d = n("원산지 속이고 소비기한 넘기고...대형 빵집 적발", "2026-07-30"); // 0.07 — 따로
    expect(distinctStories([d, a, b], 5, [], "빵집").map((i) => i.title)).toEqual([d.title, a.title]);
    expect(distinctStories([a, { ...b, date: "2026-05-02" }], 5, [], "빵집")).toHaveLength(2); // 석 달 떨어지면 따로
    expect(distinctStories([a, { ...b, date: "" }], 5, [], "빵집")).toHaveLength(2); // 날짜를 모르면 가깝다고 보지 않는다
    const x = n("[가상시] 일반기계부품 제조 7개사와 실크로드 시장 개척 외", "2026-05-09");
    const y = n("가상시, 중동 무역사절단 파견...일반기계부품 분야 지역 7개사 참여", "2026-05-08"); // 덜 닮았지만 같은 7개사
    expect(distinctStories([x, y], 5, [], "가상시 기계 부품")).toEqual([x]);
    expect(distinctStories([x, { ...y, title: "가상시, 중동 무역사절단 파견...일반기계부품 분야 지역 업체 참여" }], 5, [], "가상시 기계 부품")).toHaveLength(2);
    // 짧은 제목은 검색어만으로도 닮아 보인다 — 검색어를 빼고 재서 같은 날 다른 소식을 지우지 않는다
    expect(distinctStories([n("예시정밀, 베트남 공장 착공"), n("예시정밀 신제품")], 5, [], "예시정밀")).toHaveLength(2);
  });
  it("주제 칸·지역이슈 기간 — 오늘에서 1년 전부터", () => {
    expect(topicNewsSince("2026-12-04")).toBe("2025-12-04");
    expect(topicNewsSince("")).toBe("");
  });
  it("제목 고르기 — 업종 말과 고르는 말이 함께 든 국내 기사만, 최근 것부터 · 이 회사는 해외도 남긴다", () => {
    const items = [
      n("금속가공 업체 인건비 부담 커져", "2026-10-01"),
      n("최저임금 인상, 금속 가공 현장 비명", "2026-11-20"),
      n("금속 가공 설비 투자 늘어", "2026-11-25"), // 고르는 말 없음
      n("임금 협상 타결", "2026-11-28"), // 업종 말 없음
      n("中 금속 가공 인건비 상승", "2026-11-29"), // 해외
    ];
    const hits = ["인건비", "최저임금", "임금"];
    expect(pickHeadlines(items, "금속 가공", hits, 5).map((i) => i.title)).toEqual(["최저임금 인상, 금속 가공 현장 비명", "금속가공 업체 인건비 부담 커져"]);
    expect(pickHeadlines(items, "금속 가공", hits, 1)).toHaveLength(1);
    expect(pickHeadlines(items, "금속 가공", hits, 5, [items[1]!]).map((i) => i.title)).toEqual(["금속가공 업체 인건비 부담 커져"]);
    expect(pickHeadlines([...items, items[0]!], "금속 가공", hits, 5)).toHaveLength(2); // 같은 원문은 한 번
    expect(pickHeadlines([n("예시정밀, 베트남 공장 착공"), n("예시정밀 신제품")], "예시정밀", [], 5, [], true)).toHaveLength(2);
    expect(pickHeadlines(items, "", hits, 5)).toEqual([]);
  });
});

describe("공고 분류·키워드·정렬", () => {
  it("대출 = 정책자금, 지역 공고 = 지자체사업, 전국·모름 = 정부지원사업", () => {
    expect(grantBucket(ann({}))).toBe("funds");
    expect(grantBucket(ann({ 성격: "지원금(비현금성)", 지역: "경기 안산시" }))).toBe("local");
    expect(grantBucket(ann({ 성격: "지원금(비현금성)" }))).toBe("national");
    expect(grantBucket(ann({ 성격: "", 사업명: "중소기업 육성자금" }))).toBe("funds");
  });
  it("키워드는 모두 있어야 남는다(띄어쓰기·대소문자 무시)", () => {
    const a = ann({ 사업명: "스마트 공장 수출 지원" });
    expect(keywordHit(a, ["스마트공장", "수출"])).toBe(true);
    expect(keywordHit(a, ["스마트공장", "관광"])).toBe(false);
    expect(keywordHit(a, [])).toBe(true);
  });
  it("안 맞음·마감 지남은 빼고, 키워드로 줄면 빼기 전 수를 남긴다", () => {
    const list = [
      ann({ 사업명: "안산 스마트공장 자금", 지역: "경기 안산시" }),
      ann({ 사업명: "부산 자금", 지역: "부산" }),
      ann({ 사업명: "지난 자금", 마감일: "2026-11-01" }),
      ann({ 사업명: "전국 수출 바우처", 성격: "지원금(비현금성)" }),
    ];
    const r = researchGrants(list, q({ keywords: ["스마트공장"] }), TODAY);
    expect(r.funds.items.map((i) => i.title)).toEqual(["안산 스마트공장 자금"]);
    expect(r.national).toMatchObject({ items: [], withoutKeywords: 1 });
  });
  it("연매출 「15억」 = 1,500백만원 — 「10억 미만」 공고는 빠지고 「30억 이하」는 남는다, 비우면 확인 필요", () => {
    const list = [ann({ 사업명: "가상 자금(연 매출 10억 미만)" }), ann({ 사업명: "가상 자금(매출 30억 이하)" })];
    expect(researchGrants(list, q({ sales: "15억" }), TODAY).funds.items.map((i) => i.title)).toEqual(["가상 자금(매출 30억 이하)"]);
    const blank = researchGrants(list, q({ sales: "" }), TODAY).funds.items;
    expect(blank).toHaveLength(2);
    expect(blank.every((i) => i.verdict === "check" && i.reasons.includes("매출 확인 필요"))).toBe(true);
  });
  it("맞음 → 소진 임박 → 마감 순", () => {
    const base = { id: "", title: "", agency: "", regionText: "", kind: "", maxAmount: "", target: "", rate: "", apply: "", deadlineText: "", reasons: [], link: "" };
    const items = [
      { ...base, title: "확인", verdict: "check" as const, urgent: false, deadlineDate: "2026-12-01" },
      { ...base, title: "늦은 맞음", verdict: "match" as const, urgent: false, deadlineDate: "2026-12-20" },
      { ...base, title: "급한 맞음", verdict: "match" as const, urgent: true, deadlineDate: "" },
    ];
    expect(items.sort(compareGrant).map((i) => i.title)).toEqual(["급한 맞음", "늦은 맞음", "확인"]);
  });
  it("D-day", () => {
    expect(dday("2026-12-12", TODAY)).toBe(12);
    expect(dday("2026-11-29", TODAY)).toBeNull();
    expect(dday("", TODAY)).toBeNull();
  });
});

describe("DB에서 불러오기", () => {
  it("업체정보가 있으면 그것으로, 없으면 DB관리 줄의 칸으로 채운다", () => {
    const r = queryFromRecord("예시정밀(주)", { 사업자등록번호: "2208162517", 소재지: "경기도 안산시 단원구 가상로 1", 업태: "제조", 업종주생산품목: "금속 가공", 과년도매출: "1800", 신용점수: "NICE 820", 사업자구분: "법인", 개업일: "19.03.11", 사대보험직원: "12명", 주민등록번호: "850101-1" }, {}, 2026);
    expect(r).toMatchObject({ company: "예시정밀(주)", bizNo: "220-81-62517", sido: "경기", sigungu: "안산시", industry: "제조업", industryText: "금속 가공", sales: "18억", credit: "NICE 820", entity: "법인" });
    expect(r.profile).toMatchObject({ 개업일: "19.03.11", 사대보험직원: "12명", 대표자생년월일: "1985" });
    expect(r.profile).not.toHaveProperty("주민등록번호");
  });
  it("업체정보 「아이템」(주생산품목)은 아이템 칸으로 — 업종 칸과 섞지 않고, 판정에도 쓴다", () => {
    const r = queryFromRecord("예시정밀(주)", { 업태: "제조", 업종주생산품목: "금속 가공", 주생산품목: "자동차 부품" });
    expect(r).toMatchObject({ industryText: "금속 가공", item: "자동차 부품" });
    expect(r.profile).not.toHaveProperty("주생산품목");
    expect(matchCompany(r)).toMatchObject({ 주생산품목: "자동차 부품" });
    expect(queryFromRecord("가상상사", { 주생산품목: "포장용 필름" })).toMatchObject({ industryText: "", item: "포장용 필름" });
  });
  it("업체정보가 비면 DB 줄(주소·업종·매출·신용·사업자번호)", () => {
    const r = queryFromRecord("가상카페", {}, { biz: "123-45-67890", address: "서울특별시 마포구 가상로 2", industry: "카페", sales: "3억", credit: "KCB 700" });
    expect(r).toMatchObject({ bizNo: "123-45-67890", sido: "서울", sigungu: "마포구", industry: "음식·숙박업", industryText: "카페", sales: "3억", credit: "KCB 700", entity: "개인" });
  });
});
