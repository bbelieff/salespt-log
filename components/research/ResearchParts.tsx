"use client";
import { useState } from "react";
/**
 * 맞춤검색엔진 결과 조각 — 판정 배지 · 공고 줄 · 뉴스 줄 · 사업자정보 · 멈춘 분야 한 줄 · 분야 아이콘/상태 칩.
 * 작업대(ResearchWorkbench)와 서랍·폰(ResearchStack)이 같이 쓴다. 설명 문구 없음(belie 2026-11-30).
 */
import { Banknote, Briefcase, Building2, ExternalLink, Landmark, MapPin, Newspaper, RotateCw, type LucideIcon } from "lucide-react";
import { dday, formatBizNo } from "@/lib/analytics/research";
import type { ResearchDomain, ResearchGrantItem, ResearchNewsItem } from "@/types/research";
import SkeletonBars from "@/components/ui/SkeletonBars";
import { emptyLine, type BusinessOk, type DomainView, type Tone } from "./research-view";

export const DOMAIN_ICON: Record<ResearchDomain, LucideIcon> = {
  business: Building2, industryNews: Newspaper, regionNews: MapPin, local: Landmark, national: Briefcase, funds: Banknote,
};

const TONE: Record<Tone, string> = {
  ok: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  warn: "bg-amber-50 text-amber-800 ring-amber-200",
  bad: "bg-rose-50 text-rose-700 ring-rose-200",
  muted: "bg-slate-100 text-slate-600 ring-slate-200",
};
export function ToneChip({ text, tone }: { text: string; tone: Tone }) {
  return <span className={`shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-px-11 font-bold tabular-nums ring-1 ${TONE[tone]}`}>{text}</span>;
}

export function VerdictBadge({ item }: { item: ResearchGrantItem }) {
  if (item.urgent) return <ToneChip text="소진 임박" tone="bad" />;
  return item.verdict === "match" ? <ToneChip text="맞음" tone="ok" /> : <ToneChip text="확인 필요" tone="warn" />;
}

/** 「지역 · 최대 한도 · 마감 D-n」 — 아는 것만. */
export function grantMeta(item: ResearchGrantItem, today: string): string {
  const d = dday(item.deadlineDate, today);
  const deadline = d === null ? (item.deadlineDate ? "" : item.deadlineText) : d === 0 ? "오늘 마감" : `마감 D-${d}`;
  return [item.regionText, item.maxAmount, deadline].map((s) => s.trim()).filter(Boolean).join(" · ");
}

export function GrantRow({ item, today, selected, onSelect }: { item: ResearchGrantItem; today: string; selected?: boolean; onSelect?: () => void }) {
  // 작업대(onSelect)는 오른쪽 상세가 있어 한 줄, 서랍·폰은 상세가 없어 두 줄까지 보인다.
  const cut = onSelect ? "truncate" : "line-clamp-2";
  const body = (
    <>
      <span className={`flex min-w-0 gap-1.5 ${onSelect ? "items-center" : "items-start"}`}>
        <VerdictBadge item={item} />
        <span className={`min-w-0 ${cut} text-sm font-bold text-slate-900`}>{item.title}</span>
      </span>
      <span className="mt-0.5 block truncate text-xs text-slate-600 tabular-nums">{grantMeta(item, today)}</span>
      {item.verdict === "check" && item.reasons[0] && <span className={`mt-0.5 block ${cut} text-xs text-amber-800`}>{item.reasons.join(" · ")}</span>}
    </>
  );
  if (onSelect) {
    return (
      <li className="list-row">
        <button type="button" aria-current={selected ? "true" : undefined} onClick={onSelect}
          className={`block w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${selected ? "bg-blue-50 hover:bg-blue-50" : ""}`}>
          {body}
        </button>
      </li>
    );
  }
  return (
    <li className="list-row py-2">
      {item.link ? <a href={item.link} target="_blank" rel="noopener noreferrer" className="block rounded-md hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">{body}</a> : body}
    </li>
  );
}

