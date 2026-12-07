/**
 * PaymentSlotForm v2 — 1 분할수납 슬롯 입력 (6 필드).
 * 시트 매핑: M~R (수납1) / S~X (수납2) / Y~AD (수납3)
 *
 * 필드: 진행기관 / 진행률(dropdown) / 현황 / 승인금액(원) / 수납액(원) / 수납일
 *
 * v9 prototype 매칭:
 *   - 슬롯별 색상 (1=emerald / 2=blue / 3=violet)
 *   - 진행도 볼륨바 (5등분 클릭 — 0/20/40/60/80/100%)
 *   - 천 단위 콤마 input + 커서 위치 보정
 *   - 동일 % 재클릭 시 0% 토글
 */
"use client";

import DisclosureChevron from '@/components/ui/DisclosureChevron';
import { useEffect, useId, useState } from "react";
import { HALTED_PROGRESS, WAITING_PROGRESS, type ContractPayment, type PaymentSlot, type Progress, type Todo } from "@/types";
import MoneyInput from "@/components/ui/MoneyInput";
import DateInputCustom from "@/components/ui/DateInputCustom";
import { formatMoneyInput, formatWon } from "@/lib/format/money";
import TodoSection from "./TodoSection";
import ProgressWaitFields, { WaitBadge } from "./ProgressWaitFields";
import { sameInstitution } from "@/util/institution-match";
import { todoSlotOf } from "@/lib/analytics/todo-slot";
import type { SlotSource } from "@/lib/analytics/contract-slots";
import WorkActivityBadge from "./WorkActivityBadge";
import { activityLabel } from "../_lib/institution-view";
import { activityTodayISO } from "../_lib/payment-progress";
import { isValidISODate } from "@/util/week";

const SLOT_STYLES = {
  1: {
    name: "진행 1",
    family: "emerald" as const,
    card: "border-emerald-300 bg-emerald-50/70",
    head: "bg-emerald-50",
    pctText: "text-emerald-700",
    chip: "bg-emerald-100 text-emerald-800",
    chipFull: "bg-emerald-600 text-white",
    segLow: "bg-emerald-300",
    segMid: "bg-emerald-500",
    segHigh: "bg-emerald-700",
  },
  2: {
    name: "진행 2",
    family: "blue" as const,
    card: "border-blue-300 bg-blue-50/70",
    head: "bg-blue-50",
    pctText: "text-blue-700",
    chip: "bg-blue-100 text-blue-800",
    chipFull: "bg-blue-700 text-white",
    segLow: "bg-blue-300",
    segMid: "bg-blue-500",
    segHigh: "bg-blue-700",
  },
  3: {
    name: "진행 3",
    family: "violet" as const,
    card: "border-violet-300 bg-violet-50/70",
    head: "bg-violet-50",
    pctText: "text-violet-700",
    chip: "bg-violet-100 text-violet-800",
    chipFull: "bg-violet-600 text-white",
    segLow: "bg-violet-300",
    segMid: "bg-violet-500",
    segHigh: "bg-violet-700",
  },
} as const;

// 「중도중지」 = 수납 없이 끝난 진행건 — 오늘 챙길 일·업무 현황에서 빠진다(2026-10-23 belie).
// 「조건 대기」 = 조건이 풀리길 기다리는 진행건 — 사유·기간(단기/장기관리)을 함께 적는다.
const PROGRESS_OPTIONS: Progress[] = ["", "0%", "20%", "40%", "60%", "80%", "100%", WAITING_PROGRESS, HALTED_PROGRESS];
const HALTED_BADGE = "shrink-0 rounded bg-slate-200 px-1.5 py-0.5 text-px-11 font-semibold text-slate-600";

function progressToPct(p: Progress): number {
  if (p === "" || p === "0%" || p === HALTED_PROGRESS || p === WAITING_PROGRESS) return 0;
  return parseInt(p, 10) || 0;
}

