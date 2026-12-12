/**
 * ContractRow v2 — 1 계약수납 row 카드 (접힘/펼침).
 *
 * 루틴 편집(체크박스·슬롯·메모·금액·날짜)은 자동 저장 — 일반 저장 버튼 없음.
 * 텍스트는 칸 blur, 선택은 디바운스, 금액/날짜는 그룹 blur 저장. 무효하면
 * 저장하지 않고 DirtyGuard 가 보호한다. 계약해지·삭제는 명시적 액션 유지.
 *
 * 시트 매핑: 02 계약수납관리 1 row (C/D/E 자동 연동 read-only 표시,
 * F~L 7 체크박스 / M~AD 3 슬롯 × 6필드). 업체정보(04·06)는 디바운스 POST.
 */
"use client";

import DisclosureChevron from '@/components/ui/DisclosureChevron';
import { contractRef as contractRefOf } from "@/util/contract-ref";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isCarryoverContract, isTerminatedContract, type ContractPayment } from "@/types";
import { fmtDate, renderNameWithHighlight } from "./nameHighlight";
import { useDirtyEntry } from "@/components/DirtyGuard";
import CheckboxList, { TOTAL_CHECKBOXES, checkedCount } from "./CheckboxList";
import ContractSlots from "./ContractSlots";
import SlotDeleteConfirmModal from "./SlotDeleteConfirmModal";
import { useKeepFocusedInPlace } from "@/lib/hooks/useKeepFocusedInPlace";
import { useAutoGrow } from "@/lib/hooks/useAutoGrow";
import GrantMatchBox, { grantMatchCount } from "./GrantMatchBox";
import type { GrantMatchesResponse } from "@/lib/analytics/grant-match";
import { useContractCompanyInfo } from "./useContractCompanyInfo";
import LinkedFieldsEditor from "./LinkedFieldsEditor";
import { detailSplitFocus, isFieldTarget } from "./DetailSplitToggle";
import CompanyInfoContractSection from "@/components/CompanyInfoContractSection";
import CarryoverBadge from "@/components/CarryoverBadge";
import { progressPct, initialVisiblePayments, validContractDraft } from "../_lib/payment-progress";
import { withContractMemo } from "../_lib/contract-memo";
import { allHalted, averageProgress, isContractComplete, isHaltedSlot, slotOf, slotsOf, slotTotals, withSlot, withoutSlot } from "@/lib/analytics/contract-slots";
import type { WorkActivitySummary } from "../_lib/institution-view";
import WorkActivityBadge, { type ActivityLoadState } from "./WorkActivityBadge";
import { useAutosave } from "@/components/autosave/useAutosave";
import AutosaveStatus from "@/components/autosave/AutosaveStatus";
import PaymentMobileSaveFeedback, { isPaymentFeedbackTarget, shouldCommitPaymentBlur } from "./PaymentMobileSaveFeedback";
import { useTodosByContract } from "@/query/todos-hooks";
import { isManualContractLink } from "@/util/contract-link";
import {
  ACCENT,
  contractAccentFamily,
  docBadgeClass,
  payBadgeClass,
  type AccentFamily,
} from "../_lib/contractAccent";
import { formatWon } from "@/lib/format/money";

interface Props {
  cp: ContractPayment;
  ordinal: number;
  pending: boolean;
  institutionOptions?: string[];
  /** 자동 저장 경로는 { quiet: true } 로 호출 — 루틴 성공 토스트 없음. */
  onSave: (next: ContractPayment, opts?: { quiet?: boolean }) => Promise<void> | void;
  onDeleteRequest: () => void;
  onTerminateRequest: () => void;
  selectable?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  forceOpen?: boolean;
  companyInfoDefaultOpen?: boolean;
  accentFamily?: AccentFamily;
  bare?: boolean;
  /** Existing PC heading slot; never used by inline mobile feedback. */
  statusTarget?: HTMLElement | null;
  /** 모바일 기관 행에 붙는 상세: 중복 업체 헤더·외곽 카드를 그리지 않는다. */
  inline?: boolean;
  detailLeftPct?: number;
  onDetailLeftPctChange?: (pct: number) => void;
  /** PC 상세 두 칸 — 칸 안 입력칸을 누르면 그 칸을 넓힌다(확장 버튼과 같은 동작). */
  onWidenColumn?: (col: "info" | "work") => void;
  focusTodoId?: string | null;
  focusedSlot?: number | null;
  focusRequestId?: number;
  highlight?: string;
  courseStartISO?: string;
  activity?: WorkActivitySummary;
  activityState?: ActivityLoadState;
  grants?: GrantMatchesResponse;
}

