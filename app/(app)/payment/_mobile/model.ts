import type { ContractPayment, PaymentSlot, Todo } from "@/types";
import { slotOf, slotHasData, progressPct } from "@/lib/analytics/contract-slots";
import { todoSlotOf } from "@/lib/analytics/todo-slot";
import { companyStage } from "@/lib/analytics/long-term";
import { contractRef, normalizeContractRef } from "@/util/contract-ref";
import type { Work } from "../MobileRecord";
import type { CompanyWorkItem } from "../_lib/company-work-view";

export const iso = (d = 0) => new Date(Date.now() + d * 86400000).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
export const clock = () => new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Seoul" });
export const won = (n: number) => n.toLocaleString("ko-KR") + "원";
export const md = (s: string) => (s ? Number(s.slice(5, 7)) + "/" + Number(s.slice(8, 10)) : "미정");
export const delta = (s: string) => Math.round((Date.parse(iso()) - Date.parse(s)) / 86400000);
export const dateText = (d: string) =>
  !d ? "일정 미정" : delta(d) === 1 ? "어제" : d === iso() ? "오늘" : d === iso(1) ? "내일" : md(d);
export const order = (a: Task, b: Task) => ((a.date || "9999") + a.time).localeCompare((b.date || "9999") + b.time);
export const tone = (n: number) => ((n - 1) % 3) + 1;
export type Task = {
  id: string;
  title: string;
  date: string;
  time: string;
  done: boolean;
  parent: string;
  raw: Todo;
  ambiguous: boolean;
};
export type Kind = "note" | "move" | "done" | "link" | "status" | "memo";
export type Entry = { id: string; kind: Kind; task: string; date: string; time: string; note: string; children: string[] };
export type Case = {
  id: string;
  companyId: string;
  company: string;
  slot: number;
  bank: string;
  product: string;
  pct: number;
  approved: number;
  amount: number;
  paid: string;
  tasks: Task[];
  logs: Entry[];
  original: Work;
  active?: string;
};
export type Owner = { id: string; name: string; entries: Case[]; cp: ContractPayment };
export type Directory = Map<string, Owner>;
export const tBy = (work: Case, id?: string | null) => work.tasks.find((t) => t.id === id);
export const activeOf = (work: Case) => work.tasks.find((t) => !t.done && t.id === work.active) || work.tasks.find((t) => !t.done);
export const refOf = (cp: ContractPayment) => contractRef(cp.계약일, cp.업체명);
export const companyId = (cp: ContractPayment) => JSON.stringify([cp.row, cp.계약일, cp.업체명]);
export const nextSlotOf = (owner: Owner) =>
  Math.max(0, ...owner.entries.map((e) => (slotHasData(e.original.s) || e.tasks.length || e.logs.length ? e.slot : 0))) + 1;
export type Draft = {
  text: string;
  date: string;
  time: string;
  scheduled: boolean;
  title: string;
  reason: string;
  pct: number;
  pay: boolean;
  approved: number;
  amount: number;
  paid: string;
  bank: string;
  product: string;
  nextTitle?: string;
  nextDate?: string;
  nextTime?: string;
  slot: PaymentSlot;
  task?: Todo;
};
export function makeDraft(w: Case, moving: boolean, t?: Task): Draft {
  return {
    text: "",
    date: moving ? t?.date || "" : "",
    time: moving ? t?.time || "" : "",
    scheduled: moving && !!t?.date,
    title: moving ? t?.title || "" : "",
    reason: "",
    pct: w.pct,
    pay: false,
    approved: w.approved,
    amount: w.amount,
    paid: w.paid || iso(),
    bank: "",
    product: "",
    slot: w.original.s,
    task: t?.raw,
  };
}

