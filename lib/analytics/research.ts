/**
 * Layer: analytics(순수) — 맞춤검색엔진(2026-11-30 1단계). 계획: docs/plans/active/research-engine.md.
 * 사업자번호 검사·개인/법인 추정 · 뉴스 검색어·기사 고르기(미팅 주제 칸) · 공고 분류(지자체/정부/정책자금)·키워드 거르기·정렬 · 기록된 업체정보 → 검색 조건.
 * 공고 판정은 lib/analytics/grant-match.ts matchAnnouncement 그대로(안 맞음은 뺀다). 저장 없음.
 */
import { deriveIndustry, grantProfile, 대분류_목록 } from "@/lib/analytics/company-grant";
import { annualSalesMillion, birthYear, matchAnnouncement, wonToMillion, type GrantMatchCompany } from "@/lib/analytics/grant-match";
import { isClosed, type PolicyAnnouncement } from "@/lib/analytics/policy-announcement";
import { COMPANY_SEARCH_LINKS, FOREIGN_TITLE, NEWS_NEAR_DAYS, NEWS_SAME_STORY, NEWS_SAME_STORY_NEAR, NEWS_TOPICS, RESEARCH_TOPIC_MAX_DAYS, NEWS_WIDER_BY_INDUSTRY, NEWS_WIDER_BY_TEXT, REGION_NEWS_HITS, REGION_NEWS_SEARCH, REGION_NEWS_SIDO_WORD } from "@/config/research";
import type { ResearchEntity, ResearchGrantItem, ResearchGrantList, ResearchLink, ResearchNewsItem, ResearchNewsTopic, ResearchQuery, ResearchWorkplace } from "@/types/research";

// ── 사업자번호 ───────────────────────────────────────────
export const bizDigits = (text = ""): string => String(text).replace(/\D/g, "");

/** 국세청 검증식(가중치 1,3,7,1,3,7,1,3,5 + 9번째×5 의 십의 자리). */
export function isValidBizNo(text = ""): boolean {
  const d = bizDigits(text);
  if (d.length !== 10) return false;
  const w = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(d[i]) * w[i]!;
  sum += Math.floor((Number(d[8]) * 5) / 10);
  return (10 - (sum % 10)) % 10 === Number(d[9]);
}

export function formatBizNo(text = ""): string {
  const d = bizDigits(text);
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : String(text).trim();
}

/** 가운데 두 자리 81~88 = 법인, 그 밖 = 개인. 10자리가 아니면 "". */
export function entityFromBizNo(text = ""): ResearchEntity {
  const d = bizDigits(text);
  if (d.length !== 10) return "";
  const mid = Number(d.slice(3, 5));
  return mid >= 81 && mid <= 88 ? "법인" : "개인";
}

// ── 기업정보(국민연금 사업장·바로가기) ─────────────────────
/** 검색용 상호 — (주)·㈜·주식회사·유한회사·공백을 뗀다. 「예시정밀(주)」 → 「예시정밀」. */
export function companyCore(name = ""): string {
  return String(name).replace(/\(\s*(주|유|합|사)\s*\)|㈜|주식회사|유한회사|합자회사|사단법인/g, "").replace(/\s+/g, "").trim();
}

export function companyLinks(name = ""): ResearchLink[] {
  const core = companyCore(name);
  return core ? COMPANY_SEARCH_LINKS.map((l) => ({ label: l.label, url: l.url(core) })) : [];
}

const ymdDash = (t = "") => (/^\d{8}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}` : t);
const ymDash = (t = "") => (/^\d{6}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4)}` : t);

interface NpsBasicLike { seq: string; wkplNm: string; bzowrRgstNo: string; wkplStylDvcd: string; wkplJnngStcd: string; wkplRoadNmDtlAddr: string; dataCrtYm: string }
/**
 * 사업자번호 앞 6자리가 같은 곳 → 가입 중 → 최근 자료 순으로 최대 3곳.
 * 같은 사업장(이름·번호·주소)은 달마다 식별번호가 새로 붙어 여러 줄로 온다 — 가장 최근 달 하나만(2026-12-01 운영 실측).
 */
