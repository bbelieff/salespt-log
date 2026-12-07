// @vitest-environment jsdom
/**
 * 「오늘 활동」(belie 2026-11-07) → 하루 마감 자리(2026-12-06 목업, 일별 기록 탭 흡수):
 * 오늘 숫자·현수막 게시(현수막 줄만 저장)에 더해 이번 주 7칸·빠진 것·목록 밖 숫자. 합성 값만.
 */
import * as React from "react";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({ default: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => h("a", { ...p, href }, children) }));
import { TodayActivity } from "@/app/(app)/db-sheet/_components/TodayActivity";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
const z = { production: 0, inflow: 0, contactProgress: 0, meetingReservation: 0 };
const day = () => ({ date: "2026-11-07", weekIndex: 1, courseStart: "2026-11-06", meetings: [], inflowWaitBase: 8, bannerStockBase: 16, bannerOrderQty: 20,
  channels: { 매입DB: { ...z, production: 5, inflow: 5, contactProgress: 3, meetingReservation: 1, dbSheetInflow: 5, dbSheetContacts: 3 }, 직접생산: { ...z, production: 2, inflow: 2 }, 현수막: { ...z, production: 2, inflow: 1, dbSheetInflow: 1 }, "콜·지·기·소": { ...z, production: 3, inflow: 3, contactProgress: 2, meetingReservation: 1 } } });

/** 주소별 합성 응답 — 일별 숫자 / DB생산(구매목록) / DB 목록. POST 는 몸통을 모은다. */
function api(opts: { daily?: unknown; purchases?: unknown[]; leads?: unknown[]; posts?: { url: string; body: unknown }[]; gets?: string[] } = {}) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "POST") { opts.posts?.push({ url, body: JSON.parse(String(init.body)) }); return new Response('{"ok":true}', { status: 200 }); }
    opts.gets?.push(url);
    if (url.startsWith("/api/daily/")) return new Response(JSON.stringify(opts.daily ?? day()), { status: 200 });
    if (url === "/api/db") return new Response(JSON.stringify({ purchases: opts.purchases ?? [], productions: [], banners: [], leads: [] }), { status: 200 });
    return new Response(JSON.stringify({ leads: opts.leads ?? [] }), { status: 200 });
  });
}