export default function ContractRow({
  cp,
  ordinal,
  pending,
  institutionOptions,
  onSave,
  onDeleteRequest,
  onTerminateRequest,
  selectable = false,
  selected = false,
  onSelect,
  forceOpen = false,
  companyInfoDefaultOpen,
  accentFamily,
  bare = false,
  statusTarget,
  inline = false,
  detailLeftPct = 60,
  onDetailLeftPctChange,
  onWidenColumn,
  focusTodoId,
  focusedSlot,
  focusRequestId,
  highlight,
  courseStartISO,
  activity,
  activityState,
  grants,
}: Props) {
  const isCarryover = isCarryoverContract(cp, courseStartISO ?? "");
  const isTerminated = isTerminatedContract(cp);
  const [open, setOpen] = useState(false);
  const showBody = forceOpen || (!selectable && open);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const detailResizeStart = useRef<{ x: number; pct: number; width: number } | null>(null);
  // 드래그 중에는 너비 전환 애니메이션을 끈다(손을 따라가야 하므로) — globals.css [data-split-dragging].
  const endDetailResize = (e: { currentTarget: HTMLElement }) => { detailResizeStart.current = null; const grid = e.currentTarget.parentElement; if (grid) delete grid.dataset.splitDragging; };

  // 루틴 draft 자동 저장 — target=row 고정, 공유 코어(Scope A)가 영속화.
  const {
    draft,
    status,
    error,
    dirty,
    savedAt,
    canUndo,
    update,
    stage,
    commit,
    syncServer,
    // C3: 공유 useAutosave.discard() — 큐 예약 취소 + draft=saved 강제(공유 코어 소유).
    discard,
    retry,
    flush,
    undo,
  } = useAutosave<ContractPayment>({
    target: { kind: "contract", row: cp.row },
    initial: withContractMemo(cp), // 「계약 메모」 한 칸 — 계약비고가 비면 미팅 계약조건(_lib/contract-memo)
    delayMs: 700,
    save: ({ payload }) =>
      Promise.resolve(onSaveRef.current(payload, { quiet: true })),
  });
  const cpKey = JSON.stringify(withContractMemo(cp));
  const [feedbackResetEpoch, setFeedbackResetEpoch] = useState(0);
  // 모바일 위 줄의 「진행 N · 기관」 — 진행건 안 입력칸에 들어가면 그 진행건, 진행건 밖이면 비움(2026-11-05 belie).
  const [focusSlotLabel, setFocusSlotLabel] = useState("");
  // refetch 재기준은 clean 일 때만 — 편집 중 호출은 큐 예약분을 취소해
  // 미전송분이 고착된다(공유 syncServer 이슈, REPORT-C2).
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => {
    if (dirtyRef.current) return;
    syncServer(JSON.parse(cpKey) as ContractPayment);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cpKey]);
  const commitGroup = () => {
    const valid = validContractDraft(draft);
    commit(valid, "금액·날짜를 확인해주세요");
    if (valid) void flush().catch(() => {}); // 실패 초안/재시도는 공유 큐가 보존한다.
  };

  // 업체정보(04·06) 디바운스 영속화 — 계약 PATCH 와 별도 키, 각 1회씩.
  const { ciDirty, ciPending, ciState, flushCi, onCiChange, resetCi } =
    useContractCompanyInfo(`contract-row:${cp.row}`, {
      계약일: cp.계약일,
      업체명: cp.업체명,
    });

  // 선택만 디바운스. 입력 중인 텍스트·금액·날짜는 stage로만 보관한다.
  const editDraft = (fn: (d: ContractPayment) => ContractPayment) => {
    update(fn(draft));
  };
  const stageDraft = (fn: (d: ContractPayment) => ContractPayment) => {
    stage(fn(draft));
  };
  const saveForGuard = async () => {
    if (!validContractDraft(draft)) throw new Error("금액·날짜를 확인해주세요");
    commit(true);
    await flushCi(true);
    await flush();
  };
  // 파기는 큐 예약 취소 + draft=saved 강제인 discard() — syncServer(saved) 는
  // dirty draft 를 유지해 파기가 화면 초안을 되돌리지 못한다.
  const discardAll = () => {
    setFeedbackResetEpoch((value) => value + 1);
    resetCi();
    discard();
  };
  const dirtyEntryId = useId();
  useDirtyEntry(
    dirtyEntryId,
    !selectable && (dirty || ciDirty),
    saveForGuard,
    discardAll,
    cp.업체명 || "계약 수납",
  );
  const retryAll = () => {
    if (ciState.error) void flushCi(false);
    retry();
  };

  // 모바일에서는 목록의 전체 요약 카드가 제목·상세 토글을 맡는다.
  // 이 영역은 별도 제목/접기 없이 contract/업체정보 저장 상태만 유지한다(linked 큐는 자체 표시).
  const barStatus = status === "error" || ciState.error ? (
    <span title={ciState.error || error || undefined} className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-red-600">
      저장 실패
      <button type="button" onClick={retryAll} className="min-h-9 underline underline-offset-2">다시 시도</button>
    </span>
  ) : status === "pending" || ciState.saving ? (
    <span className="whitespace-nowrap text-slate-500">저장중..</span>
  ) : dirty || ciDirty ? (
    <span className="whitespace-nowrap text-slate-400">입력 중</span>
  ) : (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-emerald-600">
      저장됨
      {canUndo && <button type="button" onClick={undo} className="min-h-9 text-slate-500 underline underline-offset-2">되돌리기</button>}
    </span>
  );

  const [visiblePayments, setVisiblePayments] = useState<number>(() =>
    initialVisiblePayments(cp),
  );
  useEffect(() => {
    if (focusedSlot) {
      setVisiblePayments((current) => Math.max(current, focusedSlot));
      if (!selectable) setOpen(true);
    }
  }, [focusedSlot, selectable]);

  const contractRef = cp.계약일 && cp.업체명 ? contractRefOf(cp.계약일, cp.업체명) : "";
  const todosQuery = useTodosByContract(contractRef);
  const allTodos = useMemo(() => todosQuery.data?.todos ?? [], [todosQuery.data?.todos]);
  // 자동저장·기록 추가로 다시 그려져도 적고 있는 칸은 화면에서 제자리(모바일 스크롤 튐 방지).
  const rootRef = useRef<HTMLDivElement>(null);
  useKeepFocusedInPlace(rootRef, [status, savedAt, cp, allTodos]);
  const roadmapRef = useAutoGrow(draft.로드맵메모 ?? "");

  const hasFocusTodo =
    !!focusTodoId && allTodos.some((t) => t.id === focusTodoId);
  useEffect(() => {
    if (!hasFocusTodo) return;
    if (selectable) onSelect?.();
    else if (!forceOpen) setOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasFocusTodo]);

  const slotInstitutionOptions = useMemo(() => {
    const set = new Set<string>(institutionOptions ?? []);
    for (const t of allTodos) {
      const v = t.institutionRef?.trim();
      if (v) set.add(v);
    }
    for (const [, s] of slotsOf(cp)) {
      const v = s.진행기관?.trim();
      if (v) set.add(v);
    }
    return Array.from(set).sort();
  }, [institutionOptions, allTodos, cp]);

  const { approved: totalApproved, received: totalReceived } = slotTotals(draft);
  const docsDone = checkedCount(draft);

  const visibleSlots = useMemo(
    () => slotsOf(draft).map(([, slot]) => slot).slice(0, visiblePayments),
    [draft, visiblePayments],
  );
  const avgPct = useMemo(() => averageProgress(visibleSlots), [visibleSlots]);
  const halted = useMemo(() => allHalted(visibleSlots), [visibleSlots]);

  const ongoingAgencies = useMemo(() => {
    return visibleSlots
      .filter((slot) => {
        const pct = progressPct(slot.진행률);
        return slot.진행기관.trim() !== "" && pct < 100 && !isHaltedSlot(slot);
      })
      .map((slot) => `${slot.진행기관}(${progressPct(slot.진행률)}%)`)
      .join(" · ");
  }, [visibleSlots]);

  const isComplete = isContractComplete(docsDone, TOTAL_CHECKBOXES, avgPct);

  const family = accentFamily ?? contractAccentFamily(draft);
  const accent = ACCENT[family];
  const leftBar = bare ? "" : `border-l-4 ${accent.leftBar}`;

  // 진행건 개수 제한 없음(2026-10-31 belie) — 4번부터는 추가진행(DB). 빈 진행건은 저장하지 않고 화면에만 연다.
  const handleAddSlot = () => setVisiblePayments((v) => v + 1);
  // 진행건 지우기는 확인 팝업을 거친다(belie 2026-11-05 — 오타로 실수 삭제 방지).
  const [removeAsk, setRemoveAsk] = useState<number | null>(null);
  const handleRemoveSlot = (slotIdx: number) => {
    if (slotIdx === 1) return;
    setRemoveAsk(null);
    editDraft((d) => withoutSlot(d, slotIdx));
    if (slotIdx === visiblePayments)
      setVisiblePayments((v) => Math.max(1, v - 1));
  };

  const actionButtons = <div className="flex gap-2 pt-1">
    {!isTerminated && <button type="button" onClick={onTerminateRequest} disabled={pending} className="h-8 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 pc:h-11 transition-colors hover:bg-slate-50 active:scale-95 disabled:opacity-50">계약해지</button>}
    <button type="button" onClick={onDeleteRequest} disabled={pending} className="h-8 rounded-lg border border-red-300 bg-white px-4 text-sm font-medium text-red-600 pc:h-11 transition-colors hover:bg-red-50 active:scale-95 disabled:opacity-50">🗑 삭제</button>
  </div>;
  const pcStatus = !inline && (status !== "idle" || canUndo || ciState.error || ciState.saving) ? (
    <div data-payment-pc-status data-payment-feedback-dock data-payment-feedback-owner={dirtyEntryId} className="flex min-w-0 flex-col items-end gap-1">
      <AutosaveStatus status={status} error={error} savedAt={savedAt} onRetry={retryAll} canUndo={canUndo} onUndo={undo} />
      {ciState.error && status !== "error" && <button type="button" onClick={retryAll} className="min-h-11 text-px-11 underline underline-offset-2">다시 시도</button>}
      {ciState.saving && status === "idle" && !ciState.error && <span className="text-px-11 text-slate-400" aria-live="polite">저장중..</span>}
    </div>
  ) : null;

  return (
    <div
      ref={rootRef}
      className={
        bare
          ? "flex min-h-0 flex-1 flex-col bg-transparent transition-all duration-200"
          : inline
            // 바탕은 감싼 선택 틀(둥근 아래 모서리·흰 바탕)이 칠한다 — 여기서 네모난 흰 바탕을 깔면 틀의 둥근 모서리 선을 덮어 끊겨 보였다(2026-10-27 오류신고, 아이폰).
            ? ""
          : `mb-3 overflow-hidden rounded-xl bg-white transition-all duration-200 ${
              showBody
                ? `border-2 shadow-md ${accent.border}`
                : `border border-slate-200 shadow-sm ${leftBar}`
            }`
      }
    >
      {!bare && !inline && <button
        type="button"
        data-first-steps="contract-open"
        onClick={
          selectable
            ? () => onSelect?.()
            : forceOpen
              ? undefined
              : () => setOpen((v) => !v)
        }
        className={`flex w-full items-center gap-2 p-3 text-left transition-colors ${
          showBody ? accent.tint : ""
        } ${forceOpen ? "" : "hover:bg-slate-50 active:bg-slate-100"} ${
          // 이월(아레나 시작 전) 계약은 흐리게 하지 않는다 — 해지만 흐림(2026-10-08 belie).
          isTerminated ? "opacity-60" : ""
        }`}
        style={{ minHeight: 60 }}
        aria-expanded={showBody}
        aria-current={selected ? "true" : undefined}
      >
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
          {ordinal}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-slate-900">
            {isCarryover && <CarryoverBadge 구분="이월" variant="badge" />}
            {isTerminated && (
              <span className="rounded bg-red-50 px-1.5 py-0.5 text-xs font-medium text-red-600">해지</span>
            )}
            <span className="min-w-0 truncate">{renderNameWithHighlight(cp.업체명, highlight)}</span>
            {isManualContractLink(cp.linkedMeetingId) && <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-500">영업기록 없음</span>}
            {isComplete && <span className="text-xs text-green-600">✓</span>}
            {(activity || activityState) && <WorkActivityBadge activity={activity} state={activityState} />}
          </div>
          <div
            className="mt-0.5 text-xs text-slate-500"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {fmtDate(cp.계약일)} · 수임비 {formatWon(cp.수임비)}
            {totalReceived > 0 && (
              <>
                {" · "}
                <span className="text-green-700">
                  수수료 {formatWon(totalReceived)}
                </span>
              </>
            )}
          </div>
          {ongoingAgencies && (
            <div className="mt-0.5 truncate text-px-11 text-blue-600">
              🔄 {ongoingAgencies}
            </div>
          )}
          {isTerminated && (
            <div className="mt-0.5 truncate text-px-11 text-red-500">
              해지 {fmtDate(cp.해지일)}
              {cp.반환액 > 0 && <> · 반환 {formatWon(cp.반환액)}</>}
              {cp.해지사유 && <> · {cp.해지사유}</>}
            </div>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span
            className={`rounded px-1.5 py-0.5 text-xs font-medium ${docBadgeClass(docsDone)}`}
          >
            📋 {docsDone}/{TOTAL_CHECKBOXES}
          </span>
          <span
            className={`rounded px-1.5 py-0.5 text-xs font-medium ${halted ? "bg-slate-100 text-slate-600" : payBadgeClass(avgPct)}`}
          >
            💰 {halted ? "중도중지" : avgPct === 0 ? "—" : `${avgPct}%`}
          </span>
        </div>
        {!forceOpen && (
          <>{selectable ? (<svg
            className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
              !selectable && open ? "rotate-180" : ""
            } ${selectable ? "-rotate-90" : ""}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 9l-7 7-7-7"
            />
          </svg>) : <DisclosureChevron open={open} className="text-slate-400" />}</>
        )}
      </button>}

      {showBody && (
        <div
          className={bare ? "card-open-anim flex min-h-0 flex-1 flex-col gap-3 p-3" : `card-open-anim space-y-3 ${inline ? "p-2.5" : "p-3"}`}
          data-payment-inline-detail={inline ? "" : undefined}
          onFocus={inline ? (e) => setFocusSlotLabel((e.target as HTMLElement).closest("[data-slot-label]")?.getAttribute("data-slot-label") ?? "") : undefined}
          data-payment-status-action={inline && (status === "error" || ciState.error || canUndo) ? "" : undefined}
          onBlur={(e) => {
            if (isPaymentFeedbackTarget(e.relatedTarget, dirtyEntryId)) return;
            if (e.target.matches("[data-payment-draft-input]") || shouldCommitPaymentBlur(e.currentTarget, e.relatedTarget, dirtyEntryId)) {
              commitGroup();
              if (ciDirty) void flushCi(false);
            }
          }}
        >
          {inline && <PaymentMobileSaveFeedback ownerId={dirtyEntryId} status={status} savedAt={savedAt} dirty={dirty} ciSaving={ciState.saving} ciDirty={ciDirty} ciError={ciState.error} resetEpoch={feedbackResetEpoch} canUndo={canUndo} onUndo={undo} />}
          {inline && (
            // 위에 붙는 한 줄 — 어느 업체의 어느 진행건을 고치는지(키보드가 열려 제목 고정이 풀려도 남는다, 2026-11-05 belie).
            <div data-payment-sticky-bar data-payment-save-status className="sticky top-app-content z-20 -mx-2.5 -mt-2.5 flex min-h-6 items-center justify-between gap-2 bg-white px-2.5">
              <span data-payment-context className="min-w-0 truncate text-xs font-semibold text-slate-800">
                {cp.업체명}{focusSlotLabel && <span className="font-medium text-slate-500"> · {focusSlotLabel}</span>}
              </span>
              <span data-payment-bar-status aria-live="polite" className="shrink-0 text-xs">{barStatus}</span>
            </div>
          )}
          {inline && (ciState.error || (status === "error" && error)) && (
            <p data-payment-inline-error className="text-px-11 font-medium text-red-600" aria-live="polite">
              ⚠ {ciState.error ? `업체정보: ${ciState.error}` : error} — 입력은 유지됩니다
              <button type="button" onClick={retryAll} className="payment-mobile-feedback-retry min-h-11 px-2 underline underline-offset-2">다시 시도</button>
            </p>
          )}
          {bare && statusTarget ? createPortal(pcStatus, statusTarget) : pcStatus}
          {!inline && (ciState.error || (status === "error" && error)) && <p data-payment-pc-error className="text-px-11 font-medium text-red-600" aria-live="polite">⚠ {ciState.error ? `업체정보: ${ciState.error}` : error} — 입력은 유지됩니다</p>}
          <div data-payment-main-content className={bare ? "grid min-h-0 min-w-0 flex-1 gap-1.5" : "grid min-w-0 gap-3 min-[1500px]:grid-cols-[minmax(300px,.9fr)_minmax(420px,1.1fr)]"} data-split-focus={bare ? detailSplitFocus(detailLeftPct) : undefined} style={bare ? { gridTemplateColumns: `minmax(0,${detailLeftPct}fr) 8px minmax(0,${100 - detailLeftPct}fr)` } : undefined}>
            <div data-split-col={bare ? "info" : undefined} onPointerDownCapture={bare && onWidenColumn ? (e) => { if (isFieldTarget(e.target)) onWidenColumn("info"); } : undefined} className={bare ? "payment-detail-scroll min-h-0 min-w-0 pr-1" : "min-w-0"}>
              <CompanyInfoContractSection 계약일={cp.계약일} 업체명={cp.업체명} pendingValue={ciPending} hideSave defaultOpen={companyInfoDefaultOpen} compactMobile={inline} onChange={onCiChange} identityKey={`contract-row:${cp.row}`} grantMatchCount={grantMatchCount(grants, cp.계약일, cp.업체명, allTodos)} desktopHeading splitInline={bare && detailLeftPct >= 55} />
            </div>
            {bare && <button type="button" role="separator" aria-label="업체정보와 실무정보 열 너비 조절" aria-orientation="vertical" aria-valuemin={38} aria-valuemax={62} aria-valuenow={detailLeftPct} title="드래그하거나 화살표 키로 열 너비 조절" className="group relative h-full w-2 cursor-col-resize touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              onPointerDown={(e) => { const grid = e.currentTarget.parentElement; if (!grid || !onDetailLeftPctChange) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); grid.dataset.splitDragging = ""; const gap = parseFloat(getComputedStyle(grid).columnGap) || 0; detailResizeStart.current = { x: e.clientX, pct: detailLeftPct, width: Math.max(1, grid.clientWidth - 8 - 2 * gap) }; }}
              onPointerMove={(e) => { const start = detailResizeStart.current; if (start) onDetailLeftPctChange?.(Math.max(38, Math.min(62, Math.round(start.pct + (e.clientX - start.x) / start.width * 100)))); }}
              onPointerUp={endDetailResize} onPointerCancel={endDetailResize} onLostPointerCapture={endDetailResize}
              onKeyDown={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); onDetailLeftPctChange?.(Math.max(38, Math.min(62, detailLeftPct + (e.key === "ArrowLeft" ? -2 : 2)))); } if (e.key === "Home") { e.preventDefault(); onDetailLeftPctChange?.(60); } }}>
              <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-slate-200 group-hover:bg-blue-400 group-focus-visible:bg-blue-400"/><span className="absolute left-1/2 top-1/2 h-8 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-300 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"/>
            </button>}
            <div data-split-col={bare ? "work" : undefined} onPointerDownCapture={bare && onWidenColumn ? (e) => { if (isFieldTarget(e.target)) onWidenColumn("work"); } : undefined} className={bare ? "payment-detail-scroll min-h-0 min-w-0 space-y-2 pr-1" : "min-w-0 space-y-2"}>
              <details data-payment-contract-info={inline ? "" : undefined} className="group rounded-lg border border-slate-200 bg-white">
                <summary className="disclosure-summary payment-sticky-title flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg bg-white group-open:rounded-b-none px-3 py-2 text-sm font-bold text-slate-800">
                  <span className="shrink-0">📑 계약정보 · 업체명</span><span data-payment-contract-summary className="truncate text-xs font-normal text-slate-500">{fmtDate(draft.계약일)} · 수임비 {formatWon(draft.수임비)} · 메모 {draft.계약비고.trim() ? "있음" : "없음"} <DisclosureChevron /></span><span data-payment-contract-caret aria-hidden="true" className="hidden"><DisclosureChevron /></span>
                </summary>
                <div className="space-y-2 border-t border-slate-100 p-3"><LinkedFieldsEditor cp={cp} initiallyEditing compactMobile={inline} /><label className="block text-xs font-medium text-slate-600">계약 메모<textarea rows={2} data-payment-draft-input value={draft.계약비고} onChange={(e) => stageDraft((d) => ({ ...d, 계약비고: e.target.value }))} placeholder="계약 관련 특약·지급 조건" className="mt-1 w-full resize-y rounded-md border border-slate-300 px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none"/></label></div>
              </details>
              <details className="group rounded-lg border border-slate-200 bg-white">
                <summary className="disclosure-summary payment-sticky-title flex cursor-pointer list-none items-center justify-between rounded-lg bg-white group-open:rounded-b-none px-3 py-2 text-sm font-bold text-slate-800"><span>📋 서류·진행 체크</span><span className="text-xs font-normal text-slate-500">{docsDone} / {TOTAL_CHECKBOXES} <DisclosureChevron /></span></summary>
                <div className="border-t border-slate-100 p-3"><CheckboxList compact={bare} draft={draft} onChange={(key, next) => editDraft((d) => ({ ...d, [key]: next }))}/></div>
              </details>
              <details open className="group rounded-lg border border-amber-200 bg-amber-50">
                <summary className="payment-sticky-title cursor-pointer list-none rounded-lg bg-amber-50 group-open:rounded-b-none px-3 py-2 text-sm font-bold text-slate-800">🗺️ 로드맵 메모</summary>
                <div className="px-3 pb-3"><textarea ref={roadmapRef} rows={1} data-payment-draft-input value={draft.로드맵메모} onChange={(e) => stageDraft((d) => ({ ...d, 로드맵메모: e.target.value }))} placeholder="전체 진행 로드맵" className="w-full resize-none overflow-hidden rounded-md border border-amber-300 bg-white px-2 py-1.5 text-sm focus:border-amber-500 focus:outline-none"/></div>
              </details>
              <GrantMatchBox 계약일={cp.계약일} 업체명={cp.업체명} grants={grants} todos={allTodos}/>
              <section className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                <ContractSlots desktopHeading draft={draft} cp={cp} contractRef={contractRef} slotInstitutionOptions={slotInstitutionOptions} todos={allTodos} focusTodoId={focusTodoId} focusedSlot={focusedSlot} focusRequestId={focusRequestId} visiblePayments={visiblePayments} totalApproved={totalApproved} totalReceived={totalReceived} onAddSlot={handleAddSlot} onRemoveSlot={setRemoveAsk} onSlotChange={(index, next) => {
                  const prev = slotOf(draft, index);
                  // 진행률·조건 대기 기간(칩)은 고르는 즉시 저장, 글자 칸은 칸을 떠날 때 저장.
                  const typing = next.진행률 === prev.진행률 && next.대기기간 === prev.대기기간;
                  (typing ? stageDraft : editDraft)((d) => withSlot(d, index, next));
                }} onEnsureSaved={commitGroup}/>
              </section>
              {bare && actionButtons}
            </div>
          </div>
          {!bare && actionButtons}
          {removeAsk !== null && <SlotDeleteConfirmModal n={removeAsk} slot={slotOf(draft, removeAsk)} onCancel={() => setRemoveAsk(null)} onConfirm={() => handleRemoveSlot(removeAsk)} />}
        </div>
      )}
    </div>
  );
}
