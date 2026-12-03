"use client";
/**
 * 할 일 구역의 한 줄 — 밀린 날수 배지 · (PC) 종류 칩 · 업체명(줄바꿈) · 해야 할 일 · 「STEP n 단계 · 기준일 · 기관」 · (넓은 PC) 이유 칩 · 「열기」.
 * 폰(1024px 미만)은 배지 + 「업체 / 할 일 · 다른 데 없는 정보」 두 줄짜리 링크(.tz-tap) 하나만 보인다 — 펼침·「열기」 없음(2026-12-02, 두 줄 2026-12-04).
 * inline(대시보드 페이지가 넘겨 줌)이 있는 줄은 「결과 입력」 단추로 그 자리에서 입력칸을 펼친다 — 폰은 줄 전체가 그 단추(2026-12-03).
 * 줄 하나가 컴포넌트 하나이고 key 는 item.key 로 고정이다 — 이어지는 전환(useZoneTransition)이 줄마다 고유 이름으로 자리를 잇는다.
 */
import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import type { Route } from "next";
import { ArrowRightCircle, ArrowUpRight, CalendarDays, ChevronRight, PencilLine, Phone, SquareCheck, Users, type LucideIcon } from "lucide-react";
import DisclosureChevron from "@/components/ui/DisclosureChevron";
import { followUpBadgeLabel, type FollowUpItem, type FollowUpStep } from "@/lib/analytics/dashboard-follow-ups";
import { followUpReasonChips, followUpWorkKind, FOLLOW_UP_WORK_KIND_LABEL, type FollowUpWorkKind } from "@/lib/analytics/follow-up-work-kind";

export const FOLLOW_UP_STEP_LABEL: Record<FollowUpStep, string> = { "2": "DB관리", "3": "일정·계약", "4": "실무/수납" };
/** 종류 칩·오른쪽 열 「종류」 보기가 같이 쓰는 아이콘. */
export const WORK_KIND_ICON: Record<FollowUpWorkKind, LucideIcon> = { call: Phone, date: CalendarDays, meeting: Users, record: PencilLine, plan: ArrowRightCircle, todo: SquareCheck };

/** 상세 한 줄(detail)에서 이유·할 일·정보 칸과 겹치는 조각을 뺀 나머지 — 채널·장소처럼 다른 데 없는 것만 남긴다. */
export function followUpDetailNotes(item: Pick<FollowUpItem, "detail" | "reasons" | "action" | "facts" | "dueISO">): string[] {
  const shown = new Set([...item.reasons, item.action, item.dueISO ?? "", ...item.facts.flatMap(f => [f.value, `${f.label} ${f.value}`])]);
  return [...new Set(item.detail.split(" · ").map(part => part.trim()).filter(part => part !== "" && !shown.has(part)))];
}

/**
 * 폰 줄의 셋째 줄 「왜 떴는지」(belie 2026-12-02 모바일 단순화) — 쉬운 말 이유 두 개까지.
 * 이유가 없거나 할 일과 같은 말뿐인 단순 일정은 다른 데 없는 조각(시간·장소·채널), 그것도 없으면 기준일. 밀린 일만 late(붉게).
 */
export function followUpPhoneReason(item: FollowUpItem): { text: string; late: boolean } {
  const due = item.dueISO ? item.dueISO.slice(5).replace("-", ".") : "날짜 확인";
  const chips = followUpReasonChips(item).filter(chip => chip !== item.action); // 「오늘 미팅 / 오늘 미팅」처럼 할 일과 같은 말은 빼고
  const text = chips.join(" · ") || followUpDetailNotes(item).join(" · ") || due;
  return { text, late: item.group === "overdue" || item.group === "long-overdue" };
}

/**
 * 폰 줄 둘째 줄의 회색 꼬리(belie 2026-12-04 「세 줄 부담·겹치는 정보」) — 할 일 문구·이유·배지와 겹치지 않는 조각만.
 * 이유(「다음 할 일 비어 있음」「첫 연락 전」…)는 할 일 문구가, 밀린 정도는 D+ 배지가 이미 말한다 → 기관·시각·장소·채널처럼 다른 데 없는 것만 남긴다.
 * 「기관 미정」은 할 일 문구(진행기관 확인)가 이미 말하므로 뺀다.
 */
export function followUpPhoneNote(item: FollowUpItem): string {
  // 기관은 사실 칸에 있어 상세 조각에서는 빠지지만, 폰에서는 같은 업체의 진행건 줄을 가르는 유일한 단서라 맨 앞에 둔다(「미정」 제외).
  const institution = item.facts.find(f => /기관/.test(f.label))?.value.trim();
  const parts = [institution && institution !== "미정" ? institution : "", ...followUpDetailNotes(item)].filter(part => part && part !== "기관 미정");
  return [...new Set(parts)].join(" · ");
}

/**
 * 펼친 상세 — 「이 일이 뜬 이유」(이유 목록)와 「정보」(이름표 위·값 아래 칸)를 나눠 보여 준다. 같은 말을 두 번 쓰지 않는다.
 * 할 일 줄(FollowUpRow)과 「예정된 일」 창(FollowUpsDetailPanel)이 같이 쓴다. lead 는 정보 맨 앞에 더할 칸(창은 표가 잘려 업체·할 일을 다시 보인다).
 */
