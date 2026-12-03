/**
 * Layer: service — 맞춤검색엔진(2026-11-30 1단계). 분야 하나씩 계산한다 — 화면이 분야마다 따로 부르고 따로 그린다.
 * 사업자정보 = 국세청 상태조회 + 국민연금 사업장 + 채용사이트 바로가기 · 뉴스 = NAVER 뉴스(출처 결과 그대로, 미팅 주제 칸마다) · 공고 = 정책자금뉴스 피드 × 기존 판정.
 * 저장 없음. 키가 없거나 외부가 실패하면 그 분야만 멈춘다.
 */
import { readNtsStatus } from "@/repo/nts-business";
import { readNpsDetail, searchNpsWorkplaces } from "@/repo/nps-workplace";
import { searchNaverNews, type NaverNews } from "@/repo/naver-news";
import { readPolicyNewsDays } from "@/repo/policy-news";
import { mergeAnnouncements } from "@/lib/analytics/policy-announcement";
import { bizDigits, companyCore, companyLinks, companyNewsWord, entityFromBizNo, industryNewsPlan, isValidBizNo, newsItem, pickHeadlines, pickTopicNews, pickWorkplaces, regionNewsPlan, researchGrants, toWorkplace, topicNewsPlan, topicNewsSince, type NewsPick } from "@/lib/analytics/research";
import { RESEARCH_NEWS_COUNT, RESEARCH_NEWS_POOL, RESEARCH_TOPIC_COUNT, RESEARCH_TOPIC_MIN } from "@/config/research";
import type { ResearchBusiness, ResearchFetch, ResearchGrants, ResearchNews, ResearchNewsItem, ResearchNewsFetch, ResearchNewsTopic, ResearchNps, ResearchNts, ResearchQuery } from "@/types/research";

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

/** 사업자정보 = 국세청(사업자번호) + 국민연금(업체명) + 채용사이트 바로가기. 둘 다 없으면 no_input. */
export async function researchBusiness(q: ResearchQuery): Promise<ResearchBusiness> {
  const digits = bizDigits(q.bizNo);
  const name = companyCore(q.company);
  if (!digits && !name) return { status: "no_input" };
  const [nts, nps] = await Promise.all([ntsPart(digits), npsPart(name, digits)]);
  return { status: "ok", nts, nps, links: companyLinks(q.company) };
}

const sim = (query: string) => searchNaverNews(query, fetch, "sim", RESEARCH_NEWS_POOL);

/** 검색어 여러 개를 함께 — 하나라도 받으면 받은 것만 모은다. 모두 키 없음이면 no_key, 받은 게 없으면 error. */
async function simMany(queries: readonly string[]): Promise<{ kind: "no_key" } | { kind: "error" } | { kind: "ok"; total: number; items: ResearchNewsItem[] }> {
  const rs: NaverNews[] = await Promise.all(queries.map(sim));
  const ok = rs.filter((r): r is Extract<NaverNews, { kind: "ok" }> => r.kind === "ok");
  if (ok.length === 0) return rs.every((r) => r.kind === "no_key") ? { kind: "no_key" } : { kind: "error" };
  return { kind: "ok", total: ok.reduce((n, r) => n + r.total, 0), items: ok.flatMap((r) => r.items.map(newsItem)) };
}

/** 이 회사 = 상호로 찾아 제목에 상호가 든 기사만, 최근 것부터 5건. 해외 소식도 남긴다(그 회사의 해외 진출은 재료). */
async function companyNews(q: ResearchQuery): Promise<ResearchNews> {
  const word = companyNewsWord(q);
  if (!word) return { status: "no_input" };
  const r = await simMany([word]);
  if (r.kind !== "ok") return { status: r.kind };
  return { status: "ok", query: word, total: r.total, items: pickHeadlines(r.items, word, [], RESEARCH_TOPIC_COUNT, [], true) };
}

