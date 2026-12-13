// @vitest-environment jsdom
/** gcal 개선 1c — 연결이 풀리면 캘린더·일정 화면에 「다시 연결」 한 줄. 가상 응답만. */
import React, { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import GcalBrokenNotice from "@/components/gcal/GcalBrokenNotice";
import { useGcalImportOnMount } from "@/query/gcal-import-hooks";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
let host: HTMLDivElement, root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

function Page() {
  return h(GcalBrokenNotice, { show: useGcalImportOnMount() });
}
const render = async () => {
  const qc = new QueryClient();
  await act(async () => { root.render(h(QueryClientProvider, { client: qc }, h(Page))); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};

it("서버가 broken 을 주면 안내와 다시 연결 링크, 닫으면 사라진다", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ran: false, broken: true, created: 0, updated: 0, removed: 0 }))));
  await render();
  expect(host.textContent).toContain("구글 연결이 풀렸어요");
  expect(host.querySelector("a")?.getAttribute("href")).toBe("/api/gcal/auth");
  act(() => (host.querySelector('button[aria-label="안내 닫기"]') as HTMLButtonElement).click());
  expect(host.textContent).not.toContain("연결이 풀렸어요");
});

it("가져오기가 실패(502)해도 broken 이면 안내, 정상이면 아무것도 없다", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "import_failed", broken: true }), { status: 502 })));
  await render();
  expect(host.textContent).toContain("연결이 풀렸어요");
  act(() => root.unmount()); root = createRoot(host);
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ran: true, created: 0, updated: 0, removed: 0, broken: false }))));
  await render();
  expect(host.textContent).toBe("");
});
