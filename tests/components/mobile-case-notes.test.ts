// @vitest-environment jsdom
/** 폰 실무/수납 로드맵·진행건 메모 — PC 와 같은 칸을 읽고, 칸을 벗어나면 그 칸만 바꿔 저장(2026-12-18 belie). */
import * as React from "react";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContractPayment } from "@/types";
import { CaseMemo, RoadmapNote } from "@/app/(app)/payment/_mobile/CaseNotes";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
const cp = ContractPayment.parse({
  row: 3, 계약일: "2026-10-20", 업체명: "가상 공장", 로드맵메모: "1차 소진공 → 2차 기보",
  수납1: { 진행기관: "시험기관", 진행상품: "시설", 메모: "서류 대기" },
  수납2: { 진행기관: "둘째기관", 진행상품: "운전", 메모: "" },
});
let el: HTMLDivElement, root: Root;
beforeEach(() => { el = document.createElement("div"); document.body.append(el); root = createRoot(el); });
afterEach(() => { act(() => root.unmount()); el.remove(); });
const area = (id: string) => el.querySelector<HTMLTextAreaElement>("#" + id)!;
const typeInto = (t: HTMLTextAreaElement, v: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(t, v);
  t.dispatchEvent(new Event("input", { bubbles: true }));
});
const blur = async (t: HTMLTextAreaElement) => { await act(async () => { t.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); }); };

describe("폰 실무/수납 로드맵·진행건 메모", () => {
  it("진행건 메모는 그 진행건 칸만 바꿔 저장하고, 안 바꾸면 저장하지 않는다", async () => {
    const save = vi.fn(async () => {});
    act(() => root.render(h(CaseMemo, { cp, slot: 2, save, disabled: false })));
    expect(area("caseMemo").value).toBe("");
    await blur(area("caseMemo"));
    expect(save).not.toHaveBeenCalled();
    typeInto(area("caseMemo"), "통장 사본 받기");
    await blur(area("caseMemo"));
    expect(save).toHaveBeenCalledTimes(1);
    const [row, opts] = save.mock.calls[0]! as unknown as [ContractPayment, { quiet: boolean }];
    expect(row.수납2.메모).toBe("통장 사본 받기");
    expect(row.수납1.메모).toBe("서류 대기");
    expect(row.로드맵메모).toBe(cp.로드맵메모);
    expect(opts.quiet).toBe(true);
  });

  it("로드맵은 계약 칸을 보여 주고 고치면 그 칸만 저장, 실패하면 다시 저장 버튼", async () => {
    const save = vi.fn(async () => { throw new Error("x"); });
    act(() => root.render(h(RoadmapNote, { cp, save, disabled: false })));
    expect(area("roadmapNote").value).toBe("1차 소진공 → 2차 기보");
    typeInto(area("roadmapNote"), "1차 소진공 → 2차 기보 → 3차 중진공");
    await blur(area("roadmapNote"));
    const [row] = save.mock.calls[0]! as unknown as [ContractPayment];
    expect(row.로드맵메모).toBe("1차 소진공 → 2차 기보 → 3차 중진공");
    expect(row.수납1).toEqual(cp.수납1);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain("다시 저장");
  });
});
