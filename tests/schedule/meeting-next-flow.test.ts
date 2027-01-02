// @vitest-environment jsdom
/**
 * 미팅 창의 「다음은?」 — 누르면 결과·사유·다음 할 일이 한 번에 저장되고, 되돌리면 저장 전과 같아진다.
 * 창·저장 함수·세 화면의 연결은 진짜를 쓰고 서버 답만 흉내 낸다(서버의 비우는 규칙은 같은 함수로). 합성값.
 */
import * as React from "react";
import { act, createElement as h, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider, notifyManager } from "@tanstack/react-query";

await vi.hoisted(async () => { Object.assign(globalThis, { React: await import("react"), IS_REACT_ACT_ENVIRONMENT: true }); });
const DAY = vi.hoisted(() => {
  const day = "2026-12-29"; // 화요일
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${day}T06:00:00Z`) });
  return day;
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/schedule" }));
vi.mock("@/components/TopHeader", () => ({ default: () => null }));
vi.mock("@/components/onboarding/FirstStepTourOffer", () => ({ default: () => null }));

import { Meeting } from "@/types";
import { followedUp, withNextRule, withoutInheritedNext } from "@/util/meeting-next";
import { addDays, fmtISO, parseISO } from "@/util/week";
import DirtyProvider, { useGuardedNav } from "@/components/DirtyGuard";
import DashboardFollowUps from "@/components/dashboard/DashboardFollowUps";
import { LoadingProvider } from "@/components/ui/LoadingProvider";
import { useMonthData } from "@/app/(app)/calendar/_components/board/useMonthData";
import { useFollowUpMeetingResult } from "@/app/(app)/dashboard/_lib/useFollowUpMeetingResult";
import BoardMeetingPop from "@/app/(app)/schedule/_components/board/BoardMeetingPop";
import BoardPopover from "@/app/(app)/schedule/_components/board/BoardPopover";
import SchedulePage from "@/app/(app)/schedule/page";
import { pickDate } from "../components/pick-date";

notifyManager.setScheduler(queueMicrotask);

type Sent = { method: string; url: string; body: Record<string, unknown> };
let db: Map<string, Meeting>;
let gone: Set<string>;
let sent: Sent[];
let block: (s: Sent) => Promise<Response> | undefined;
let partial = false, oneMonth = false; // oneMonth = 시트를 읽은 달 — 서버가 다음 달 미팅을 모른다
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const cut = async (): Promise<Response> => { throw new TypeError("Failed to fetch"); };
const live = () => [...db.values()].filter((m) => !gone.has(m.id));
const nextOf = (id: string) => live().filter((m) => m.previousMeetingId === id);

function store({ method, url, body }: Sent): Response {
  const id = url.slice("/api/meeting/".length);
  if (url === "/api/meeting") db.set(String(body.id), withoutInheritedNext(body as unknown as Meeting));
  else if (!url.startsWith("/api/meeting/") || id.includes("/")) return json({ ok: true, row: 7 });
  else if (!live().some((m) => m.id === id)) return json({ error: `[removeMeetingWithCascade] 미팅 못 찾음: ${id}` }, 500);
  else if (method === "DELETE") gone.add(id);
  else db.set(id, { ...db.get(id)!, ...withNextRule(db.get(id)!, body as Partial<Meeting>) });
  return json({ ok: true });
}
function read(url: string): unknown {
  const all = live(), closed = followedUp(all), followedUpIds = oneMonth ? [] : [...closed];
  const byDate = (dates: string[]) => dates.map((date) => ({ date, meetings: all.filter((m) => m.미팅날짜 === date) }));
  if (url.startsWith("/api/meetings/month/")) return { yyyyMM: "2026-12", daysByMeetingDate: byDate([...new Set(all.map((m) => m.미팅날짜))]), daysByTodoDate: [], followedUpIds };
  if (url.startsWith("/api/meetings/week/")) return { courseStart: "2026-10-02", daysByMeetingDate: byDate(Array.from({ length: 7 }, (_, i) => fmtISO(addDays(parseISO(url.slice(-10)), i)))), daysByReservationDate: [], followedUpIds };
  if (url.startsWith("/api/meetings/follow-ups")) return { partial, meetings: all.filter((m) => m.상태 === "예약" ? m.미팅날짜 <= DAY : !!m.다음날짜 && m.다음날짜 <= DAY && !closed.has(m.id)) };
  if (url === "/api/me") return { nextStep: true };
  if (url === "/api/contract-payment") return { rows: [] };
  if (url.startsWith("/api/todos")) return { todos: [] };
  if (url.startsWith("/api/schedule-notes")) return { issues: [], memos: {} };
  if (url.startsWith("/api/db-sheet")) return { leads: [] };
  if (url === "/api/contract-presets") return { fees: [3_300_000], firsts: ["서류 수집"], editable: true, firstTodo: true };
  return {};
}
async function server(url: string, init?: RequestInit): Promise<Response> {
  const method = init?.method ?? "GET";
  if (method === "GET") return json(read(url));
  if (url.startsWith("/api/gcal/")) return json({ connected: false, states: {} });
  const s: Sent = { method, url, body: JSON.parse(String(init?.body ?? "{}")) };
  sent.push(s);
  return block(s) ?? store(s);
}

function Calendar() {
  const d = useMonthData({ yyyyMM: "2026-12", selected: DAY, todayISO: DAY, order: "mon" });
  const [shown, setShown] = useState(true);
  const m = d.findMeeting("m1");
  return h(React.Fragment, null,
    shown && m ? h(BoardPopover, { anchor: null, label: "미팅 창", title: "미팅 창", onClose: () => setShown(false), children: h(BoardMeetingPop, { key: m.id, ...d.meetingProps(m) }) }) : null,
    d.elements, d.toast && h("p", { role: "status" }, d.toast));
}
function Dashboard() {
  const { render, elements } = useFollowUpMeetingResult(DAY);
  return h(React.Fragment, null, h(DashboardFollowUps, { todayISO: DAY, renderInline: render }), elements);
}
const left = vi.fn();
const Leave = () => { const go = useGuardedNav(); return h("button", { onClick: () => go(left) }, "다른 탭"); };

let host: HTMLDivElement, root: Root;
const flush = () => act(async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); });
const text = () => document.body.textContent ?? "";
const maybe = (t: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === t || b.querySelector("b")?.textContent === t);
const button = (t: string) => { const b = maybe(t); if (!b) throw new Error(`단추 없음: ${t} — ${text().slice(0, 600)}`); return b; };
const click = async (t: string | Element) => { const el = typeof t === "string" ? button(t) : t; act(() => (el as HTMLElement).click()); await flush(); };
const fill = (label: string, value: string) => act(() => {
  const el = document.querySelector(`.wb-body [aria-label="${label}"]`)!;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
  el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
});
const m1 = () => db.get("m1")!;
const patches = () => sent.filter((s) => s.method === "PATCH").map((s) => s.body);

async function open(Host: () => React.ReactElement | null, over: Partial<Meeting> = {}) {
  const width = Host === PhoneSchedule ? 390 : 1440;
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("max-width") ? width <= 767 : width >= 1280, addEventListener() {}, removeEventListener() {} }));
  window.history.replaceState(null, "", "/schedule?focus=m1"); // 일정·계약은 이 주소로 그 미팅 창을 연다
  db.set("m1", Meeting.parse({ id: "m1", 예약일: "2026-12-20", 예약시각: "10:00", 미팅날짜: DAY, 미팅시간: "10:00", channel: "매입DB", 업체명: "예시상사", 장소: "서울 강남구", ...over }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() => root.render(h(QueryClientProvider, { client, children: h(LoadingProvider, null, h(DirtyProvider, null, h(Host), h(Leave))) })));
  await flush();
  if (Host === Dashboard) await click(over.다음할일 ? "답 고르기" : "결과 입력");
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${DAY}T06:00:00Z`) });
  localStorage.clear(); left.mockReset();
  db = new Map(); gone = new Set(); sent = []; block = () => undefined; partial = oneMonth = false;
  vi.stubGlobal("fetch", vi.fn(server));
  vi.stubGlobal("CSS", { escape: String });
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => {};
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const PhoneSchedule = () => h(SchedulePage);
const HOSTS: [string, () => React.ReactElement | null][] = [["일정·계약 PC", SchedulePage], ["일정·계약 폰", PhoneSchedule], ["캘린더", Calendar], ["대시보드", Dashboard]];