function QueryLine({ label, query, className }: { label: string; query: string; className: string }) {
  return <p className={`break-words text-xs text-slate-500 ${className}`}>{label} <span className="font-bold text-slate-700">{query}</span></p>;
}

export function NewsRow({ item }: { item: ResearchNewsItem }) {
  return (
    <li className="list-row py-2">
      <a href={item.link} target="_blank" rel="noopener noreferrer" className="group block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
        <span className="block text-xs text-slate-500 tabular-nums">{[item.source, item.date].filter(Boolean).join(" · ")}</span>
        <span className="mt-0.5 block text-sm font-bold text-slate-900 group-hover:text-blue-700 group-hover:underline group-hover:underline-offset-2">{item.title}</span>
        {item.summary && <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-slate-600">{item.summary}</span>}
      </a>
    </li>
  );
}

const NTS_MISS: Record<string, string> = { no_key: "연결 전", no_input: "사업자번호 없음", error: "불러오지 못함", invalid: "사업자번호 오류", not_found: "국세청에 없는 번호" };
const NPS_MISS: Record<string, string> = { no_key: "연결 전", no_input: "업체명 없음", error: "불러오지 못함" };

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="space-y-1 text-sm">
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <div key={k} className="flex gap-3"><dt className="w-20 shrink-0 text-slate-500">{k}</dt><dd className="min-w-0 break-words tabular-nums text-slate-900">{v}</dd></div>
      ))}
    </dl>
  );
}
function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="list-row py-2"><h3 className="mb-1 text-xs font-bold text-slate-500">{title}</h3>{children}</section>;
}

/** 사업자정보 — 국세청 · 국민연금(가입 사업장) · 채용사이트 바로가기. */
export function BusinessView({ data }: { data: BusinessOk }) {
  const { nts, nps, links } = data;
  return (
    <div>
      <Part title="국세청">
        {nts.status === "ok"
          ? <Rows rows={[["사업자번호", formatBizNo(nts.bizNo)], ["상태", nts.state], ["과세유형", nts.taxType], ["폐업일", nts.closedAt], ["구분", nts.entityGuess]]} />
          : <p className="text-sm text-slate-500">{NTS_MISS[nts.status]}</p>}
      </Part>
      <Part title="국민연금 가입 사업장">
        {nps.status !== "ok" ? <p className="text-sm text-slate-500">{NPS_MISS[nps.status]}</p>
          : nps.items.length === 0 ? <p className="text-sm text-slate-500">없음</p>
          : (
            <ul className="space-y-2">
              {nps.items.map((w) => (
                <li key={`${w.name}|${w.address}`}>
                  <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-slate-900">
                    {w.name}
                    {w.kind && <ToneChip text={w.kind} tone="muted" />}
                    {!w.active && <ToneChip text="탈퇴" tone="bad" />}
                  </p>
                  <Rows rows={[["가입자", w.members == null ? "" : `${w.members.toLocaleString("ko-KR")}명${w.dataMonth ? ` (${w.dataMonth})` : ""}`], ["업종", w.industry], ["등록일", w.registeredAt], ["주소", w.address]]} />
                </li>
              ))}
            </ul>
          )}
      </Part>
      <Part title="사업자번호 웹 검색">
        <WebList label="네이버" web={data.web.naver} />
        <WebList label="다음" web={data.web.daum} />
      </Part>
      {links.length > 0 && (
        <Part title="기업정보">
          <p className="flex flex-wrap gap-1.5">
            {links.map((l) => (
              <a key={l.label} href={l.url} target="_blank" rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                {l.label}<ExternalLink className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              </a>
            ))}
          </p>
        </Part>
      )}
    </div>
  );
}

