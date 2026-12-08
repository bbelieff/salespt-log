// @vitest-environment jsdom
/** 새소식 자동 팝업 — 공지는 한 번 닫으면 다시 안 뜨고, 안 본 업데이트가 있을 때만 다시 뜬다(2026-12-08 belie). 가상 값만. */
import React, { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const data = vi.hoisted(() => ({ current: { notices: [] as { id: string; displayMode: string }[], updates: [] as unknown[], latestPr: 0 } }));
vi.mock("@/query/announcements-hook", () => ({ useAnnouncements: () => ({ data: data.current }) }));
vi.mock("@/components/announcements/NoticePopup", () => ({
  default: ({ onConfirm, onDismiss }: { onConfirm: () => void; onDismiss: () => void }) =>
    h("div", { "data-testid": "notice-popup" }, h("button", { onClick: onConfirm }, "확인"), h("button", { onClick: onDismiss }, "배경")),
}));

import AnnouncementsGate from "@/components/announcements/AnnouncementsGate";
import { THREE_STEP_GUIDE_KEY } from "@/components/announcements/ThreeStepGuide";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
let host: HTMLDivElement | null = null, root: Root | null = null;
const leave = () => { if (root) act(() => root!.unmount()); host?.remove(); host = null; root = null; };
// 영업 3단계 안내(먼저 뜸)는 이미 본 것으로 두고 새소식만 본다.
beforeEach(() => { localStorage.clear(); localStorage.setItem(THREE_STEP_GUIDE_KEY, "1"); data.current = { notices: [], updates: [], latestPr: 0 }; });
afterEach(leave);

/** 앱에 새로 들어온 것처럼 게이트를 새로 띄운다. */
async function visit() {
  leave();
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  await act(async () => root!.render(h(AnnouncementsGate)));
  return popup();
}
const popup = () => host!.querySelector('[data-testid="notice-popup"]');
const press = (name: string) => act(() => [...host!.querySelectorAll("button")].find((b) => b.textContent === name)!.click());

it.each(["once", "daily", "always"])("「%s」 공지도 배경을 눌러 닫으면 다음 접속에 다시 안 뜬다", async (mode) => {
  data.current = { notices: [{ id: "n1", displayMode: mode }], updates: [], latestPr: 0 };
  expect(await visit()).not.toBeNull();
  press("배경");
  expect(popup()).toBeNull();
  expect(await visit()).toBeNull();
});

it("[확인]으로 닫아도 다시 안 뜨고, 새 공지가 생기면 그때 뜬다", async () => {
  data.current = { notices: [{ id: "n1", displayMode: "always" }], updates: [], latestPr: 0 };
  await visit();
  press("확인");
  expect(await visit()).toBeNull();
  data.current = { notices: [{ id: "n1", displayMode: "always" }, { id: "n2", displayMode: "once" }], updates: [], latestPr: 0 };
  expect(await visit()).not.toBeNull();
});

it("안 본 업데이트는 배경으로 닫으면 다시 뜨고, [확인]하면 그친다", async () => {
  data.current = { notices: [{ id: "n1", displayMode: "once" }], updates: [], latestPr: 42 };
  await visit();
  press("배경");
  expect(await visit()).not.toBeNull();
  press("확인");
  expect(localStorage.getItem("lastSeenPr")).toBe("42");
  expect(await visit()).toBeNull();
});

it("예전 「하루 1회」 기록이 있는 공지는 닫은 것으로 본다", async () => {
  localStorage.setItem("noticeSeen:n1:2026-12-01", "1");
  data.current = { notices: [{ id: "n1", displayMode: "daily" }], updates: [], latestPr: 0 };
  expect(await visit()).toBeNull();
});
