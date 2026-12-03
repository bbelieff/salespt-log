// @vitest-environment jsdom
/**
 * 간편인증·공동인증 서류 조회 — 한 화면(탭 2개), 사이드바에서는 따로 들어간다(belie 2026-12-04).
 *  ① /work-tools/simple-auth 는 간편인증 탭, /work-tools/cert-docs 는 공동인증서 탭으로 연다.
 *  ② 화면 안에서 탭을 바꾸면 알려 준다(주소·제목이 따라가게).
 */
import * as React from "react";
import { act, createElement as h } from "react";
import { readFileSync } from "node:fs";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import RequestForm, { type Mode } from "@/components/simple-auth/RequestForm";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

function mount(initialMode: Mode, onModeChange?: (m: Mode) => void) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(h(RequestForm, { onSend: async () => true, busy: false, initialMode, onModeChange })));
  return host;
}
const selected = (el: HTMLElement) => el.querySelector('[role="tab"][aria-selected="true"]')?.textContent;

describe("인증 서류 조회 들어가는 곳", () => {
  it("① 들어온 주소가 처음 탭을 정한다", () => {
    expect(selected(mount("simple"))).toBe("간편인증 보내기");
    act(() => root?.unmount()); host?.remove();
    const el = mount("cert");
    expect(selected(el)).toBe("공동인증서로 가져오기");
    expect(el.textContent).toContain("인증서 비밀번호");
  });

  it("② 탭을 바꾸면 알려 준다", () => {
    const seen: Mode[] = [];
    const el = mount("cert", m => seen.push(m));
    const simple = [...el.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(b => b.textContent === "간편인증 보내기")!;
    act(() => simple.click());
    expect(seen).toEqual(["simple"]);
    expect(selected(el)).toBe("간편인증 보내기");
  });

  it("두 주소가 같은 화면을 각자의 탭으로 연다", () => {
    expect(readFileSync("app/(app)/work-tools/simple-auth/page.tsx", "utf8")).toContain('<SimpleAuthScreen initialMode="simple" />');
    expect(readFileSync("app/(app)/work-tools/cert-docs/page.tsx", "utf8")).toContain('<SimpleAuthScreen initialMode="cert" />');
    const screen = readFileSync("components/simple-auth/SimpleAuthScreen.tsx", "utf8");
    expect(screen).toContain('cert: { path: "/work-tools/cert-docs"');
    expect(screen).toContain("window.history.replaceState(null, \"\", SCREEN[m].path)");
  });
});
