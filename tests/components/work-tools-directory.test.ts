// @vitest-environment jsdom
/** 업무도구 안내(/work-tools, belie 2026-12-03) — 묶음 3개 · 도구 9개 · 카드 전체가 바로가기 · 사이드바와 같은 도구. 합성 값만 쓴다. */
import React, { act } from "react";
import { readFileSync } from "node:fs";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WORK_TOOLS, WORK_TOOL_GROUPS, feedbackDriveUrl, workToolGroupsFor } from "@/config/work-tools";
import { SALESPT_CAFE_URL, WORK_MANUAL_URL } from "@/config/links";

const me = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
vi.mock("next/link", () => ({ default: (props: React.ComponentProps<"a">) => React.createElement("a", props) }));
vi.mock("@/query/me-hook", () => ({ useMe: () => ({ data: me.data }) }));
Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

import WorkToolsDirectory from "@/components/work-tools/WorkToolsDirectory";

let root: Root | undefined, host: HTMLElement | undefined;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = undefined; });
function render() {
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  act(() => root!.render(React.createElement(WorkToolsDirectory)));
  return host;
}
const card = (el: HTMLElement, id: string) => el.querySelector<HTMLAnchorElement>(`[data-tool="${id}"]`)!;

describe("도구 목록", () => {
  it("묶음은 영업 흐름 순서, 도구 9개, 설명은 한 줄", () => {
    expect(WORK_TOOL_GROUPS.map(g => g.label)).toEqual(["미팅 전 준비", "계약 후 실무", "배우고 묻기"]);
    expect(WORK_TOOLS).toHaveLength(9);
    for (const tool of WORK_TOOLS) expect(tool.description.length).toBeLessThanOrEqual(40);
  });
  it("사이드바가 같은 목록(workToolGroupsFor ← WORK_TOOL_GROUPS)으로 그린다", () => {
    const nav = readFileSync("components/desktop/DesktopNav.tsx", "utf8");
    expect(nav).toContain("const groups = workToolGroupsFor(");
    expect(nav).toContain("groups.map((group, i) =>");
    expect(nav).toContain("group.tools.map(row)");
    expect(WORK_TOOLS.filter(t => t.kind === "external").map(t => t.href)).toEqual([WORK_MANUAL_URL, SALESPT_CAFE_URL]);
  });
  it("상시형 조직에는 세일즈PT 전용 도구(트레이닝일지·카페)가 없다(ADR-0045)", () => {
    expect(workToolGroupsFor(false)).toBe(WORK_TOOL_GROUPS);
    const ids = workToolGroupsFor(true).flatMap(g => g.tools.map(t => t.id));
    expect(ids).not.toContain("training-log");
    expect(ids).not.toContain("cafe");
    expect(ids).toHaveLength(WORK_TOOLS.length - 2);
  });
  it("사이드바 「업무도구」 제목 줄이 안내 페이지로 간다", () => {
    const nav = readFileSync("components/desktop/DesktopNav.tsx", "utf8");
    expect(nav).toContain('href={"/work-tools" as Route} active={toolsActive} label="업무도구 — 전체 보기"');
  });
  it("드라이브 주소는 폴더가 있고 연결 오류가 아닐 때만", () => {
    expect(feedbackDriveUrl("abc_1", "ok")).toBe("https://drive.google.com/drive/folders/abc_1");
    expect(feedbackDriveUrl("abc_1", undefined)).toBe("https://drive.google.com/drive/folders/abc_1");
    expect(feedbackDriveUrl("abc_1", "error")).toBe("");
    expect(feedbackDriveUrl("", "ok")).toBe("");
  });
});

describe("안내 화면", () => {
  it("묶음 제목 아래 카드, 카드마다 입체 아이콘 · 이름 · 설명", () => {
    me.data = {};
    const el = render();
    expect([...el.querySelectorAll("h2")].map(h => h.textContent)).toEqual(["미팅 전 준비", "계약 후 실무", "배우고 묻기"]);
    expect(el.querySelectorAll(".wt-card")).toHaveLength(9);
    expect(el.querySelectorAll(".wt-card svg[data-tool-icon]")).toHaveLength(9);
    expect(card(el, "research").textContent).toContain("사업자번호 하나로");
  });
  it("앱 안 도구는 같은 탭, 매뉴얼·카페는 새 탭", () => {
    me.data = {};
    const el = render();
    expect(card(el, "research").getAttribute("href")).toBe("/work-tools/research");
    expect(card(el, "research").hasAttribute("target")).toBe(false);
    for (const id of ["manual", "cafe"]) {
      expect(card(el, id).getAttribute("target")).toBe("_blank");
      expect(card(el, id).getAttribute("rel")).toContain("noopener");
    }
  });
  it("드라이브: 연결 전이면 「연결 필요」로 연결 화면, 연결되면 내 폴더를 새 탭", () => {
    me.data = {};
    let el = render();
    expect(card(el, "drive").getAttribute("href")).toBe("/payment#drive-link");
    expect(card(el, "drive").textContent).toContain("연결 필요");
    act(() => root!.unmount()); host!.remove(); root = undefined;
    me.data = { feedbackFolderId: "synthetic-folder", driveLinkStatus: "ok" };
    el = render();
    expect(card(el, "drive").getAttribute("href")).toBe("https://drive.google.com/drive/folders/synthetic-folder");
    expect(card(el, "drive").getAttribute("target")).toBe("_blank");
    expect(card(el, "drive").textContent).not.toContain("연결 필요");
  });
  it("아이콘 그라데이션 id 가 카드끼리 겹치지 않는다", () => {
    me.data = {};
    const ids = [...render().querySelectorAll("linearGradient, radialGradient")].map(g => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
