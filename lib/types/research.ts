/**
 * Layer: types — 맞춤검색엔진(업무도구, 2026-11-30 1단계). 계획: docs/plans/active/research-engine.md.
 * 검색 조건 하나로 분야마다 따로 부른다. 결과는 저장하지 않는다(뉴스는 출처 결과 그대로 보여 주기만).
 * 뉴스는 미팅 재료 주제별 칸(belie 2026-12-03) — 이 회사 · 업계 동향 · 정부 시각 · 원가 부담 · 위험 신호 · 여론·소비자 · 지역이슈.
 */
import { z } from "zod";

const str = (max: number) => z.string().trim().max(max).default("");

/** 업종 말 + 주제 말로 찾는 뉴스 칸 — 찾는 말·고르는 말은 lib/config/research.ts NEWS_TOPICS. */
export const RESEARCH_NEWS_TOPICS = ["policyNews", "costNews", "riskNews", "opinionNews"] as const;
export type ResearchNewsTopic = (typeof RESEARCH_NEWS_TOPICS)[number];

/** 결과 분야 — 화면 순서 고정. 공고 세 분야(local·national·funds)는 한 번에 계산해 온다. */
export const RESEARCH_DOMAINS = ["business", "companyNews", "industryNews", ...RESEARCH_NEWS_TOPICS, "regionNews", "local", "national", "funds"] as const;
export type ResearchDomain = (typeof RESEARCH_DOMAINS)[number];
/** 서버에 묻는 단위 — 뉴스는 칸마다 한 번, 공고 세 분야는 grants 한 번. */
export const ResearchFetch = z.enum(["business", "companyNews", "industryNews", "policyNews", "costNews", "riskNews", "opinionNews", "regionNews", "grants"]);
export type ResearchFetch = z.infer<typeof ResearchFetch>;
export type ResearchNewsFetch = Exclude<ResearchFetch, "business" | "grants">;

export const ResearchEntity = z.enum(["", "개인", "법인"]);
export type ResearchEntity = z.infer<typeof ResearchEntity>;

/**
 * 검색 조건. profile = DB에서 불러온 업체정보 중 공고 판정에 쓰는 글(개업일·직원 수·특성 등) — 화면 칸에는 없고 판정에만 쓴다.
 * 칸 이름은 CompanyInfo 키 그대로(lib/analytics/grant-match.ts GrantMatchCompany).
 */
export const ResearchQuery = z.object({
  company: str(100),
  bizNo: str(20),
  sido: str(20),
  sigungu: str(30),
  /** 대분류(lib/analytics/company-grant.ts 대분류_목록) — 빈 글이면 industryText 에서 계산. */
  industry: str(20),
  industryText: str(100),
  /** 아이템(업체정보 「아이템」 = 주생산품목) — 있으면 업계 동향 뉴스를 이 말로 찾는다. */
  item: str(60),
  sales: str(60),
  credit: str(60),
  entity: ResearchEntity.default(""),
  keywords: z.array(z.string().trim().min(1).max(30)).max(8).default([]),
  profile: z.record(z.string().max(40), z.string().max(2000)).default({}),
});
export type ResearchQuery = z.infer<typeof ResearchQuery>;

export const ResearchRequest = z.object({ fetch: ResearchFetch, query: ResearchQuery });
export type ResearchRequest = z.infer<typeof ResearchRequest>;

/** 키 없음·잘못된 입력·외부 오류 — 분야 하나만 멈추고 나머지는 돈다. */
export type ResearchMiss = { status: "no_key" } | { status: "no_input" } | { status: "error" };

/** 국세청 사업자등록 상태(사업자번호가 있을 때). */
export type ResearchNts =
  | ResearchMiss
  | { status: "invalid" }
  | { status: "not_found" }
  | { status: "ok"; bizNo: string; state: string; taxType: string; closedAt: string; entityGuess: ResearchEntity };

/** 국민연금 가입 사업장(업체명으로, 개인·법인 구분 없이). 공개 범위 = 법인 3인 이상·개인 10인 이상. */
export interface ResearchWorkplace {
  name: string;
  kind: ResearchEntity;
  industry: string;
  members: number | null;
  registeredAt: string;
  address: string;
  active: boolean;
  dataMonth: string;
}
export type ResearchNps = ResearchMiss | { status: "ok"; items: ResearchWorkplace[] };

/** 채용사이트 등 기업정보 바로가기(검색 결과 페이지로 이동만 — 서버가 긁어 오지 않는다). */
export interface ResearchLink { label: string; url: string }

/**
 * 사업자정보 = 국세청 + 국민연금 + 바로가기. 업체명·사업자번호가 둘 다 없으면 no_input.
 * 사업자번호 웹문서 검색(네이버·다음)은 뺐다 — 사업자 조회 목록·앱 마켓·영문 해외 문서만 잡혔다(2026-12-03 실측 60건 중 회사 관련 3건).
 */
export type ResearchBusiness = ResearchMiss | { status: "ok"; nts: ResearchNts; nps: ResearchNps; links: ResearchLink[] };

export interface ResearchNewsItem {
  title: string;
  source: string;
  date: string;
  summary: string;
  link: string;
}
/** 칸이 모자랄 때 넓혀 찾아 채운 기사(query = 넓힌 검색어) — 업계 동향은 아이템 → 업종, 주제 칸은 업종 → 윗말(뿌리산업·외식업 …). */
export interface ResearchNewsFill { query: string; items: ResearchNewsItem[] }
export type ResearchNews = ResearchMiss | { status: "ok"; query: string; total: number; items: ResearchNewsItem[]; fill?: ResearchNewsFill };

export interface ResearchGrantItem {
  id: string;
  title: string;
  agency: string;
  regionText: string;
  kind: string;
  maxAmount: string;
  target: string;
  rate: string;
  apply: string;
  deadlineText: string;
  deadlineDate: string;
  verdict: "match" | "check";
  reasons: string[];
  urgent: boolean;
  link: string;
}
export interface ResearchGrantList {
  items: ResearchGrantItem[];
  /** 키워드를 빼면 나오는 맞음·확인 필요 수(키워드 때문에 줄었을 때만 의미). */
  withoutKeywords: number;
}
export type ResearchGrants =
  | ResearchMiss
  | { status: "ok"; local: ResearchGrantList; national: ResearchGrantList; funds: ResearchGrantList };
