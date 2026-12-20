// @vitest-environment jsdom
/** 업체정보 「폴더생성」(ADR-0047) — 누르면 POST → 메시지 + 「폴더 열기」로 바뀜(이 기기 기억), 오류 문구. */
import * as React from "react";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CompanyInfo } from "@/types";
import CompanyDriveButton, { driveErrorText } from "@/components/company-info/CompanyDriveButton";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

let root: Root | undefined;
let el: HTMLDivElement | undefined;
afterEach(() => {
  act(() => root?.unmount());
  el?.remove();
  vi.unstubAllGlobals();
  localStorage.clear();
});
const mount = (onMessage = vi.fn()) => {
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
  act(() => root!.render(h(CompanyDriveButton, { companyName: "가상상사", compact: false, getInfo: () => CompanyInfo.parse({}), onMessage })));
  return el.querySelector("button")!;
};
const settle = async () => { for (let i = 0; i < 5; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

describe("CompanyDriveButton", () => {
  it("처음엔 「폴더생성」, 누르면 업체명·업체정보를 보내고 「폴더 열기」가 된다", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ folderUrl: "https://drive.google.com/drive/folders/x1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const onMessage = vi.fn();
    const btn = mount(onMessage);
    expect(btn.textContent).toContain("폴더생성");
    await act(async () => btn.click());
    await settle();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/company-drive");
    expect(JSON.parse(String(init.body)).업체명).toBe("가상상사");
    expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({ ok: true, link: "https://drive.google.com/drive/folders/x1" }));
    expect(btn.textContent).toContain("폴더 열기");
    expect(localStorage.getItem("company-drive-folder:가상상사")).toBe("https://drive.google.com/drive/folders/x1");
  });

  it("「폴더 열기」는 누르는 순간 새 탭을 열고 응답 뒤 폴더로 보낸다", async () => {
    localStorage.setItem("company-drive-folder:가상상사", "https://drive.google.com/drive/folders/x1");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ folderUrl: "https://drive.google.com/drive/folders/x1" }), { status: 200 })));
    const tab = { location: { href: "" }, close: vi.fn() };
    const open = vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    const btn = mount();
    expect(btn.textContent).toContain("폴더 열기");
    await act(async () => btn.click());
    await settle();
    expect(open).toHaveBeenCalledTimes(1);
    expect(tab.location.href).toBe("https://drive.google.com/drive/folders/x1");
    open.mockRestore();
  });

  it("연결 안 됨·권한 없음 문구", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ code: "not_linked" }), { status: 409 })));
    const onMessage = vi.fn();
    const btn = mount(onMessage);
    await act(async () => btn.click());
    await settle();
    expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({ ok: false, link: "/payment#drive-link" }));
    expect(btn.textContent).toContain("폴더생성");
    expect(driveErrorText("drive_denied").text).toContain("권한");
  });
});
