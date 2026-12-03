/**
 * Layer: config — 맞춤검색엔진 외부 출처 주소(2026-11-30). 키 이름·값은 repo 가 환경변수에서 읽는다(VPS .env 전용).
 * - 국세청 사업자등록 상태조회: data.go.kr 15081808, POST, serviceKey 는 querystring.
 * - 공공데이터포털 키 하나(DATA_GO_KR_SERVICE_KEY)로 국세청·국민연금을 함께 쓴다(서비스마다 활용신청만 따로).
 * - NAVER API HUB 뉴스 검색: 네이버클라우드, 하루 25,000회(지금은 한시 무료). 기존 네이버 개발자센터 키는 못 쓴다.
 */
import type { ResearchNewsTopic } from "@/types/research";

export const NTS_STATUS_URL = "https://api.odcloud.kr/api/nts-businessman/v1/status";
/** 국민연금공단 가입 사업장 내역(data.go.kr 3046071) — 같은 공공데이터포털 키. 법인 3인 이상·개인 10인 이상만 공개. */
export const NPS_WORKPLACE_URL = "https://apis.data.go.kr/B552015/NpsBplcInfoInqireServiceV2";
/** 기업정보 바로가기 — 그 업체 이름의 검색 결과로 이동만 한다(서버는 이 사이트를 부르지 않는다). */
export const COMPANY_SEARCH_LINKS: readonly { label: string; url: (name: string) => string }[] = [
  { label: "사람인", url: (n) => `https://www.saramin.co.kr/zf_user/search/company?searchword=${encodeURIComponent(n)}` },
  { label: "잡코리아", url: (n) => `https://www.jobkorea.co.kr/Search/?stext=${encodeURIComponent(n)}&tabType=corp` },
];
export const NAVER_HUB_NEWS_URL = "https://naverapihub.apigw.ntruss.com/search/v1/news";
/** 분야마다 외부 호출 제한 시간 — 넘으면 그 분야만 「오류」. */
export const RESEARCH_TIMEOUT_MS = 8000;
/** 국민연금 — 업체명만으로 찾으면 7~10초(사업자번호 앞 6자리를 함께 주면 0.4초, 2026-12-01 실측). */
export const NPS_TIMEOUT_MS = 15000;
/** 뉴스 한 분야에 보이는 건수. */
export const RESEARCH_NEWS_COUNT = 10;
/** 뉴스 후보 수(네이버 한 번에 최대 100) — 이 안에서 제목에 말이 든 기사만 고른다. */
export const RESEARCH_NEWS_POOL = 100;
/** 미팅 주제 칸(이 회사·정부 시각·원가 부담·위험 신호·여론·소비자·지역이슈)마다 보이는 건수 · 이보다 적으면 넓혀 찾는 기준. */
export const RESEARCH_TOPIC_COUNT = 5;
export const RESEARCH_TOPIC_MIN = 3;

/**
 * 미팅 재료 뉴스 주제(belie 2026-12-03 「정부 시각·원자재·인건비·범죄·국민의식」) — 칸마다 「업종 말 + 찾는 말」로 따로 찾고,
 * 제목에 업종 말과 고르는 말 하나가 함께 든 국내 기사만 남긴다. 고르는 말은 운영 실측으로 다듬는다:
 * 맨 「지원」은 회사 사회공헌·수출 지원 기사를 정부 칸에 끌어와서 「지원사업」으로만 센다(2026-12-03).
 */
export const NEWS_TOPICS: Readonly<Record<ResearchNewsTopic, { search: readonly string[]; hits: readonly string[] }>> = {
  policyNews: {
    search: ["정부 정책", "규제"],
    hits: ["정부", "정책", "규제", "부처", "법안", "개정", "시행령", "제도", "국회", "장관", "지원사업", "지자체", "샌드박스",
      "산업부", "산업통상", "중기부", "중소벤처기업부", "고용부", "노동부", "국토부", "환경부", "농식품부", "식약처", "공정위", "기재부"],
  },
  costNews: {
    search: ["원자재 가격", "인건비"],
    // 맨 「원자재」는 「원자재 조달 통합」 같은 회사 소식을 끌어와서 값·가격이 붙은 말로만 센다(2026-12-03).
    hits: ["원가", "원자재값", "원자재가", "원료값", "단가", "가격", "물가", "인건비", "최저임금", "임금", "인력난", "구인난"],
  },
  riskNews: {
    search: ["적발", "사기", "사고"],
    hits: ["적발", "사기", "범죄", "사고", "단속", "위반", "검찰", "경찰", "구속", "송치", "기소", "피해", "과징금", "벌금", "중대재해", "화재"],
  },
  opinionNews: {
    search: ["소비자", "트렌드"],
    hits: ["소비자", "인식", "설문", "조사", "트렌드", "선호", "여론", "불만", "민원", "주의보"],
  },
};