export function pickWorkplaces<T extends NpsBasicLike>(items: readonly T[], bizNo = ""): T[] {
  const head = bizDigits(bizNo).slice(0, 6);
  const latest = new Map<string, T>();
  for (const x of items) {
    if (!x.seq) continue;
    const k = `${x.wkplNm}|${x.bzowrRgstNo}|${x.wkplRoadNmDtlAddr}`;
    const cur = latest.get(k);
    if (!cur || x.dataCrtYm > cur.dataCrtYm) latest.set(k, x);
  }
  const rank = (x: T) => (head && x.bzowrRgstNo.startsWith(head) ? 0 : 2) + (x.wkplJnngStcd === "1" ? 0 : 1);
  return [...latest.values()].sort((a, b) => rank(a) - rank(b) || b.dataCrtYm.localeCompare(a.dataCrtYm)).slice(0, 3);
}

export function toWorkplace(b: NpsBasicLike, d: { jnngpCnt: string; vldtVlKrnNm: string; adptDt: string; wkplRoadNmDtlAddr: string } | null): ResearchWorkplace {
  const n = Number(d?.jnngpCnt ?? "");
  return {
    name: b.wkplNm,
    kind: b.wkplStylDvcd === "1" ? "법인" : b.wkplStylDvcd === "2" ? "개인" : "",
    industry: d?.vldtVlKrnNm ?? "",
    members: d && d.jnngpCnt !== "" && Number.isFinite(n) ? n : null,
    registeredAt: ymdDash(d?.adptDt ?? ""),
    address: d?.wkplRoadNmDtlAddr || b.wkplRoadNmDtlAddr,
    active: b.wkplJnngStcd !== "2",
    dataMonth: ymDash(b.dataCrtYm),
  };
}

// ── 매출 ─────────────────────────────────────────────────
/** 「18억」「1억 4천만」「1,800(백만)」「1800000000」 → 백만원. 못 읽으면 null. */
export function salesToMillion(text = ""): number | null {
  const t = String(text).replace(/,/g, "").trim();
  if (!t) return null;
  const unit = t.match(/\d+(?:\.\d+)?\s*억(?:\s*\d+(?:\.\d+)?\s*(?:천만|백만|만))?|\d+(?:\.\d+)?\s*(?:천만|백만|만)/);
  if (unit) return wonToMillion(unit[0]);
  const n = t.match(/\d+(?:\.\d+)?/);
  if (!n) return null;
  const v = Number(n[0]);
  return v >= 100_000 ? Math.round(v / 1_000_000) : v; // 큰 수는 원, 작은 수는 백만원
}

/** 백만원 → 「18억」「4.5억」「800백만」. */
export function millionLabel(m: number): string {
  if (m >= 100) return `${Math.round(m / 10) / 10}억`;
  return `${Math.round(m)}백만`;
}

// ── 판정용 업체 ──────────────────────────────────────────
/** 화면 칸(지역·업종·매출·개인/법인)이 불러온 기록보다 앞선다. */
export function matchCompany(q: ResearchQuery): GrantMatchCompany {
  const p = q.profile;
  const sales = salesToMillion(q.sales);
  return {
    ...p,
    소재지: p.소재지 ?? "",
    지역시도: q.sido,
    지역시군구: q.sigungu,
    대분류: q.industry,
    업태: p.업태 || q.industryText,
    업종주생산품목: p.업종주생산품목 || q.industryText,
    주생산품목: q.item,
    사업자구분: q.entity || p.사업자구분 || "",
    과년도매출: sales !== null ? String(sales) : p.과년도매출 ?? "",
  };
}

/** 대분류(칸) 우선, 없으면 업종·아이템 글에서. */
export function queryIndustry(q: ResearchQuery): string {
  if ((대분류_목록 as readonly string[]).includes(q.industry)) return q.industry;
  return deriveIndustry(q.industryText, "", q.item);
}

