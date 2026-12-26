// @vitest-environment jsdom
/** 부재 「건 시각」 화면(2026-12-26) — DB 목록 표의 알림과 대시보드 줄 입력칸. 합성 업체만. */
import React, { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CallHourToast } from "@/app/(app)/db-sheet/_components/CallHour";
import { SheetRequestError } from "@/app/(app)/db-sheet/_components/recording-client";
import { useFollowUpLeadContact } from "@/app/(app)/dashboard/_lib/useFollowUpLeadContact";
import type { FollowUpItem } from "@/lib/analytics/dashboard-follow-ups";
import { DbSheetLeadInput } from "@/types/db-sheet";

const ID = "11111111-1111-4111-8111-111111111111";
const lead = { ...DbSheetLeadInput.parse({ id: ID, date: "2026-12-20", channel: "매입DB", company: "샘플 업체" }), revision: 4, result: "미컨택", first: "", stage: "미컨택", meetingId: null };
const sent = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: async () => {} }) }));
vi.mock("@/query/db-sheet-hooks", () => ({ useDbSheetLeads: () => ({ data: { leads: [lead] } }) }));
vi.mock("@/app/(app)/db-sheet/_components/recording-client", async (original) => ({
  ...await original<typeof import("@/app/(app)/db-sheet/_components/recording-client")>(),
  sheetRequest: async (body: Record<string, unknown>) => { sent(body); return { leads: [{ ...lead, revision: 5, next: "2026-12-27" }] }; },
}));

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
let host: HTMLDivElement, root: Root;
beforeEach(() => { sent.mockClear(); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });
const hourSelect = () => host.querySelector<HTMLSelectElement>('select[aria-label="건 시각"]');
function pick(value: string) {
  const select = hourSelect()!;
  select.focus();
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, value);
  select.dispatchEvent(new Event("change", { bubbles: true }));
}
const choose = (value: string) => act(async () => pick(value));

