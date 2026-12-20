import type { Todo, ContractPayment, PaymentSlot, Progress } from "@/types";
import { newTodoOperationId, type CreateTodoArgs } from "@/query/todos-hooks";
import { withSlot, slotOf, slotHasData, slotsOf } from "@/lib/analytics/contract-slots";
import { clock, iso, md, won, refOf, companyId, type Case, type Draft, type Task, type Owner } from "./model";

export type Operation =
  | { kind: "create"; data: CreateTodoArgs; id: string }
  | { kind: "edit"; previous: Todo; patch: Partial<Todo> }
  | { kind: "slot"; owner: string; slot: number; before: PaymentSlot; after: PaymentSlot; adding: boolean };
export type Request = { work: Case; owner: Owner; slot: number; task?: Task; screen: string; draft: Draft; interim: boolean };
export type Batch = { title: string; actions: Operation[]; next?: string; log?: string; cursor: number; created: Todo[] };
export class Invalid extends Error {
  constructor(
    message: string,
    readonly field = "",
  ) {
    super(message);
  }
}
export function prepare({ work, owner, slot, task, screen, draft: d, interim }: Request): Batch {
  const cp = owner.cp;
  const add = screen === "case",
    status = screen === "status",
    home = screen === "home";
  const move = screen === "move",
    memo = screen === "memo",
    attach = screen === "attach";
  const batch: Batch = { title: "", actions: [], cursor: 0, created: [] };
  const note = d.text.trim(),
    date = iso(),
    time = clock();
  if (
    owner.id !== work.companyId ||
    companyId(cp) !== owner.id ||
    (!add && slot !== work.slot) ||
    (task && (!work.tasks.some((t) => t.id === task.id) || (d.task && d.task.id !== task.id)))
  )
    throw new Invalid("선택한 진행건과 할 일을 다시 확인해 주세요.");
  if (!cp.row || !cp.계약일 || !cp.업체명) throw new Invalid("업체 상세에서 계약 정보를 확인해 주세요.");
  if (!add && work.original.muted) throw new Invalid("종료한 계약입니다. 업체 상세에서 확인해 주세요.");
  if ((move || home || attach) && (!task || task.done !== attach || task.ambiguous))
    throw new Invalid("업체 상세에서 할 일과 진행건 연결을 확인해 주세요.");
  if ((home || memo) && !note) throw new Invalid("처리한 내용을 적어 주세요.", interim ? "noteText" : "resultText");
  const create = (title: string, detail: string, kind: "todo" | "history", parent: string, day: string, hour: string) => {
    const id = newTodoOperationId();
    const data: CreateTodoArgs = {
      contractRef: refOf(cp),
      업체명: cp.업체명,
      institutionRef: work.bank,
      slot,
      type: "기타",
      제목: title,
      예정일자: day,
      예정시각: hour,
      장소: "",
      상세: detail,
      showOnCalendar: kind === "todo" && !!day,
      기록종류: kind,
      prevId: parent,
      operationId: id,
      ...(kind === "history" ? { 분류: "실무기록" } : {}),
    };
    batch.actions.push({ kind: "create", data, id });
    return id;
  };
  const log = (label: string, detail: string, parent = "") => {
    batch.log = create(label, detail, "history", parent, date, time);
  };
  if (add || status) {
    const before = slotOf(cp, slot);
    let after: PaymentSlot;
    if (add) {
      if (!d.bank.trim() || !d.product.trim())
        throw new Invalid("진행기관과 상품을 적어 주세요.", !d.bank.trim() ? "bank" : "product");
      if (slotHasData(before)) throw new Invalid("진행건이 바뀌었어요. 목록에서 다시 열어 주세요.");
      after = { ...before, 진행기관: d.bank.trim(), 진행상품: d.product.trim(), 진행률: "0%" };
      batch.title = "진행건을 추가했어요";
    } else {
      if (d.pay && d.pct !== 100) throw new Invalid("수납 입력을 취소하거나 진행률을 100%로 바꿔 주세요.");
      if (d.pay && (!d.amount || !d.paid || d.paid > date))
        throw new Invalid("수납액과 실제 수납일을 확인해 주세요.", d.amount ? "paid" : "amount");
      if (before.수납액 > 0 && d.pct !== 100) throw new Invalid("이미 수납한 진행건은 업체 상세에서 수정해 주세요.");
      if (!d.pay && d.pct === work.pct) throw new Invalid("변경할 진행률을 선택해 주세요.");
      if (!work.bank.trim()) throw new Invalid("업체 상세에서 진행기관을 먼저 등록해 주세요.");
      after = {
        ...d.slot,
        진행률: (d.pct + "%") as Progress,
        ...(d.pay ? { 승인금액: d.approved, 수납액: d.amount, 수납일: d.paid } : {}),
      };
      batch.title = d.pay ? "수납을 기록했어요" : "진행률을 바꿨어요";
    }
    batch.actions.push({ kind: "slot", owner: owner.id, slot, before: add ? before : d.slot, after, adding: add });
    if (status)
      log(
        "진행률·수납",
        [
          d.pct === work.pct ? "" : work.pct + "% → " + d.pct + "%",
          d.pay && d.approved ? "승인 " + won(d.approved) : "",
          d.pay ? "수납 " + won(d.amount) + " · " + md(d.paid) : "",
        ]
          .filter(Boolean)
          .join(" · "),
      );
    return batch;
  }
  if (memo || interim) {
    batch.title = memo ? "별도 기록을 남겼어요" : "중간 기록을 저장했어요";
    log(memo ? "진행건 메모" : "중간 기록", note, memo ? "" : task!.id);
    return batch;
  }
  const title = (home ? d.nextTitle || "" : d.title).trim();
  const due = d.scheduled ? (home ? d.nextDate || "" : d.date) : "";
  const hour = due ? (home ? d.nextTime || "" : d.time) : "";
  if (!home && !title) throw new Invalid("할 일을 적어 주세요.", "title0");
  if (title && d.scheduled && (!due || (due < date && (!move || due !== task?.date))))
    throw new Invalid("오늘이나 이후 날짜를 골라 주세요.", home ? "nextDate" : "date0");
  const previous = d.task ?? task?.raw;
  if (move && task && previous) {
    if (due === task.date && hour === task.time && title === task.title)
      throw new Invalid("변경할 내용을 입력해 주세요.", "title0");
    batch.actions.push({
      kind: "edit",
      previous,
      patch: {
        제목: title,
        예정일자: due,
        예정시각: hour,
        showOnCalendar: !!due && (!previous.예정일자 || previous.showOnCalendar),
        ...(!due && !previous.slot ? { slot } : {}),
        ...(!due ? { 종료시각: "" } : {}),
      },
    });
    log(
      "일정 변경",
      [
        task.title !== title ? task.title + " → " + title : "",
        md(task.date) + " " + task.time + " → " + md(due) + " " + hour,
        d.reason.trim(),
      ]
        .filter(Boolean)
        .join(" · "),
      task.id,
    );
    batch.title = "할 일 일정을 바꿨어요";
  } else {
    if (home && task && previous) {
      batch.actions.push({ kind: "edit", previous, patch: { 완료여부: true, result: note } });
      log("처리 결과", note, task.id);
    }
    if (title) batch.next = create(title, "", "todo", home || attach ? task!.id : "", due, hour);
    batch.title = screen === "new" ? "새 할 일을 추가했어요" : title ? "다음 할 일을 연결했어요" : "할 일을 완료했어요";
  }
  return batch;
}

