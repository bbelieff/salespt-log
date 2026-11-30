"use client";
/**
 * 맞춤검색엔진 — 「검색」 한 번에 네 번 묻는다(사업자정보·업종이슈·지역이슈·공고). 분야마다 따로 도착해 따로 그린다.
 * 새로 검색하면 앞선 요청은 끊는다. 저장 없음. 계획: docs/plans/active/research-engine.md.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { ResearchBusiness, ResearchFetch, ResearchGrants, ResearchNews, ResearchQuery } from "@/types/research";

export interface ResearchResults {
  business?: ResearchBusiness;
  industryNews?: ResearchNews;
  regionNews?: ResearchNews;
  grants?: ResearchGrants;
}
const FETCHES: ResearchFetch[] = ["business", "industryNews", "regionNews", "grants"];

/** 전체 화면으로 넘길 때 검색 조건을 잠깐 맡겨 두는 곳(이 탭에서만). */
export const RESEARCH_HANDOFF_KEY = "research:handoff";

export function useResearch() {
  const [query, setQuery] = useState<ResearchQuery | null>(null);
  const [results, setResults] = useState<ResearchResults>({});
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const run = useCallback((q: ResearchQuery) => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setQuery(q);
    setResults({});
    for (const kind of FETCHES) {
      fetch("/api/research", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fetch: kind, query: q }), signal: ctrl.signal, cache: "no-store" })
        .then(async (r) => (r.ok ? r.json() : { status: "error" }))
        .catch((e) => (e instanceof DOMException && e.name === "AbortError" ? null : { status: "error" }))
        .then((data) => { if (data && !ctrl.signal.aborted) setResults((prev) => ({ ...prev, [kind]: data })); });
    }
  }, []);

  /** 분야 하나만 다시(오류 난 분야의 「다시」). */
  const retry = useCallback((kind: ResearchFetch) => {
    if (!query) return;
    setResults((prev) => ({ ...prev, [kind]: undefined }));
    fetch("/api/research", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fetch: kind, query }), cache: "no-store" })
      .then(async (r) => (r.ok ? r.json() : { status: "error" }))
      .catch(() => ({ status: "error" }))
      .then((data) => setResults((prev) => ({ ...prev, [kind]: data })));
  }, [query]);

  return { query, results, run, retry };
}

/** 조건 판이 폼 ↔ 요약으로 바뀐 뒤 초점을 옮긴다 — 폼이면 첫 입력 칸, 요약이면 「조건 수정」. 처음 그릴 때는 건드리지 않는다. */
export function useConditionFocus(box: RefObject<HTMLElement | null>, editing: boolean) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const el = box.current?.querySelector<HTMLElement>(editing ? "input, select" : "button");
    el?.focus({ preventScroll: true });
  }, [box, editing]);
}
