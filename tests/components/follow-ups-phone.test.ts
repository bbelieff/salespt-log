// @vitest-environment jsdom
/** 폰 단순화(belie 2026-12-02·12-04) — 할 일 줄은 「업체 / 할 일 · 다른 데 없는 정보」 두 줄짜리 링크, 예정된 일은 날짜별 목록. 합성 항목만 쓴다. */
import React, { act } from "react";
import { readFileSync } from "node:fs";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import FollowUpRow, { followUpPhoneNote, followUpPhoneReason } from "@/components/dashboard/FollowUpRow";
import FollowUpsDetailPanel, { upcomingDayLabel } from "@/components/dashboard/FollowUpsDetailPanel";
import type { FollowUpItem } from "@/lib/analytics/dashboard-follow-ups";
vi.mock("next/link", () => ({ default: (props: React.ComponentProps<"a">) => React.createElement("a", props) }));
Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

const stalled: FollowUpItem = {
  key: "stalled:1:1", kind: "overdue", step: "4", group: "long-overdue", title: "샘플 상사", company: "샘플 상사",
  detail: "진행 1 · 기관 미정 · 진행기관 없음 · 다음 할 일 없음", badge: "D+07", href: "/payment?row=3&slot=1",
  dueISO: "2026-09-01", overdueDays: 7, action: "진행기관과 다음 할 일 확인",
  reasons: ["진행기관 없음", "다음 할 일 없음"],
  facts: [{ label: "진행", value: "1" }, { label: "기관", value: "미정" }],
};
const meeting = (key: string, dueISO: string, overdueDays: number, time: string): FollowUpItem => ({
  key, kind: "upcoming", step: "3", group: "upcoming", title: "가상 업체", company: `가상 업체 ${key}`,
  detail: [dueISO, time, "가상 회의실"].filter(Boolean).join(" · "), badge: `D-0${-overdueDays}`, href: `/schedule?k=${key}`,
  dueISO, overdueDays, action: "미팅 준비", reasons: [], facts: [{ label: "미팅일", value: dueISO }, { label: "시간", value: time }],
});

let root: Root | undefined, host: HTMLElement | undefined;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = undefined; });
function mount(node: React.ReactElement) {
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  act(() => root!.render(node));
}

describe("폰 할 일 줄", () => {
  it("밀린 일은 쉬운 말 이유를 붉게, 단순 일정은 다른 데 없는 조각을 회색으로", () => {
    expect(followUpPhoneReason(stalled)).toEqual({ text: "기관 없음 · 다음 할 일 비어 있음", late: true });
    expect(followUpPhoneReason(meeting("a", "2026-09-02", -1, "14:00"))).toEqual({ text: "가상 회의실", late: false });
    expect(followUpPhoneReason({ ...meeting("c", "2026-09-01", 0, "15:00"), group: "today", action: "오늘 미팅", reasons: ["오늘 미팅 예정"] })).toEqual({ text: "가상 회의실", late: false });
    expect(followUpPhoneReason({ ...meeting("b", "2026-09-02", -1, ""), detail: "" })).toEqual({ text: "09.02", late: false });
  });
  it("폰 줄 꼬리 — 이유·할 일·「기관 미정」과 겹치는 말은 빼고 기관·시각·장소만", () => {
    expect(followUpPhoneNote(stalled)).toBe("");
    expect(followUpPhoneNote({ ...stalled, detail: "진행 2 · 신용보증기금 · 운전자금 · 진행기관 없음", facts: [{ label: "진행", value: "2" }, { label: "기관", value: "신용보증기금" }] })).toBe("신용보증기금 · 운전자금");
    expect(followUpPhoneNote(meeting("a", "2026-09-02", -1, "14:00"))).toBe("가상 회의실");
    expect(followUpPhoneNote({ ...meeting("t", "2026-09-02", 0, ""), action: "서류 요청", detail: "서류 요청 · 소진공 · 15:00", facts: [{ label: "예정일", value: "2026-09-02" }] })).toBe("소진공 · 15:00");
  });
  it("줄 전체가 그 일로 가는 링크 하나 — 업체 / 할 일 두 줄(겹치는 이유 없음)", () => {
    mount(React.createElement("ul", null, React.createElement(FollowUpRow, { item: stalled, primary: true, expanded: false, onToggle: () => {} })));
    const tap = host!.querySelector<HTMLAnchorElement>(".tz-tap")!;
    expect(tap.getAttribute("href")).toBe(stalled.href);
    expect([...tap.querySelectorAll(".tz-tap-text > *")].map(el => el.textContent)).toEqual(["샘플 상사", "진행기관과 다음 할 일 확인"]);
    act(() => root!.render(React.createElement("ul", null, React.createElement(FollowUpRow, { item: meeting("a", "2026-09-02", -1, "14:00"), primary: false, expanded: false, onToggle: () => {} }))));
    expect([...host!.querySelectorAll(".tz-tap-text > *")].map(el => el.textContent)).toEqual(["가상 업체 a", "미팅 준비 · 가상 회의실"]);
  });
  it("CSS — 폰은 펼침·열기·상세를 숨기고 PC 는 폰 줄을 숨긴다", () => {
    const css = readFileSync("components/dashboard/dashboard-task-zone.css", "utf8");
    const pc = css.slice(css.indexOf("@media (min-width:1024px)"), css.indexOf("@media (max-width:1023.98px)"));
    const phone = css.slice(css.indexOf("@media (max-width:1023.98px)"));
    expect(pc).toContain(".tz-tap { display:none; }");
    expect(phone).toContain(".tz-row > :is(.tz-what, .tz-go, .tz-detail) { display:none; }");
  });
});

describe("폰 「예정된 일」 날짜별 목록", () => {
  it("날짜 제목은 내일·모레를 앞에 붙이고 요일을 단다", () => {
    expect(upcomingDayLabel({ dueISO: "2026-11-26", overdueDays: -1 })).toBe("내일 · 11.26 목");
    expect(upcomingDayLabel({ dueISO: "2026-11-27", overdueDays: -2 })).toBe("모레 · 11.27 금");
    expect(upcomingDayLabel({ dueISO: "2026-11-28", overdueDays: -3 })).toBe("11.28 토");
    expect(upcomingDayLabel({ dueISO: null, overdueDays: null })).toBe("날짜 확인");
  });
  it("같은 날끼리 묶고, 시간이 없으면 「종일」, 줄은 링크 하나", () => {
    const items = [meeting("a", "2026-11-26", -1, "14:00"), meeting("b", "2026-11-26", -1, ""), meeting("c", "2026-11-28", -3, "09:30")];
    mount(React.createElement(FollowUpsDetailPanel, { id: "p", items, incomplete: false, panelRef: { current: null }, position: {},
      onClose: () => {}, onPointerEnter: () => {}, onPointerLeave: () => {} }));
    const days = [...document.querySelectorAll(".ft-days section")];
    expect(days.map(d => d.querySelector("h4")!.textContent)).toEqual(["내일 · 11.26 목", "11.28 토"]);
    expect([...days[0]!.querySelectorAll(".ft-day-time")].map(t => t.textContent)).toEqual(["14:00", "종일"]);
    expect([...document.querySelectorAll<HTMLAnchorElement>(".ft-days a")].map(a => a.getAttribute("href"))).toEqual(items.map(i => i.href));
  });
});