const WEB_MISS: Record<string, string> = { no_key: "연결 전", no_input: "사업자번호 없음", error: "불러오지 못함" };
/** 포털 하나의 웹문서 — 포털 이름 칩 + 제목(원문 새 탭)·출처·요약 한 줄. 결과 순서 그대로. */
function WebList({ label, web }: { label: string; web: BusinessOk["web"]["naver"] }) {
  return (
    <div className="mt-1 first:mt-0">
      <p className="flex items-center gap-1.5 text-xs font-bold text-slate-600"><ToneChip text={label} tone="muted" />{web.status !== "ok" ? <span className="font-medium text-slate-500">{WEB_MISS[web.status]}</span> : web.items.length === 0 ? <span className="font-medium text-slate-500">결과 없음</span> : null}</p>
      {web.status === "ok" && web.items.length > 0 && (
        <ul className="mt-1">
          {web.items.map((w) => (
            <li key={w.link} className="py-1">
              <a href={w.link} target="_blank" rel="noopener noreferrer" className="group block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                <span className="block truncate text-sm font-bold text-slate-900 group-hover:text-blue-700 group-hover:underline group-hover:underline-offset-2">{w.title}</span>
                <span className="block truncate text-xs text-slate-500">{[w.source, w.summary].filter(Boolean).join(" · ")}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function MissLine({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <p className="flex items-center gap-2 py-2 text-sm text-slate-500">
      {text}
      {onRetry && (
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-bold text-blue-700 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
          <RotateCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />다시
        </button>
      )}
    </p>
  );
}

/** 분야 하나의 내용 — 도착 전·멈춤·결과. 공고 줄을 고르게 하려면 onSelectGrant 를 준다(작업대). */
export function DomainContent({ view, today, onRetry, selectedGrant, onSelectGrant }: {
  view: DomainView; today: string; onRetry: () => void;
  selectedGrant?: string; onSelectGrant?: (id: string) => void;
}) {
  if (view.kind === "loading") return <SkeletonBars label="불러오는 중" rows={3} className="py-2" />;
  if (view.kind === "miss") return <MissLine text={view.text} onRetry={view.retry ? onRetry : undefined} />;
  if (view.kind === "business") return <BusinessView data={view.data} />;
  const empty = emptyLine(view);
  const emptyRow = empty && <p className="py-2 text-sm text-slate-500">{empty}</p>;
  if (view.kind === "news") return (
    <>
      {/* 실제로 찾은 말 — 아이템·업종 중 무엇으로 좁혔는지 */}
      <QueryLine label="검색어" query={view.query} className="pt-1" />
      {emptyRow || <ul>{view.items.map((n) => <NewsRow key={n.link + n.title} item={n} />)}</ul>}
      {/* 아이템 기사가 10건이 안 돼 업종 말로 넓혀 채운 기사 */}
      {view.fill && (
        <>
          <QueryLine label="업종으로 넓혀서" query={view.fill.query} className="mt-1 border-t border-slate-100 pt-2" />
          <ul>{view.fill.items.map((n) => <NewsRow key={n.link + n.title} item={n} />)}</ul>
        </>
      )}
    </>
  );
  if (emptyRow) return emptyRow;
  return <GrantList items={view.list.items} today={today} selectedGrant={selectedGrant} onSelectGrant={onSelectGrant} />;
}

const GRANT_PAGE = 30;
/** 공고 줄 — 30건씩(조건이 비면 수백 건이 될 수 있다). */
function GrantList({ items, today, selectedGrant, onSelectGrant }: { items: ResearchGrantItem[]; today: string; selectedGrant?: string; onSelectGrant?: (id: string) => void }) {
  const [shown, setShown] = useState(GRANT_PAGE);
  return (
    <>
      <ul>
        {items.slice(0, shown).map((g) => (
          <GrantRow key={g.id} item={g} today={today} selected={selectedGrant === g.id} onSelect={onSelectGrant ? () => onSelectGrant(g.id) : undefined} />
        ))}
      </ul>
      {items.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + GRANT_PAGE)} className="mt-1 h-9 w-full rounded-lg text-sm font-bold text-blue-700 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
          더 보기 <span className="tabular-nums">{(items.length - shown).toLocaleString("ko-KR")}</span>
        </button>
      )}
    </>
  );
}
