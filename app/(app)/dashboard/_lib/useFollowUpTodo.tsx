"use client";
/**
 * 대시보드 「오늘 챙길 일」의 직접 적은 할 일 줄을 그 자리에서 끝내기(2026-12-04 belie).
 * 실무/수납 탭 할 일 줄과 같은 순서: 완료 체크 → 결과 한 줄 → 「+ 다음」 이어지는 할 일(같은 계약·기관·진행건, prevId 연결).
 * 아직 못 했으면 「날짜만 미루기」로 예정일·시각만 옮긴다(실무/수납 탭 「수정」과 같은 PATCH).
 * 당분간 쉬는 업체는 「업체 장기관리로」(실무/수납 탭 배너 토글과 같은 값, stagePatch)로 그 업체의 할 일을 목록에서 뺀다.
 * 저장하면 줄이 빠지거나 옮겨지므로 토스트는 이 훅을 부르는 대시보드 페이지가 띄운다(elements).
 */
import { useMemo, useState, type ReactNode } from "react";
import type { FollowUpItem } from "@/lib/analytics/dashboard-follow-ups";
import type { ContractPayment, Todo } from "@/types";
import { stagePatch } from "@/lib/analytics/long-term";
import { normalizeContractRef, contractRef } from "@/util/contract-ref";
import { useContractPayments, usePatchContractPayment } from "@/query/contract-payment-hooks";
import { newTodoOperationId, useAllTodos, useCreateTodo, usePatchTodo, type CreateTodoArgs, type PatchTodoArgs } from "@/query/todos-hooks";
import DateInputCustom from "@/components/ui/DateInputCustom";
import TimeSelectPair from "@/components/ui/TimeSelectPair";
import AppToast from "@/components/ui/AppToast";
import { addDays, fmtISO, parseISO, todayKST } from "@/util/week";
import "../../schedule/_components/board/week-board.css";

/** 이 줄을 대시보드에서 바로 입력할 수 있나 — 직접 적은 할 일 줄(공고 할 일 포함). */
export const isTodoItem = (item: FollowUpItem) => item.key.startsWith("todo:");

export type TodoSave =
  | { kind: "done"; result: string; nextTitle: string; date: string; time: string; operationId: string }
  | { kind: "move"; date: string; time: string }
  | { kind: "longterm"; cp: ContractPayment };
export interface TodoDeps {
  patch: (args: PatchTodoArgs) => Promise<unknown>;
  createTodo: (args: CreateTodoArgs) => Promise<unknown>;
  patchContract: (row: number, data: ContractPayment) => Promise<unknown>;
}
const md = (iso: string) => iso.slice(5).replace("-", "/");

/** 저장 한 번 — 완료(+결과)를 먼저 남기고, 다음 할 일이 있으면 같은 진행건에 이어 만든다. 돌려주는 값은 토스트 문구. */
export async function saveTodoFollowUp(t: Todo, input: TodoSave, deps: TodoDeps): Promise<string> {
  if (input.kind === "longterm") {
    if (input.cp.row == null) throw new Error("저장된 계약이 아니에요. 실무/수납 탭에서 확인해 주세요.");
    await deps.patchContract(input.cp.row, { ...input.cp, ...stagePatch(input.cp, "장기관리") });
    return `✓ ${input.cp.업체명} 장기관리로 옮겼어요`;
  }
  if (input.kind === "move") {
    if (!input.date) throw new Error("날짜를 골라 주세요");
    await deps.patch({ contractRef: t.contractRef, id: t.id, partial: { 예정일자: input.date, 예정시각: input.time } });
    return `✓ ${md(input.date)}로 옮겼어요`;
  }
  const result = input.result.trim(), next = input.nextTitle.trim();
  if (next && !input.date) throw new Error("다음 할 일 날짜를 골라 주세요");
  await deps.patch({ contractRef: t.contractRef, id: t.id, partial: { 완료여부: true, ...(result ? { result } : {}) } });
  if (!next) return `✓ 완료 · ${t.제목}`;
  await deps.createTodo({ contractRef: t.contractRef, institutionRef: t.institutionRef, slot: t.slot ?? null, 업체명: t.업체명, 기록종류: "todo", type: "기타",
    제목: next, 예정일자: input.date, 예정시각: input.time, 장소: "", 상세: "", showOnCalendar: true, prevId: t.id, operationId: input.operationId });
  return `✓ 완료 · 다음 할 일 ${md(input.date)} ${next}`;
}

