// @vitest-environment jsdom
/** DB정보 유형 칸 — 미팅이 잡힌 DB 는 한 번 더 묻고 미팅·숫자를 함께 옮긴다(2026-12-07, 목업 「바꾸기」). 가상 값만. */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DbDetail } from "@/app/(app)/db-sheet/_components/DbDetail";
import { blank } from "@/app/(app)/db-sheet/_components/model";
import { contactDraft } from "@/app/(app)/db-sheet/_components/ContactPanel";
vi.mock("@/components/CompanyInfoEditor", () => ({ default: () => React.createElement("div", null, "합성 업체정보") }));
Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
let root: Root, host: HTMLDivElement;
beforeEach(() => { localStorage.clear(); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); localStorage.clear(); vi.restoreAllMocks(); });
const base = { ...blank(), company: "합성 회사", date: "2026-12-01", channel: "매입DB" as const, inflowStatus: { state: "recorded" as const, count: 1 as const } };
const booked = { ...base, meetingId: "00000000-0000-4000-8000-0000000000d1", stage: "미팅예약" };
const noop = () => {};
function render(row: typeof base, extra: Record<string, unknown> = {}) {
  const props = { row, draft: contactDraft(row), onChange: noop, onEdit: vi.fn(), onResult: noop, onRegister: noop, onClose: noop, onDelete: noop, onAsInfo: noop, ...extra };
  act(() => root.render(React.createElement(DbDetail, props as never)));
  return props;
}
const select = () => document.querySelector<HTMLSelectElement>('select[aria-label="DB정보 공급처 유형"]')!;
const confirm = () => document.querySelector('[aria-label="유형 바꾸기 확인"]');
const pick = (value: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select(), value);
  select().dispatchEvent(new Event("change", { bubbles: true }));
});
const button = (name: string) => [...confirm()!.querySelectorAll("button")].find((b) => b.textContent === name)!;

it("미팅이 잡힌 DB: 고르면 한 번 더 묻고, 「바꾸기」로 미팅까지 옮긴다", async () => {
  let done!: () => void;
  const onChannel = vi.fn(() => new Promise<void>((ok) => { done = ok; }));
  const props = render(booked, { onChannel });
  expect(select().disabled).toBe(false);
  expect(document.querySelector(".db-lock-hint")).toBeNull();
  pick("직접생산");
  expect(props.onEdit).not.toHaveBeenCalled();
  expect(confirm()!.textContent).toContain("미팅도 함께 옮겨요 · 매입DB → 직접생산");
  act(() => button("바꾸기").click());
  expect(onChannel).toHaveBeenCalledWith("직접생산");
  expect(select().disabled).toBe(true);
  await act(async () => done());
  expect(confirm()).toBeNull();
});

it("실패하면 이유를 보여 주고 확인 줄을 남긴다 · 「취소」는 원래 유형으로", async () => {
  const onChannel = vi.fn(async () => { throw new Error("다른 화면에서 변경되었습니다."); });
  render(booked, { onChannel });
  pick("현수막");
  await act(async () => button("바꾸기").click());
  expect(confirm()!.querySelector("[role=alert]")!.textContent).toBe("다른 화면에서 변경되었습니다.");
  expect(select().value).toBe("현수막");
  act(() => button("취소").click());
  expect(confirm()).toBeNull();
  expect(select().value).toBe("매입DB");
});

it("원래 유형을 다시 고르면 묻지 않고, 바꾸기 명령이 없으면 잠근다", () => {
  const onChannel = vi.fn();
  render(booked, { onChannel });
  pick("현수막"); pick("매입DB");
  expect(confirm()).toBeNull();
  render(booked);
  expect(select().disabled).toBe(true);
  expect(document.querySelector(".db-lock-hint")!.textContent).toContain("미팅이 잡혀 있어");
});

it("미팅이 없는 DB 는 묻지 않고 바로 고친다", () => {
  const onChannel = vi.fn();
  const props = render(base, { onChannel });
  pick("직접생산");
  expect(props.onEdit).toHaveBeenCalledWith("channel", "직접생산");
  expect(onChannel).not.toHaveBeenCalled();
  expect(confirm()).toBeNull();
});
