/**
 * 맞춤검색엔진 화면 모델 — 분야별 결과(도착 전·멈춤·결과)를 한 모양으로. 작업대(B)·서랍(C)이 같이 쓴다.
 * 문구는 짧게: 멈춘 이유는 두세 낱말, 설명 줄 없음(belie 2026-11-30 문구 다이어트).
 */
import type { ResearchResults } from "@/lib/query/research-hooks";
import { RESEARCH_DOMAINS, type ResearchBusiness, type ResearchDomain, type ResearchFetch, type ResearchGrantList, type ResearchNewsFetch, type ResearchNewsFill, type ResearchNewsItem, type ResearchQuery } from "@/types/research";

export const DOMAINS = RESEARCH_DOMAINS;
export const DOMAIN_LABEL: Record<ResearchDomain, string> = {
  business: "사업자정보", companyNews: "이 회사", industryNews: "업계 동향", policyNews: "정부 시각", costNews: "원가 부담", riskNews: "위험 신호",
  opinionNews: "여론·소비자", regionNews: "지역이슈", local: "지자체사업", national: "정부지원사업", funds: "정책자금",
};
export const DOMAIN_FETCH: Record<ResearchDomain, ResearchFetch> = {
  business: "business", companyNews: "companyNews", industryNews: "industryNews", policyNews: "policyNews", costNews: "costNews", riskNews: "riskNews",
  opinionNews: "opinionNews", regionNews: "regionNews", local: "grants", national: "grants", funds: "grants",
};
/** 묶음(업체 · 뉴스 · 공고)이 새로 시작하는 분야 — 목록에 구분선. */
export const GROUP_START: ReadonlySet<ResearchDomain> = new Set(["companyNews", "local"]);
const isNews = (k: ResearchDomain): k is ResearchNewsFetch => k !== "business" && DOMAIN_FETCH[k] !== "grants";

export type BusinessOk = Extract<ResearchBusiness, { status: "ok" }>;
export type DomainView =
  | { kind: "loading" }
  | { kind: "miss"; text: string; retry: boolean }
  | { kind: "business"; data: BusinessOk }
  | { kind: "news"; query: string; items: ResearchNewsItem[]; fill?: ResearchNewsFill; fillLabel: string }
  | { kind: "grants"; list: ResearchGrantList; keywords: boolean };

const NO_INPUT: Partial<Record<ResearchDomain, string>> = { business: "업체명·사업자번호 없음", companyNews: "업체명 없음", regionNews: "지역 없음" };

export function domainView(key: ResearchDomain, results: ResearchResults, query: ResearchQuery | null): DomainView {
  if (key === "business") {
    const r = results.business;
    if (!r) return { kind: "loading" };
    if (r.status === "ok") return { kind: "business", data: r };
    return miss(key, r.status);
  }
  if (isNews(key)) {
    const r = results[key];
    if (!r) return { kind: "loading" };
    // 넓혀 채운 기사 머리 — 업계 동향은 아이템 → 업종, 주제 칸은 업종 → 윗말
    const fillLabel = key === "industryNews" ? "업종으로 넓혀서" : "넓혀서";
    return r.status === "ok" ? { kind: "news", query: r.query, items: r.items, fillLabel, ...(r.fill ? { fill: r.fill } : {}) } : miss(key, r.status);
  }
  const r = results.grants;
  if (!r) return { kind: "loading" };
  return r.status === "ok" ? { kind: "grants", list: r[key], keywords: (query?.keywords.length ?? 0) > 0 } : miss(key, r.status);
}

function miss(key: ResearchDomain, status: "no_key" | "no_input" | "error"): DomainView {
  if (status === "no_key") return { kind: "miss", text: "연결 전", retry: false };
  if (status === "no_input") return { kind: "miss", text: NO_INPUT[key] ?? (isNews(key) ? "업종 없음" : "조건 없음"), retry: false };
  return { kind: "miss", text: "불러오지 못함", retry: true };
}

export type Tone = "ok" | "warn" | "bad" | "muted";
/** 분야 이름 옆 숫자·상태 한 칸. 도착 전이면 null. */
export function domainBadge(v: DomainView): { text: string; tone: Tone } | null {
  switch (v.kind) {
    case "loading": return null;
    case "miss": return { text: v.text, tone: v.retry ? "bad" : "muted" };
    case "business": {
      const n = v.data.nts;
      if (n.status === "ok") return { text: n.state.replace(/사업자$|자$/, "") || "확인", tone: /계속/.test(n.state) ? "ok" : /휴업/.test(n.state) ? "warn" : "bad" };
      const p = v.data.nps;
      const m = p.status === "ok" ? p.items[0]?.members : null;
      if (m != null) return { text: `${m.toLocaleString("ko-KR")}명`, tone: "muted" };
      return { text: n.status === "no_key" || p.status === "no_key" ? "연결 전" : "없음", tone: "muted" };
    }
    case "news": return { text: (v.items.length + (v.fill?.items.length ?? 0)).toLocaleString("ko-KR"), tone: "muted" };
    case "grants": return { text: v.list.items.length.toLocaleString("ko-KR"), tone: v.list.items.some((i) => i.verdict === "match") ? "ok" : "muted" };
  }
}

/** 빈 결과 한 줄 — 키워드 때문에 줄었으면 그 수를 알린다(다음 행동). */
export function emptyLine(v: DomainView): string | null {
  if (v.kind === "news" && v.items.length === 0) return "결과 없음";
  if (v.kind === "grants" && v.list.items.length === 0) return v.keywords && v.list.withoutKeywords > 0 ? `키워드를 빼면 ${v.list.withoutKeywords}건` : "맞는 공고 없음";
  return null;
}
