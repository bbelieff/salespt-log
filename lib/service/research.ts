/**
 * Layer: service — 맞춤검색엔진(2026-11-30 1단계). 분야 하나씩 계산한다 — 화면이 분야마다 따로 부르고 따로 그린다.
 * 사업자정보 = 국세청 상태조회 + 국민연금 사업장 + 채용사이트 바로가기 · 업종/지역이슈 = NAVER 뉴스(출처 결과 그대로) · 공고 = 정책자금뉴스 피드 × 기존 판정.
 * 저장 없음. 키가 없거나 외부가 실패하면 그 분야만 멈춘다.
 */
import { readNtsStatus } from "@/repo/nts-business";
import { readNpsDetail, searchNpsWorkplaces } from "@/repo/nps-workplace";
import { searchNaverNews } from "@/repo/naver-news";
import { searchDaumWeb, searchNaverWeb, type WebResult } from "@/repo/web-search";
import { readPolicyNewsDays } from "@/repo/policy-news";
import { mergeAnnouncements } from "@/lib/analytics/policy-announcement";
import { bizDigits, companyCore, companyLinks, entityFromBizNo, formatBizNo, industryNewsPlan, isValidBizNo, newsItem, newsQueries, pickTopicNews, pickWorkplaces, researchGrants, toWorkplace, webItem } from "@/lib/analytics/research";
import { RESEARCH_NEWS_COUNT, RESEARCH_NEWS_POOL } from "@/config/research";
import type { ResearchBusiness, ResearchFetch, ResearchGrants, ResearchNews, ResearchNps, ResearchNts, ResearchQuery, ResearchWeb } from "@/types/research";

async function ntsPart(digits: string): Promise<ResearchNts> {
  if (!digits) return { status: "no_input" };
  if (!isValidBizNo(digits)) return { status: "invalid" };
  const r = await readNtsStatus(digits);
  if (r.kind === "no_key") return { status: "no_key" };
  if (r.kind === "error") return { status: "error" };
  if (r.kind === "not_found") return { status: "not_found" };
  return { status: "ok", bizNo: digits, state: r.state, taxType: r.taxType, closedAt: r.closedAt, entityGuess: entityFromBizNo(digits) };
}

/**
 * 국민연금 — 업체명으로(개인·법인 구분 없이). 사업자번호가 맞으면 앞 6자리로 좁혀 찾는다
 * (이름만이면 7~10초에 다른 회사까지 잔뜩, 함께 주면 0.4초에 그 사업자만 — 2026-12-01 실측).
 */
async function npsPart(name: string, digits: string): Promise<ResearchNps> {
  if (!name) return { status: "no_input" };
  const r = await searchNpsWorkplaces(name, isValidBizNo(digits) ? digits.slice(0, 6) : "");
  if (r.kind === "no_key") return { status: "no_key" };
  if (r.kind === "error") return { status: "error" };
  const picked = pickWorkplaces(r.items, digits);
  const details = await Promise.all(picked.map((b) => readNpsDetail(b.seq)));
  return { status: "ok", items: picked.map((b, i) => toWorkplace(b, details[i] ?? null)) };
}

function webPart(r: WebResult, query: string): ResearchWeb {
  if (r.kind === "no_key") return { status: "no_key" };
  if (r.kind === "error") return { status: "error" };
  return { status: "ok", query, items: r.items.map(webItem) };
}

/** 사업자번호(000-00-00000 모양)로 네이버·다음 웹문서 — 채용·기업정보 페이지가 잡힌다. 검증식이 틀리면 부르지 않는다. */
async function webParts(digits: string): Promise<{ naver: ResearchWeb; daum: ResearchWeb }> {
  if (!digits || !isValidBizNo(digits)) return { naver: { status: "no_input" }, daum: { status: "no_input" } };
  const query = formatBizNo(digits);
  const [naver, daum] = await Promise.all([searchNaverWeb(query), searchDaumWeb(query)]);
  return { naver: webPart(naver, query), daum: webPart(daum, query) };
}

/** 사업자정보 = 국세청(사업자번호) + 국민연금(업체명) + 사업자번호 웹검색(네이버·다음) + 채용사이트 바로가기. 둘 다 없으면 no_input. */
export async function researchBusiness(q: ResearchQuery): Promise<ResearchBusiness> {
  const digits = bizDigits(q.bizNo);
  const name = companyCore(q.company);
  if (!digits && !name) return { status: "no_input" };
  const [nts, nps, web] = await Promise.all([ntsPart(digits), npsPart(name, digits), webParts(digits)]);
  return { status: "ok", nts, nps, web, links: companyLinks(q.company) };
}

/**
 * 업종이슈 = 정확도순 후보 100건에서 아이템(없으면 업종)이 제목 → 요약에 든 기사만, 단계마다 최근 것부터(pickTopicNews).
 * 10건이 안 되면 업종 말로 한 번 더 찾아 같은 방식으로 채운다(fill) — 채우기가 실패하면 아이템 기사만.
 */
async function industryNews(q: ResearchQuery): Promise<ResearchNews> {
  const plan = industryNewsPlan(q);
  if (!plan) return { status: "no_input" };
  const r = await searchNaverNews(plan.query, fetch, "sim", RESEARCH_NEWS_POOL);
  if (r.kind === "no_key") return { status: "no_key" };
  if (r.kind === "error") return { status: "error" };
  const items = pickTopicNews(r.items.map(newsItem), plan.phrase, RESEARCH_NEWS_COUNT);
  const base = { status: "ok" as const, query: plan.query, total: r.total, items };
  if (items.length >= RESEARCH_NEWS_COUNT || !plan.fill) return base;
  const f = await searchNaverNews(plan.fill.query, fetch, "sim", RESEARCH_NEWS_POOL);
  if (f.kind !== "ok") return base;
  const more = pickTopicNews(f.items.map(newsItem), plan.fill.phrase, RESEARCH_NEWS_COUNT - items.length, new Set(items.map((i) => i.link)));
  return more.length > 0 ? { ...base, fill: { query: plan.fill.query, items: more } } : base;
}

/** 업종이슈 = industryNews · 지역이슈 = 최신순 10건 그대로(지역 소식은 새것이 중요). */
export async function researchNews(q: ResearchQuery, scope: "industry" | "region"): Promise<ResearchNews> {
  if (scope === "industry") return industryNews(q);
  const query = newsQueries(q).region;
  if (!query) return { status: "no_input" };
  const r = await searchNaverNews(query, fetch, "date");
  if (r.kind === "no_key") return { status: "no_key" };
  if (r.kind === "error") return { status: "error" };
  return { status: "ok", query, total: r.total, items: r.items.map(newsItem) };
}

/** 최근 14게시일 피드(30분 캐시) × 검색 조건. 피드를 못 받으면 오류. */
export async function researchGrantsFor(q: ResearchQuery, today: string): Promise<ResearchGrants> {
  const days = await readPolicyNewsDays(14);
  if (days.length === 0) return { status: "error" };
  return { status: "ok", ...researchGrants(mergeAnnouncements(days), q, today) };
}

export async function runResearch(fetchKind: ResearchFetch, q: ResearchQuery, today: string): Promise<ResearchBusiness | ResearchNews | ResearchGrants> {
  switch (fetchKind) {
    case "business": return researchBusiness(q);
    case "industryNews": return researchNews(q, "industry");
    case "regionNews": return researchNews(q, "region");
    case "grants": return researchGrantsFor(q, today);
  }
}
