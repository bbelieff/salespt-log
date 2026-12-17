import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { slotOf } from "@/lib/analytics/contract-slots";
import type { ContractPayment, Todo } from "@/types";
import { useCreateTodo, usePatchTodo, useRemoveTodo } from "@/query/todos-hooks";
import type { Props } from "../MobileRecord";
import { companyId, refOf } from "./model";
import { type Batch, type Request, prepare, Invalid, todoPatch, updateSlot } from "./changes";

type Flight = { request: Request; batch: Batch; reverse: boolean; onDone: (b: Batch) => void };
export async function advance(batch: Batch, reverse: boolean, run: (i: number) => Promise<void>) {
  while (reverse ? batch.cursor > 0 : batch.cursor < batch.actions.length) {
    await run(reverse ? batch.cursor - 1 : batch.cursor);
    batch.cursor += reverse ? -1 : 1;
  }
}
async function freshRows() {
  const r = await fetch("/api/contract-payment", { cache: "no-store" });
  if (!r.ok) throw Error("load");
  const data = (await r.json()) as {rows: ContractPayment[]; linkedRecords?: false};
  if (data.linkedRecords === false) throw new Invalid("지금은 연결 기록을 저장할 수 없어요. 업체 상세에서 확인해 주세요.");
  return data.rows;
}
export function useRecordSave(save: Props["save"]) {
  const qc = useQueryClient();
  const add = useCreateTodo(),
    edit = usePatchTodo(),
    remove = useRemoveTodo();
  const lock = useRef(false),
    [busy, setBusy] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [failure, setFailure] = useState<Flight | null>(null);
  const [err, setErr] = useState("");
  const [uncertain, setUncertain] = useState(false);
  function invalid(message: string, field?: string) {
    setErr(message);
    const el = field && document.getElementById(field);
    if (el) {
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: "center" });
    }
  }
  async function send(job: Flight) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setErr("");
    const { request, batch, reverse, onDone } = job;
    const { owner, work, task } = request;
    const contractRef = refOf(owner.cp);
    let changed = false;
    try {
      // The result, its history and a newly linked task are separate API writes.
      // Keep their operation ids and resume after the last acknowledged step.
      const rows = await freshRows();
      const cp = rows.find((r) => companyId(r) === owner.id);
      if (!cp || cp.해지일 || cp.해지숨김) throw new Invalid("계약이 바뀌었어요. 목록에서 업체를 다시 확인해 주세요.");
      const r = await fetch("/api/todos?contractRef=" + encodeURIComponent(contractRef), { cache: "no-store" });
      if (!r.ok) throw Error("load");
      const list = ((await r.json()) as { todos: Todo[] }).todos;
      const slot = slotOf(cp, work.slot);
      if (
        request.screen !== "case" &&
        (slot.진행기관 !== request.draft.slot.진행기관 || slot.진행상품 !== request.draft.slot.진행상품)
      )
        throw new Invalid("진행기관이나 상품이 변경됐어요. 진행건을 다시 열어 주세요.");
      if (task && !list.some((t) => t.id === task.id)) throw new Invalid("할 일이 삭제됐어요. 목록을 새로고침해 주세요.");
      const current = task && list.find((t) => t.id === task.id);
      if (current && ((current.slot && current.slot !== work.slot) || current.institutionRef !== task!.raw.institutionRef))
        throw new Invalid("할 일의 연결이 바뀌었어요. 기록을 다시 확인해 주세요.");
      const nextSlot = request.screen === "case" ? request.slot : work.slot;
      if (request.screen === "case" && list.some((t) => t.slot === nextSlot))
        throw new Invalid("이 번호에 이미 기록이 있어요. 업체 상세에서 확인해 주세요.");
      if (!reverse && batch.cursor > 0) {
        for (const action of batch.actions.slice(0, batch.cursor)) {
          if (action.kind === "slot") updateSlot(cp, action, true);
          if (action.kind === "edit") todoPatch(action, current, true);
        }
      }
      if (reverse) {
        const own = new Set(batch.created.map((t) => t.id));
        for (const previous of batch.created) {
          const actual = list.find((t) => t.id === previous.id);
          if (
            (actual && Object.keys(previous).some((k) => (actual[k as keyof Todo] ?? "") !== (previous[k as keyof Todo] ?? ""))) ||
            list.some((t) => t.prevId === previous.id && !own.has(t.id))
          )
            throw new Invalid("이후에 수정하거나 연결한 기록이 있어 취소할 수 없어요.");
        }
        for (const op of batch.actions) {
          if (op.kind === "slot") updateSlot(cp, op, true);
          if (op.kind === "edit")
            todoPatch(
              op,
              list.find((t) => t.id === op.previous.id),
              true,
            );
        }
      }
      await advance(batch, reverse, async (i) => {
        const op = batch.actions[i]!;
        if (op.kind === "slot") {
          const data = updateSlot(cp, op, reverse);
          if (data) {
            changed = true;
            await save(data, { quiet: true });
          }
        } else if (op.kind === "edit") {
          const patch = todoPatch(
            op,
            list.find((t) => t.id === op.previous.id),
            reverse,
          );
          if (patch) {
            changed = true;
            await edit.mutateAsync({ contractRef, id: op.previous.id, partial: patch });
          }
        } else if (reverse) {
          if (list.some((t) => t.id === op.id)) {
            changed = true;
            await remove.mutateAsync({ contractRef, id: op.id });
          }
        } else {
          changed = true;
          const result = await add.mutateAsync(op.data);
          batch.created.push(result.todo);
        }
      });
      setFailure(null);
      setUncertain(false);
      await qc.invalidateQueries({ queryKey: ["todos", "all"] });
      onDone(batch);
      return true;
    } catch (e) {
      if (e instanceof Invalid) {
        // A failed preflight cannot resolve an earlier, unacknowledged write.
        if (failure) setMinimized(false);
        invalid(e.message, e.field);
      } else {
        const partial = batch.cursor > 0 || changed || uncertain;
        setUncertain(partial);
        if (partial) {
          setMinimized(false);
          setFailure(job);
        }
        setErr(
          partial
            ? "저장 여부를 확인하지 못했어요. 같은 기록으로 다시 시도해 주세요."
            : "정보를 확인하지 못했어요. 입력은 유지됩니다. 다시 시도해 주세요.",
        );
      }
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function start(request: Request, onDone: Flight["onDone"], undo?: Batch) {
    if (lock.current || failure) return false;
    try {
      const batch = undo || prepare(request);
      return await send({ batch, reverse: !!undo, request, onDone });
    } catch (e) {
      if (e instanceof Invalid) invalid(e.message, e.field);
      else throw e;
      return false;
    }
  }
  return {
    busy,
    err,
    setErr,
    lock,
    start,
    failure,
    minimized,
    minimize: () => setMinimized(true),
    retry: () => {
      if (failure) void send(failure);
    },
    dismiss: () => {
      setFailure(null);
      setUncertain(false);
    },
  };
}
