/**
 * 맞춤검색엔진 목업 합성 데이터 — 회사·기관·기사 모두 가짜(실제 아님). 사업자번호는 검증식만 맞춘 가상 번호.
 * 키워드에 「관광」이 있으면 공고가 0건이 되고 「키워드를 빼면 n건」을 보여 준다(빈 상태 확인용).
 */
export const DELAY = { business: 400, companyNews: 700, industryNews: 1400, policyNews: 1000, costNews: 1600, riskNews: 1200, opinionNews: 1900, regionNews: 2200, grants: 900 };

const LONG = "가나다라마바사아자차카타파하".repeat(4);
export const LEADS = [
  {
    id: "l1", date: "2026-11-27", company: "예시정밀(주)", owner: "김예시", biz: "123-81-67899", address: "경기도 안산시 단원구 가상로 12", industry: "금속 가공", credit: "NICE 820", sales: "18억", stage: "미팅예약",
    contact: { ci: { 사업자등록번호: "123-81-67899", 소재지: "경기도 안산시 단원구 가상로 12", 업태: "제조", 업종주생산품목: "금속 가공·CNC 부품", 주생산품목: "자동차 브래킷, 하우징", 과년도매출: "1800", 신용점수: "NICE 820", 사업자구분: "법인", 개업일: "2019.03.11", 사대보험직원: "12명", 특허및인증: "벤처기업" } },
  },
  { id: "l2", date: "2026-11-25", company: "가상카페 연남점", owner: "이가상", biz: "214-86-42132", address: "서울특별시 마포구 가상길 3", industry: "카페", credit: "KCB 710", sales: "3억", stage: "상담 중", contact: {} },
  { id: "l3", date: "2026-11-20", company: `아주긴업체명테스트주식회사${LONG}`, owner: "박긴이름", biz: "", address: "", industry: "", credit: "", sales: "", stage: "미컨택", contact: {} },
];

const news = (n, region) => Array.from({ length: n }, (_, i) => ({
  title: region ? `가상시 반월공단 제조업 가상 소식 ${i + 1} — 공장 가동률·설비 투자 동향` : `가상 금속가공 업계 소식 ${i + 1}: 원자재 가격과 스마트공장 전환 흐름`,
  source: ["example-economy.invalid", "sample-industry.invalid", "mock-news.invalid"][i % 3],
  date: `2026-11-${String(30 - i).padStart(2, "0")}`,
  summary: "합성 요약 문장입니다. 실제 기사가 아니며 화면 모양 확인을 위해 두 줄 정도 길이로 채웠습니다. 실제 화면에서는 출처의 요약이 그대로 들어갑니다.",
  link: `https://example.invalid/news/${region ? "r" : "i"}${i + 1}`,
}));

