"use client";
/**
 * 대시보드 「오늘 챙길 일」의 「진행기관과 다음 할 일 확인」·「다음 할 일 정하기」 줄을 그 자리에서 끝내기(2026-12-04 belie).
 * 실무/수납 탭 진행건 카드와 같은 입력: 진행기관(지난 기관 자동완성) · 할 일 추가(제목 · 날짜 · 시각, 기본 내일 09:00).
 * 저장도 그 탭과 같다 — 진행기관은 계약 PATCH(/api/contract-payment/:row, 그 진행건만 바꿈), 할 일은 POST /api/todos
 * (계약·기관·진행건 번호 연결). 끝난 진행건은 「중도중지로 바꾸기」(진행률 = 중도중지), 당분간 쉬는 업체는 「장기관리로」
 * (실무/수납 탭 배너 토글과 같은 값, stagePatch)로 목록에서 뺀다.
 * 저장하면 줄이 빠지므로 토스트는 줄이 아니라 이 훅을 부르는 대시보드 페이지가 띄운다(elements).
 */
import { useMemo, useState, type ReactNode } from "react";
import type { FollowUpItem } from "@/lib/analytics/dashboard-follow-ups";
import { HALTED_PROGRESS, type ContractPayment } from "@/types";
import { slotOf, slotsOf, withSlot, type SlotNo } from "@/lib/analytics/contract-slots";
import { contractRef } from "@/util/contract-ref";
import { stagePatch } from "@/lib/analytics/long-term";
import { useContractPayments, usePatchContractPayment } from "@/query/contract-payment-hooks";
import { newTodoOperationId, useCreateTodo, type CreateTodoArgs } from "@/query/todos-hooks";
import DateInputCustom from "@/components/ui/DateInputCustom";
import TimeSelectPair from "@/components/ui/TimeSelectPair";
import AppToast from "@/components/ui/AppToast";
import { addDays, fmtISO, parseISO, todayKST } from "@/util/week";
import "../../schedule/_components/board/week-board.css";

/** 이 줄을 대시보드에서 바로 입력할 수 있나 — 진행기관·다음 할 일이 빈 진행건 줄. */
export const isStalledWorkItem = (item: FollowUpItem) => item.kind === "stalled" && item.slot != null;

export type StalledSave =
  | { kind: "plan"; institution: string; title: string; date: string; time: string; operationId: string }
  | { kind: "halt" }
  | { kind: "longterm" };
export interface StalledDeps {
  patch: (row: number, data: ContractPayment) => Promise<unknown>;
  createTodo: (args: CreateTodoArgs) => Promise<unknown>;
}
const md = (iso: string) => iso.slice(5).replace("-", "/");

/** 저장 한 번 — 실무/수납 탭과 같은 순서: 기관이 비었으면 진행건에 기관부터 저장 → 그 기관으로 할 일 추가. 돌려주는 값은 토스트 문구. */
export async function saveStalledWork(cp: ContractPayment, slotNo: SlotNo, input: StalledSave, deps: StalledDeps): Promise<string> {
  if (cp.row == null) throw new Error("저장된 계약이 아니에요. 실무/수납 탭에서 확인해 주세요.");
  const slot = slotOf(cp, slotNo);
  if (input.kind === "halt") {
    await deps.patch(cp.row, withSlot(cp, slotNo, { ...slot, 진행률: HALTED_PROGRESS }));
    return `✓ 진행 ${slotNo}을 중도중지로 바꿨어요`;
  }
  if (input.kind === "longterm") {
    await deps.patch(cp.row, { ...cp, ...stagePatch(cp, "장기관리") });
    return `✓ ${cp.업체명} 장기관리로 옮겼어요`;
  }
  const saved = slot.진행기관.trim(), institution = saved || input.institution.trim();
  if (!institution) throw new Error("진행기관을 적어 주세요");
  if (!saved) await deps.patch(cp.row, withSlot(cp, slotNo, { ...slot, 진행기관: institution }));
  if (!input.title.trim()) return `✓ 진행기관 ${institution} 저장 · 다음 할 일도 정해 주세요`;
  await deps.createTodo({ contractRef: contractRef(cp.계약일, cp.업체명), institutionRef: institution, slot: slotNo, 업체명: cp.업체명, 기록종류: "todo", type: "기타",
    제목: input.title.trim(), 예정일자: input.date, 예정시각: input.time, 장소: "", 상세: "", showOnCalendar: true, operationId: input.operationId });
  return `✓ 할 일 추가 · ${md(input.date)} ${input.title.trim()}`;
}

