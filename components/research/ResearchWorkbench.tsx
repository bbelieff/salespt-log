"use client";
/**
 * 맞춤검색엔진 작업대(시안 B, PC) — 분야(왼쪽) → 결과(가운데) → 공고 상세(오른쪽). 한 판 안에서 세로선으로만 나눈다.
 * 공고 분야만 오른쪽 상세가 있다. 뉴스는 줄을 누르면 원문. 설명 문구 없음(belie 2026-11-30).
 */
import { useState } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { dday } from "@/lib/analytics/research";
import type { ResearchResults } from "@/lib/query/research-hooks";
import type { ResearchDomain, ResearchFetch, ResearchGrantItem, ResearchQuery } from "@/types/research";
import { DOMAINS, DOMAIN_FETCH, DOMAIN_LABEL, GROUP_START, domainBadge, domainView } from "./research-view";
import { DOMAIN_ICON, DomainContent, ToneChip, VerdictBadge } from "./ResearchParts";

function GrantDetail({ item, today }: { item: ResearchGrantItem; today: string }) {
  const d = dday(item.deadlineDate, today);
  const rows: [string, string][] = [
    ["지역", item.regionText], ["대상", item.target], ["한도", item.maxAmount], ["금리", item.rate],
    ["마감", [item.deadlineText, d === null ? "" : d === 0 ? "오늘" : `D-${d}`].filter(Boolean).join(" · ")], ["신청", item.apply], ["성격", item.kind],
  ];
  return (
    <article className="space-y-3">
      <div>
        <p className="flex items-center gap-1.5 text-xs text-slate-600"><VerdictBadge item={item} />{item.agency}</p>
        <h3 className="mt-1.5 text-base font-extrabold leading-snug text-slate-900">{item.title}</h3>
      </div>
      <dl className="space-y-1.5 text-sm">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="flex gap-3"><dt className="w-10 shrink-0 text-slate-500">{k}</dt><dd className="min-w-0 break-words tabular-nums text-slate-900">{v}</dd></div>
        ))}
      </dl>
      {item.verdict === "check" && item.reasons.length > 0 && (
        <div>
          <p className="text-xs font-bold text-amber-800">확인할 것</p>
          <ul className="mt-1 space-y-0.5 text-sm text-slate-700">{item.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
      {item.link && (
        <a href={item.link} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
          원문<ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
        </a>
      )}
    </article>
  );
}

export default function ResearchWorkbench({ query, results, today, onRetry }: {
  query: ResearchQuery; results: ResearchResults; today: string; onRetry: (kind: ResearchFetch) => void;
}) {
  const [domain, setDomain] = useState<ResearchDomain>("funds");
  const [picked, setPicked] = useState<string>("");
  const view = domainView(domain, results, query);
  const grants = view.kind === "grants" ? view.list.items : [];
  const selected = grants.find((g) => g.id === picked) ?? grants[0];
  const isGrant = domain === "local" || domain === "national" || domain === "funds";
  return (
    <div className="flex min-h-96 items-stretch">
      <nav aria-label="분야" className="w-52 shrink-0 border-r border-slate-100 pr-3">
        <ul className="space-y-0.5">
          {DOMAINS.map((k) => {
            const badge = domainBadge(domainView(k, results, query));
            const Icon = DOMAIN_ICON[k];
            const on = k === domain;
            return (
              <li key={k} className={GROUP_START.has(k) ? "mt-1.5 border-t border-slate-100 pt-1.5" : undefined}>
                <button type="button" aria-current={on ? "true" : undefined} onClick={() => { setDomain(k); setPicked(""); }}
                  className={`flex min-h-10 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${on ? "bg-blue-50 font-bold text-blue-700" : "font-medium text-slate-700 hover:bg-slate-50"}`}>
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="min-w-0 flex-1 whitespace-nowrap">{DOMAIN_LABEL[k]}</span>
                  {badge ? <span aria-live="polite" className="min-w-0 max-w-24 truncate" title={badge.text}><ToneChip text={badge.text} tone={badge.tone} /></span> : <Loader2 role="img" className="h-4 w-4 animate-spin text-slate-400 motion-reduce:animate-none" aria-label="불러오는 중" />}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <section aria-label={DOMAIN_LABEL[domain]} className={`min-w-0 flex-1 px-4 ${isGrant ? "border-r border-slate-100" : ""}`}>
        <h2 className="section-head">{DOMAIN_LABEL[domain]}</h2>
        <DomainContent view={view} today={today} onRetry={() => onRetry(DOMAIN_FETCH[domain])}
          selectedGrant={selected?.id} onSelectGrant={isGrant ? setPicked : undefined} />
      </section>
      {isGrant && (
        <aside aria-label="공고 상세" className="w-80 shrink-0 pl-4 wide:w-96">
          {selected ? <GrantDetail item={selected} today={today} /> : null}
        </aside>
      )}
    </div>
  );
}