const g = (o) => ({ id: o.title, agency: "가상재단", regionText: "전국", kind: "대출(보증서→은행)", maxAmount: "최대 5억원", target: "중소기업", rate: "", apply: "", deadlineText: "", deadlineDate: "", verdict: "match", reasons: [], urgent: false, link: "https://example.invalid/ann", ...o });
const GRANTS = {
  local: [
    g({ title: "2026 가상도 중소기업 육성자금(시설) 지원 공고", agency: "가상도(가상신용보증재단)", regionText: "경기", kind: "지원금(비현금성)", maxAmount: "업체당 5억원 이내", deadlineText: "2026-12-12", deadlineDate: "2026-12-12", target: "도내 중소 제조기업", apply: "온라인 신청(가상 시스템)" }),
    g({ title: "가상시 스마트제조 혁신 바우처", agency: "가상시", regionText: "경기 안산시", kind: "지원금(비현금성)", maxAmount: "최대 3천만원", verdict: "check", reasons: ["상시근로자 기준 확인"], deadlineText: "2026-12-20", deadlineDate: "2026-12-20" }),
    g({ title: "가상도 수출기업 해외전시 지원", agency: "가상도", regionText: "경기", kind: "지원금(비현금성)", maxAmount: "전시회 참가비 70%", urgent: true, deadlineText: "예산 소진 시 조기마감" }),
  ],
  national: [
    g({ title: "2026 가상 스마트공장 보급확산사업", agency: "가상부처·가상재단", kind: "지원금(비현금성)", maxAmount: "최대 1.4억(총사업비 50% 이내)", deadlineText: "2026-12-21", deadlineDate: "2026-12-21", target: "중소·중견 제조기업", apply: "가상 관리시스템 온라인 접수" }),
    g({ title: "가상 기술혁신개발사업(디딤돌)", agency: "가상부처", kind: "지원금(비현금성)", maxAmount: "최대 1.2억", verdict: "check", reasons: ["기업부설연구소 보유 확인"], deadlineText: "2026-12-09", deadlineDate: "2026-12-09" }),
  ],
  funds: [
    g({ title: "가상공단 신성장기반자금(2026 4분기)", agency: "가상중소기업진흥공단", kind: "대출(직접융자)", maxAmount: "기업당 최대 60억원", rate: "정책자금 기준금리 변동", deadlineText: "2026-12-15", deadlineDate: "2026-12-15", target: "업력 7년 이상 중소기업", apply: "가상공단 누리집 온라인 신청" }),
    g({ title: "가상기금 기술보증(제조) 특별 보증", agency: "가상기술보증기금", kind: "대출(보증서→은행)", maxAmount: "최대 5억원", urgent: true, deadlineText: "예산 소진 시 조기마감" }),
    g({ title: "가상도 중소기업육성자금 운전자금", agency: "가상도(가상경제진흥원)", regionText: "경기", kind: "대출(추천서→보증서or담보→은행)", maxAmount: "업체당 5억원 이내", verdict: "check", reasons: ["매출액 기준 확인", "업체 시·군·구가 비어 있어요"], deadlineText: "2026-12-31", deadlineDate: "2026-12-31" }),
  ],
};

/** 미팅 주제 칸 합성 기사 — 제목은 「업종 말 + 고르는 말」 모양만 흉내 낸 가짜. 정부 시각은 긴 제목 한 줄(줄바꿈 확인). */
const TOPIC = {
  companyNews: { titles: ["예시정밀, 가상시 반월공단에 2공장 준공…자동차 브래킷 생산 두 배로", "예시정밀 김예시 대표, 가상 중소기업인 대회 표창"] },
  policyNews: { search: ["정부 정책", "규제"], titles: [
    "가상부처, 금속가공 뿌리기업 대상 「제조 AI 전환」 지원사업 내년 두 배 확대한다고 밝혀…공정 데이터 수집 장비부터 설계 소프트웨어까지 묶음으로 지원",
    "금속 가공 사업장 절삭유 관리 규제 개정…가상부처 시행령 입법예고",
    "국회, 금속가공 중소기업 산업안전 규제 완화 법안 논의",
  ] },
  costNews: { search: ["원자재 가격", "인건비"], titles: ["금속 가공 업계, 철강 원자재 가격 석 달째 올라 납품 단가 협상 난항"],
    wider: { word: "뿌리산업", titles: ["뿌리산업 인력난 심화…가상도 금속가공 현장 인건비 부담 커져", "최저임금 오르자 뿌리산업 중소기업 구인난 겹쳐"] } },
  riskNews: { search: ["적발", "사기", "사고"], titles: ["가상시 금속 가공 공장 기계 끼임 사고…작업자 중상", "가상소방, 금속가공 사업장 긴급점검…위반사항 120건 적발", "금속 가공 업체 납품 사기 일당 송치"] },
  opinionNews: { search: ["소비자", "트렌드"], titles: ["설문 「금속 가공 부품, 국산 품질 믿는다」 발주처 응답 늘어", "금속 가공 업계 트렌드는 소량 다품종…발주처 인식 조사"] },
};
const topicNews = (kind, title, i) => ({
  title, source: ["example-economy.invalid", "sample-industry.invalid", "mock-news.invalid"][i % 3], date: `2026-11-${String(28 - i * 3).padStart(2, "0")}`,
  summary: "합성 요약 문장입니다. 실제 기사가 아니며 화면 모양 확인을 위해 채웠습니다.", link: `https://example.invalid/news/${kind}-${i}`,
});