function StalledWorkPanel({ cp, slotNo, options, pending, onSave }: { cp: ContractPayment; slotNo: SlotNo; options: string[]; pending: boolean; onSave: (input: StalledSave) => Promise<void> }) {
  const today = todayKST();
  const slot = slotOf(cp, slotNo), needsInstitution = !slot.진행기관.trim();
  const [institution, setInstitution] = useState("");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(() => fmtISO(addDays(parseISO(today), 1)));
  const [time, setTime] = useState("09:00");
  const [operationId] = useState(newTodoOperationId);
  const [warn, setWarn] = useState("");
  const fail = (e: unknown) => setWarn(e instanceof Error ? e.message : "저장하지 못했어요. 다시 시도해 주세요.");
  const submit = async () => {
    setWarn("");
    if (needsInstitution && !institution.trim()) { setWarn("진행기관을 적어 주세요"); return; }
    if (!needsInstitution && !title.trim()) { setWarn("다음 할 일을 적어 주세요"); return; }
    if (title.trim() && !date) { setWarn("날짜를 골라 주세요"); return; }
    try { await onSave({ kind: "plan", institution, title, date, time, operationId }); } catch (e) { fail(e); }
  };
  const halt = async () => {
    if (!window.confirm(`진행 ${slotNo}을 중도중지로 바꿀까요?\n오늘 챙길 일에서 빠지고, 실무/수납 탭 진행률에서 되돌릴 수 있어요.`)) return;
    setWarn("");
    try { await onSave({ kind: "halt" }); } catch (e) { fail(e); }
  };
  const longTerm = async () => {
    if (!window.confirm(`${cp.업체명}을 장기관리로 옮길까요?
오늘 챙길 일에서 빠지고, 실무/수납 탭에서 다시 진행으로 바꿀 수 있어요.`)) return;
    setWarn("");
    try { await onSave({ kind: "longterm" }); } catch (e) { fail(e); }
  };
  const listId = `tz-inst-${cp.row}-${slotNo}`;
  const facts = [`진행 ${slotNo}`, slot.진행상품.trim(), slot.진행률 ? `진행률 ${slot.진행률}` : ""].filter(Boolean).join(" · ");
  return <div className="tz-lead">
    <p className="tz-lead-who"><span>{facts}</span>{!needsInstitution && <span className="tz-stalled-inst">{slot.진행기관}</span>}</p>
    <form className="wb-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      {needsInstitution && <label>진행기관
        <input className="wb-in" list={listId} value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="예: 소진공" autoComplete="off" />
        <datalist id={listId}>{options.map((o) => <option key={o} value={o} />)}</datalist>
      </label>}
      <label>다음 할 일<input className="wb-in" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={needsInstitution ? "할 일(비우면 진행기관만 저장)" : "할 일"} autoComplete="off" /></label>
      <div className="wb-row2">
        <div className="wb-fld">날짜<DateInputCustom value={date} min={today} onChange={setDate} ariaLabel="할 일 날짜" compact className="wb-date" /></div>
        <div className="wb-fld">시각<TimeSelectPair value={time} onChange={setTime} ariaLabel="할 일 시각" /></div>
      </div>
      {warn && <p role="alert" className="wb-warn">{warn}</p>}
      <button type="submit" className="wb-save" disabled={pending}>
        {pending ? "저장하는 중…" : needsInstitution && !title.trim() ? "진행기관 저장" : needsInstitution ? "진행기관·할 일 저장" : "할 일 추가"}
      </button>
    </form>
    <div className="wb-links">
      <button type="button" data-tone="danger" disabled={pending} onClick={() => void halt()}>중도중지로 바꾸기</button>
      <button type="button" disabled={pending} onClick={() => void longTerm()}>업체 장기관리로</button>
    </div>
  </div>;
}

export function useFollowUpStalledWork() {
  // 할 일 구역(useTodayFollowUps)과 같은 조회 키 — 줄이 그려졌으면 계약 목록도 이미 있다.
  const contracts = useContractPayments({ enabled: false });
  const patch = usePatchContractPayment();
  const create = useCreateTodo();
  const rows = useMemo(() => contracts.data?.rows ?? [], [contracts.data]);
  const byRow = useMemo(() => new Map(rows.flatMap((cp) => (cp.row == null ? [] : [[cp.row, cp] as const]))), [rows]);
  // 실무/수납 탭 진행기관 칸과 같은 후보 — 모든 진행건에 적어 둔 기관.
  const options = useMemo(() => [...new Set(rows.flatMap((cp) => slotsOf(cp).map(([, s]) => (s.진행기관 ?? "").trim())).filter(Boolean))], [rows]);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const render = (item: FollowUpItem): ReactNode => {
    if (!isStalledWorkItem(item)) return null;
    const row = Number(item.key.split(":")[1]), cp = byRow.get(row);
    if (!cp || item.slot == null) return null;
    const slotNo = item.slot;
    const save = async (input: StalledSave) => {
      setPendingKey(item.key);
      try {
        const msg = await saveStalledWork(cp, slotNo, input, { patch: (r, data) => patch.mutateAsync({ row: r, data }), createTodo: (args) => create.mutateAsync(args) });
        setToast(msg); setTimeout(() => setToast(""), 2400);
      } finally { setPendingKey(null); }
    };
    return <StalledWorkPanel key={item.key} cp={cp} slotNo={slotNo} options={options} pending={pendingKey === item.key} onSave={save} />;
  };
  const elements = toast ? <AppToast>{toast}</AppToast> : null;
  return { render, elements };
}
