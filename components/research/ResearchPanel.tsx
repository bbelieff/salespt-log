"use client";
/**
 * 업무도구 「맞춤검색엔진」 본문(시안 B) — 검색 조건 판 + 결과 작업대. 폰은 작업대 대신 분야 여섯 줄(ResearchStack).
 * 서랍의 「전체 화면으로」가 맡긴 조건이 있으면 그것으로 시작한다. 검색 전에는 조건 판만 — 빈 자리 안내 없음.
 */
import { useEffect, useRef, useState } from "react";
import { EMPTY_QUERY } from "@/lib/analytics/research";
import { RESEARCH_HANDOFF_KEY, useConditionFocus, useResearch } from "@/lib/query/research-hooks";
import { todayKST } from "@/util/week";
import { ResearchQuery } from "@/types/research";
import ResearchForm, { ResearchSummary } from "./ResearchForm";
import ResearchDbPicker from "./ResearchDbPicker";
import ResearchStack from "./ResearchStack";
import ResearchWorkbench from "./ResearchWorkbench";

export default function ResearchPanel() {
  const [draft, setDraft] = useState<ResearchQuery>(EMPTY_QUERY);
  const [editing, setEditing] = useState(true);
  const [picking, setPicking] = useState(false);
  const { query, results, run, retry } = useResearch();
  const box = useRef<HTMLElement>(null);
  useConditionFocus(box, editing);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(RESEARCH_HANDOFF_KEY);
      if (!raw) return;
      sessionStorage.removeItem(RESEARCH_HANDOFF_KEY);
      const handoff = JSON.parse(raw) as { query?: unknown; run?: boolean };
      const q = ResearchQuery.safeParse(handoff.query);
      if (!q.success) return;
      setDraft(q.data);
      if (handoff.run) { run(q.data); setEditing(false); }
    } catch { /* 맡긴 조건을 못 읽으면 빈 칸으로 */ }
  }, [run]);

  const search = () => { run(draft); setEditing(false); };
  const today = todayKST();
  return (
    <div className="space-y-4 pb-8">
      <section ref={box} aria-label="검색 조건" className="surface-panel">
        {editing || !query
          ? <ResearchForm value={draft} onChange={setDraft} onSubmit={search} onLoadDb={() => setPicking(true)} />
          : <ResearchSummary value={query} onEdit={() => setEditing(true)} />}
      </section>
      {query && (
        <section aria-label="검색 결과" className="surface-panel">
          <div className="hidden pc:block"><ResearchWorkbench query={query} results={results} today={today} onRetry={retry} /></div>
          <div className="pc:hidden"><ResearchStack query={query} results={results} today={today} onRetry={retry} /></div>
        </section>
      )}
      {picking && <ResearchDbPicker onPick={(q) => { setDraft(q); setEditing(true); }} onClose={() => setPicking(false)} />}
    </div>
  );
}