/**
 * 제목으로 고르는 칸 = 찾는 말마다 정확도순 100건 → 최근 1년(topicNewsSince) 중 제목으로 고른 국내 기사, 최근 것부터 5건(같은 사건은 하나).
 * 3건이 안 되면 wider 로 한 번 더 찾아 채운다(fill) — 실패하면 있는 것만.
 */
async function headlineNews(main: NewsPick, wider: NewsPick | null, today: string): Promise<ResearchNews> {
  const since = topicNewsSince(today);
  const recent = (xs: ResearchNewsItem[]) => xs.filter((i) => i.date >= since);
  const r = await simMany(main.queries);
  if (r.kind !== "ok") return { status: r.kind };
  const items = pickHeadlines(recent(r.items), main.word, main.hits, RESEARCH_TOPIC_COUNT);
  const base = { status: "ok" as const, query: main.queries.join(" · "), total: r.total, items };
  if (items.length >= RESEARCH_TOPIC_MIN || !wider) return base;
  const w = await simMany(wider.queries);
  if (w.kind !== "ok") return base;
  const more = pickHeadlines(recent(w.items), wider.word, wider.hits, RESEARCH_TOPIC_COUNT - items.length, items);
  return more.length > 0 ? { ...base, fill: { query: wider.queries.join(" · "), items: more } } : base;
}

/** 주제 칸(정부 시각·원가 부담·위험 신호·여론·소비자) = 「업종 말 + 찾는 말」, 제목에 업종 말 + 고르는 말. 모자라면 윗말(뿌리산업·외식업 …)로 같은 찾는 말. */
async function topicNews(q: ResearchQuery, topic: ResearchNewsTopic, today: string): Promise<ResearchNews> {
  const plan = topicNewsPlan(q, topic);
  if (!plan) return { status: "no_input" };
  return headlineNews({ word: plan.word, hits: plan.hits, queries: plan.queries }, plan.wider && { word: plan.wider.word, hits: plan.hits, queries: plan.wider.queries }, today);
}

/**
 * 업계 동향 = 정확도순 후보 100건에서 아이템(없으면 업종)이 제목 → 요약에 든 기사만, 단계마다 최근 것부터(pickTopicNews).
 * 10건이 안 되면 업종 말로 한 번 더 찾아 같은 방식으로 채운다(fill) — 채우기가 실패하면 아이템 기사만.
 */
async function industryNews(q: ResearchQuery): Promise<ResearchNews> {
  const plan = industryNewsPlan(q);
  if (!plan) return { status: "no_input" };
  const r = await sim(plan.query);
  if (r.kind === "no_key") return { status: "no_key" };
  if (r.kind === "error") return { status: "error" };
  const items = pickTopicNews(r.items.map(newsItem), plan.phrase, RESEARCH_NEWS_COUNT);
  const base = { status: "ok" as const, query: plan.query, total: r.total, items };
  if (items.length >= RESEARCH_NEWS_COUNT || !plan.fill) return base;
  const f = await sim(plan.fill.query);
  if (f.kind !== "ok") return base;
  const more = pickTopicNews(f.items.map(newsItem), plan.fill.phrase, RESEARCH_NEWS_COUNT - items.length, items);
  return more.length > 0 ? { ...base, fill: { query: plan.fill.query, items: more } } : base;
}

/** 지역이슈 = 제목에 지역 말 + 업종 말, 모자라면 지역 말 + 윗말·지역 경제 말(regionNewsPlan). 옛 최신순 10건은 제목에 지역이 없는 기사가 잦았다. */
async function regionNews(q: ResearchQuery, today: string): Promise<ResearchNews> {
  const plan = regionNewsPlan(q);
  return plan ? headlineNews(plan.main, plan.wider, today) : { status: "no_input" };
}

export async function researchNews(q: ResearchQuery, kind: ResearchNewsFetch, today: string): Promise<ResearchNews> {
  switch (kind) {
    case "companyNews": return companyNews(q);
    case "industryNews": return industryNews(q);
    case "regionNews": return regionNews(q, today);
    default: return topicNews(q, kind, today);
  }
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
    case "grants": return researchGrantsFor(q, today);
    default: return researchNews(q, fetchKind, today);
  }
}
