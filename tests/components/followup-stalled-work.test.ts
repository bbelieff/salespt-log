/**
 * 대시보드 진행건 줄 입력(2026-12-04) — 실무/수납 탭과 같은 순서로 저장하는지(합성 계약만).
 */
import { describe, expect, it } from "vitest";
import { ContractPayment, HALTED_PROGRESS } from "@/types";
import { slotOf } from "@/lib/analytics/contract-slots";
import { isStalledWorkItem, saveStalledWork } from "@/app/(app)/dashboard/_lib/useFollowUpStalledWork";
import type { FollowUpItem } from "@/lib/analytics/dashboard-follow-ups";
import type { CreateTodoArgs } from "@/query/todos-hooks";

const cp = (institution = "") => ({ ...ContractPayment.parse({ 계약일: "2026-11-02", 업체명: "샘플 가람상사", 수납1: { 진행기관: institution, 진행상품: "합성 자금" } }), row: 7 });
function fake() {
  const patched: ContractPayment[] = [], todos: CreateTodoArgs[] = [], order: string[] = [];
  return { patched, todos, order, deps: {
    patch: async (_row: number, data: ContractPayment) => { order.push("patch"); patched.push(data); },
    createTodo: async (args: CreateTodoArgs) => { order.push("todo"); todos.push(args); },
  } };
}
const plan = (institution: string, title: string) => ({ kind: "plan" as const, institution, title, date: "2026-12-05", time: "09:00", operationId: "00000000-0000-4000-8000-0000000000aa" });

describe("saveStalledWork", () => {
  it("기관이 빈 진행건 — 기관을 먼저 그 진행건에 저장한 뒤 같은 기관·번호로 할 일", async () => {
    const f = fake();
    const msg = await saveStalledWork(cp(), 1, plan(" 소진공 ", "서류 요청"), f.deps);
    expect(f.order).toEqual(["patch", "todo"]);
    expect(slotOf(f.patched[0]!, 1).진행기관).toBe("소진공");
    expect(slotOf(f.patched[0]!, 1).진행상품).toBe("합성 자금");
    expect(f.todos[0]).toMatchObject({ contractRef: "2026-11-02|샘플 가람상사", institutionRef: "소진공", slot: 1, 업체명: "샘플 가람상사", 기록종류: "todo", 제목: "서류 요청", 예정일자: "2026-12-05", 예정시각: "09:00" });
    expect(msg).toBe("✓ 할 일 추가 · 12/05 서류 요청");
  });
  it("할 일을 비우면 기관만 저장", async () => {
    const f = fake();
    const msg = await saveStalledWork(cp(), 1, plan("소진공", ""), f.deps);
    expect(f.order).toEqual(["patch"]);
    expect(msg).toContain("다음 할 일도");
  });
  it("기관이 이미 있으면 계약은 건드리지 않고 할 일만 — 기관은 저장값", async () => {
    const f = fake();
    await saveStalledWork(cp("신용보증기금"), 1, plan("다른 기관", "보증 상담"), f.deps);
    expect(f.order).toEqual(["todo"]);
    expect(f.todos[0]!.institutionRef).toBe("신용보증기금");
  });
  it("기관 없이 저장하면 거절, 중도중지는 진행률만 바꾼다", async () => {
    const f = fake();
    await expect(saveStalledWork(cp(), 1, plan(" ", "x"), f.deps)).rejects.toThrow("진행기관");
    await saveStalledWork(cp("소진공"), 1, { kind: "halt" }, f.deps);
    expect(slotOf(f.patched[0]!, 1)).toMatchObject({ 진행률: HALTED_PROGRESS, 진행기관: "소진공" });
  });
  it("업체 장기관리 — 진행건은 그대로, 관리상태만 장기관리", async () => {
    const f = fake();
    const msg = await saveStalledWork(cp("소진공"), 1, { kind: "longterm" }, f.deps);
    expect(f.order).toEqual(["patch"]);
    expect(f.patched[0]).toMatchObject({ 관리상태: "장기관리", 관리상태진행건: [1] });
    expect(slotOf(f.patched[0]!, 1).진행기관).toBe("소진공");
    expect(msg).toBe("✓ 샘플 가람상사 장기관리로 옮겼어요");
  });
  it("진행건 번호가 있는 정체 줄만 입력칸 대상", () => {
    expect(isStalledWorkItem({ kind: "stalled", slot: 2 } as FollowUpItem)).toBe(true);
    expect(isStalledWorkItem({ kind: "stalled" } as FollowUpItem)).toBe(false);
    expect(isStalledWorkItem({ kind: "overdue", slot: 1 } as FollowUpItem)).toBe(false);
  });
});
