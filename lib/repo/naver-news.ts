/**
 * Layer: repo — NAVER API HUB 뉴스 검색(맞춤검색엔진 2026-11-30). 문서: api.ncloud-docs.com naver-api-hub-search-news.
 * 키: NAVER_API_HUB_CLIENT_ID · NAVER_API_HUB_CLIENT_SECRET(네이버클라우드 콘솔 NAVER API HUB Application). VPS .env 에만.
 * 결과는 저장하지 않는다 — 같은 검색어만 짧게 캐시(RESEARCH_NEWS_REVALIDATE). 내용은 출처 그대로 돌려준다.
 * 정렬: date = 최신순, sim = 정확도순(품목처럼 좁은 말은 최신순이면 낱말만 스친 기사가 앞선다 — 2026-12-01 실측).
 */
import { NAVER_HUB_NEWS_URL, RESEARCH_NEWS_COUNT, RESEARCH_NEWS_REVALIDATE, RESEARCH_TIMEOUT_MS } from "@/config/research";

export interface NaverNewsRaw {
  title: string;
  originallink: string;
  link: string;
  description: string;
  pubDate: string;
}
export type NaverNews = { kind: "no_key" } | { kind: "error" } | { kind: "ok"; total: number; items: NaverNewsRaw[] };

export type NaverNewsSort = "date" | "sim";

export function naverNewsConfigured(): boolean {
  return !!(process.env.NAVER_API_HUB_CLIENT_ID?.trim() && process.env.NAVER_API_HUB_CLIENT_SECRET?.trim());
}

export async function searchNaverNews(query: string, f: typeof fetch = fetch, sort: NaverNewsSort = "date", display: number = RESEARCH_NEWS_COUNT): Promise<NaverNews> {
  const id = process.env.NAVER_API_HUB_CLIENT_ID?.trim(), secret = process.env.NAVER_API_HUB_CLIENT_SECRET?.trim();
  if (!id || !secret) return { kind: "no_key" };
  const qs = new URLSearchParams({ query, display: String(display), start: "1", sort, format: "json" });
  try {
    const res = await f(`${NAVER_HUB_NEWS_URL}?${qs}`, {
      headers: { "X-NCP-APIGW-API-KEY-ID": id, "X-NCP-APIGW-API-KEY": secret, Accept: "application/json" },
      signal: AbortSignal.timeout(RESEARCH_TIMEOUT_MS),
      next: { revalidate: RESEARCH_NEWS_REVALIDATE },
    });
    if (!res.ok) {
      console.warn("[naver-news] 검색 실패", res.status);
      return { kind: "error" };
    }
    const j = (await res.json()) as { total?: number; items?: Partial<NaverNewsRaw>[] };
    const items = (j.items ?? []).map((i) => ({
      title: String(i.title ?? ""), originallink: String(i.originallink ?? ""), link: String(i.link ?? ""),
      description: String(i.description ?? ""), pubDate: String(i.pubDate ?? ""),
    }));
    return { kind: "ok", total: Number(j.total ?? items.length) || 0, items };
  } catch (e) {
    console.warn("[naver-news] 연결 실패", e instanceof Error ? e.name : "unknown");
    return { kind: "error" };
  }
}
