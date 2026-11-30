"use client";
/**
 * 「DB에서 불러오기」 — DB관리 목록(GET /api/db-sheet)에서 업체를 고르면 기록된 업체정보로 검색 칸을 채운다.
 * 미팅이 연결된 업체는 미팅 업체정보가 함께 온다(lib/repo/db/db-sheet.ts). 고르면 닫힌다. 검색은 사용자가 누른다.
 */
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Search, X } from "lucide-react";
import SkeletonBars from "@/components/ui/SkeletonBars";
import { PortalTargetContext, usePortalTarget, useTopLayerDialog } from "@/components/ui/top-layer";
import { queryFromRecord } from "@/lib/analytics/research";
import type { DbSheetLead } from "@/types/db-sheet";
import type { ResearchQuery } from "@/types/research";

type Lead = Pick<DbSheetLead, "id" | "company" | "owner" | "biz" | "address" | "industry" | "credit" | "sales" | "stage" | "date"> & { contact?: { ci?: Record<string, string>; companyName?: string } };

export function leadToQuery(l: Lead): ResearchQuery {
  return queryFromRecord(l.company || l.contact?.companyName || "", l.contact?.ci ?? {}, l);
}

export default function ResearchDbPicker({ onPick, onClose }: { onPick: (q: ResearchQuery) => void; onClose: () => void }) {
  const target = usePortalTarget();
  const { ref, panelRef, host, onCancel, onClose: onDialogClose } = useTopLayerDialog<HTMLElement>({
    requestClose: onClose, initialFocus: (el) => el.querySelector<HTMLElement>('input[type="search"]'),
  });
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState("");
  const [attempt, setTry] = useState(0);
  useEffect(() => {
    let live = true;
    setFailed(false);
    fetch("/api/db-sheet", { cache: "no-store" })
      .then(async (r) => { if (!r.ok) throw new Error(); return (await r.json()) as { leads?: Lead[] }; })
      .then((j) => { if (live) setLeads((j.leads ?? []).filter((l) => (l.company || l.contact?.companyName || "").trim())); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [attempt]);
  const shown = useMemo(() => {
    const t = text.replace(/\s+/g, "").toLowerCase();
    const list = (leads ?? []).filter((l) => !t || [l.company, l.owner, l.biz, l.contact?.companyName].join(" ").replace(/\s+/g, "").toLowerCase().includes(t));
    return list.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 80);
  }, [leads, text]);
  if (!target) return null;
  return createPortal(
    <dialog ref={ref} role="dialog" onKeyDown={(e) => { if (e.key === "Escape") e.stopPropagation(); }} aria-modal="true" aria-labelledby="rdb-title" onCancel={onCancel} onClose={onDialogClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="top-layer-plain fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-3 pc:p-10">
      <PortalTargetContext.Provider value={host}>
        <section ref={panelRef} className="flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white shadow-xl">
          <header className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
            <h2 id="rdb-title" className="flex-1 text-base font-extrabold text-slate-900">DB에서 불러오기</h2>
            <button type="button" aria-label="닫기" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </header>
          <div className="px-4 pt-3">
            <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-300 px-2.5 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/30">
              <Search className="h-4 w-4 shrink-0 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
              <input type="search" autoComplete="off" spellCheck={false} aria-label="업체 찾기" value={text} onChange={(e) => setText(e.target.value)} placeholder="업체명·대표자·사업자번호" className="h-full min-w-0 flex-1 border-0 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none" />
            </label>
          </div>
          <div className="min-h-40 overflow-y-auto px-2 py-2">
            {failed ? <p role="status" className="flex items-center gap-2 px-2 py-3 text-sm text-slate-500">DB 목록을 불러오지 못했어요<button type="button" onClick={() => setTry((n) => n + 1)} className="rounded-md px-1.5 py-0.5 text-xs font-bold text-blue-700 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">다시</button></p>
              : !leads ? <SkeletonBars label="DB 목록 불러오는 중" rows={4} className="px-2 py-2" />
              : shown.length === 0 ? <p className="px-2 py-3 text-sm text-slate-500">{text ? "찾는 업체가 없어요" : "DB가 비어 있어요"}</p>
              : (
                <ul>
                  {shown.map((l) => (
                    <li key={l.id} className="list-row">
                      <button type="button" onClick={() => { onPick(leadToQuery(l)); onClose(); }}
                        className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-slate-900">{l.company || l.contact?.companyName}</span>
                          <span className="block truncate text-xs text-slate-500">{[l.owner, l.address].filter(Boolean).join(" · ")}</span>
                        </span>
                        {l.stage && <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{l.stage}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
          </div>
        </section>
      </PortalTargetContext.Provider>
    </dialog>,
    target,
  );
}
