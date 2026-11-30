/**
 * Layer: repo — 포털 웹문서 검색(맞춤검색엔진 2026-11-30, belie 「포털 두 개 · 사업자번호로 검색」).
 * - 네이버: NAVER API HUB 웹문서 검색(/search/v1/webkr) — 뉴스와 같은 키(NAVER_API_HUB_CLIENT_ID/SECRET).
 * - 다음: 카카오 검색 API 웹문서(dapi.kakao.com/v2/search/web) — KAKAO_REST_API_KEY(카카오 디벨로퍼스 앱 REST API 키).
 * 구글은 공식 Custom Search JSON API 가 신규 가입을 받지 않고 2027-01-01 종료라 넣지 않았다.
 * 결과는 출처가 준 순서·내용 그대로, 저장 없음(짧은 캐시만). 키·응답 원문은 로그에 남기지 않는다.
 */
import { KAKAO_WEB_URL, NAVER_HUB_WEB_URL, RESEARCH_NEWS_REVALIDATE, RESEARCH_TIMEOUT_MS, RESEARCH_WEB_COUNT } from "@/config/research";

export interface WebRaw { title: string; link: string; description: string }
export type WebResult = { kind: "no_key" } | { kind: "error" } | { kind: "ok"; items: WebRaw[] };

async function getJson(url: string, headers: Record<string, string>, f: typeof fetch, tag: string): Promise<unknown | null> {
  try {
    const res = await f(url, { headers: { Accept: "application/json", ...headers }, signal: AbortSignal.timeout(RESEARCH_TIMEOUT_MS), next: { revalidate: RESEARCH_NEWS_REVALIDATE } });
    if (!res.ok) { console.warn(`[${tag}] 검색 실패`, res.status); return null; }
    return await res.json();
  } catch (e) {
    console.warn(`[${tag}] 연결 실패`, e instanceof Error ? e.name : "unknown");
    return null;
  }
}

export async function searchNaverWeb(query: string, f: typeof fetch = fetch): Promise<WebResult> {
  const id = process.env.NAVER_API_HUB_CLIENT_ID?.trim(), secret = process.env.NAVER_API_HUB_CLIENT_SECRET?.trim();
  if (!id || !secret) return { kind: "no_key" };
  const qs = new URLSearchParams({ query, display: String(RESEARCH_WEB_COUNT), start: "1", format: "json" });
  const j = (await getJson(`${NAVER_HUB_WEB_URL}?${qs}`, { "X-NCP-APIGW-API-KEY-ID": id, "X-NCP-APIGW-API-KEY": secret }, f, "naver-web")) as { items?: Partial<WebRaw>[] } | null;
  if (!j) return { kind: "error" };
  return { kind: "ok", items: (j.items ?? []).map((i) => ({ title: String(i.title ?? ""), link: String(i.link ?? ""), description: String(i.description ?? "") })) };
}

export async function searchDaumWeb(query: string, f: typeof fetch = fetch): Promise<WebResult> {
  const key = process.env.KAKAO_REST_API_KEY?.trim();
  if (!key) return { kind: "no_key" };
  const qs = new URLSearchParams({ query, size: String(RESEARCH_WEB_COUNT) });
  const j = (await getJson(`${KAKAO_WEB_URL}?${qs}`, { Authorization: `KakaoAK ${key}` }, f, "daum-web")) as { documents?: { title?: string; url?: string; contents?: string }[] } | null;
  if (!j) return { kind: "error" };
  return { kind: "ok", items: (j.documents ?? []).map((d) => ({ title: String(d.title ?? ""), link: String(d.url ?? ""), description: String(d.contents ?? "") })) };
}
