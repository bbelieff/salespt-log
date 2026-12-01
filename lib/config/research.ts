/**
 * Layer: config — 맞춤검색엔진 외부 출처 주소(2026-11-30). 키 이름·값은 repo 가 환경변수에서 읽는다(VPS .env 전용).
 * - 국세청 사업자등록 상태조회: data.go.kr 15081808, POST, serviceKey 는 querystring.
 * - 공공데이터포털 키 하나(DATA_GO_KR_SERVICE_KEY)로 국세청·국민연금을 함께 쓴다(서비스마다 활용신청만 따로).
 * - NAVER API HUB 뉴스 검색: 네이버클라우드, 하루 25,000회. 기존 네이버 개발자센터 키는 못 쓴다.
 */
export const NTS_STATUS_URL = "https://api.odcloud.kr/api/nts-businessman/v1/status";
/** 국민연금공단 가입 사업장 내역(data.go.kr 3046071) — 같은 공공데이터포털 키. 법인 3인 이상·개인 10인 이상만 공개. */
export const NPS_WORKPLACE_URL = "https://apis.data.go.kr/B552015/NpsBplcInfoInqireServiceV2";
/** 기업정보 바로가기 — 그 업체 이름의 검색 결과로 이동만 한다(서버는 이 사이트를 부르지 않는다). */
export const COMPANY_SEARCH_LINKS: readonly { label: string; url: (name: string) => string }[] = [
  { label: "사람인", url: (n) => `https://www.saramin.co.kr/zf_user/search/company?searchword=${encodeURIComponent(n)}` },
  { label: "잡코리아", url: (n) => `https://www.jobkorea.co.kr/Search/?stext=${encodeURIComponent(n)}&tabType=corp` },
];
export const NAVER_HUB_NEWS_URL = "https://naverapihub.apigw.ntruss.com/search/v1/news";
/** 사업자번호 웹문서 검색 — 네이버(API HUB, 뉴스와 같은 키) · 다음(카카오 검색 API, KAKAO_REST_API_KEY). 구글 공식 API 는 신규 가입 불가·2027 종료. */
export const NAVER_HUB_WEB_URL = "https://naverapihub.apigw.ntruss.com/search/v1/webkr";
export const KAKAO_WEB_URL = "https://dapi.kakao.com/v2/search/web";
/** 포털마다 웹문서 건수. */
export const RESEARCH_WEB_COUNT = 5;
/** 분야마다 외부 호출 제한 시간 — 넘으면 그 분야만 「오류」. */
export const RESEARCH_TIMEOUT_MS = 8000;
/** 국민연금 — 업체명만으로 찾으면 7~10초(사업자번호 앞 6자리를 함께 주면 0.4초, 2026-12-01 실측). */
export const NPS_TIMEOUT_MS = 15000;
/** 뉴스 한 분야에 보이는 건수. */
export const RESEARCH_NEWS_COUNT = 10;
/** 업종이슈 후보 수(네이버 한 번에 최대 100) — 이 안에서 아이템이 제목·요약에 든 기사만 고른다. */
export const RESEARCH_NEWS_POOL = 100;
/** 같은 검색어 뉴스 재사용 시간(초) — 저장 대신 짧은 캐시. */
export const RESEARCH_NEWS_REVALIDATE = 600;
