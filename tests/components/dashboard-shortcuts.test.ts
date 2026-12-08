// @vitest-environment jsdom
/** 대시보드 바로가기(폰 전용, belie 2026-12-08 목업 A): STEP 1·2·3 + 캘린더 4칸, 한 번 누르면 그 화면. */
import * as React from "react";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import DashboardShortcuts from "@/components/dashboard/DashboardShortcuts";
import { NAV_STEPS } from "@/components/TabBar";
import { safeRolePath } from "@/util/role-view";

Object.assign(globalThis, { React });

function render() {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(h(DashboardShortcuts));
  return host;
}

describe("DashboardShortcuts", () => {
  it("STEP 1·2·3 과 캘린더로 바로 가는 링크 4개 — 순서·주소는 사이드탭과 같다", () => {
    const links = [...render().querySelectorAll("nav[aria-label='바로가기'] a")];
    expect(links.map((a) => a.getAttribute("href"))).toEqual([...NAV_STEPS.map((t) => t.href), "/calendar"]);
    links.slice(0, NAV_STEPS.length).forEach((a, i) => expect(a.textContent).toContain(`STEP ${NAV_STEPS[i]!.step} ${NAV_STEPS[i]!.label}`));
    expect(links.at(-1)!.textContent).toBe("캘린더");
  });

  it("PC(≥1024px)에서는 숨는다 — 사이드탭이 늘 보이므로", () => {
    expect(render().querySelector("nav")!.className).toContain("pc:hidden");
  });

  it("바로가기 목적지는 모두 「다시 열면 마지막 화면」으로 기억된다(DB 목록 포함)", () => {
    for (const href of [...NAV_STEPS.map((t) => t.href), "/calendar"]) expect(safeRolePath("student", href)).toBe(href);
  });
});
