// @vitest-environment jsdom
/**
 * 할 일 구역 — 줄 안에서 끝내는 입력칸(2026-12-03, FollowUpRow inline). 미팅 결과 줄만 「결과 입력」, 나머지는 「열기」 그대로.
 * 입력칸 본문(BoardMeetingPop)은 대시보드 페이지가 넘긴다 — 여기서는 자리표시 본문으로 펼침·닫힘·한 줄만 열림을 본다.
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DashboardFollowUpsView from "@/components/dashboard/DashboardFollowUpsView";
import type { FollowUpItem } from "@/lib/analytics/dashboard-follow-ups";
vi.mock("next/link", () => ({ default: (props: React.ComponentProps<"a">) => React.createElement("a", props) }));
Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

let root: Root, host: HTMLDivElement;
const item = (index: number, over: Partial<FollowUpItem> = {}): FollowUpItem => ({
  key: `example:${index}`, kind: "overdue", step: "4", group: "overdue", title: `샘플 업체${index}`, company: `샘플 업체${index}`,
  detail: "합성 상세", badge: "D+03", href: `/payment?row=${index + 3}&slot=1`, dueISO: "2026-09-27", overdueDays: 3,
  action: "서류 확인", reasons: ["미완료 투두"], facts: [], ...over,
});
const items = [
  item(0, { key: "meeting:m-a", kind: "meeting", step: "3", action: "미팅 결과 입력", href: "/schedule?focus=m-a" }),
  item(1, { key: "meeting:m-b", kind: "meeting", step: "3", action: "미팅 결과 입력", href: "/schedule?focus=m-b" }),
  item(2),
];
const renderInline = (i: FollowUpItem) => i.kind === "meeting" ? React.createElement("p", { "data-pop": i.key }, "합성 입력칸") : null;

beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const render = () => act(() => root.render(React.createElement(DashboardFollowUpsView, { items, renderInline })));
const row = (key: string) => [...host.querySelectorAll<HTMLElement>(".tz-row")].find(r => r.querySelector(`[aria-label^="샘플 업체${key}"]`))!;
const click = (el: Element | null) => act(() => (el as HTMLElement).click());

describe("할 일 구역 — 줄 안 입력칸", () => {
  it("입력칸이 있는 줄은 「결과 입력」, 없는 줄은 예전처럼 「열기」 링크", () => {
    render();
    expect(row("0").querySelector("button.tz-go")!.textContent).toContain("결과 입력");
    expect(row("0").querySelector("a.tz-go")).toBeNull();
    expect(row("2").querySelector("a.tz-go")!.getAttribute("href")).toBe("/payment?row=5&slot=1");
    expect(row("2").querySelector("button.tz-tap")).toBeNull();
  });
  it("「결과 입력」을 누르면 그 줄 아래에만 입력칸이 펼쳐지고, 다른 줄을 열면 앞 줄은 닫힌다", () => {
    render();
    expect(host.querySelector(".tz-inline")).toBeNull();
    click(row("0").querySelector("button.tz-go"));
    expect(row("0").querySelector("[data-pop='meeting:m-a']")).not.toBeNull();
    expect(row("0").querySelector(".tz-inline-open")!.getAttribute("href")).toBe("/schedule?focus=m-a");
    click(row("1").querySelector("button.tz-tap"));
    expect(row("0").querySelector(".tz-inline")).toBeNull();
    expect(row("1").querySelector("[data-pop='meeting:m-b']")).not.toBeNull();
    click(row("1").querySelector("button.tz-go"));
    expect(host.querySelector(".tz-inline")).toBeNull();
  });
});
