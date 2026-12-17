import { describe, expect, test } from "vitest";
import { ContractPayment, Todo } from "@/types";
import { buildCompanyWorkItems } from "../../app/(app)/payment/_lib/company-work-view";
import { buildInstitutionWorkItems } from "../../app/(app)/payment/_lib/institution-view";
import { directory, activeOf, makeDraft, nextSlotOf, refOf, iso } from "../../app/(app)/payment/_mobile/model";
import { prepare, updateSlot, todoPatch, Invalid, type Request } from "../../app/(app)/payment/_mobile/changes";
import { advance } from "../../app/(app)/payment/_mobile/useRecordSave";

const slot = { 진행기관: "시험기관", 진행상품: "시설", 진행률: "40%" };
const cp = ContractPayment.parse({
  row: 3,
  계약일: "2026-10-20",
  업체명: "가상 공장",
  계약비고: "계약 메모",
  수납1: slot,
  수납2: { ...slot, 진행상품: "운전" },
});
const task = Todo.parse({
  id: "a",
  contractRef: refOf(cp),
  업체명: cp.업체명,
  institutionRef: slot.진행기관,
  slot: 1,
  제목: "신청서 확인",
  예정일자: iso(),
});
function company(todos: Todo[]) {
  const list = buildCompanyWorkItems([cp], buildInstitutionWorkItems([cp], "", todos));
  return [...directory(list, todos, {}).values()][0]!;
}
function start(screen = "home"): Request {
  const owner = company([task]);
  const work = owner.entries.find((e) => e.slot === 1)!;
  const item = activeOf(work)!;
  const draft = makeDraft(work, screen === "move", item);
  return { owner, work, task: item, draft, slot: 1, screen, interim: false };
}

describe("실무·수납 모바일 진행 기록", () => {
  test("같은 기관 두 건과 상호가 같은 다른 계약, 공고, 일반 일정이 섞이지 않는다", () => {
    const owner = company([
      task,
      { ...task, id: "b", slot: 2 },
      { ...task, id: "c", contractRef: "2026-11-10|가상 공장" },
      { ...task, id: "d", slot: null, 분류: "공고:대상" },
      { ...task, id: "e", type: "일반" },
    ]);
    expect(owner.entries.find((e) => e.slot === 1)?.tasks.map((t) => t.id)).toEqual(["a"]);
    expect(owner.entries.find((e) => e.slot === 2)?.tasks.map((t) => t.id)).toEqual(["b"]);
    expect(nextSlotOf(owner)).toBe(3);
  });
  test("예전 기록의 번호가 불분명하면 연결을 확인할 때까지 완료하지 않는다", () => {
    const req = start();
    const work = company([{ ...task, slot: null }]).entries.find((e) => e.slot === 1)!;
    expect(activeOf(work)?.ambiguous).toBe(true);
    expect(() => prepare({ ...req, work, task: activeOf(work) })).toThrow(Invalid);
  });
  test("날짜 지정 우선, 끊긴 참조와 순환 참조는 읽을 때만 해제", () => {
    const old = { ...task, id: "b", prevId: "a", 예정일자: "", showOnCalendar: false };
    const work = company([old, { ...task, prevId: "b" }, { ...task, id: "c", prevId: "missing" }]).entries.find(
      (e) => e.slot === 1,
    )!;
    expect(activeOf(work)?.id).toBe("a");
    expect(work.tasks.filter((t) => t.parent)).toHaveLength(1);
    expect(old.prevId).toBe("a");
  });
  test("결과 1건과 다음 할 일은 원래 id로 연결하고 날짜를 임의 지정하지 않는다", () => {
    const req = start();
    req.draft.text = "제출 완료";
    req.draft.nextTitle = "통보 확인";
    const result = prepare(req);
    expect(result.actions).toMatchObject([
      { kind: "edit", patch: { 완료여부: true, result: "제출 완료" } },
      { kind: "create", data: { 기록종류: "history", 상세: "제출 완료", prevId: "a", showOnCalendar: false } },
      { kind: "create", data: { 기록종류: "todo", slot: 1, 예정일자: "", 예정시각: "", prevId: "a", showOnCalendar: false } },
    ]);
    expect(result.log).not.toBe(result.next);
    req.draft.scheduled = true;
    expect(() => prepare(req)).toThrow(Invalid);
    req.draft.nextDate = iso(1);
    expect(prepare(req).actions[2]).toMatchObject({ data: { 예정일자: iso(1), showOnCalendar: true } });
  });
  test("중간 저장은 완료도 다음 할 일도 만들지 않는다", () => {
    const req = start();
    req.draft.text = "본인 확인 중";
    req.draft.nextTitle = "통보 확인";
    expect(prepare({ ...req, interim: true }).actions).toMatchObject([
      { kind: "create", data: { 제목: "중간 기록", 기록종류: "history", prevId: "a" } },
    ]);
  });
  test("응답이 유실된 작업부터 같은 키로 다시 실행하고 취소는 역순", async () => {
    const req = start();
    req.draft.text = "제출 완료";
    req.draft.nextTitle = "통보 확인";
    const result = prepare(req),
      id = result.next;
    const run: number[] = [];
    await expect(
      advance(result, false, async (i) => {
        run.push(i);
        if (i === 2) throw Error("lost");
      }),
    ).rejects.toThrow("lost");
    await advance(result, false, async (i) => {
      run.push(i);
    });
    expect(run).toEqual([0, 1, 2, 2]);
    expect(result.actions[2]).toMatchObject({ data: { operationId: id } });
    await advance(result, true, async (i) => {
      run.push(i);
    });
    expect(run.slice(-3)).toEqual([2, 1, 0]);
    expect(result.cursor).toBe(0);
  });
  test("수납은 100%에서만, 다른 진행건과 계약 메모는 보존하고 외부 변경은 거절", () => {
    const req = start("status");
    Object.assign(req.draft, { pay: true, approved: 30000000, amount: 300000 });
    expect(() => prepare(req)).toThrow(Invalid);
    req.draft.pct = 100;
    const op = prepare(req).actions[0]!;
    if (op.kind !== "slot") throw Error("slot");
    const value = updateSlot({ ...cp, 계약비고: "새 메모" }, op, false)!;
    expect(value).toMatchObject({ 수납1: { 승인금액: 30000000, 수납액: 300000 }, 수납2: cp.수납2, 계약비고: "새 메모" });
    expect(updateSlot(value, op, true)?.수납1).toEqual(cp.수납1);
    expect(() => updateSlot({ ...value, 수납1: { ...value.수납1, 수납액: 100 } }, op, true)).toThrow(Invalid);
    expect(() => updateSlot({ ...cp, row: 5 }, op, false)).toThrow(Invalid);
  });
  test("다른 곳에서 바꾼 결과나 연결을 덮어쓰지 않는다", () => {
    const req = start();
    req.draft.text = "확인";
    const op = prepare(req).actions[0]!;
    if (op.kind !== "edit") throw Error("edit");
    expect(() => todoPatch(op, { ...task, slot: 2 }, false)).toThrow(Invalid);
    expect(() => todoPatch(op, { ...task, result: "다른 결과" }, true)).toThrow(Invalid);
    expect(todoPatch(op, { ...task, ...op.patch }, true)).toEqual({ 완료여부: false, result: "" });
  });
});