describe.each(HOSTS)("%s", (_name, Host) => {
  it("완료 → 사유 → 다음 을 누르면 한 번에 저장되고, 되돌리면 저장 전과 같다", async () => {
    await open(Host, { 미팅사유: "지난번 이야기" });
    const before = { ...m1() };
    await click("완료"); await click("예산 부족"); await click("1개월 뒤 연락");
    expect(patches()).toEqual([{ 상태: "완료", 계약여부: false, 미팅사유: "지난번 이야기\n2회차: 예시상사, 예산 부족", 다음할일: "다시 연락하기", 다음날짜: "2027-01-29", 다음꼬리: "예산 부족" }]);
    expect(text()).toContain("예시상사 완료 · 예산 부족1월 29일 금요일에 다시 뜹니다");
    await click("되돌리기");
    expect(m1()).toEqual({ ...before, 다음할일: "", 다음날짜: "", 다음꼬리: "" });
    expect(maybe("되돌리기")).toBeUndefined();
  });

  it("다시 만나기 — 결과를 저장한 뒤 새 미팅 하나. 되돌리면 새 미팅도 사라진다", async () => {
    await open(Host);
    await click("완료"); await click("다시 만나기");
    expect(sent).toEqual([]);
    fill("만날 시각", "15:00");
    await click("12/30 (수) 15:00 미팅 저장");
    expect(sent.map((s) => `${s.method} ${s.url}`)).toEqual(["PATCH /api/meeting/m1", "POST /api/meeting"]);
    expect(m1()).toMatchObject({ 상태: "완료", 다음할일: "만날 날 잡기", 다음날짜: DAY });
    expect(nextOf("m1")).toMatchObject([{ 미팅날짜: "2026-12-30", 미팅시간: "15:00", 상태: "예약", 미팅사유: "" }]);
    expect(nextOf("m1")[0]!.다음할일).toBeUndefined();
    expect(text()).toContain("12월 30일 수요일 15:00 미팅을 잡았습니다");
    await click("되돌리기");
    expect([nextOf("m1"), m1().상태]).toEqual([[], "예약"]);
  });

  it("저장이 실패하면 고른 사유와 메모, 날짜 칸이 그대로 남는다", async () => {
    await open(Host);
    await click("취소"); await click("내 사유"); await click(document.querySelector(".wb-chip[data-add]")!); fill("메모", "감기\n몸살"); // 주간 보드에도 「메모」 단추가 있다
    await click("다시 만나기"); fill("만날 시각", "11:00");
    block = cut;
    await click("12/30 (수) 11:00 미팅 저장");
    expect(document.querySelector("[role=alert]")?.textContent).toContain("저장하지 못했어요.");
    expect(button("내 사유").getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector<HTMLTextAreaElement>('textarea[aria-label="메모"]')!.value).toBe("감기\n몸살");
    block = () => undefined;
    await click("12/30 (수) 11:00 미팅 저장");
    expect(m1()).toMatchObject({ 상태: "취소", 미팅사유: "예시상사, 내 사유 · 감기 몸살", 다음꼬리: "내 사유" });
    expect(nextOf("m1")).toHaveLength(1);
  });

  it("새 미팅만 실패하면 결과는 남고 오늘 줄에 남으며, 알림에서 다시 잡으면 하나만 생긴다", async () => {
    await open(Host);
    await click("완료"); await click("다시 만나기");
    block = (s) => { if (s.url !== "/api/meeting") return undefined; store(s); return cut(); }; // 만들어졌는데 답이 끊긴 경우
    await click("12/30 (수) 10:00 미팅 저장");
    expect(m1()).toMatchObject({ 상태: "완료", 다음할일: "만날 날 잡기", 다음날짜: DAY });
    expect(text()).toContain("결과는 저장했어요. 추가 미팅을 잡지 못했어요.");
    block = () => undefined;
    await click("다시 잡기");
    expect(nextOf("m1")).toHaveLength(1);
    expect(text()).toContain("12월 30일 수요일 10:00 미팅을 잡았습니다");
  });

  it("새 미팅이 정말 안 생겼어도 되돌릴 수 있다", async () => {
    await open(Host);
    await click("완료"); await click("다시 만나기");
    block = (s) => (s.url === "/api/meeting" ? cut() : undefined);
    await click("12/30 (수) 10:00 미팅 저장");
    await click("되돌리기");
    expect([m1().상태, nextOf("m1")]).toEqual(["예약", []]);
  });

  it("「저장하고 이동」에서 새 미팅만 실패하면 까닭을 보이고 멈춘다", async () => {
    await open(Host);
    await click("완료"); await click("다시 만나기");
    block = (s) => (s.url === "/api/meeting" ? cut() : undefined);
    await click("다른 탭");
    await click([...document.querySelectorAll("button")].find((b) => b.textContent?.includes("저장하고 이동"))!);
    expect(left).not.toHaveBeenCalled();
    expect([...document.querySelectorAll("button")].find((b) => b.textContent?.includes("저장하고 이동"))!.closest("dialog, [role=dialog], [role=alertdialog]")!.textContent).toContain("결과는 저장했어요. 추가 미팅을 잡지 못했어요.");
    expect(m1()).toMatchObject({ 상태: "완료", 다음할일: "만날 날 잡기" });
  });

  it("되돌리다 PATCH 만 실패하면 「다시 되돌리기」가 그것만 다시 보낸다", async () => {
    await open(Host);
    await click("완료"); await click("다시 만나기"); await click("12/30 (수) 10:00 미팅 저장");
    block = (s) => (s.method === "PATCH" ? cut() : undefined);
    await click("되돌리기");
    expect([nextOf("m1"), m1().상태]).toEqual([[], "완료"]);
    block = () => undefined;
    await click("다시 되돌리기");
    expect(m1().상태).toBe("예약");
    expect(sent.filter((s) => s.method === "DELETE")).toHaveLength(1);
  });

  it("「날짜 바꾸기」는 날짜만 저장한다", async () => {
    await open(Host);
    await click("완료"); await click("3일 뒤 답 듣기");
    await click("날짜 바꾸기");
    pickDate(document.querySelector('[aria-label="다시 뜨는 날"]')!, "2027-01-08");
    await flush();
    expect(patches().at(-1)).toEqual({ 다음날짜: "2027-01-08" });
    expect(m1()).toMatchObject({ 상태: "완료", 다음할일: "답 듣기" });
    expect(text()).toContain("1월 8일 금요일에 다시 뜹니다");
  });

  it("다음을 고르지 않고 나가며 「저장하고 이동」을 누르면 막는다. 빨리 두 번 눌러도 한 번만 저장된다", async () => {
    await open(Host);
    await click("완료"); await click("예산 부족");
    await click("다른 탭");
    await click([...document.querySelectorAll("button")].find((b) => b.textContent?.includes("저장하고 이동"))!);
    expect([sent, left.mock.calls]).toEqual([[], []]);
    expect(text()).toContain("다음 할 일을 골라 주세요");
    const end = button("여기서 끝");
    act(() => { end.click(); end.click(); }); await flush();
    expect(patches()).toHaveLength(1);
    expect(m1()).toMatchObject({ 상태: "완료", 다음할일: "", 다음날짜: "", 다음꼬리: "" });
  });
});

