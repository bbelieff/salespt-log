// @vitest-environment jsdom
/** 폰 일정·계약 날짜 덱 — 피커 휠(스냅): 끈 만큼 하루씩, 되돌리면 돌아오고, 끝 너머로 끌고 놓으면 주를 넘긴다(2026-12-18 belie). */
import * as React from "react";
import { act, createElement as h, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PhoneDayDeck, { type DeckDay } from "@/app/(app)/schedule/_components/PhoneDayDeck";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} unobserve() {} } as unknown as typeof ResizeObserver;
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

const days: DeckDay[] = Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-${String(14 + i).padStart(2, "0")}`, meetings: [] }));
let el: HTMLDivElement, root: Root;
const seen: number[] = [];
const onCross = vi.fn();
function Harness({ start }: { start: number }) {
  const [sel, setSel] = useState(start);
  return h(PhoneDayDeck, { days, todayISO: "2026-12-16", now: new Date(2026, 11, 16), sel, onSel: (i: number) => { seen.push(i); setSel(i); }, onCross, prevRange: "", nextRange: "", onOpen: () => {}, dayExtra: () => null, dayAction: () => null });
}
const deck = () => el.firstElementChild as HTMLElement;
const touch = (type: string, y: number) => {
  const ev = new Event(type, { bubbles: true }) as Event & { touches: unknown; changedTouches: unknown };
  ev.touches = type === "touchend" ? [] : [{ clientY: y }];
  ev.changedTouches = [{ clientY: y }];
  act(() => { deck().dispatchEvent(ev); });
};
beforeEach(() => { seen.length = 0; onCross.mockReset(); el = document.createElement("div"); document.body.append(el); root = createRoot(el); });
afterEach(() => { act(() => root.unmount()); el.remove(); });

describe("PhoneDayDeck 피커 휠", () => {
  it("한 번 끄는 동안 끈 만큼 하루씩 넘어가고, 되돌리면 돌아온다", () => {
    act(() => root.render(h(Harness, { start: 2 })));
    touch("touchstart", 400);
    touch("touchmove", 450); // 50px 아래로 → 다음 날
    touch("touchmove", 500); // 100px → 이틀 뒤
    touch("touchmove", 450); // 되돌림 → 하루
    touch("touchend", 450);
    expect(seen).toEqual([3, 4, 3]);
    expect(onCross).not.toHaveBeenCalled();
  });

  it("월요일에서 위로 끌고 놓으면 지난주로 한 번만", () => {
    act(() => root.render(h(Harness, { start: 0 })));
    touch("touchstart", 300);
    touch("touchmove", 220);
    touch("touchend", 220);
    expect(seen).toEqual([]);
    expect(onCross).toHaveBeenCalledTimes(1);
    expect(onCross).toHaveBeenCalledWith(-1);
  });

  it("휠은 굴린 양만큼 하루씩(관성으로 많이 굴리면 여러 날)", () => {
    act(() => root.render(h(Harness, { start: 1 })));
    act(() => { deck().dispatchEvent(new WheelEvent("wheel", { deltaY: -130, bubbles: true, cancelable: true })); });
    expect(seen).toEqual([2, 3]);
    act(() => { deck().dispatchEvent(new WheelEvent("wheel", { deltaY: 60, bubbles: true, cancelable: true })); });
    expect(seen).toEqual([2, 3, 2]);
  });
});
