"use client";
/**
 * 맞춤검색엔진 — 분야 여섯 줄을 접었다 펴는 모양(시안 C 서랍 · 폰 전체 화면). 줄 머리에 건수·상태, 누르면 그 분야 결과.
 * 도착 전에는 머리에 도는 표시만. 설명 문구 없음(belie 2026-11-30).
 */
import { useState } from "react";
import { Loader2 } from "lucide-react";
import DisclosureChevron from "@/components/ui/DisclosureChevron";
import type { ResearchResults } from "@/lib/query/research-hooks";
import type { ResearchDomain, ResearchFetch, ResearchQuery } from "@/types/research";
import { DOMAINS, DOMAIN_FETCH, DOMAIN_LABEL, domainBadge, domainView } from "./research-view";
import { DOMAIN_ICON, DomainContent, ToneChip } from "./ResearchParts";

export default function ResearchStack({ query, results, today, onRetry }: {
  query: ResearchQuery; results: ResearchResults; today: string; onRetry: (kind: ResearchFetch) => void;
}) {
  const [open, setOpen] = useState<Set<ResearchDomain>>(() => new Set());
  const toggle = (k: ResearchDomain) => setOpen((prev) => { const next = new Set(prev); if (next.has(k)) next.delete(k); else next.add(k); return next; });
  return (
    <ul>
      {DOMAINS.map((k) => {
        const view = domainView(k, results, query);
        const badge = domainBadge(view);
        const Icon = DOMAIN_ICON[k];
        const isOpen = open.has(k);
        return (
          <li key={k} className="list-row">
            <button type="button" aria-expanded={isOpen} aria-controls={isOpen ? `rs-${k}` : undefined} onClick={() => toggle(k)}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-1 text-left hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
              <DisclosureChevron open={isOpen} />
              <Icon className="h-4 w-4 shrink-0 text-slate-500" strokeWidth={1.75} aria-hidden="true" />
              <span className="min-w-0 flex-1 text-sm font-bold text-slate-900">{DOMAIN_LABEL[k]}</span>
              {badge ? <span aria-live="polite"><ToneChip text={badge.text} tone={badge.tone} /></span> : <Loader2 role="img" className="h-4 w-4 animate-spin text-slate-400 motion-reduce:animate-none" aria-label="불러오는 중" />}
            </button>
            {isOpen && (
              <div id={`rs-${k}`} className="pb-2 pl-7 pr-1">
                <DomainContent view={view} today={today} onRetry={() => onRetry(DOMAIN_FETCH[k])} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