const btnIn = (el: Element, label: string) => el.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
const channelRows = (el: Element) => [...el.querySelectorAll("table")].find(t => t.caption?.textContent?.startsWith("채널별"))?.querySelectorAll("tbody tr") ?? [];
const expand = (el: Element) => act(() => [...el.querySelectorAll("button[aria-expanded]")][0]!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
let root: Root | null = null, host: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); vi.useRealTimers(); });
const flush = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0)); });
function mount(props: Parameters<typeof TodayActivity>[0] = {}) {
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  act(() => root!.render(h(QueryClientProvider, { client: new QueryClient() }, h(TodayActivity, props))));
}
/** 2026-11-09(월) 정오 KST — 그 주는 11/06(금)~11/12(목), 월요일까지 4일이 지났거나 오늘. */
function onMonday() { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-09T03:00:00Z")); }

describe("오늘 활동", () => {
  it("닫혀 있어도 흐름 숫자(합계)와 빠른 추가, 현수막 게시는 패널을 열어 장수 칸으로 — 현수막 줄만 보낸다", async () => {
    const posts: { url: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", api({ posts }));
    mount();
    await flush();
    const peek = host!.querySelector('section[aria-label="오늘 활동"]')!;
    expect(peek.textContent).toContain("12생산");
    expect(peek.textContent).toContain("11유입");
    expect(peek.textContent).toContain("5컨택");
    expect(peek.textContent).toContain("2미팅");
    const btn = (t: string) => [...peek.querySelectorAll("button")].find(b => b.textContent?.startsWith(t))!;
    expect(btn("＋ 현수막 게시").textContent).toContain("재고 14");
    // DB 추가 입구는 목록 위 버튼 하나 — 이 패널(닫힘·펼침 어디에도)엔 없다(2026-11-10)
    expect(btn("＋ DB 추가")).toBeUndefined();
    act(() => btn("＋ 현수막 게시").click());
    const input = host!.querySelector<HTMLInputElement>('input[aria-label="오늘 현수막 게시 수"]')!;
    expect(document.activeElement).toBe(input); // 바로 적게
    await act(async () => btnIn(host!, "현수막 게시 10장 더하기").click());
    await flush();
    expect(posts.map(p => p.body)).toEqual([{ 현수막: { ...z, production: 12, inflow: 1, dbSheetInflow: 1 } }]);
  });

  it("PC 중간 폭 띠: 숫자 네 칸이 보이고, 띠 아무 데나 누르면 펼친다(belie 2026-11-09)", async () => {
    vi.stubGlobal("fetch", api());
    mount();
    await flush();
    const pill = host!.querySelector(".ta-pc-pill section")!;
    expect(pill.textContent).toContain("12생산");
    expect(pill.textContent).toContain("2미팅");
    expect(pill.querySelectorAll("button")).toHaveLength(1); // 추가 버튼 없이 펼치기만 — 높이를 한 줄로
    act(() => pill.querySelector("b")!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(channelRows(host!)).toHaveLength(4);
  });

  it("펼치면 채널별 표·재고, 일별 기록으로 가는 길은 없다, 장수 칸 직접 입력, 닫기 버튼으로 닫힘", async () => {
    const posts: { url: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", api({ posts }));
    mount();
    await flush();
    expand(host!);
    expect(host!.textContent).toContain("재고 14개");
    // 매입DB 유입대기 = inflowWaitBase 8 − 오늘 유입 5 = 3
    expect(host!.textContent).toMatch(/유입대기.*유입 안 된 수3개/);
    expect(host!.querySelector('a[href^="/contact"]')).toBeNull(); // 일별 기록 탭을 뺐다(2026-12-06)
    expect(host!.textContent).not.toContain("일별 기록");
    expect([...host!.querySelectorAll("button")].some(b => b.textContent?.includes("DB 추가"))).toBe(false);
    expect(channelRows(host!)).toHaveLength(4);
    // 장수 칸에 바로 적기 — 15 를 적고 Enter 면 현수막 줄 production 15 만 보낸다(belie 2026-11-08 대량 게시)
    const input = host!.querySelector<HTMLInputElement>('input[aria-label="오늘 현수막 게시 수"]')!;
    act(() => input.focus());
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    act(() => { set.call(input, "15"); input.dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => { input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    await flush();
    expect(posts.map(p => p.body)).toEqual([{ 현수막: { ...z, production: 15, inflow: 1, dbSheetInflow: 1 } }]);
    act(() => host!.querySelector<HTMLButtonElement>('button[aria-label="오늘 활동 닫기"]')!.click());
    expect(host!.querySelector("tbody")).toBeNull();
  });

  it("폰: 띠를 위로 쓸어 올리면 열리고, 펼친 머리를 아래로 쓸면 닫힌다", async () => {
    vi.stubGlobal("fetch", api());
    mount();
    await flush();
    const touch = (el: Element, type: string, y: number) => {
      const ev = new Event(type, { bubbles: true });
      Object.defineProperty(ev, "touches", { value: type === "touchend" ? [] : [{ clientY: y }] });
      act(() => { el.dispatchEvent(ev); });
    };
    const strip = host!.querySelector('section[aria-label="오늘 활동"]')!; // 첫 번째 = 폰 띠
    touch(strip, "touchstart", 700); touch(strip, "touchmove", 690); // 10px 은 안 열림
    expect(host!.querySelector("tbody")).toBeNull();
    touch(strip, "touchmove", 650); touch(strip, "touchend", 650);
    expect(host!.querySelector("tbody")).not.toBeNull();
    const head = host!.querySelector('button[aria-label="오늘 활동 닫기"]')!.parentElement!;
    touch(head, "touchstart", 100); touch(head, "touchmove", 160);
    expect(host!.querySelector("tbody")).toBeNull();
  });

  it("네 칸이 모두 0인 채널은 채널별 표에서 빼고, 다 0이면 한 줄 안내", async () => {
    const zeroDirect = { ...day(), channels: { ...day().channels, 직접생산: { ...z } } };
    const allZero = { ...day(), channels: { 매입DB: { ...z }, 직접생산: { ...z }, 현수막: { ...z }, "콜·지·기·소": { ...z } } };
    for (const [data, rows] of [[zeroDirect, 3], [allZero, 0]] as const) {
      vi.stubGlobal("fetch", api({ daily: data }));
      mount();
      await flush();
      expand(host!);
      expect(channelRows(host!)).toHaveLength(rows);
      if (rows) expect([...channelRows(host!)].map(r => r.textContent).join()).not.toContain("직접생산");
      else expect(host!.textContent).toContain("아직 오늘 기록이 없어요");
      act(() => root!.unmount()); host!.remove(); root = null; host = null;
    }
  });

  it("현수막을 산 적이 없으면 오늘 게시가 있어도 현수막 게시 칸·버튼을 뺀다", async () => {
    // 재고 base 는 오늘 게시를 더한 값이라(0 − 0 + 3 = 3) 구매가 없어도 양수가 된다 — 구매 수로 판단.
    const none = { ...day(), bannerOrderQty: 0, bannerStockBase: 3, channels: { ...day().channels, 현수막: { ...z, production: 3 } } };
    vi.stubGlobal("fetch", api({ daily: none }));
    mount();
    await flush();
    expect(host!.textContent).not.toContain("현수막 게시");
    expand(host!);
    expect(host!.querySelector('input[aria-label="오늘 현수막 게시 수"]')).toBeNull();
  });

  it("재고보다 많이 붙이려 하면 저장하지 않고 남은 재고를 알려 준다", async () => {
    const posts: { url: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", api({ posts }));
    mount();
    await flush();
    expand(host!);
    const input = host!.querySelector<HTMLInputElement>('input[aria-label="오늘 현수막 게시 수"]')!;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    act(() => { input.focus(); set.call(input, "30"); input.dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    await flush();
    expect(posts).toHaveLength(0);
    expect(host!.textContent).toContain("재고가 14개뿐이에요");
  });

  it("날짜 ‹ › 로 지난 날을 그 자리에서 보고, 그날 현수막도 그날로 저장 — 오늘 뒤로는 못 가고 닫으면 오늘로", async () => {
    const gets: string[] = [], posts: { url: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", api({ gets, posts }));
    const { todayKST, addDays } = await import("@/util/week");
    const today = todayKST();
    const yest = addDays(new Date(`${today}T12:00:00+09:00`), -1).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
    mount();
    await flush();
    expand(host!);
    expect(btnIn(host!, "하루 뒤").disabled).toBe(true);
    act(() => btnIn(host!, "하루 전").click());
    await flush();
    expect(gets.some(u => u.endsWith(`/api/daily/${yest}`))).toBe(true);
    expect(host!.querySelector("h2")!.textContent).toBe("지난 활동");
    expect(btnIn(host!, "하루 뒤").disabled).toBe(false);
    await act(async () => btnIn(host!, "현수막 게시 1장 더하기").click());
    await flush();
    expect(posts.at(-1)!.url).toContain(yest);
    act(() => [...host!.querySelectorAll("button")].find(b => b.textContent === "오늘로")!.click());
    expect(host!.querySelector("h2")!.textContent).toBe("오늘 활동");
    act(() => btnIn(host!, "하루 전").click());
    act(() => host!.querySelector<HTMLButtonElement>('button[aria-label="오늘 활동 닫기"]')!.click());
    expect(host!.querySelector("tbody")).toBeNull();
    expand(host!);
    expect(host!.querySelector("h2")!.textContent).toBe("오늘 활동");
  });

  it("이번 주 7칸(금~목): 지난 날·오늘은 컨택·미팅 수, 올 날은 못 누름 — 누르면 그날로 바뀐다", async () => {
    onMonday();
    const gets: string[] = [];
    vi.stubGlobal("fetch", api({ gets }));
    mount();
    await flush();
    expand(host!);
    await flush();
    const days = [...host!.querySelectorAll<HTMLButtonElement>('ol[aria-label="이번 주 요일별 컨택·미팅"] button')];
    expect(days.map(b => b.textContent?.slice(0, 1))).toEqual(["금", "토", "일", "월", "화", "수", "목"]);
    expect(days.map(b => b.disabled)).toEqual([false, false, false, false, true, true, true]);
    expect(days[3]!.getAttribute("aria-pressed")).toBe("true"); // 오늘(월)
    // 하루 생산 5+2+2+3 = 12, 유입 5+2+1+3 = 11, 컨택 3+2 = 5, 미팅 1+1 = 2 — 금·토·일·월 네 날(일별 기록 「주차합계」와 같은 네 숫자)
    expect(host!.querySelector('[aria-label="이번 주 합계"]')!.textContent).toBe("생산 48 · 유입 44 · 컨택 20 · 미팅 8");
    expect(days[0]!.textContent).toBe("금5미팅 2");
    act(() => days[1]!.click());
    await flush();
    expect(host!.querySelector("h2")!.textContent).toBe("지난 활동");
    expect(gets.some(u => u.endsWith("/api/daily/2026-11-07"))).toBe(true);
  });

  it("빠진 것: 그날 들어와 결과 없는 DB·일정 없는 미팅예약·구매 기록 없는 공급처 — 닫힌 띠에 수, 누르면 그날로 DB 를 연다", async () => {
    onMonday();
    const lead = (id: string, date: string, result: string, more: object = {}) => ({ id, date, result, meetingId: null, company: `샘플상사 ${id}`, owner: "", phone: "", channel: "매입DB", supplier: "샘플디비A", ...more });
    const rows = [lead("a", "2026-11-09", "미컨택"), lead("b", "2026-11-05", "컨택진행"), lead("c", "2026-11-08", "미컨택"), lead("d", "2026-11-09", "부재")];
    vi.stubGlobal("fetch", api({ leads: rows, purchases: [] }));
    const onOpenLead = vi.fn();
    mount({ rows: rows as never, onOpenLead });
    await flush();
    // 오늘 결과 없음 1(a) + 일정 없는 미팅예약 1(b) + 구매 기록 없는 공급처 1(샘플디비A)
    expect(host!.querySelector('section[aria-label="오늘 활동"]')!.textContent).toContain("빠진 것 3");
    expand(host!);
    const gaps = host!.querySelector('section[aria-labelledby="ta-gaps"]')!;
    expect(gaps.textContent).toContain("오늘 들어온 DB, 결과 없음 1");
    expect(gaps.textContent).toContain("미팅예약인데 일정 없음 1");
    expect(gaps.textContent).toContain("구매 기록 없는 공급처 1곳");
    expect(gaps.querySelector("a")!.getAttribute("href")).toBe("/db?channel=매입DB");
    act(() => [...gaps.querySelectorAll("button")].find(b => b.textContent === "샘플상사 a")!.click());
    expect(onOpenLead).toHaveBeenLastCalledWith("a", "2026-11-09");
    expect(host!.querySelector("tbody")).toBeNull(); // DB 를 열면 패널은 닫는다
    // 어제(일)로 가면 그날 들어온 c 가 빠진 것
    expand(host!);
    act(() => [...host!.querySelectorAll<HTMLButtonElement>('ol[aria-label="이번 주 요일별 컨택·미팅"] button')][2]!.click());
    await flush();
    const past = host!.querySelector('section[aria-labelledby="ta-gaps"]')!;
    expect(past.textContent).toContain("그날 들어온 DB, 결과 없음 1");
    act(() => [...past.querySelectorAll("button")].find(b => b.textContent === "샘플상사 c")!.click());
    expect(onOpenLead).toHaveBeenLastCalledWith("c", "2026-11-08");
  });

  it("목록 밖 숫자: 칸 = 전체 − DB 목록 몫, 더하면 그 채널 줄에 「DB 목록 몫 + 칸」을 보낸다 — 콜·지·기·소 유입은 잠김", async () => {
    const posts: { url: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", api({ posts }));
    mount();
    await flush();
    expand(host!);
    const off = host!.querySelector("details")!;
    // 직접생산 유입 2(몫 0) · 콜·지·기·소 컨택 2(몫 0). 매입DB·현수막은 전부 DB 목록 몫. 콜·지·기·소 유입 3 은 잠긴 칸이라 세지 않는다.
    expect(off.querySelector("summary")!.textContent).toContain("유입 2 · 컨택 2");
    expect(off.open).toBe(true);
    expect(off.textContent).toContain("유입 11건 중 2건이 목록 밖이에요");
    expect(off.querySelector('[aria-label="콜·지·기·소 목록 밖 유입 — DB 목록 등록으로만"]')!.textContent).toBe("–");
    expect(btnIn(off, "콜·지·기·소 목록 밖 유입 더하기")).toBeNull();
    await act(async () => btnIn(off, "직접생산 목록 밖 유입 더하기").click());
    await flush();
    expect(posts.map(p => p.body)).toEqual([{ 직접생산: { ...z, production: 2, inflow: 3 } }]);
    await act(async () => btnIn(off, "매입DB 목록 밖 컨택 더하기").click());
    await flush();
    expect(posts.at(-1)!.body).toEqual({ 매입DB: { ...z, production: 5, inflow: 5, contactProgress: 4, meetingReservation: 1, dbSheetInflow: 5, dbSheetContacts: 3 } });
  });

  it("옛 일별 기록 주소에서 넘어오면(openOn) 그날로 펼친 채 시작, 오늘보다 뒤면 무시", async () => {
    onMonday();
    vi.stubGlobal("fetch", api());
    mount({ openOn: "2026-11-07" });
    await flush();
    expect(host!.querySelector("h2")!.textContent).toBe("지난 활동");
    expect(host!.querySelector('[aria-live="polite"]')!.textContent).toContain("7일");
    act(() => root!.unmount()); host!.remove(); root = null; host = null;
    mount({ openOn: "2026-11-20" });
    await flush();
    expect(host!.querySelector("h2")).toBeNull();
  });
});