function pctToProgress(pct: number): Progress {
  if (pct === 0) return "";
  return `${pct}%` as Progress;
}

/** 진행건 색 — 1·2·3 색을 4번부터 되풀이한다(진행건 개수 제한 없음, 2026-10-31). */
const styleOf = (slotIdx: number) => SLOT_STYLES[(((slotIdx - 1) % 3) + 1) as 1 | 2 | 3];

function getSegClass(slotIdx: number, pct: number): string {
  if (pct === 0) return "bg-slate-300";
  const s = styleOf(slotIdx);
  if (pct <= 40) return s.segLow;
  if (pct <= 80) return s.segMid;
  return s.segHigh;
}

interface Props {
  slotId?: string;
  index: number;
  slot: PaymentSlot;
  removable?: boolean; // 맨 뒤 진행건만(1번 제외) 제거 가능
  onChange: (next: PaymentSlot) => void;
  onRemove?: () => void;
  /** Scope 2 — ToDo 섹션. contractRef 있을 때만 표시 (신규 계약은 미표시). */
  contractRef?: string;
  companyName?: string;
  /** 이 계약 전체 ToDo — 슬롯이 institutionRef(=진행기관)로 필터. */
  todos?: Todo[];
  focusTodoId?: string | null; // 캘린더 포커스 ToDo → TodoSection 전달.
  /** 저장본(cp) 진행기관 — ToDo 키(draft 아닌 저장값과만 묶어 새로고침 후 매칭 유지). */
  savedInstitution?: string;
  /** 저장본 계약 — 기록을 진행건 번호로 나눌 때 쓴다(todo-slot). 없으면 옛 방식(기관 이름). */
  savedContract?: SlotSource;
  /** [3] 진행기관 콤보박스 후보 (자유입력 + 과거값 자동완성). */
  institutionOptions?: string[];
  /** [4] ToDo 추가 시 미저장 진행기관이면 이 콜백으로 슬롯(계약)을 먼저 저장. */
  onEnsureSaved?: () => void;
  /** 기관 목록의 진행건 선택 시 완료되어 접힌 슬롯도 연다. */
  autoOpen?: boolean;
  focusRequestId?: number;
}

/** 공용 부품 별칭 — 0/빈값은 빈칸(기존 fmtComma 시맨틱 승계). 중복 구현 제거. */
const fmtComma = formatMoneyInput;

