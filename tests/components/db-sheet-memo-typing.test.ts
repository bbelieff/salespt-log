// @vitest-environment jsdom
/**
 * 상담메모 입력 속도(2026-12-03 수강생 제보) — 글자는 칸 안에만 두고 손을 멈추거나·칸을 떠나거나·창을 닫을 때 한 번만 넘긴다.
 * 그리고 DB 목록 기본 정렬 = 도달 STEP 높은 순 → 유입일 최근 순.
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalTextArea, LOCAL_TEXT_IDLE_MS } from "@/app/(app)/db-sheet/_components/LocalText";
import { DEFAULT_SORT, sortDbRows } from "@/app/(app)/db-sheet/_components/sort-rows";
import type { Row } from "@/app/(app)/db-sheet/_components/model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, host: HTMLDivElement;
beforeEach(() => { vi.useFakeTimers(); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

function type(el: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("상담메모 칸", () => {
  it("치는 동안은 넘기지 않고, 손을 멈추면 마지막 글만 한 번 넘긴다", () => {
    const commit = vi.fn();
    act(() => root.render(createElement(LocalTextArea, { "aria-label": "상담메모", value: "", onCommit: commit })));
    const ta = host.querySelector("textarea")!;
    act(() => { type(ta, "가"); type(ta, "가나"); type(ta, "가나다"); });
    expect(ta.value).toBe("가나다");
    expect(commit).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(LOCAL_TEXT_IDLE_MS); });
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledWith("가나다");
  });

  it("칸을 떠나거나 창이 닫히면 기다리지 않고 바로 넘긴다", () => {
    const commit = vi.fn();
    act(() => root.render(createElement(LocalTextArea, { "aria-label": "상담메모", value: "", onCommit: commit })));
    const ta = host.querySelector("textarea")!;
    act(() => { type(ta, "떠날 때"); ta.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); });
    expect(commit).toHaveBeenLastCalledWith("떠날 때");
    act(() => { type(ta, "닫기 직전"); });
    act(() => root.render(createElement("div")));
    expect(commit).toHaveBeenLastCalledWith("닫기 직전");
    expect(commit).toHaveBeenCalledTimes(2);
  });

  it("입력 중이 아닐 때 바깥 값(통화 정리 확인 등)이 바뀌면 따라간다", () => {
    const commit = vi.fn();
    act(() => root.render(createElement(LocalTextArea, { "aria-label": "상담메모", value: "처음", onCommit: commit })));
    act(() => root.render(createElement(LocalTextArea, { "aria-label": "상담메모", value: "AI 메모", onCommit: commit })));
    expect(host.querySelector("textarea")!.value).toBe("AI 메모");
  });
});

describe("DB 목록 기본 정렬", () => {
  const row = (id: string, result: string, date: string) => ({ id, result, stage: "미컨택", date, meetingId: null } as unknown as Row);
  it("도달 STEP 낮은 순, 같은 STEP 은 유입일 최근 순", () => {
    const rows = [row("a", "미컨택", "2026-12-01"), row("b", "부재", "2026-11-20"), row("c", "미컨택", "2026-12-03"), row("d", "부재", "2026-12-02")];
    expect(DEFAULT_SORT).toEqual({ key: "step", desc: false });
    expect(sortDbRows(rows, DEFAULT_SORT).map(r => r.id)).toEqual(["c", "a", "d", "b"]);
    // 머리글로 뒤집어도 같은 STEP 안은 최근 순 그대로
    expect(sortDbRows(rows, { key: "step", desc: true }).map(r => r.id)).toEqual(["d", "b", "c", "a"]);
    expect(sortDbRows(rows, null)).toBe(rows);
  });
});