export function FollowUpDetail({ item, lead = [] }: { item: FollowUpItem; lead?: Array<{ label: string; value: string }> }) {
  const notes = followUpDetailNotes(item);
  return <div className="tz-detail">
    <div className="tz-detail-why">
      <p className="tz-detail-label">이 일이 뜬 이유</p>
      <ul>{item.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
    </div>
    <div className="tz-detail-info">
      <p className="tz-detail-label">정보</p>
      <dl>
        {lead.map(f => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
        <div><dt>기준일</dt><dd>{item.dueISO ?? "날짜 확인"}</dd></div>
        {item.facts.map(f => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
      </dl>
      {notes.length > 0 && <p className="tz-detail-note">{notes.join(" · ")}</p>}
    </div>
  </div>;
}

export default function FollowUpRow({ item, primary, expanded, onToggle, transitionName, inline, acting = false, onAct }: {
  item: FollowUpItem;
  /** 목록 맨 윗줄만 주 버튼. */
  primary: boolean;
  expanded: boolean;
  onToggle: () => void;
  /** 이어지는 전환용 고유 이름(useZoneTransition) — 화면에 그려진 앞쪽 줄에만 준다. 전환이 도는 동안에만 CSS 가 쓴다. */
  transitionName?: string;
  /** 그 자리에서 끝내는 입력칸(지금은 미팅 결과 입력) — 없으면 예전처럼 「열기」로 해당 탭에 간다. */
  inline?: ReactNode;
  acting?: boolean;
  onAct?: () => void;
}) {
  const context = item.facts.find(f => /기관/.test(f.label))?.value ?? item.facts.find(f => /상태/.test(f.label))?.value;
  const kind = followUpWorkKind(item), KindIcon = WORK_KIND_ICON[kind], chips = followUpReasonChips(item);
  const due = item.dueISO ? `기준일 ${item.dueISO.slice(5).replace("-", ".")}` : "날짜 확인";
  const note = followUpPhoneNote(item);
  const tapText = <span className="tz-tap-text">
    <strong>{item.company}</strong>
    <span>{item.action}{note && <small> · {note}</small>}</span>
  </span>;
  return <li className="tz-row" data-group={item.group} data-expanded={expanded} style={transitionName ? { "--tz-vt-name": transitionName } as CSSProperties : undefined}>
    <span className="ft-badge" data-tone={item.group}>{followUpBadgeLabel(item.badge)}</span>
    {/* 종류 칩 — PC 에서만(폰 줄은 이미 세 줄 높이). 색 없이 아이콘 + 두세 글자, 같은 폭이라 세로로 훑는다. */}
    <span className="tz-kind" data-kind={kind}><KindIcon size={13} aria-hidden />{FOLLOW_UP_WORK_KIND_LABEL[kind]}</span>
    <button type="button" className="tz-what" aria-expanded={expanded} aria-label={`${item.company} · ${item.action} 상세`} onClick={onToggle}>
      <span className="tz-what-text">
        <span className="tz-title"><strong>{item.company}</strong> <span>· {item.action}</span></span>
        <small><span className="tz-meta-step">STEP {item.step} {FOLLOW_UP_STEP_LABEL[item.step]} · </span>{due}{context ? ` · ${context}` : ""}</small>
      </span>
      <DisclosureChevron open={expanded} />
    </button>
    {/* 이유 칩 — 넓은 PC 에서만, 최대 두 개. 좁으면 빠지고 줄을 펼치면 전부 보인다. */}
    {chips.length > 0 && <span className="tz-reasons" aria-label="이 일이 생긴 이유">{chips.map(chip => <span key={chip}>{chip}</span>)}</span>}
    {inline ? <button type="button" className={primary || acting ? "tz-go btn-depth-blue" : "tz-go"} aria-expanded={acting} onClick={onAct}>결과 입력<DisclosureChevron open={acting} /></button>
      : <Link href={item.href as Route} className={primary ? "tz-go btn-depth-blue" : "tz-go"} aria-label={`${item.company} ${item.action} 열기`}>열기<ArrowUpRight size={13} aria-hidden /></Link>}
    {/* 폰 줄(1024px 미만) — 펼침·「열기」 대신 줄 전체가 링크. 업체 / 할 일 · 회색 꼬리 두 줄. PC 에서는 숨긴다. */}
    {inline ? <button type="button" className="tz-tap" aria-expanded={acting} onClick={onAct}>{tapText}<DisclosureChevron open={acting} /></button>
      : <Link href={item.href as Route} className="tz-tap" aria-label={`${item.company} ${item.action} 열기`}>{tapText}<ChevronRight size={16} aria-hidden /></Link>}
    {expanded && <FollowUpDetail item={item} />}
    {inline && acting && <div className="tz-inline" role="region" aria-label={`${item.company} ${item.action}`}>
      {inline}
      <Link href={item.href as Route} className="tz-inline-open">{FOLLOW_UP_STEP_LABEL[item.step]} 탭에서 보기<ArrowUpRight size={13} aria-hidden /></Link>
    </div>}
  </li>;
}