export default function PaymentSlotForm({
  slotId,
  index,
  slot,
  removable,
  onChange,
  onRemove,
  contractRef,
  companyName,
  todos,
  focusTodoId,
  savedInstitution,
  savedContract,
  institutionOptions,
  onEnsureSaved,
  autoOpen = false,
  focusRequestId,
}: Props) {
  const style = styleOf(index);
  const pct = progressToPct(slot.진행률);
  const fillClass = getSegClass(index, pct);
  const chipClass = pct >= 100 ? style.chipFull : style.chip;

  const set = <K extends keyof PaymentSlot>(key: K, value: PaymentSlot[K]) =>
    onChange({ ...slot, [key]: value });

  // 5등분 클릭 영역 (각 영역 = 20%, 동일 % 재클릭 시 0%)
  const segments = [20, 40, 60, 80, 100] as const;

  // 진행건은 모두 접힌 채 시작(2026-10-27·31 belie 「실무진행은 다 접어 놓기」 — 비어 있는 진행건도 접힘).
  // 예외(autoOpen): 캘린더·알림으로 찾아온 진행건, 방금 「진행 추가」로 만든 진행건(바로 적어야 하므로 — ContractSlots).
  const halted = slot.진행률 === HALTED_PROGRESS;
  const waiting = slot.진행률 === WAITING_PROGRESS;
  const [open, setOpen] = useState(autoOpen);
  useEffect(() => { if (autoOpen) setOpen(true); }, [autoOpen, focusRequestId]);
  const pctColor = pct === 0 ? "text-slate-400" : style.pctText;
  // 이 진행건의 기록(번호로, 옛 기록은 기관 이름으로) · 다음 할 일 배지 = 미완료 Todo 가장 이른 예정일(2026-10-31 belie, 접혀도 보이게).
  const slotTodos = (todos ?? []).filter((t) => savedContract ? todoSlotOf(savedContract, t).slot === index : sameInstitution(t.institutionRef, savedInstitution));
  const nextTodo = slotTodos.filter((t) => (t.기록종류 ?? "todo") !== "history" && !t.완료여부 && isValidISODate(t.예정일자)).map((t) => t.예정일자).sort()[0];

  return (
    <div id={slotId} data-slot-label={`진행 ${index}${slot.진행기관 ? ` · ${slot.진행기관}` : ""}`} className={`scroll-mt-28 rounded-lg border p-3 shadow-sm ${style.card}`}>
      {/* 슬롯 헤더 — 클릭으로 접기/펼치기. 기본 접힘. 펼치면 「실무진행」 제목 아래에 붙는다(2026-10-31 belie). */}
      <div
        data-payment-slot-head={open ? "sticky" : undefined}
        className={`flex cursor-pointer items-center justify-between gap-2 ${
          open ? `payment-slot-head -mx-3 -mt-3 mb-2.5 rounded-t-lg px-3 pb-2 pt-3 ${style.head}` : ""
        }`}
        onClick={() => setOpen((v) => !v)}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); setOpen(value => !value); } }}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">{/* 좁은 화면에선 요약이 아랫줄로(2026-11-07) */}
          <div
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold leading-none ${chipClass}`}
          >
            {index}
          </div>
          <span className="min-w-0 truncate text-sm font-semibold text-slate-800">
            {`진행 ${index}`}{slot.진행상품 ? ` : ${slot.진행상품}` : ""}
          </span>
          {/* 접힘 요약: 진행기관 · 진행률 · 수납/승인 */}
          {!open && (
            <span className="ml-1 flex min-w-0 items-center gap-1.5 truncate text-xs text-slate-500">
              <span className="truncate font-medium text-slate-600">
                {slot.진행기관 || "기관 미입력"}
              </span>
              {halted ? <span className={HALTED_BADGE}>중도중지</span> : waiting ? <WaitBadge slot={slot} /> : <span className={`shrink-0 font-semibold ${pctColor}`}>· {pct}%</span>}
              {waiting && slot.대기사유?.trim() && <span className="truncate text-violet-700">사유: {slot.대기사유}</span>}
              {(slot.승인금액 > 0 || slot.수납액 > 0) && (
                <span
                  className="shrink-0"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  · {formatWon(slot.수납액)} / {formatWon(slot.승인금액)}
                </span>
              )}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {nextTodo && <WorkActivityBadge activity={{ activityKind: "todo", activityDate: nextTodo, activityLabel: activityLabel("todo", nextTodo, activityTodayISO()) }} />}
          {/* [10] 주제 = 진행기관명 (펼침 시만; 접힘 땐 좌측 요약에 표시). */}
          {open && slot.진행기관 && (
            <span
              className="max-w-[140px] truncate text-xs font-semibold text-slate-600"
              title={slot.진행기관}
            >
              {slot.진행기관}
            </span>
          )}
          {removable && onRemove && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRemove(); }}
              className="shrink-0 text-xs text-slate-400 hover:text-red-500"
              aria-label="수납 제거"
              title="이 수납 제거"
            >
              ✕
            </button>
          )}
          <DisclosureChevron open={open} />
        </div>
      </div>

      {open && (
        <div className="card-open-anim">


      {/* 진행도 볼륨바 (5등분 클릭) */}
      <div className={`mb-3 ${halted ? "opacity-60" : ""}`} data-halted={halted || undefined}>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs text-slate-500">진행도</span>
          {halted ? <span className={HALTED_BADGE}>중도중지</span> : waiting ? <WaitBadge slot={slot} /> : <span className={`text-xs font-semibold ${pctColor}`}>{pct}%</span>}
        </div>
        <div className="relative h-3 overflow-hidden rounded-full bg-slate-200">
          <div
            className={`absolute inset-y-0 left-0 rounded-full ${fillClass}`}
            style={{
              width: `${pct}%`,
              transition: "width 0.3s ease-out",
            }}
          />
          <div className="absolute inset-0 flex">
            {segments.map((target) => {
              const next = pct === target ? 0 : target;
              return (
                <button
                  key={target}
                  type="button"
                  onClick={() => set("진행률", pctToProgress(next))}
                  className="flex-1 transition-colors hover:bg-white/30"
                  aria-label={`진행도 ${target}%`}
                  title={`${target}%`}
                />
              );
            })}
          </div>
        </div>
        <div className="mt-1 flex justify-between px-0.5 text-px-11 text-slate-400">
          <span>0</span>
          <span>20</span>
          <span>40</span>
          <span>60</span>
          <span>80</span>
          <span>100</span>
        </div>
      </div>

      {/* 입력 필드 — 2026-05-17 재구성:
          진행기관 → 메모 → (진행률 + 진행내용) → (승인금액 + 수납일 + 수납액). 430px 미만은 두 칸씩(잘림 방지 2026-11-07). */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-[minmax(0,3.5fr)_minmax(0,6.5fr)]">
          <FieldCombo label="진행기관" value={slot.진행기관} placeholder="예: 소진공" options={institutionOptions ?? []} onChange={(v) => set("진행기관", v)}/>
          <FieldText label="진행상품" value={slot.진행상품} placeholder="예: 혁신성장촉진자금 일반형" onChange={(v) => set("진행상품", v)}/>
        </div>
        <FieldTextarea
          label="메모"
          value={slot.메모}
          placeholder="이 기관 진행 메모"
          onChange={(v) => set("메모", v)}
        />
        {/* ToDo 섹션 (Scope 2) — 메모와 진행률 사이, 이 기관(슬롯) 단위.
            키는 저장본(cp) 진행기관 — draft(미저장)가 아니라 저장값과만 묶음.

            2026-09-19: 공백만 달라도 ToDo 가 통째로 사라지던 것을 고쳤다 — 실제 사고.
            슬롯 진행기관이 「신용보증기금 」(끝 공백 1개), ToDo 는 「신용보증기금」이라
            `===` 가 어긋나 탭에서 안 보였다. 캘린더는 날짜로만 보니 계속 보여서
            「캘린더엔 뜨는데 탭엔 안 뜬다」가 됐다. 눈에 보이지도 않는 차이로 기록이
            사라지면 안 되므로 `sameInstitution` 으로 **양끝 공백을 무시하고** 비교한다. */}
        {contractRef && (
          <TodoSection
            accentFamily={style.family}
            contractRef={contractRef}
            institutionRef={savedInstitution ?? ""}
            draftInstitution={slot.진행기관}
            companyName={companyName ?? ""}
            onEnsureSaved={onEnsureSaved}
            focusId={focusTodoId}
            slot={index}
            todos={slotTodos}
            ambiguousIds={savedContract ? new Set((todos ?? []).filter((t) => todoSlotOf(savedContract, t).ambiguous).map((t) => t.id)) : undefined}
          />
        )}
        <div className="grid grid-cols-2 gap-2">
          <FieldSelect
            label="진행률"
            value={slot.진행률}
            options={PROGRESS_OPTIONS}
            onChange={(v) => onChange(v === WAITING_PROGRESS ? { ...slot, 진행률: v, 대기기간: slot.대기기간 ?? "단기" } : { ...slot, 진행률: v as Progress })}
          />
          <FieldText
            label="현황"
            value={slot.현황}
            placeholder="예: 실사 진행 중"
            onChange={(v) => set("현황", v)}
          />
        </div>
        {waiting && <ProgressWaitFields slot={slot} onChange={(patch) => onChange({ ...slot, ...patch })} />}
        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 lg:grid-cols-3">
          <FieldMoney
            label="승인금액 (원)"
            value={slot.승인금액}
            placeholder="3,000,000"
            onChange={(v) => set("승인금액", v)}
          />
          <FieldDate
            label="수납일"
            value={slot.수납일}
            onChange={(v) => set("수납일", v)}
          />
          <FieldMoney
            label="수납액 (원)"
            value={slot.수납액}
            placeholder="2,000,000"
            onChange={(v) => set("수납액", v)}
          />
        </div>
      </div>
        </div>
      )}
    </div>
  );
}

// ── 필드 프리미티브 ──────────────────────────────────────────

const FIELD_INPUT_CLASS =
  "h-8 pc:h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900 transition-colors placeholder:text-slate-400 focus:border-blue-500 focus:outline-none";

const FIELD_LABEL_CLASS = "mb-0.5 block text-xs text-slate-500";

function FieldText({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (v: string) => void;
}) { const id = useId();
  return (
    <div>
      <label htmlFor={id} className={FIELD_LABEL_CLASS}>{label}</label>
      <input id={id}
        data-payment-draft-input type="text"
        value={value}
        placeholder={placeholder ?? "-"}
        onChange={(e) => onChange(e.target.value)}
        className={FIELD_INPUT_CLASS}
      />
    </div>
  );
}

function FieldTextarea({ label, value, placeholder, onChange }: { label: string; value: string; placeholder?: string; onChange: (v: string) => void }) { const id = useId();
  return <div><label htmlFor={id} className={FIELD_LABEL_CLASS}>{label}</label><textarea id={id} data-payment-draft-input rows={Math.max(2, value.split("\n").length)} value={value} placeholder={placeholder ?? "-"} onChange={(e) => onChange(e.target.value)} className="min-h-[64px] w-full resize-y rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"/></div>;
}

/** [3] 자유입력 + 과거값 자동완성(구글시트 드롭다운형). native datalist 사용. */
function FieldCombo({
  label,
  value,
  placeholder,
  options,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  options: string[];
  onChange: (v: string) => void;
}) { const id = useId();
  const listId = useId();
  return (
    <div>
      <label htmlFor={id} className={FIELD_LABEL_CLASS}>{label}</label>
      <input id={id}
        data-payment-draft-input type="text"
        list={listId}
        value={value}
        placeholder={placeholder ?? "-"}
        onChange={(e) => onChange(e.target.value)}
        className={FIELD_INPUT_CLASS}
      />
      <datalist id={listId}>
        {options.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
    </div>
  );
}

function FieldDate({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  // iOS Safari date input intrinsic width(yyyy/mm/dd)가 grid 뚫는 것 → 감싼 div·input 둘 다 min-w-0 + appearance-none(globals.css 날짜 칸 규칙도 함께).
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={FIELD_LABEL_CLASS}>{label}</label>
      <DateInputCustom id={id} value={value} onChange={onChange} ariaLabel={label} compact className="h-8 pc:h-9" />
    </div>
  );
}

function FieldSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
}) { const id = useId();
  return (
    <div>
      <label htmlFor={id} className={FIELD_LABEL_CLASS}>{label}</label>
      <select id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={FIELD_INPUT_CLASS}
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt === "" ? "—" : opt}
          </option>
        ))}
      </select>
    </div>
  );
}

/** 천 단위 콤마 + 커서 보정 — 공용 MoneyInput 위임(중복 구현 제거). 라벨 래퍼만 유지. */
function FieldMoney({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: number;
  placeholder?: string;
  onChange: (v: number) => void;
}) { const id = useId();
  return (
    <div>
      <label htmlFor={id} className={FIELD_LABEL_CLASS}>{label}</label>
      <MoneyInput id={id}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={FIELD_INPUT_CLASS}
        aria-label={label}
      />
    </div>
  );
}