export function research(kind, query, { noKey }) {
  const kw = query.keywords ?? [];
  if (kind === "business") {
    const d = String(query.bizNo ?? "").replace(/\D/g, "");
    const name = String(query.company ?? "").replace(/\(주\)|㈜|주식회사|\s/g, "");
    if (!d && !name) return { status: "no_input" };
    const links = name ? [{ label: "사람인", url: `https://www.saramin.co.kr/zf_user/search/company?searchword=${encodeURIComponent(name)}` }, { label: "잡코리아", url: `https://www.jobkorea.co.kr/Search/?stext=${encodeURIComponent(name)}&tabType=corp` }] : [];
    if (noKey) return { status: "ok", nts: { status: "no_key" }, nps: { status: "no_key" }, links };
    const nts = d ? { status: "ok", bizNo: d, state: "계속사업자", taxType: "부가가치세 일반과세자", closedAt: "", entityGuess: Number(d.slice(3, 5)) >= 81 && Number(d.slice(3, 5)) <= 88 ? "법인" : "개인" } : { status: "no_input" };
    const nps = name ? { status: "ok", items: [{ name: `${name}(주)`, kind: "법인", industry: "그 외 기타 금속 가공 제품 제조업", members: 12, registeredAt: "2019-04-01", address: "경기도 안산시 단원구 가상로 12", active: true, dataMonth: "2026-10" }] } : { status: "no_input" };
    return { status: "ok", nts, nps, links };
  }
  if (TOPIC[kind]) {
    if (noKey) return { status: "no_key" };
    const name = String(query.company ?? "").replace(/\(주\)|㈜|주식회사|\s/g, "");
    const word = String(query.industryText ?? "").split(/[,/·()|]/)[0].trim().split(/\s+/).slice(0, 2).join(" ");
    if (kind === "companyNews" ? name.length < 2 : !word) return { status: "no_input" };
    const t = TOPIC[kind];
    const items = t.titles.map((title, i) => topicNews(kind, title, i));
    const out = { status: "ok", query: kind === "companyNews" ? name : t.search.map((s) => `${word} ${s}`).join(" · "), total: items.length * 37, items };
    // 원가 부담은 업종 말 기사가 모자라 윗말(뿌리산업)로 넓혀 채운 모양(lib/service/research.ts topicNews 의 fill).
    if (t.wider) return { ...out, fill: { query: t.search.map((s) => `${t.wider.word} ${s}`).join(" · "), items: t.wider.titles.map((title, i) => topicNews(`${kind}-w`, title, i + 3)) } };
    return out;
  }
  if (kind === "industryNews" || kind === "regionNews") {
    if (noKey) return { status: "no_key" };
    if (kind === "regionNews" && !query.sido) return { status: "no_input" };
    const region = kind === "regionNews";
    const items = region && kw.length ? [] : news(region ? 4 : 6, region);
    // 검색어 모양만 실제(lib/analytics/research.ts newsQueries)와 비슷하게 — 업계 동향은 아이템 첫 항목, 없으면 업종 앞 두 낱말.
    const first = (t) => String(t ?? "").split(/[,/·()|]/)[0].trim();
    const word = first(query.industryText).split(/\s+/).slice(0, 2).join(" ");
    const topic = region ? [String(query.sigungu ?? "").split(/\s+/)[0] || query.sido, word] : [first(query.item) || word];
    const out = { status: "ok", query: [...topic, ...kw].filter(Boolean).join(" "), total: items.length, items };
    // 아이템이 좁으면(합성: 「브래킷」) 아이템 기사 1건 + 업종 말로 넓혀 채운 기사(lib/service/research.ts industryNews 의 fill 모양).
    if (!region && /브래킷/.test(first(query.item)) && word) return { ...out, items: items.slice(0, 1), fill: { query: [word, ...kw].join(" "), items: news(5, false).map((n, i) => ({ ...n, link: `${n.link}-fill${i}` })) } };
    return out;
  }
  if (kind === "grants") {
    const empty = kw.includes("관광");
    const list = (items) => ({ items: empty ? [] : items, withoutKeywords: items.length });
    return { status: "ok", local: list(GRANTS.local), national: list(GRANTS.national), funds: list(GRANTS.funds) };
  }
  return { status: "error" };
}
