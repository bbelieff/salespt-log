/**
 * Layer: types — 맞춤검색엔진(업무도구, 2026-11-30 1단계). 계획: docs/plans/active/research-engine.md.
 * 검색 조건 하나로 여섯 분야를 따로 부른다. 결과는 저장하지 않는다(뉴스는 출처 결과 그대로 보여 주기만).
 */
import { z } from "zod";

const str = (max: number) => z.string().trim().max(max).default("");

/** 결과 분야 — 화면 순서 고정. 공고 세 분야(local·national·funds)는 한 번에 계산해 온다. */
export const RESEARCH_DOMAINS = ["business", "industryNews", "regionNews", "local", "national", "funds"] as const;
export type ResearchDomain = (typeof RESEARCH_DOMAINS)[number];
/** 서버에 묻는 단위 — 공고 세 분야는 grants 한 번. */
export const ResearchFetch = z.enum(["business", "industryNews", "regionNews", "grants"]);
export type ResearchFetch = z.infer<typeof ResearchFetch>;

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
  /** 아이템(업체정보 「아이템」 = 주생산품목) — 있으면 업종이슈 뉴스를 이 말로 찾는다. */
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

/** 사업자번호 웹문서 검색 한 줄(포털이 준 순서·내용 그대로). */
export interface ResearchWebItem { title: string; source: string; summary: string; link: string }
export type ResearchWeb = ResearchMiss | { status: "ok"; query: string; items: ResearchWebItem[] };

/** 사업자정보 = 국세청 + 국민연금 + 사업자번호 웹검색(네이버·다음) + 바로가기. 업체명·사업자번호가 둘 다 없으면 no_input. */
export type ResearchBusiness = ResearchMiss | { status: "ok"; nts: ResearchNts; nps: ResearchNps; web: { naver: ResearchWeb; daum: ResearchWeb }; links: ResearchLink[] };

export interface ResearchNewsItem {
  title: string;
  source: string;
  date: string;
  summary: string;
  link: string;
}
/** 업종이슈가 아이템 기사로 모자랄 때 업종 말로 넓혀 찾아 채운 기사(query = 넓힌 검색어). */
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