const equal = (x: PaymentSlot, y: PaymentSlot) =>
  [...new Set([...Object.keys(x), ...Object.keys(y)])].every((key) => x[key as keyof PaymentSlot] === y[key as keyof PaymentSlot]);
export function updateSlot(cp: ContractPayment, op: Extract<Operation, { kind: "slot" }>, reverse: boolean) {
  const from = reverse ? op.after : op.before,
    to = reverse ? op.before : op.after;
  if (companyId(cp) !== op.owner) throw new Invalid("계약이 바뀌었어요. 목록에서 업체를 다시 확인해 주세요.");
  const value = slotOf(cp, op.slot);
  if (equal(value, to)) return null;
  if (!equal(value, from) || (op.adding && slotsOf(cp).some(([i, s]) => i > op.slot && slotHasData(s))))
    throw new Invalid("다른 곳에서 진행건이 변경됐어요. 목록에서 다시 확인해 주세요.");
  return withSlot(cp, op.slot, to);
}
export function todoPatch(op: Extract<Operation, { kind: "edit" }>, current: Todo | undefined, reverse: boolean) {
  const initial = op.previous;
  if (
    !current ||
    current.contractRef !== initial.contractRef ||
    (current.slot !== initial.slot && current.slot !== op.patch.slot) ||
    current.institutionRef !== initial.institutionRef
  )
    throw new Invalid("할 일의 연결이 변경됐어요. 기록을 다시 확인해 주세요.");
  const keys = Object.keys(op.patch) as (keyof Todo)[];
  const before = Object.fromEntries(keys.map((k) => [k, initial[k] ?? (k === "slot" ? null : "")]));
  const from = reverse ? op.patch : before,
    to = reverse ? before : op.patch;
  const matches = (obj: Partial<Todo>) => keys.every((k) => (current[k] ?? (k === "slot" ? null : "")) === obj[k]);
  if (
    (!keys.includes("제목") && current.제목 !== initial.제목) ||
    (!keys.includes("완료여부") && current.완료여부 !== initial.완료여부)
  )
    throw new Invalid("할 일이 변경됐어요. 최신 기록을 다시 확인해 주세요.");
  if (matches(to)) return null;
  if (!matches(from) || (!reverse && current.제목 !== initial.제목))
    throw new Invalid("할 일이 변경됐어요. 최신 기록을 다시 확인해 주세요.");
  return to;
}