// ── 뉴스 ─────────────────────────────────────────────────
const industryHead = (q: ResearchQuery) => q.industryText.split(/[,/·()|]/)[0]?.trim().split(/\s+/).slice(0, 2).join(" ") ?? "";
const industryBig = (q: ResearchQuery) => queryIndustry(q).replace(/업$/, "").replace("·", " ");

/** 업종 글의 앞 낱말 두 개(「금속 가공·CNC 부품」 → 「금속 가공」), 없으면 대분류에서 「업」을 뗀 말. */
export function industryWord(q: ResearchQuery): string {
  return industryHead(q) || industryBig(q);
}

/** 아이템 첫 항목(「포장용 필름, 비닐봉투」 → 「포장용 필름」). */
export function itemWord(q: ResearchQuery): string {
  return q.item.split(/[,/·()|]/)[0]?.trim() ?? "";
}

/** 업계 동향 검색어 = (아이템, 없으면 업종) + 키워드. 재료가 없으면 "". */
export function industryQuery(q: ResearchQuery): string {
  const topic = itemWord(q) || industryWord(q);
  return topic ? [topic, ...q.keywords].join(" ") : "";
}

/**
 * 업계 동향 고르는 말 — phrase(아이템, 없으면 업종)가 든 기사만 보인다.
 * 아이템으로 찾았고 업종 말이 따로 있으면 fill(업종 + 키워드)로 넓혀 채울 수 있다. 재료가 없으면 null.
 */
export function industryNewsPlan(q: ResearchQuery): { query: string; phrase: string; fill: { query: string; phrase: string } | null } | null {
  const query = industryQuery(q);
  if (!query) return null;
  const item = itemWord(q), word = industryWord(q);
  const fill = item && word && squash(word) !== squash(item) ? { query: [word, ...q.keywords].join(" "), phrase: word } : null;
  return { query, phrase: item || word, fill };
}

// ── 미팅 주제 칸(belie 2026-12-03) ─────────────────────────
/** 제목에 나라·해외·글로벌이 든 해외 소식인가(lib/config/research.ts FOREIGN_TITLE). */
export function isForeignTitle(title: string): boolean {
  return FOREIGN_TITLE.test(title);
}

const letters = (s: string) => s.replace(/[^가-힣A-Za-z0-9]/g, "").toLowerCase();
/** 제목 두 글자 묶음 — drop 낱말(검색어처럼 고른 제목에 다 든 말)은 빼고, 빠진 자리를 건너 묶지 않는다. */
const bigrams = (title: string, drop = "") => {
  let s = letters(title);
  for (const w of drop.split(/\s+/).map(letters).filter(Boolean)) s = s.split(w).join(" ");
  const out = new Set<string>();
  for (const part of s.split(" ")) for (let i = 0; i < part.length - 1; i++) out.add(part.slice(i, i + 2));
  return out;
};
/** 제목 두 글자 묶음 겹침(자카드, 0~1). */
function titleOverlap(a: string, b: string, drop = ""): number {
  const A = bigrams(a, drop), B = bigrams(b, drop);
  let n = 0;
  for (const x of A) if (B.has(x)) n++;
  const union = A.size + B.size - n;
  return union > 0 ? n / union : 0;
}
/** 언론사만 다른 같은 사건 기사인가 — 제목 두 글자 묶음 겹침(자카드)이 NEWS_SAME_STORY 이상. */
export function sameStory(a: string, b: string): boolean {
  return titleOverlap(a, b) >= NEWS_SAME_STORY;
}

const DAY_MS = 86_400_000;
const FIGURE = /\d[\d,.]*\s*(?:개사|개소|곳|건|억|조|%)/g;
const figures = (title: string) => new Set((title.match(FIGURE) ?? []).map((s) => s.replace(/[\s,]/g, "")));
/**
 * 같은 사건인가 — 같은 원문, 제목이 아주 닮았거나(sameStory), 날짜가 NEWS_NEAR_DAYS 일 안인데
 * 검색어(shared)를 뺀 제목이 NEWS_SAME_STORY_NEAR 만큼 닮았거나 같은 숫자(33곳·124억)가 든다.
 */
