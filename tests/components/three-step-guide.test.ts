// @vitest-environment jsdom
/** 영업 3단계 첫 안내(2026-12-07 belie) — 새소식보다 먼저, 끝까지 넘겨야 닫힌다. 가상 값만. */
import React, { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/query/announcements-hook", () => ({
  useAnnouncements: () => ({ data: { notices: [], updates: [], latestPr: 9 } }),
}));
vi.mock("@/components/announcements/NoticePopup", () => ({
  default: () => h("div", { "data-testid": "notice-popup" }, "새소식"),
}));

import AnnouncementsGate from "@/components/announcements/AnnouncementsGate";
import { holdCallFocus } from "@/components/announcements/call-focus";
import {
  OPEN_THREE_STEP_GUIDE_EVENT,
  THREE_STEP_GUIDE_KEY,
  THREE_STEP_GUIDE_UNTIL,
  threeStepGuideDue,
} from "@/components/announcements/ThreeStepGuide";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
let host: HTMLDivElement, root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  localStorage.clear();
  // 안내 기간 안의 날로 고정 — 기간이 지난 뒤에도 이 시험이 돌게.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 8, 10));
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

const guide = () => host.querySelector('[aria-labelledby="three-step-guide-title"]');
const title = () => host.querySelector("#three-step-guide-title")?.textContent;
const popup = () => host.querySelector('[data-testid="notice-popup"]');
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith(label));
const today = "2026-12-08";

describe("영업 3단계 안내", () => {
  it("★처음이면 새소식보다 먼저 뜨고, 새소식은 안내를 마친 뒤 뜬다", async () => {
    await act(async () => root.render(h(AnnouncementsGate)));
    expect(guide()).not.toBeNull();
    expect(popup()).toBeNull();
    for (let i = 0; i < 3; i++) await act(async () => button("다음")!.click());
    expect(title()).toBe("적어 둔 기록은 그대로예요");
    await act(async () => button("확인했어요")!.click());
    expect(guide()).toBeNull();
    expect(localStorage.getItem(THREE_STEP_GUIDE_KEY)).toBe("1");
    expect(popup()).not.toBeNull();
  });

  it("★✕가 없고 배경 탭·Esc 로 닫히지 않으며, 중간에는 기록하지 않는다", async () => {
    await act(async () => root.render(h(AnnouncementsGate)));
    expect(host.querySelector('[aria-label="닫기"]')).toBeNull();
    await act(async () => (host.firstElementChild as HTMLElement).click());
    await act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(guide()).not.toBeNull();
    await act(async () => button("다음")!.click());
    await act(async () => button("이전")!.click());
    expect(title()).toBe("영업 단계가 3개로 줄었어요");
    expect(localStorage.getItem(THREE_STEP_GUIDE_KEY)).toBeNull();
  });

  it("끝까지 본 사람에겐 다시 안 뜬다 — 새소식만", async () => {
    localStorage.setItem(THREE_STEP_GUIDE_KEY, "1");
    await act(async () => root.render(h(AnnouncementsGate)));
    expect(guide()).toBeNull();
    expect(popup()).not.toBeNull();
  });

  it("통화 중이면 미뤘다가 통화가 끝나면 뜬다", async () => {
    const release = holdCallFocus();
    await act(async () => root.render(h(AnnouncementsGate)));
    expect(guide()).toBeNull();
    await act(async () => release());
    expect(guide()).not.toBeNull();
  });

  it("새소식의 「다시 보기」 이벤트로 다시 연다", async () => {
    localStorage.setItem(THREE_STEP_GUIDE_KEY, "1");
    await act(async () => root.render(h(AnnouncementsGate)));
    await act(async () => { window.dispatchEvent(new Event(OPEN_THREE_STEP_GUIDE_EVENT)); });
    expect(guide()).not.toBeNull();
  });

  it("안내 기간이 지나면 자동으로 띄우지 않는다", () => {
    expect(threeStepGuideDue(today)).toBe(true);
    expect(threeStepGuideDue(THREE_STEP_GUIDE_UNTIL)).toBe(true);
    expect(threeStepGuideDue("2027-01-01")).toBe(false);
    localStorage.setItem(THREE_STEP_GUIDE_KEY, "1");
    expect(threeStepGuideDue(today)).toBe(false);
  });
});