function TodoPanel({ todo: t, cp, pending, onSave }: { todo: Todo; cp?: ContractPayment; pending: boolean; onSave: (input: TodoSave) => Promise<void> }) {
  const today = todayKST();
  const [result, setResult] = useState("");
  const [next, setNext] = useState("");
  const [date, setDate] = useState(() => fmtISO(addDays(parseISO(today), 1)));
  const [time, setTime] = useState(t.예정시각 || "09:00");
  const [operationId] = useState(newTodoOperationId);
  const [warn, setWarn] = useState("");
  const run = async (input: TodoSave) => {
    setWarn("");
    try { await onSave(input); } catch (e) { setWarn(e instanceof Error ? e.message : "저장하지 못했어요. 다시 시도해 주세요."); }
  };
  const facts = [t.institutionRef.trim(), t.slot ? `진행 ${t.slot}` : "", `예정 ${md(t.예정일자)}${t.예정시각 ? ` ${t.예정시각}` : ""}`].filter(Boolean).join(" · ");
  return <div className="tz-lead">
    <p className="tz-lead-who"><span>{t.제목}</span><span>{facts}</span></p>
    <form className="wb-form" onSubmit={(e) => { e.preventDefault(); void run({ kind: "done", result, nextTitle: next, date, time, operationId }); }}>
      <label>결과<input className="wb-in" value={result} onChange={(e) => setResult(e.target.value)} placeholder="한 줄(선택)" autoComplete="off" /></label>
      <label>다음 할 일<input className="wb-in" value={next} onChange={(e) => setNext(e.target.value)} placeholder="이어서 할 일(선택)" autoComplete="off" /></label>
      <div className="wb-row2">
        <div className="wb-fld">날짜<DateInputCustom value={date} min={today} onChange={setDate} ariaLabel="날짜" compact className="wb-date" /></div>
        <div className="wb-fld">시각<TimeSelectPair value={time} onChange={setTime} ariaLabel="시각" /></div>
      </div>
      {warn && <p role="alert" className="wb-warn">{warn}</p>}
      <button type="submit" className="wb-save" disabled={pending}>{pending ? "저장하는 중…" : next.trim() ? "완료·다음 할 일 추가" : "완료"}</button>
    </form>
    <div className="wb-links">
      <button type="button" disabled={pending} onClick={() => void run({ kind: "move", date, time })}>{`못 했어요 · ${md(date)}로 미루기`}</button>
      {cp && <button type="button" disabled={pending} onClick={() => { if (window.confirm(`${cp.업체명}을 장기관리로 옮길까요?
오늘 챙길 일에서 빠지고, 실무/수납 탭에서 다시 진행으로 바꿀 수 있어요.`)) void run({ kind: "longterm", cp }); }}>업체 장기관리로</button>}
    </div>
  </div>;
}

export function useFollowUpTodo() {
  // 할 일 구역(useTodayFollowUps)과 같은 조회 키 — 줄이 그려졌으면 할 일 목록도 이미 있다.
  const todos = useAllTodos({ enabled: false });
  const patch = usePatchTodo();
  const create = useCreateTodo();
  const contracts = useContractPayments({ enabled: false });
  const patchContract = usePatchContractPayment();
  const byRef = useMemo(() => new Map((contracts.data?.rows ?? []).map((cp) => [contractRef(cp.계약일, cp.업체명), cp])), [contracts.data]);
  const byId = useMemo(() => new Map((todos.data?.todos ?? []).map((t) => [t.id, t])), [todos.data]);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const render = (item: FollowUpItem): ReactNode => {
    if (!isTodoItem(item)) return null;
    const t = byId.get(item.key.slice("todo:".length));
    if (!t) return null;
    const save = async (input: TodoSave) => {
      setPendingKey(item.key);
      try {
        const msg = await saveTodoFollowUp(t, input, { patch: (args) => patch.mutateAsync(args), createTodo: (args) => create.mutateAsync(args), patchContract: (row, data) => patchContract.mutateAsync({ row, data }) });
        setToast(msg); setTimeout(() => setToast(""), 2400);
      } finally { setPendingKey(null); }
    };
    return <TodoPanel key={item.key} todo={t} cp={byRef.get(normalizeContractRef(t.contractRef))} pending={pendingKey === item.key} onSave={save} />;
  };
  const elements = toast ? <AppToast>{toast}</AppToast> : null;
  return { render, elements };
}