describe("DB 목록 표의 알림", () => {
  const onClose = vi.fn();
  let answer: { resolve: () => void; reject: (e: Error) => void };
  const onHour = vi.fn((_from: number | null, _to: number | null) => new Promise<void>((resolve, reject) => { answer = { resolve, reject }; }));
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
  const pointer = (type: "pointerover" | "pointerout") => act(() => { hourSelect()!.dispatchEvent(new MouseEvent(type, { bubbles: true })); });
  beforeEach(async () => {
    vi.useFakeTimers(); onClose.mockClear(); onHour.mockClear();
    await act(async () => root.render(h(CallHourToast, { company: "샘플 업체", hour: 13, onHour, onClose })));
  });

  it("업체와 남긴 시각을 보여 주고 08~21시와 「기록 안 함」에서 고른다", () => {
    expect(host.textContent).toContain("샘플 업체 · 부재");
    expect(hourSelect()!.value).toBe("13");
    const names = [...hourSelect()!.options].map(o => o.text);
    expect([names.length, names[0], names[1], names.at(-1)]).toEqual([15, "기록 안 함", "08시", "21시"]);
  });
  it("10초 뒤 닫히고, 마우스를 올린 동안은 남는다", () => {
    pointer("pointerover"); wait(30_000);
    expect(onClose).not.toHaveBeenCalled();
    pointer("pointerout"); wait(9_900);
    expect(onClose).not.toHaveBeenCalled();
    wait(200);
    expect(onClose).toHaveBeenCalledOnce();
  });
  it("저장하는 동안 또 고르면 마지막에 고른 시각을 이어서 저장하고, 다 저장되면 10초 뒤 닫힌다", async () => {
    await choose("10");
    expect(hourSelect()!.disabled).toBe(false);
    await choose("11"); await choose("12"); act(() => hourSelect()!.blur()); wait(30_000);
    expect(hourSelect()!.value).toBe("12");
    expect(onHour.mock.calls).toEqual([[13, 10]]);
    await act(async () => answer.resolve());
    expect(onHour.mock.calls).toEqual([[13, 10], [10, 12]]);
    wait(30_000);
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => answer.resolve());
    expect(hourSelect()!.value).toBe("12");
    wait(10_100);
    expect(onClose).toHaveBeenCalledOnce();
  });
  it("저장이 막 끝나 화면이 다시 그려지기 전에 고른 시각도 저장한다", async () => {
    await choose("10");
    await act(async () => {
      answer.resolve();
      for (let i = 0; i < 20; i++) await Promise.resolve();
      pick("11");
    });
    expect(onHour.mock.calls).toEqual([[13, 10], [10, 11]]);
  });
  it("저장하는 사이 알림이 닫혀도 마지막에 고른 시각을 이어서 저장한다", async () => {
    await choose("10"); await choose("11");
    await act(async () => root.render(null));
    await act(async () => answer.resolve());
    expect(onHour.mock.calls).toEqual([[13, 10], [10, 11]]);
  });
  it("이어서 저장하던 것이 실패하면 마지막으로 저장된 시각으로 되돌린다", async () => {
    await choose("10"); await choose("11");
    await act(async () => answer.resolve());
    await act(async () => answer.reject(new SheetRequestError("합성 저장 실패")));
    expect(hourSelect()!.value).toBe("10");
    expect(host.querySelector("[role=alert]")!.textContent).toBe("합성 저장 실패");
    await choose("11");
    expect(host.querySelector("[role=alert]")).toBeNull();
    expect(onHour.mock.calls).toEqual([[13, 10], [10, 11], [10, 11]]);
  });
  it("「기록 안 함」은 null 로 넘긴다", async () => {
    await choose("");
    expect(onHour.mock.calls).toEqual([[13, null]]);
  });
  it("저장하지 못하면 앞 시각으로 되돌리고 이유를 보여 주며, 칸을 떠날 때까지 남는다", async () => {
    await choose("10");
    await act(async () => answer.reject(new SheetRequestError("합성 저장 실패")));
    expect(hourSelect()!.value).toBe("13");
    expect(host.querySelector("[role=alert]")!.textContent).toBe("합성 저장 실패");
    wait(30_000);
    expect(onClose).not.toHaveBeenCalled();
    act(() => hourSelect()!.blur()); wait(10_100);
    expect(onClose).toHaveBeenCalledOnce();
  });
  it("인터넷이 끊기면 브라우저의 영어 문장 대신 다시 하라는 말을 보여 준다", async () => {
    await choose("10");
    await act(async () => answer.reject(new TypeError("Failed to fetch")));
    expect(host.querySelector("[role=alert]")!.textContent).toBe("저장하지 못했어요. 다시 시도해 주세요.");
  });
  it("✕ 로 바로 닫는다", () => {
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="알림 닫기"]')!.click());
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("대시보드 줄 입력칸", () => {
  const item = { key: `lead:${ID}`, kind: "initial" } as FollowUpItem;
  function Harness() { const contact = useFollowUpLeadContact(); return h("div", null, contact.render(item)); }
  const button = (name: string) => [...host.querySelectorAll("button")].find(b => b.textContent === name)!;
  const press = (name: string) => act(async () => button(name).click());
  async function openAt(utc: string) {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(utc) });
    await act(async () => root.render(h(Harness)));
  }

  it("부재를 누르면 지금 시각(한국)이 다음 연락일 위에 채워지고 결과와 함께 저장된다", async () => {
    await openAt("2026-12-26T04:20:00Z"); // 13:20
    expect(hourSelect()).toBeNull();
    await press("부재");
    expect(hourSelect()!.value).toBe("13");
    const next = host.querySelector(".tz-lead-nexthead")!;
    expect(hourSelect()!.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await press("부재로 저장");
    expect(sent.mock.calls).toEqual([[{ action: "contact", id: ID, revision: 4, date: "2026-12-26", result: "부재", note: "", hour: 13 }]]);
  });
  it("다른 시각으로 바꾸거나 「기록 안 함」으로 뺄 수 있다", async () => {
    await openAt("2026-12-26T04:20:00Z");
    await press("부재"); await choose("10"); await press("부재로 저장");
    expect(sent.mock.calls[0]![0]).toMatchObject({ result: "부재", hour: 10 });
    await choose(""); await press("부재로 저장");
    expect(sent.mock.calls[1]![0]).toMatchObject({ result: "부재" });
    expect(sent.mock.calls[1]![0]).not.toHaveProperty("hour");
  });
  it.each([["아침 7시", "2026-12-25T22:30:00Z"], ["밤 10시", "2026-12-26T13:05:00Z"]])("%s 에는 「기록 안 함」으로 시작한다", async (_name, utc) => {
    await openAt(utc);
    await press("부재");
    expect(hourSelect()!.value).toBe("");
    await press("부재로 저장");
    expect(sent.mock.calls[0]![0]).not.toHaveProperty("hour");
  });
  it("다른 결과에는 건 시각을 묻지도 보내지도 않는다", async () => {
    await openAt("2026-12-26T04:20:00Z");
    await press("부재"); await press("재통화");
    expect(hourSelect()).toBeNull();
    await press("재통화로 저장");
    expect(sent.mock.calls[0]![0]).toMatchObject({ result: "재통화" });
    expect(sent.mock.calls[0]![0]).not.toHaveProperty("hour");
  });
});