it("시트를 읽은 달이라 서버가 몰라도, 화면에 있는 다음 달 미팅으로 이어진 것을 안다", async () => {
  oneMonth = true;
  db.set("m2", Meeting.parse({ id: "m2", 예약일: DAY, 예약시각: "10:00", 미팅날짜: "2027-01-06", 미팅시간: "10:00", channel: "매입DB", 업체명: "예시상사", 장소: "서울", previousMeetingId: "m1" }));
  await open(Calendar, { 상태: "완료" });
  expect(text()).not.toContain("어떻게 됐나요?");
});

describe("고른 날 — 답이 왔나요?", () => {
  const due = { 상태: "완료", 미팅날짜: "2026-12-22", 미팅사유: "예시상사, 예산 부족", 다음할일: "답 듣기", 다음날짜: DAY, 다음꼬리: "예산 부족" } as const;
  it("첫 화면 줄에서 답을 고르면 사유가 한 회차 쌓이고 새 날짜로 옮겨 간다", async () => {
    await open(Dashboard, due);
    expect(text()).toContain("답이 왔나요?");
    expect(document.querySelector(".wb-dsum")).toBeNull();
    await click("더 생각한대요"); await click("1주일 뒤 답 듣기");
    expect(m1()).toMatchObject({ 상태: "완료", 미팅사유: "예시상사, 예산 부족\n2회차: 예시상사, 더 생각한대요", 다음할일: "답 듣기", 다음날짜: "2027-01-05", 다음꼬리: "더 생각한대요" });
    expect(maybe("답 고르기")).toBeUndefined();
  });
  it("저장은 됐는데 답만 끊겼을 때 다시 눌러도 사유가 두 번 쌓이지 않는다", async () => {
    await open(Dashboard, due);
    await click("더 생각한대요");
    block = (s) => { store(s); return cut(); };
    await click("3일 뒤 답 듣기");
    block = () => undefined;
    const again = maybe("3일 뒤 답 듣기");
    if (again) await click(again);
    expect(m1().미팅사유).toBe("예시상사, 예산 부족\n2회차: 예시상사, 더 생각한대요");
  });
  it("다시 만나기에서 새 미팅만 실패하면 줄이 비지 않고 다시 묻는다", async () => {
    await open(Dashboard, due);
    await click("다시 만나기로 함");
    block = (s) => (s.url === "/api/meeting" ? cut() : undefined);
    await click("12/30 (수) 10:00 미팅 저장");
    expect(text()).toContain("어떻게 됐나요?");
  });
  it("계약하기로 함 — 같은 미팅이 계약이 되고 다음 할 일은 비워진다", async () => {
    await open(Dashboard, due);
    await click("계약하기로 함");
    await click([...document.querySelectorAll("button")].find((b) => b.textContent === "330만")!);
    await click("계약으로 저장");
    expect(m1()).toMatchObject({ 상태: "계약", 계약여부: true, 수임비: 3_300_000, 다음할일: "", 다음날짜: "", 다음꼬리: "" });
    expect(sent.map((s) => `${s.method} ${s.url}`)).toEqual(["PATCH /api/meeting/m1", "POST /api/contract-payment", "PUT /api/meeting/m1/first-todo"]);
  });
  it("다시 만나기로 함 — 날짜 칸이 바로 열리고, 저장하면 줄이 빠진다", async () => {
    await open(Dashboard, due);
    await click("다시 만나기로 함");
    expect(maybe("다른 것 고르기")).toBeUndefined();
    await click("12/30 (수) 10:00 미팅 저장");
    expect(nextOf("m1")).toHaveLength(1);
    expect(maybe("답 고르기")).toBeUndefined();
  });
  it("캘린더에서는 날짜가 없어도 묻고, 이어 잡은 미팅이 있으면 묻지 않는다", async () => {
    await open(Calendar, { 상태: "취소", 미팅날짜: "2026-12-22" });
    expect(text()).toContain("어떻게 됐나요?");
    await click("추가 미팅 잡기");
    act(() => root.unmount()); root = createRoot(host);
    db.set("m2", { ...m1(), id: "m2", 상태: "예약", 미팅날짜: "2027-02-10", previousMeetingId: "m1" });
    await open(Calendar, { 상태: "취소", 미팅날짜: "2026-12-22" });
    expect(text()).not.toContain("어떻게 됐나요?");
    expect(maybe("추가 미팅에서 진행 중 · 되살리기")).toBeDefined();
  });
});

it("서버가 미팅을 다 못 읽었으면 첫 화면이 알린다", async () => {
  partial = true;
  await open(Dashboard);
  expect(text()).toContain("일부 항목을 불러오지 못했어요");
});
