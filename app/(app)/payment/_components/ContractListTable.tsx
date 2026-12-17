/** 업체 보기 목록. PC와 모바일 모두 진행건 단위이며 진행이 없는 계약만 업체 단위다. */
"use client";

import { Fragment, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { isTerminatedContract, WAITING_PROGRESS } from "@/types";
import { formatWon } from "@/lib/format/money";
import { allHalted, averageProgress, isHaltedSlot, slotOf } from "@/lib/analytics/contract-slots";
import type { CompanyWorkItem } from "../_lib/company-work-view";
import { fmtDate, renderNameWithHighlight } from "./nameHighlight";
import WorkActivityBadge, { type ActivityLoadState } from "./WorkActivityBadge";
import { isManualContractLink } from "@/util/contract-link";
import MeetingLinkPicker from "./MeetingLinkPicker";
import { WaitBadge } from "./ProgressWaitFields";
import { GrantChip } from "./GrantMatchBox";
import type { GrantMatchesResponse } from "@/lib/analytics/grant-match";

interface Props {
  items: CompanyWorkItem[];
  selectedKey: string | null;
  onSelect: (item: CompanyWorkItem) => void;
  highlight?: string;
  courseStartISO?: string;
  activityState?: ActivityLoadState;
  renderDetail?: (item: CompanyWorkItem) => ReactNode;
  detailExpanded?: boolean;
  onToggleDetail?: () => void;
  /** 맞춤공고 판정(실무/수납 page) — 카드 칩 「공고 N」. */
  grants?: GrantMatchesResponse;
  /** 앞 묶음 다음 번호부터(장기관리 묶음, 2026-10-31). */
  startIndex?: number;
  /** 주소(?row=)로 찾아온 계약 행 — 카드가 잠깐 빛난다(방금 저장한 계약). */
  arrivalRow?: number | null;
}

export default function ContractListTable({ items, selectedKey, onSelect, highlight, activityState, renderDetail, detailExpanded = true, onToggleDetail, grants, startIndex = 0, arrivalRow = null }: Props) {
  // 「영업기록 없음」 을 누르면 미팅 고르기 → 연결(belie 2026-09-29). 행 선택 버튼 안이라 클릭을 행으로 넘기지 않는다.
  const [linking, setLinking] = useState<{ row: number; 업체명: string } | null>(null);
  const openLink = (row: number | undefined, 업체명: string) => (e: MouseEvent | KeyboardEvent) => {
    if ("key" in e && e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    e.stopPropagation();
    if (row) setLinking({ row, 업체명 });
  };
  return (<>
    {linking && <MeetingLinkPicker row={linking.row} 업체명={linking.업체명} onClose={() => setLinking(null)}
      onLinked={(failures) => { setLinking(null); if (failures.length) window.alert(`연결했어요. 다만 ${failures.join("·")} 옮기기에 실패했어요. 새로고침 후 확인해 주세요.`); }} />}
    <div className="space-y-1.5 p-2" aria-label="계약 목록" role={renderDetail ? "group" : "listbox"}>
      {items.map((item, index) => {
        const { cp, work, works, hasProgress } = item;
        const selected = item.key === selectedKey;
        // 업체당 한 장 — 진행건이 여럿이면 줄마다 보여 주고, 수수료는 합계·진행률은 평균(belie 2026-09-29).
        // 중도중지 진행건은 평균에서 뺀다 — 전부 중도중지면 퍼센트 대신 「중도중지」(2026-10-23 belie).
        const workSlots = works.map((w) => slotOf(cp, w.slot));
        const allStopped = allHalted(workSlots);
        const pct = allStopped ? 0 : averageProgress(workSlots);
        const fee = works.reduce((sum, w) => sum + slotOf(cp, w.slot).수납액, 0);
        // 해지만 흐리게 — 이월(아레나 시작 전) 계약도 또렷하게(2026-10-08 belie).
        const muted = isTerminatedContract(cp);
        const inlineOpen = Boolean(renderDetail && selected && detailExpanded);
        return (
          <div key={item.key}>
            <button type="button" role={renderDetail ? undefined : "option"} aria-selected={renderDetail ? undefined : selected}
              aria-current={renderDetail && selected ? "true" : undefined} aria-expanded={renderDetail ? inlineOpen : undefined}
              aria-controls={renderDetail && selected ? `payment-company-detail-${item.key}` : undefined}
              data-payment-company-summary data-row={cp.row ?? undefined} data-work-key={item.key}
              onClick={() => selected && renderDetail ? onToggleDetail?.() : !selected ? onSelect(item) : undefined}
              className={`relative w-full scroll-mt-app-content border px-3 py-2.5 text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${selected ? `z-10 border-blue-400 bg-gradient-to-r from-blue-100 via-blue-50 to-white shadow-[0_8px_24px_rgba(37,99,235,.12)] ${inlineOpen ? "rounded-t-xl border-b-blue-100" : renderDetail ? "rounded-xl" : "rounded-l-xl"} pc:rounded-r-none pc:border-r-0` : "rounded-xl border-slate-200 bg-white hover:border-blue-200 hover:bg-slate-50"} ${muted && !selected ? "opacity-60" : ""} ${cp.row != null && cp.row === arrivalRow ? "fx-glow" : ""}`}>
              <span className="flex min-w-0 items-center gap-2">
                <span data-company-number className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-px-11 font-bold ${selected ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-500"}`}>{startIndex + index + 1}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-extrabold text-slate-900">{renderNameWithHighlight(cp.업체명, highlight)}</span>
                {isManualContractLink(cp.linkedMeetingId) && <span role="button" tabIndex={0} title="눌러서 영업기록(미팅)과 연결" aria-label={`${cp.업체명} 영업기록과 연결`}
                  onClick={openLink(cp.row, cp.업체명)} onKeyDown={openLink(cp.row, cp.업체명)}
                  className="shrink-0 rounded border border-dashed border-slate-300 bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-500 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700">영업기록 없음 ＋</span>}
                <GrantChip 계약일={cp.계약일} 업체명={cp.업체명} grants={grants}/>
                {hasProgress ? <WorkActivityBadge activity={work} state={activityState} /> : <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-px-11 font-semibold text-slate-600">진행 없음</span>}
                {selected && <span className="shrink-0 rounded-full bg-blue-700 px-1.5 py-0.5 text-px-10 font-bold text-white">조회 중</span>}
              </span>
              {hasProgress ? works.map((w) => {
                const data = slotOf(cp, w.slot);
                const halted = isHaltedSlot(data);
                return (<Fragment key={w.key}>
                <span className={`mt-1 flex min-w-0 items-center gap-1.5 pl-7 text-px-11 font-semibold ${halted ? "text-slate-400" : w.key === work.key ? "text-blue-700" : "text-blue-600/80"}`}>
                  <span className="min-w-0 truncate">{`진행 ${w.slot} · ${w.institution || "기관 미입력"}${w.product ? ` · ${w.product}` : ""}`}</span>
                  {halted && <span className="shrink-0 rounded bg-slate-200 px-1.5 py-0.5 text-px-10 font-semibold text-slate-600">중도중지</span>}
                  <WaitBadge slot={data} size="10" />
                </span>
                {data.진행률 === WAITING_PROGRESS && data.대기사유?.trim() && <span className="block truncate pl-7 text-px-11 text-violet-700">사유: {data.대기사유}</span>}
              </Fragment>);}) : <span className="mt-1 block truncate pl-7 text-px-11 font-semibold text-blue-700">진행건 미등록</span>}
              <span className="mt-0.5 grid grid-cols-[1fr_auto] gap-x-2 pl-7 text-px-11 tabular-nums">
                <span className="truncate text-slate-500">{fmtDate(cp.계약일)} · 수임비 {formatWon(cp.수임비)}</span>
                {/* 수수료는 돈이 들어온 뒤에만(belie 2026-12-12 「돈이 나오기까지는 의미가 없어」). */}
                {fee > 0 ? <span className="font-semibold text-emerald-600">수수료 {formatWon(fee)}</span> : <span aria-hidden="true" />}
                <span className="col-span-2 mt-1 flex items-center gap-2 text-blue-600"><span>{allStopped ? "진행 중도중지" : `진행 ${pct}%${works.length > 1 ? ` (평균 · ${works.length}건)` : ""}`}</span><span className="h-1 flex-1 overflow-hidden rounded-full bg-slate-200"><span className="block h-full rounded-full bg-gradient-to-r from-sky-400 to-blue-600" style={{ width: `${pct}%` }}/></span></span>
              </span>
            </button>
            {renderDetail && selected && <div id={`payment-company-detail-${item.key}`} hidden={!detailExpanded} className="rounded-b-xl border border-t-0 border-blue-400 bg-white">{renderDetail(item)}</div>}
          </div>
        );
      })}
    </div>
  </>);
}
