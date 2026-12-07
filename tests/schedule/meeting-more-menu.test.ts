// @vitest-environment jsdom
/** 미팅 창 「더 보기(⋯)」 — 삭제는 이 한 곳(2026-12-06 3STEP). 열기·고르기·Esc 가 미팅 창까지 번지지 않기. */
import * as React from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import MeetingMoreMenu from "@/app/(app)/schedule/_components/board/MeetingMoreMenu";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
const mount = (el: React.ReactElement) => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  React.act(() => root.render(el));
  return { host, done: () => { React.act(() => root.unmount()); host.remove(); } };
};
const toggle = (host: HTMLElement) => host.querySelector<HTMLButtonElement>('button[aria-label="더 보기"]')!;

it("⋯ 를 누르면 「미팅 삭제」 한 줄, 고르면 닫히고 삭제 확인으로", () => {
  const onDelete = vi.fn();
  const { host, done } = mount(React.createElement(MeetingMoreMenu, { onDelete }));
  expect(host.querySelector('[role="menu"]')).toBeNull();
  React.act(() => toggle(host).click());
  expect(toggle(host).getAttribute("aria-expanded")).toBe("true");
  const item = host.querySelector<HTMLButtonElement>('[role="menuitem"]')!;
  expect(item.textContent).toContain("미팅 삭제");
  expect(document.activeElement).toBe(item);
  React.act(() => item.click());
  expect(onDelete).toHaveBeenCalledTimes(1);
  expect(host.querySelector('[role="menu"]')).toBeNull();
  done();
});

it("Esc 는 메뉴만 닫는다 — 뒤의 미팅 창(window Escape)까지 가지 않게", () => {
  const onWindowEsc = vi.fn();
  window.addEventListener("keydown", onWindowEsc);
  const { host, done } = mount(React.createElement(MeetingMoreMenu, { onDelete: vi.fn() }));
  React.act(() => toggle(host).click());
  React.act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(host.querySelector('[role="menu"]')).toBeNull();
  expect(onWindowEsc).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(toggle(host));
  window.removeEventListener("keydown", onWindowEsc);
  done();
});

it("저장 중에는 열 수 없다", () => {
  const { host, done } = mount(React.createElement(MeetingMoreMenu, { onDelete: vi.fn(), disabled: true }));
  expect(toggle(host).disabled).toBe(true);
  done();
});