function records(rows: Todo[], cp: ContractPayment) {
  const tasks: Task[] = rows
    .filter((t) => t.기록종류 !== "history")
    .map((raw) => ({
      raw,
      id: raw.id,
      title: raw.제목,
      date: raw.예정일자,
      time: raw.예정시각,
      done: raw.완료여부,
      parent: raw.prevId || "",
      ambiguous: todoSlotOf(cp, raw).ambiguous,
    }))
    .sort(order);
  const ids = new Map(tasks.map((t) => [t.id, t]));
  // An old missing or cyclic previous id cannot hide a task or make the thread recurse forever.
  const settled = new Set<string>();
  for (const t of tasks) {
    const seen = new Set<string>();
    let cur: Task | undefined = t;
    while (cur && !settled.has(cur.id)) {
      seen.add(cur.id);
      if (!ids.has(cur.parent) || seen.has(cur.parent)) {
        cur.parent = "";
        break;
      }
      cur = ids.get(cur.parent);
    }
    for (const id of seen) settled.add(id);
  }
  const logs: Entry[] = [];
  const done = new Map<string, Entry>();
  const labels: Record<string, Kind> = { "중간 기록": "note", "일정 변경": "move", "진행률·수납": "status", "처리 결과": "done" };
  for (const h of rows) {
    if (h.기록종류 !== "history") continue;
    const parent = ids.get(h.prevId);
    const kind = h.분류 === "실무기록" && Object.hasOwn(labels, h.제목) ? labels[h.제목]! : "memo";
    if (kind === "done" && parent && !parent.done) continue;
    const entry: Entry = {
      id: h.id,
      task: parent?.id || "",
      date: h.예정일자,
      time: h.예정시각,
      kind,
      note:
        kind === "done" && parent
          ? parent.raw.result
          : kind === "memo" && h.제목 !== "진행건 메모"
            ? [h.제목, h.상세, h.result].filter(Boolean).join(" · ")
            : h.상세,
      children: [],
    };
    if (kind === "done" && parent) done.set(parent.id, entry);
    else logs.push(entry);
  }
  for (const task of tasks) {
    if (!task.done) continue;
    // Existing tasks have a due date, not a completion timestamp.
    const entry = done.get(task.id) ?? {
      id: task.id,
      kind: "done",
      date: "",
      time: "",
      task: task.id,
      note: task.raw.result || "",
      children: [],
    };
    done.set(task.id, entry);
    logs.push(entry);
  }
  for (const t of tasks) {
    if (!t.parent) continue;
    const when = new Date(t.raw.생성시각);
    const date = Number.isFinite(+when) ? when.toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }) : "";
    const time = date ? when.toLocaleTimeString("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit" }) : "";
    const source = done.get(t.parent);
    if (source && source.date === date && source.time === time) source.children.push(t.id);
    else logs.push({ id: "link/" + t.id, task: t.parent, kind: "link", note: "", date, time, children: [t.id] });
  }
  logs.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return { tasks, logs };
}

export function directory(items: CompanyWorkItem[], todos: Todo[], selected: Record<string, string>): Directory {
  const byContract = new Map<string, Todo[]>();
  for (const t of todos) {
    const id = normalizeContractRef(t.contractRef);
    if (!id || t.type === "일반") continue;
    if (!byContract.has(id)) byContract.set(id, []);
    byContract.get(id)!.push(t);
  }
  const result: Directory = new Map();
  for (const { cp, hasProgress, works, work } of items) {
    const company = companyId(cp);
    const bySlot = new Map<number, Todo[]>();
    for (const t of byContract.get(normalizeContractRef(refOf(cp))) || []) {
      const slot = todoSlotOf(cp, t).slot;
      if (!slot) continue;
      if (!bySlot.has(slot)) bySlot.set(slot, []);
      bySlot.get(slot)!.push(t);
    }
    const entries = (hasProgress ? works : [work]).map((w) => {
      const s = slotOf(cp, w.slot),
        id = company + "/" + w.slot;
      const { tasks, logs } = records(bySlot.get(w.slot) || [], cp);
      const long = companyStage(cp) === "장기관리";
      const original: Work = { ...w, s, cp, long, active: !long && !w.muted, done: s.수납액 > 0 };
      return {
        id,
        companyId: company,
        company: cp.업체명,
        slot: w.slot,
        original,
        bank: s.진행기관,
        product: s.진행상품,
        tasks,
        logs,
        active: selected[id],
        pct: progressPct(s.진행률),
        paid: s.수납일,
        amount: s.수납액,
        approved: s.승인금액,
      };
    });
    result.set(company, { id: company, name: cp.업체명, cp, entries });
  }
  return result;
}
