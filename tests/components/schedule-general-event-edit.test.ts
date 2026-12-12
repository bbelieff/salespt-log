// @vitest-environment jsdom
/** 일반 일정 고치기·지우기(belie 2026-12-13 「일반일정 수정삭제가 안 됨」) + 겹친 카드 펼치기 표시. 가상 일정만. */
import React, { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Todo } from "@/types";
import WeekGrid from "@/app/(app)/schedule/_components/board/WeekGrid";
import EventViewPopover from "@/app/(app)/calendar/_components/board/EventViewPopover";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
let host: HTMLDivElement, root: Root;
const calls: { url: string; method: string; body: unknown }[] = [];
beforeEach(() => {
  host = document.createElement("div"); document.body.append(host); root = createRoot(host); calls.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : null });
    return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } });
  }));
});
afterEach(() => { act(() => root.unmount()); host.remove(); document.body.innerHTML = ""; vi.unstubAllGlobals(); });

const ev = (id: string, 제목: string, 예정시각 = "14:30"): Todo => ({
  id, contractRef: "", institutionRef: "", 업체명: "", type: "일반", 분류: "기타", 제목, 예정일자: "2026-12-14", 예정시각,
  장소: "", 상세: "", showOnCalendar: true, 완료여부: false, 생성시각: "2026-12-12T00:00:00Z",
} as unknown as Todo);
const wrap = (node: React.ReactElement) => h(QueryClientProvider, { client: new QueryClient() }, node);
const flush = () => act(async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); });

it("주간 격자의 일반 일정 카드는 눌러서 연다 · 시간이 겹치면 펼침 표시(wb-lane)", async () => {
  const onTodo = vi.fn();
  const days = ["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"];
  await act(async () => root.render(wrap(h(WeekGrid, {
    days, meetings: [], todos: [ev("e1", "가상 점심 약속이 아주 긴 제목"), ev("e2", "가상 병원")], memos: {}, memoReady: true,
    layers: { meet: true, todo: true, event: true }, todayISO: "2026-12-13", now: new Date("2026-12-13T09:00:00+09:00"), openKey: null,
    courseTag: () => null, courseBoundary: -1, weekSep: -1, onMemo: vi.fn(), onMeeting: vi.fn(), onTodo, onCreate: vi.fn(),
  }))));
  const card = host.querySelector<HTMLButtonElement>('button[aria-label^="일반 일정 가상 점심"]')!;
  expect(card).not.toBeNull();
  expect(card.className).toContain("wb-lane");
  await act(async () => card.click());
  expect(onTodo).toHaveBeenCalledWith(expect.objectContaining({ id: "e1" }), expect.anything());
});

it("일반 일정 창 — 고치기: 제목·종일로 바꿔 저장하면 PATCH, 지우기는 한 번 묻고 DELETE", async () => {
  const onSaved = vi.fn();
  await act(async () => root.render(wrap(h(EventViewPopover, { todo: ev("e1", "가상 점심"), anchor: null, onClose: vi.fn(), onSaved }))));
  const btn = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text)!;
  await act(async () => btn("이 일정 고치기").click());
  const title = document.querySelector<HTMLInputElement>("form.wb-form input.wb-in")!;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => { setter.call(title, "가상 저녁"); title.dispatchEvent(new Event("input", { bubbles: true })); });
  const allDay = [...document.querySelectorAll<HTMLInputElement>('form.wb-form input[type="checkbox"]')][0]!;
  await act(async () => allDay.click());
  await act(async () => btn("저장").click());
  await flush();
  const patch = calls.find((c) => c.method === "PATCH")!;
  expect(patch.url).toBe("/api/todos/e1");
  expect(patch.body).toMatchObject({ 제목: "가상 저녁", 예정일자: "2026-12-14", 예정시각: "" });
  expect(onSaved).toHaveBeenCalledWith(expect.stringContaining("고쳤어요"));
});

it("지우기는 한 번 묻고 DELETE", async () => {
  await act(async () => root.render(wrap(h(EventViewPopover, { todo: ev("e2", "가상 병원"), anchor: null, onClose: vi.fn(), onSaved: vi.fn() }))));
  const btn = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text)!;
  await act(async () => btn("이 일정 지우기").click());
  expect(calls.some((c) => c.method === "DELETE")).toBe(false);
  await act(async () => btn("지우기").click());
  await flush();
  expect(calls.find((c) => c.method === "DELETE")?.url).toBe("/api/todos/e2");
});

it("구글 캘린더에서 가져온 일정은 고치기 없음(지우기만)", async () => {
  await act(async () => root.render(wrap(h(EventViewPopover, { todo: { ...ev("e3", "가상 가져옴"), gcalSource: { eventId: "gcal-x", updated: "2026-12-12T00:00:00Z" } }, anchor: null, onClose: vi.fn(), onSaved: vi.fn() }))));
  const texts = [...document.querySelectorAll("button")].map((b) => b.textContent);
  expect(texts).not.toContain("이 일정 고치기");
  expect(texts).toContain("이 일정 지우기");
});