/**
 * 칸이 RESEARCH_TOPIC_MIN 건이 안 되면 넓혀 찾는 윗말 — 업종 글에 맞는 말이 먼저, 없으면 대분류.
 * 금속 가공 인건비는 업종 말로 1건, 「뿌리산업」으로 45건(2026-12-03 운영 실측).
 */
export const NEWS_WIDER_BY_TEXT: readonly { test: RegExp; word: string }[] = [
  { test: /금속|주조|금형|용접|도금|표면\s*처리|열처리|단조|프레스|사출|소성\s*가공/, word: "뿌리산업" },
];
export const NEWS_WIDER_BY_INDUSTRY: Readonly<Record<string, string>> = {
  제조업: "제조업", 건설업: "건설업", 운수업: "물류", 도소매업: "소상공인", "음식·숙박업": "외식업", 정보통신: "소프트웨어", "그 밖의 서비스업": "소상공인",
};

/**
 * 지역이슈(belie 2026-12-03 「지역이슈도 같은 방식으로 좁혀줘」) — 제목에 지역 말 + 업종 말이 든 기사가 3건이 안 되면
 * 「지역 + 윗말」「지역 + 찾는 말」로 다시 찾아, 제목에 지역 말과 윗말·고르는 말 하나가 든 지역 경제 기사로 채운다.
 * 시·도만 고르면 그 이름으로 찾되, 「경기」(경기 침체)·「세종」(세종대왕)은 헷갈려 긴 이름으로.
 */
export const REGION_NEWS_SEARCH: readonly string[] = ["기업", "경제"];
export const REGION_NEWS_HITS: readonly string[] = ["산업단지", "산단", "기업", "소상공인", "경제", "일자리", "상권", "공장"];
export const REGION_NEWS_SIDO_WORD: Readonly<Record<string, string>> = { 경기: "경기도", 세종: "세종시" };

/**
 * 해외 소식 — 제목에 나라·해외·글로벌이 든 기사는 미팅 재료가 아니라 뺀다(belie 2026-12-03 「국외 정보는 의미 없다」).
 * 한자 약칭(美·中·日 …)은 「中企(중소기업)」「中小」와 숫자 뒤 「日(날짜)」를 빼고 센다. 「중동」은 부천·대구 동네 이름이라 넣지 않는다.
 * 「이 회사」 칸은 거르지 않는다(그 회사의 해외 진출은 재료).
 */
export const FOREIGN_TITLE =
  /해외|글로벌|미국|중국|일본|베트남|인도네시아|태국|필리핀|말레이시아|싱가포르|대만|홍콩|유럽|독일|영국|프랑스|이탈리아|스페인|캐나다|호주|러시아|우크라이나|멕시코|브라질|사우디|아프리카|EU(?![A-Za-z])|(?<![0-9])[美日英獨佛]|中(?![企小])/;
/**
 * 같은 사건 기사 — 제목 두 글자 묶음이 이만큼 겹치면 언론사만 다른 같은 기사로 보고 최근 것 하나만 남긴다.
 * 2026-12-03 운영 제목 실측: 같은 기사 12쌍 중 10쌍이 0.38 이상, 다른 기사 7쌍은 모두 0.32 이하(부산·충남 소방점검처럼 닮은 다른 사건).
 */
export const NEWS_SAME_STORY = 0.35;
/**
 * 날짜가 가까운 같은 사건 — NEWS_NEAR_DAYS 일 안의 두 기사는 검색어(고른 제목에 다 든 말)를 뺀 제목 겹침이 NEWS_SAME_STORY_NEAR 이상이거나
 * 같은 숫자(33곳·124억·7개사)가 들면 같은 사건. 2026-12-04 운영 제목 실측(검색어 뺌): 같은 무렵 같은 사건 11쌍 중 8쌍이 0.17~0.27, 나머지 중 2쌍은 같은 숫자,
 * 같은 무렵 다른 기사 7쌍은 0~0.14 — 0.35 하나로는 「경기도 대형 베이커리 33곳 적발」이 한 칸에 4번 남았다.
 */
export const NEWS_NEAR_DAYS = 2;
export const NEWS_SAME_STORY_NEAR = 0.15;
/** 미팅 주제 칸·지역이슈는 이보다 오래된 기사(일)를 뺀다 — 2026-12-04 운영 실측: 여론 칸에 2014·2016년, 지역이슈에 2016~2018년 기사. */
export const RESEARCH_TOPIC_MAX_DAYS = 365;
/** 같은 검색어 뉴스 재사용 시간(초) — 저장 대신 짧은 캐시. */
export const RESEARCH_NEWS_REVALIDATE = 600;
