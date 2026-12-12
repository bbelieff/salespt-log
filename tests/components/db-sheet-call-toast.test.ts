// @vitest-environment jsdom
/** 통화 알림 좀비 팝업(오류신고 2026-12-13) — 알림은 저절로 사라지고, 모달 창이 열려 있으면 그 안에 그려져 눌린다. 가상 업체만. */
import React, { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useCalls } from "@/app/(app)/db-sheet/_components/use-calls";
import { CallToast } from "@/app/(app)/db-sheet/_components/CallUi";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
let host: HTMLDivElement, root: Root;
beforeEach(() => {
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ calls: [] }))));
});
afterEach(() => { act(() => root.unmount()); host.remove(); document.querySelectorAll("dialog").forEach(d => d.remove()); vi.unstubAllGlobals(); vi.useRealTimers(); });

let api: ReturnType<typeof useCalls>;
function Harness() { api = useCalls(() => "가상상사"); return h("p", null, api.toast?.text ?? ""); }

it("「저장했어요」 안내는 4초 뒤 저절로 사라진다", async () => {
  vi.useFakeTimers();
  await act(async () => root.render(h(Harness)));
  act(() => api.say("가상상사 저장했어요."));
  expect(host.textContent).toBe("가상상사 저장했어요.");
  act(() => { vi.advanceTimersByTime(3_900); });
  expect(host.textContent).toBe("가상상사 저장했어요.");
  act(() => { vi.advanceTimersByTime(200); });
  expect(host.textContent).toBe("");
});

it("모달 창이 열려 있으면 알림을 그 창 안에 그린다(바깥은 눌리지 않으므로)", async () => {
  const dialog = document.createElement("dialog");
  const orig = dialog.matches.bind(dialog);
  dialog.matches = (s: string) => s === ":modal" || orig(s);
  document.body.append(dialog);
  await act(async () => root.render(h(CallToast, null, h("div", { className: "toast-x" }, "알림"))));
  expect(dialog.querySelector(".toast-x")?.textContent).toBe("알림");
  expect(host.querySelector(".toast-x")).toBeNull();
});

it("모달 창이 없으면 제자리에 그린다", async () => {
  await act(async () => root.render(h(CallToast, null, h("div", { className: "toast-x" }, "알림"))));
  expect(host.querySelector(".toast-x")?.textContent).toBe("알림");
});