function sameEvent(a: ResearchNewsItem, b: ResearchNewsItem, shared: string): boolean {
  if (a.link === b.link || sameStory(a.title, b.title)) return true;
  const gap = Math.abs(Date.parse(a.date) - Date.parse(b.date));
  if (!(gap <= NEWS_NEAR_DAYS * DAY_MS)) return false; // 날짜를 모르면 NaN — 가깝다고 보지 않는다
  if (titleOverlap(a.title, b.title, shared) >= NEWS_SAME_STORY_NEAR) return true;
  const fa = figures(a.title);
  return [...figures(b.title)].some((f) => fa.has(f));
}

/** 앞에서부터 limit 건 — 같은 원문·같은 사건(taken 포함)은 처음 것 하나만. shared = 고른 제목에 다 든 검색어(닮음을 잴 때 뺀다). */
export function distinctStories(items: readonly ResearchNewsItem[], limit: number, taken: readonly ResearchNewsItem[] = [], shared = ""): ResearchNewsItem[] {
  const kept = [...taken];
  const out: ResearchNewsItem[] = [];
  for (const i of items) {
    if (out.length >= limit) break;
    if (kept.some((k) => sameEvent(k, i, shared))) continue;
    kept.push(i);
    out.push(i);
  }
  return out;
}

/** 「이 회사」 검색어 = 상호 핵심(두 글자 이상). 없으면 "". */
export function companyNewsWord(q: ResearchQuery): string {
  const core = companyCore(q.company);
  return core.length >= 2 ? core : "";
}

/** 주제 칸의 업종 말 = 업종 글 앞 낱말 → 아이템 첫 항목 → 대분류. */
export function topicWord(q: ResearchQuery): string {
  return industryHead(q) || itemWord(q) || industryBig(q);
}

/** 넓혀 찾는 윗말 — 업종·아이템 글에 맞는 말(금속·금형… → 뿌리산업)이 먼저, 없으면 대분류(제조업·외식업 …). */
export function widerWord(q: ResearchQuery): string {
  const text = `${q.industryText} ${q.item}`;
  const hit = NEWS_WIDER_BY_TEXT.find((w) => w.test.test(text));
  return hit?.word ?? NEWS_WIDER_BY_INDUSTRY[queryIndustry(q)] ?? "";
}

export interface TopicNewsPlan { word: string; queries: string[]; hits: readonly string[]; wider: { word: string; queries: string[] } | null }
/**
 * 주제 칸 검색 계획 — 「업종 말 + 찾는 말」 여러 개, 제목에 업종 말과 고르는 말이 함께 든 기사만.
 * 윗말이 업종 말과 같은 말이면(「제조」 ↔ 「제조업」) 넓히지 않는다. 업종 재료가 없으면 null. 키워드는 넣지 않는다(주제 말이 이미 좁힌다).
 */
export function topicNewsPlan(q: ResearchQuery, topic: ResearchNewsTopic): TopicNewsPlan | null {
  const word = topicWord(q);
  if (!word) return null;
  const t = NEWS_TOPICS[topic];
  const up = widerWord(q);
  const wider = up && !hasWords(word, up) && !hasWords(up, word) ? { word: up, queries: t.search.map((s) => `${up} ${s}`) } : null;
  return { word, queries: t.search.map((s) => `${word} ${s}`), hits: t.hits, wider };
}

/** 제목으로 고르는 한 판 — queries 로 찾아 제목에 word 낱말이 다 들고 hits 중 하나도 든(hits 가 비면 word 만) 기사. */
export interface NewsPick { word: string; hits: readonly string[]; queries: string[] }

