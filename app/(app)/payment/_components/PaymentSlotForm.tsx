/**
 * PaymentSlotForm v3 — 1 분할수납 슬롯 입력.
 * 시트 매핑: M~R (수납1) / S~X (수납2) / Y~AD (수납3)
 *
 * 펼친 순서(3STEP 개편 — 폰에서 수납액을 적으려면 할 일 목록 아래까지 내려가야 했다):
 *   승인금액·수납일·수납액 → 진행률·현황(진행률은 이 칸 하나만) → 진행기관·진행상품 → 메모 → 할 일.
 *   - 슬롯별 색상 (1=emerald / 2=blue / 3=violet)
 *   - 천 단위 콤마 input + 커서 위치 보정
 */
"use client";

import DisclosureChevron from '@/components/ui/DisclosureChevron';
import { useEffect, useId, useState } from "react";
import { HALTED_PROGRESS, WAITING_PROGRESS, PaymentSlot, type ContractPayment, type Progress, type Todo } from "@/types";
import MoneyInput from "@/components/ui/MoneyInput";
import DateInputCustom from "@/components/ui/DateInputCustom";
import { formatMoneyInput, formatWon } from "@/lib/format/money";
import TodoSection from "./TodoSection";
import ProgressWaitFields, { WaitBadge } from "./ProgressWaitFields";
import { sameInstitution } from "@/util/institution-match";
import { todoSlotOf } from "@/lib/analytics/todo-slot";
import { slotHasData, type SlotSource } from "@/lib/analytics/contract-slots";
import SlotDeleteConfirmModal from "./SlotDeleteConfirmModal";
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
  },
  2: {
    name: "진행 2",
    family: "blue" as const,
    card: "border-blue-300 bg-blue-50/70",
    head: "bg-blue-50",
    pctText: "text-blue-700",
    chip: "bg-blue-100 text-blue-800",
    chipFull: "bg-blue-700 text-white",
  },
  3: {
    name: "진행 3",
    family: "violet" as const,
    card: "border-violet-300 bg-violet-50/70",
    head: "bg-violet-50",
    pctText: "text-violet-700",
    chip: "bg-violet-100 text-violet-800",
    chipFull: "bg-violet-600 text-white",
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

/** 진행건 색 — 1·2·3 색을 4번부터 되풀이한다(진행건 개수 제한 없음, 2026-10-31). */
const styleOf = (slotIdx: number) => SLOT_STYLES[(((slotIdx - 1) % 3) + 1) as 1 | 2 | 3];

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
  const chipClass = pct >= 100 ? style.chipFull : style.chip;

  const set = <K extends keyof PaymentSlot>(key: K, value: PaymentSlot[K]) =>
    onChange({ ...slot, [key]: value });

  // 진행건은 모두 접힌 채 시작(2026-10-27·31 belie 「실무진행은 다 접어 놓기」 — 비어 있는 진행건도 접힘).
  // 예외(autoOpen): 캘린더·알림으로 찾아온 진행건, 방금 「진행 추가」로 만든 진행건(바로 적어야 하므로 — ContractSlots).
  const halted = slot.진행률 === HALTED_PROGRESS;
  const waiting = slot.진행률 === WAITING_PROGRESS;
  const [open, setOpen] = useState(autoOpen);
  // 승인·수납 칸은 돈이 나오기 전엔 의미가 없다(belie 2026-12-12) — 진행률 100% 이거나 돈 값이 하나라도 있으면 보이고, 그 전엔 「＋ 승인·수납 적기」로 연다.
  const [pickedProgress, setPickedProgress] = useState<string>();
  const [moneyOpen, setMoneyOpen] = useState(false);
  const [resetAsk, setResetAsk] = useState(false);
  // 진행건 초기화(belie 2026-12-12) — 칸만 비우고 진행건·할 일 기록은 남긴다. 적힌 게 없으면 버튼도 없다.
  const resettable = slotHasData(slot);
  const showMoney = pct === 100 && (moneyOpen || slot.승인금액 > 0 || slot.수납액 > 0 || !!slot.수납일);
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
          {open ? (
            // 펼치면 제목줄에서 기관·상품을 바로 고친다(칸 한 줄 절약, 2026-12-18 belie 목업 승인). 머리 접기와 분리.
            // PC 진행건 칸은 220px 안팎으로 좁아 상품이 모자라면 아랫줄로 넘긴다.
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
              <TitleInput ariaLabel={`진행 ${index} 진행기관`} value={slot.진행기관} placeholder="진행기관" options={institutionOptions ?? []} strong onChange={(v) => set("진행기관", v)} />
              <TitleInput ariaLabel={`진행 ${index} 진행상품`} value={slot.진행상품} placeholder="진행상품" onChange={(v) => set("진행상품", v)} />
            </div>
          ) : (
            <span className="min-w-0 truncate text-sm font-semibold text-slate-800">
              {`진행 ${index}`}{slot.진행상품 ? ` : ${slot.진행상품}` : ""}
            </span>
          )}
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
        <div className="card-open-anim space-y-1.5">
          {/* 돈 칸이 맨 위 — 돈이 나온 진행건은 펼치자마자 수납을 적는다. 430px 미만은 두 칸씩(잘림 방지 2026-11-07). */}
          {showMoney ? <div data-receipt-entry={pickedProgress === "100%" || undefined} data-payment-slot-money className="grid grid-cols-2 gap-2 border-b border-slate-100 pb-2 lg:grid-cols-3">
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
          </div> : pct === 100 && (
            <div data-receipt-entry={pickedProgress === "100%" || undefined} className="flex justify-end">
              <button type="button" onClick={() => setMoneyOpen(true)} className="hit-44-y rounded px-1.5 py-0.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">＋ 승인·수납 적기</button>
            </div>
          )}
          <FieldTextarea
            label="메모"
            value={slot.메모}
            placeholder="이 기관 진행 메모"
            onChange={(v) => set("메모", v)}
          />
          {/* ToDo 섹션 (Scope 2) — 맨 아래, 이 기관(슬롯) 단위.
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
          {/* 진행률·현황은 할 일 아래(2026-12-18 belie). 진행률은 여기 한 곳(옛 진행도 막대는 같은 값을 두 번 보여 줘 뺐다). 중도중지·조건 대기도 이 칸에서. */}
          <div className="grid grid-cols-2 gap-2">
            <div className="relative">
              <FieldSelect
                label="진행률"
                value={slot.진행률}
                options={PROGRESS_OPTIONS}
                onChange={(v) => {
                  setPickedProgress(v);
                  if (v !== "100%") setMoneyOpen(false);
                  onChange(v === WAITING_PROGRESS
                    ? { ...slot, 진행률: v, 대기기간: slot.대기기간 ?? "단기" }
                    : { ...slot, 진행률: v as Progress });
                }}
              />
              {pickedProgress === slot.진행률 && pct > 0 && (
                <span aria-hidden className="motion-ticks" key={pickedProgress}>
                  {Array.from({ length: Math.round(pct / 10) }, (_, i) => <i key={i} style={{ animationDelay: i * 27 + "ms" }} />)}
                </span>
              )}
            </div>
            <FieldText
              label="현황"
              value={slot.현황}
              placeholder="예: 실사 진행 중"
              onChange={(v) => set("현황", v)}
            />
          </div>
          {waiting && <ProgressWaitFields slot={slot} onChange={(patch) => onChange({ ...slot, ...patch })} />}
          {resettable && (
            <div className="flex justify-end">
              <button type="button" onClick={() => setResetAsk(true)} className="hit-44-y rounded px-1.5 py-0.5 text-xs font-semibold text-slate-500 hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400">진행 {index} 초기화</button>
            </div>
          )}
          {resetAsk && <SlotDeleteConfirmModal action="reset" n={index} slot={slot} onCancel={() => setResetAsk(false)} onConfirm={() => { setResetAsk(false); setMoneyOpen(false); onChange(PaymentSlot.parse({})); }} />}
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
function TitleInput({
  ariaLabel,
  value,
  placeholder,
  options,
  strong,
  onChange,
}: {
  ariaLabel: string;
  value: string;
  placeholder: string;
  options?: string[];
  strong?: boolean;
  onChange: (v: string) => void;
}) {
  const listId = useId();
  return (
    <>
      <input
        data-payment-draft-input type="text"
        aria-label={ariaLabel}
        list={options ? listId : undefined}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`h-8 min-w-0 rounded-none border-0 border-b border-dashed border-slate-300 bg-transparent px-0.5 transition-colors placeholder:font-medium placeholder:text-slate-400 focus:border-solid focus:border-blue-500 focus:bg-white focus:outline-none ${
          strong ? "w-24 shrink-0 text-sm font-bold text-slate-800" : "min-w-24 flex-1 text-sm font-semibold text-slate-800"
        }`}
      />
      {options && (
        <datalist id={listId}>
          {options.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      )}
    </>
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
    <div className="motion-amount">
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
