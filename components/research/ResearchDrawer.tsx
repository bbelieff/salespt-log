"use client";
/**
 * 맞춤검색엔진 서랍(시안 C) — DB정보 창·미팅 팝오버의 「사전조사」가 연다. 기록된 업체정보로 칸이 채워진 채 열리고,
 * 「검색」을 누르면 분야 여섯 줄이 따로 채워진다. 「전체 화면으로」는 같은 조건을 업무도구 화면(작업대 B)으로 넘긴다.
 * 보던 화면은 뒤에 그대로 있다. 설명 문구 없음(belie 2026-11-30).
 * role=dialog·Esc 멈춤: 주간보드 미팅 창(BoardPopover)이 서랍 안 누르기·Esc 를 「바깥」으로 보고 함께 닫지 않게.
 */
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { Maximize2, X } from "lucide-react";
import { PortalTargetContext, usePortalTarget, useTopLayerDialog } from "@/components/ui/top-layer";
import { RESEARCH_HANDOFF_KEY, useConditionFocus, useResearch } from "@/lib/query/research-hooks";
import { todayKST } from "@/util/week";
import type { ResearchQuery } from "@/types/research";
import ResearchForm, { ResearchSummary } from "./ResearchForm";
import ResearchStack from "./ResearchStack";
import "./research.css";

export const RESEARCH_PATH = "/work-tools/research";

export default function ResearchDrawer({ initial, onClose }: { initial: ResearchQuery; onClose: () => void }) {
  const target = usePortalTarget();
  const router = useRouter();
  const { ref, panelRef, host, onCancel, onClose: onDialogClose } = useTopLayerDialog<HTMLElement>({
    requestClose: onClose, initialFocus: (el) => el.querySelector<HTMLElement>('button[type="submit"]'),
  });
  const [draft, setDraft] = useState(initial);
  const [editing, setEditing] = useState(true);
  const { query, results, run, retry } = useResearch();
  const body = useRef<HTMLDivElement>(null);
  useConditionFocus(body, editing);
  const search = () => { run(draft); setEditing(false); };
  const full = () => {
    try { sessionStorage.setItem(RESEARCH_HANDOFF_KEY, JSON.stringify({ query: query ?? draft, run: !!query })); } catch { /* 저장소를 못 쓰면 빈 화면으로 */ }
    onClose();
    router.push(RESEARCH_PATH as Route);
  };
  if (!target) return null;
  return createPortal(
    <dialog ref={ref} role="dialog" onKeyDown={(e) => { if (e.key === "Escape") e.stopPropagation(); }} aria-modal="true" aria-labelledby="rs-drawer-title" onCancel={onCancel} onClose={onDialogClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="top-layer-plain fixed inset-0 z-50 flex justify-end bg-slate-900/30">
      <PortalTargetContext.Provider value={host}>
        <section ref={panelRef} className="rs-drawer flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
          <header className="flex items-center gap-1 border-b border-slate-100 px-4 py-3">
            <h2 id="rs-drawer-title" className="min-w-0 flex-1 truncate text-lg font-extrabold text-slate-900">{draft.company || "사전조사"}</h2>
            <button type="button" onClick={full} className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
              <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />전체 화면으로
            </button>
            <button type="button" aria-label="사전조사 닫기" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </header>
          <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
            {editing || !query
              ? <ResearchForm value={draft} onChange={setDraft} onSubmit={search} narrow />
              : <ResearchSummary value={query} onEdit={() => setEditing(true)} hideCompany />}
            {query && (
              <div className="mt-3 border-t border-slate-100 pt-1">
                <ResearchStack query={query} results={results} today={todayKST()} onRetry={retry} />
              </div>
            )}
          </div>
        </section>
      </PortalTargetContext.Provider>
    </dialog>,
    target,
  );
}