/** 지역이슈 지역 말 — 시·군·구 첫 낱말에서 시·군·구를 뗀 말(안산시 → 안산, 해운대구 → 해운대, 중구는 그대로), 없으면 시·도. */
export function regionStem(q: ResearchQuery): string {
  const first = q.sigungu.split(/\s+/)[0] ?? "";
  if (!first) return REGION_NEWS_SIDO_WORD[q.sido] ?? q.sido;
  const stem = first.replace(/[시군구]$/, "");
  return stem.length >= 2 ? stem : first;
}

/**
 * 지역이슈 검색 계획(belie 2026-12-03 「같은 방식으로 좁혀줘」) — 먼저 제목에 지역 말 + 업종 말이 다 든 기사,
 * 3건이 안 되면 「지역 + 윗말·기업·경제」로 찾아 제목에 지역 말과 윗말·지역 경제 말 하나가 든 기사로 채운다(wider).
 * 광역시 구는 다른 시의 같은 이름 구(중구·서구 …)와 섞이지 않게 시·도를 붙여 찾는다. 업종이 없으면 지역 경제 기사부터. 지역이 없으면 null.
 */
export function regionNewsPlan(q: ResearchQuery): { main: NewsPick; wider: NewsPick | null } | null {
  const stem = regionStem(q);
  if (!stem) return null;
  const at = /구$/.test(q.sigungu.split(/\s+/)[0] ?? "") && q.sido ? `${q.sido} ${stem}` : stem;
  const up = widerWord(q);
  const local: NewsPick = { word: stem, hits: up ? [up, ...REGION_NEWS_HITS] : REGION_NEWS_HITS, queries: [up, ...REGION_NEWS_SEARCH].filter(Boolean).map((s) => `${at} ${s}`) };
  const word = topicWord(q);
  return word ? { main: { word: `${stem} ${word}`, hits: [], queries: [`${at} ${word}`] }, wider: local } : { main: local, wider: null };
}

/**
 * 제목으로 고르기 — 제목에 word 낱말이 다 들고, hits 가 있으면 그중 하나도 든 기사만, 최근 것부터, 같은 사건은 하나만.
 * 해외 소식은 뺀다(keepForeign = 「이 회사」 칸만). taken = 이미 고른 기사(넓혀 채울 때 겹치지 않게).
 */
export function pickHeadlines(items: readonly ResearchNewsItem[], word: string, hits: readonly string[], limit: number, taken: readonly ResearchNewsItem[] = [], keepForeign = false): ResearchNewsItem[] {
  if (!squash(word) || limit <= 0) return [];
  const hitKeys = hits.map(squash);
  const fit = items.filter((i) => {
    const t = squash(i.title);
    return hasWords(i.title, word) && (hitKeys.length === 0 || hitKeys.some((h) => t.includes(h))) && (keepForeign || !isForeignTitle(i.title));
  });
  return distinctStories([...fit].sort((a, b) => b.date.localeCompare(a.date)), limit, taken, word);
}

/** 미팅 주제 칸·지역이슈에 남길 가장 오래된 날짜(YYYY-MM-DD) — 오늘에서 RESEARCH_TOPIC_MAX_DAYS 일 전. 오늘을 모르면 "" (거르지 않음). */
export function topicNewsSince(today: string): string {
  const t = Date.parse(today);
  return Number.isNaN(t) ? "" : new Date(t - RESEARCH_TOPIC_MAX_DAYS * DAY_MS).toISOString().slice(0, 10);
}

/** 낱말이 모두 들어 있나(띄어쓰기·대소문자 무시) — 「자동차 브래킷」은 「자동차용 강철 브래킷」에도 맞는다. */
function hasWords(text: string, phrase: string): boolean {
  const hay = squash(text);
  return phrase.split(/\s+/).filter(Boolean).every((w) => hay.includes(squash(w)));
}

/**
 * 업계 동향 기사 고르기(2026-12-02 운영 실측) — ① 제목에 말이 다 든 기사 → ② 요약에 구절이 그대로 든 기사, 단계마다 최근 것부터.
 * 네이버는 낱말이 제목·요약 어디에 흩어져 있어도 돌려주므로(100건 중 99~100건) 요약은 구절로만 센다. 둘 다 아니면 뺀다.
 * 해외 소식은 빼고 같은 사건은 하나만(2026-12-03). taken = 이미 고른 기사(채울 때 겹치지 않게).
 */
