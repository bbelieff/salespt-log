/**
 * 대시보드 직접 적은 할 일 줄 입력(2026-12-04) — 실무/수납 탭 할 일 줄과 같은 순서로 저장하는지(합성 할 일만).
 */
import { describe, expect, it } from "vitest";
import { isTodoItem, saveTodoFollowUp } from "@/app/(app)/dashboard/_lib/useFollowUpTodo";
import type { FollowUpItem } from "@/lib/analytics/dashboard-follow-ups";
import type { CreateTodoArgs, PatchTodoArgs } from "@/query/todos-hooks";
import { ContractPayment, type Todo } from "@/types";

const todo = { id: "t-1", contractRef: "2026-11-02|샘플 가람상사", institutionRef: "소진공", 업체명: "샘플 가람상사", type: "기타", 제목: "서류 요청", 예정일자: "2026-12-03", 예정시각: "10:00",
  장소: "", 상세: "", showOnCalendar: true, 완료여부: false, 생성시각: "", 분류: "", 기록종류: "todo", slot: 2, result: "", prevId: "" } as Todo;
function fake() {
  const patched: PatchTodoArgs[] = [], created: CreateTodoArgs[] = [], contracts: ContractPayment[] = [], order: string[] = [];
  return { patched, created, contracts, order, deps: {
    patchContract: async (_row: number, data: ContractPayment) => { order.push("contract"); contracts.push(data); },
    patch: async (a: PatchTodoArgs) => { order.push("patch"); patched.push(a); },
    createTodo: async (a: CreateTodoArgs) => { order.push("todo"); created.push(a); },
  } };
}
const done = (result: string, nextTitle: string, date = "2026-12-05") => ({ kind: "done" as const, result, nextTitle, date, time: "09:00", operationId: "00000000-0000-4000-8000-0000000000bb" });

describe("saveTodoFollowUp", () => {
  it("완료만 — 결과가 있으면 함께 남기고 새 할 일은 만들지 않는다", async () => {
    const f = fake();
    const msg = await saveTodoFollowUp(todo, done(" 접수 완료 ", ""), f.deps);
    expect(f.order).toEqual(["patch"]);
    expect(f.patched[0]).toEqual({ contractRef: todo.contractRef, id: "t-1", partial: { 완료여부: true, result: "접수 완료" } });
    expect(msg).toBe("✓ 완료 · 서류 요청");
  });
  it("결과를 비우면 완료만 바꾼다", async () => {
    const f = fake();
    await saveTodoFollowUp(todo, done("", ""), f.deps);
    expect(f.patched[0]!.partial).toEqual({ 완료여부: true });
  });
  it("다음 할 일 — 완료 뒤 같은 계약·기관·진행건에 prevId 로 잇는다", async () => {
    const f = fake();
    const msg = await saveTodoFollowUp(todo, done("", "보완 서류 받기"), f.deps);
    expect(f.order).toEqual(["patch", "todo"]);
    expect(f.created[0]).toMatchObject({ contractRef: todo.contractRef, institutionRef: "소진공", slot: 2, 업체명: "샘플 가람상사", 기록종류: "todo", 제목: "보완 서류 받기", 예정일자: "2026-12-05", 예정시각: "09:00", prevId: "t-1" });
    expect(msg).toBe("✓ 완료 · 다음 할 일 12/05 보완 서류 받기");
  });
  it("미루기 — 완료는 건드리지 않고 날짜·시각만", async () => {
    const f = fake();
    const msg = await saveTodoFollowUp(todo, { kind: "move", date: "2026-12-08", time: "14:00" }, f.deps);
    expect(f.patched[0]!.partial).toEqual({ 예정일자: "2026-12-08", 예정시각: "14:00" });
    expect(msg).toBe("✓ 12/08로 옮겼어요");
  });
  it("날짜 없이 다음 할 일·미루기는 거절하고 아무것도 저장하지 않는다", async () => {
    const f = fake();
    await expect(saveTodoFollowUp(todo, done("", "x", ""), f.deps)).rejects.toThrow("날짜");
    await expect(saveTodoFollowUp(todo, { kind: "move", date: "", time: "" }, f.deps)).rejects.toThrow("날짜");
    expect(f.order).toEqual([]);
  });
  it("업체 장기관리 — 할 일은 건드리지 않고 계약 관리상태만(지금 진행 중인 진행건 함께)", async () => {
    const f = fake();
    const cp = { ...ContractPayment.parse({ 계약일: "2026-11-02", 업체명: "샘플 가람상사", 수납2: { 진행기관: "소진공" } }), row: 7 };
    const msg = await saveTodoFollowUp(todo, { kind: "longterm", cp }, f.deps);
    expect(f.order).toEqual(["contract"]);
    expect(f.contracts[0]).toMatchObject({ 업체명: "샘플 가람상사", 관리상태: "장기관리", 관리상태진행건: [2] });
    expect(msg).toBe("✓ 샘플 가람상사 장기관리로 옮겼어요");
  });
  it("할 일 줄만 대상", () => {
    expect(isTodoItem({ key: "todo:t-1" } as FollowUpItem)).toBe(true);
    expect(isTodoItem({ key: "stalled:3:1" } as FollowUpItem)).toBe(false);
  });
});