export function pickTopicNews(items: readonly ResearchNewsItem[], phrase: string, limit: number, taken: readonly ResearchNewsItem[] = []): ResearchNewsItem[] {
  const p = squash(phrase);
  if (!p || limit <= 0) return [];
  const fresh = items.filter((i) => !isForeignTitle(i.title));
  const newest = (a: ResearchNewsItem, b: ResearchNewsItem) => b.date.localeCompare(a.date);
  const inTitle = fresh.filter((i) => hasWords(i.title, phrase));
  const inSummary = fresh.filter((i) => !inTitle.includes(i) && squash(i.summary).includes(p));
  return distinctStories([...inTitle.sort(newest), ...inSummary.sort(newest)], limit, taken, phrase);
}

const ENTITY: Record<string, string> = { "&quot;": '"', "&amp;": "&", "&lt;": "<", "&gt;": ">", "&#39;": "'", "&apos;": "'", "&nbsp;": " " };
/** 검색 API 가 붙여 주는 <b> 표시와 HTML 엔티티만 걷어 낸다(글자는 그대로). */
export function plainText(s = ""): string {
  return String(s).replace(/<[^>]*>/g, "").replace(/&(quot|amp|lt|gt|#39|apos|nbsp);/g, (m) => ENTITY[m] ?? m).replace(/\s+/g, " ").trim();
}

function hostOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}

function ymd(pubDate: string): string {
  const d = new Date(pubDate);
  if (Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10); // KST 날짜
}

export function newsItem(raw: { title: string; originallink: string; link: string; description: string; pubDate: string }): ResearchNewsItem {
  const link = raw.originallink || raw.link;
  return { title: plainText(raw.title), source: hostOf(link), date: ymd(raw.pubDate), summary: plainText(raw.description), link };
}

// ── 공고 ─────────────────────────────────────────────────
export type GrantBucket = "local" | "national" | "funds";

/** 대출(성격 「대출…」, 성격을 모르면 제목의 융자·보증·자금) = 정책자금 · 지역 공고 = 지자체사업 · 나머지 = 정부지원사업. */
export function grantBucket(a: PolicyAnnouncement): GrantBucket {
  if (/^대출/.test(a.kind) || (!a.kind && /융자|보증|자금/.test(a.title))) return "funds";
  const local = a.regions.length > 0 && a.regions.every((r) => r.kind === "area");
  return local ? "local" : "national";
}

const squash = (s: string) => s.replace(/\s+/g, "").toLowerCase();
/** 키워드가 모두 공고 글(사업명·기관·대상·업종제한·특정타겟·성격·지역)에 있는가. */
export function keywordHit(a: PolicyAnnouncement, keywords: readonly string[]): boolean {
  if (keywords.length === 0) return true;
  const hay = squash([a.title, a.agency, a.target, a.industryLimit, a.special, a.kind, a.regionText].join(" "));
  return keywords.every((k) => hay.includes(squash(k)));
}

function toItem(a: PolicyAnnouncement, verdict: "match" | "check", reasons: string[], urgent: boolean): ResearchGrantItem {
  return {
    id: a.id, title: a.title, agency: a.agency, regionText: a.regionText, kind: a.kind, maxAmount: a.maxAmount, target: a.target,
    rate: a.rate, apply: a.apply, deadlineText: a.deadlineText, deadlineDate: a.deadline.kind === "date" ? a.deadline.date : "",
    verdict, reasons, urgent, link: a.link,
  };
}

/** 맞음 → 소진 임박 → 마감 이른 순 → 제목. */
export function compareGrant(a: ResearchGrantItem, b: ResearchGrantItem): number {
  if (a.verdict !== b.verdict) return a.verdict === "match" ? -1 : 1;
  if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
  const da = a.deadlineDate || "9999", db = b.deadlineDate || "9999";
  return da.localeCompare(db) || a.title.localeCompare(b.title);
}

export function researchGrants(list: readonly PolicyAnnouncement[], q: ResearchQuery, today: string): Record<GrantBucket, ResearchGrantList> {
  const company = matchCompany(q);
  const out: Record<GrantBucket, ResearchGrantList> = { local: { items: [], withoutKeywords: 0 }, national: { items: [], withoutKeywords: 0 }, funds: { items: [], withoutKeywords: 0 } };
  for (const a of list) {
    if (isClosed(a, today)) continue;
    const m = matchAnnouncement(company, a, today);
    if (m.verdict === "no") continue;
    const bucket = out[grantBucket(a)];
    bucket.withoutKeywords++;
    if (keywordHit(a, q.keywords)) bucket.items.push(toItem(a, m.verdict, m.reasons, m.urgent));
  }
  for (const b of Object.values(out)) b.items.sort(compareGrant);
  return out;
}

/** 마감 D-n(오늘 0, 지났으면 null). */
export function dday(deadlineDate: string, today: string): number | null {
  if (!deadlineDate) return null;
  const n = Math.round((Date.parse(`${deadlineDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return n >= 0 ? n : null;
}

// ── 기록 → 검색 조건(DB에서 불러오기) ─────────────────────
/** 판정에 쓰는 업체정보 키(화면 칸에는 없음 — 주생산품목은 「아이템」 칸). 주민등록번호는 보내지 않고 출생 연도만 넘긴다. */
const PROFILE_KEYS = [
  "개업일", "사업자구분", "소재지", "업태", "업종주생산품목", "특허및인증", "사대보험직원", "제외업종", "공고특성",
  "과년도매출", "과년도매출Y2", "매출Y1상", "매출Y1하", "금년도매출",
] as const;

/** 업체정보(CompanyInfo 등) — 글 칸만 읽는다(커스텀 같은 묶음은 건너뜀). */
export type RecordInfo = Readonly<Record<string, unknown>>;
/** DB관리 줄의 칸(사업자등록번호·주소·업종·신용·매출) — 업체정보가 비었을 때 쓴다. */
export interface RecordLead { biz?: string; address?: string; industry?: string; credit?: string; sales?: string }

export function queryFromRecord(name: string, ci: RecordInfo = {}, lead: RecordLead = {}, todayYear = new Date().getFullYear()): ResearchQuery {
  const s = (v: unknown) => String(v ?? "").trim();
  const info: Record<string, string> = {};
  for (const [k, v] of Object.entries(ci)) if (typeof v === "string" && v.trim()) info[k] = v.trim();
  info.소재지 = info.소재지 || s(lead.address);
  const g = grantProfile(info);
  const industryText = s(ci.업종주생산품목) || s(ci.업태) || s(lead.industry);
  const industry = g.industry || deriveIndustry(s(lead.industry));
  const salesM = annualSalesMillion(info);
  const kind = s(ci.사업자구분);
  const biz = s(ci.사업자등록번호) || s(lead.biz);
  const profile: Record<string, string> = {};
  for (const k of PROFILE_KEYS) if (s(info[k])) profile[k] = s(info[k]);
  const year = birthYear(info, todayYear);
  if (year) profile.대표자생년월일 = String(year);
  return {
    company: s(name),
    bizNo: formatBizNo(biz),
    sido: g.region.시도,
    sigungu: g.region.시군구,
    industry,
    industryText,
    item: s(ci.주생산품목),
    sales: salesM !== null ? millionLabel(salesM) : s(lead.sales),
    credit: s(ci.신용점수) || s(lead.credit),
    entity: /법인/.test(kind) ? "법인" : /개인/.test(kind) ? "개인" : entityFromBizNo(biz),
    keywords: [],
    profile,
  };
}

export const EMPTY_QUERY: ResearchQuery = { company: "", bizNo: "", sido: "", sigungu: "", industry: "", industryText: "", item: "", sales: "", credit: "", entity: "", keywords: [], profile: {} };
