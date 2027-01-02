// @vitest-environment jsdom
/**
 * 미팅 창 — 저장이 실패하면 열린 칸과 적은 글이 그대로 남고 이유가 창 안에 보인다(2026-12-29).
 * 창·저장 함수·화면 연결은 진짜를 쓰고 서버 답만 흉내 낸다. 캘린더·일정 화면은 저장을 누른 순간 화면부터 바꾸고(실패하면 되돌림)
 * 대시보드는 서버 답을 기다려서, 같은 창이라도 실패가 돌아오는 길이 다르다 — 화면마다 본다. 합성값.
 */
import * as React from "react";
import { act, createElement as h, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider, notifyManager } from "@tanstack/react-query";

await vi.hoisted(async () => { Object.assign(globalThis, { React: await import("react"), IS_REACT_ACT_ENVIRONMENT: true }); });
/** 시험 속 오늘. 일정·계약 화면은 파일을 처음 읽을 때 오늘을 정하므로(page.tsx TODAY_ISO), 화면을 불러오기 전에 시계부터 맞춘다. */
const DAY = vi.hoisted(() => {
  const day = "2026-12-29";
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${day}T06:00:00Z`) });
  return day;
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/schedule" }));
// 일정·계약 화면에서 이 시험과 상관없는 칸은 비운다.
vi.mock("@/components/TopHeader", () => ({ default: () => null }));
vi.mock("@/components/onboarding/FirstStepTourOffer", () => ({ default: () => null }));

import { Meeting } from "@/types";
import { CONTRACT_KEY_TAKEN } from "@/util/contract-ref";
import { addDays, fmtISO, parseISO } from "@/util/week";
import DirtyProvider, { useGuardedNav } from "@/components/DirtyGuard";
import DashboardFollowUps from "@/components/dashboard/DashboardFollowUps";
import { useMonthData } from "@/app/(app)/calendar/_components/board/useMonthData";
import { useFollowUpMeetingResult } from "@/app/(app)/dashboard/_lib/useFollowUpMeetingResult";
import BoardMeetingPop from "@/app/(app)/schedule/_components/board/BoardMeetingPop";
import BoardPopover, { useBoardPopHold } from "@/app/(app)/schedule/_components/board/BoardPopover";
import SchedulePage from "@/app/(app)/schedule/page";
import { LoadingProvider } from "@/components/ui/LoadingProvider";
import { pickDate } from "../components/pick-date";

notifyManager.setScheduler(queueMicrotask); // 조회 알림을 타이머로 미루지 않는다 — 시험이 빨라진다

type Sent = { method: string; url: string; body: Record<string, unknown> };
type Answer = () => Promise<Response>;
const json = (body: unknown, status = 200): Answer => async () => new Response(JSON.stringify(body), { status });
const cut: Answer = async () => { throw new TypeError("Failed to fetch"); };
const html: Answer = async () => new Response("<!DOCTYPE html><h1>502 Bad Gateway</h1>", { status: 502, headers: { "content-type": "text/html" } });
const FAILS: [string, Answer, string][] = [
  ["연결이 끊기면", cut, "서버에 연결하지 못했으니 인터넷을 확인하고 다시 시도해 주세요."],
  ["서버가 502 를 보내면", html, "서버가 응답하지 않으니 잠시 뒤 다시 시도해 주세요."],
];

let db: Map<string, Meeting>;
/** 지운 미팅 — 서버는 줄을 남기고 지운 표시만 한다. 같은 id 로 다시 만들어도 표시가 남아 보이지 않는다(lib/repo/db/client.ts). */
let gone: Set<string>;
const live = () => [...db.values()].filter((m) => !gone.has(m.id));
/** 그 미팅에서 이어 잡은, 화면에 보이는 미팅. */
const nextOf = (id: string) => live().filter((m) => m.previousMeetingId === id);
let sent: Sent[];
/** 저장 요청을 막는다 — 답을 돌려주면 서버에 닿지 않은 것으로 친다. */
let block: (s: Sent) => Promise<Response> | undefined;
/** 다시 읽기까지 막는다. */
let blockReads: Answer | undefined;

const store = ({ method, url, body }: Sent) => {
  if (url === "/api/meeting") db.set(String(body.id), body as unknown as Meeting);
  if (!url.startsWith("/api/meeting/")) return;
  const [id = "", action] = url.slice("/api/meeting/".length).split("/");
  if (action === "first-todo") return; // 미팅은 그대로
  if (action) nextOf(id).forEach((m) => gone.add(m.id)); // 되돌리기·되살리기는 이어 잡은 미팅을 지운다
  if (action === "revert") db.set(id, { ...db.get(id)!, 상태: "예약" });
  if (method === "DELETE") gone.add(id);
  if (method === "PATCH") db.set(id, { ...db.get(id)!, ...body } as Meeting);
};
const read = (url: string): unknown => {
  const all = live();
  const followedUpIds = all.flatMap((m) => m.previousMeetingId ?? []);
  if (url.startsWith("/api/meetings/month/")) {
    const dates = [...new Set(all.map((m) => m.미팅날짜))];
    return { yyyyMM: "2026-12", daysByMeetingDate: dates.map((date) => ({ date, meetings: all.filter((m) => m.미팅날짜 === date) })), daysByTodoDate: [], followedUpIds };
  }
  if (url.startsWith("/api/meetings/week/")) {
    const dates = Array.from({ length: 7 }, (_, i) => fmtISO(addDays(parseISO(url.slice(-10)), i)));
    return { courseStart: "2026-10-02", daysByMeetingDate: dates.map((date) => ({ date, meetings: all.filter((m) => m.미팅날짜 === date) })), daysByReservationDate: [], followedUpIds };
  }
  if (url.startsWith("/api/meetings/follow-ups")) return { meetings: all };
  if (url === "/api/contract-payment") return { rows: [] };
  if (url.startsWith("/api/todos")) return { todos: [] };
  if (url.startsWith("/api/schedule-notes")) return { issues: [], memos: {} };
  if (url.startsWith("/api/db-sheet")) return { leads: [] };
  if (url === "/api/contract-presets") return { fees: [3_300_000, 5_500_000], firsts: ["서류 수집", "현장 방문"], editable: true, firstTodo: true };
  return {};
};
async function server(url: string, init?: RequestInit): Promise<Response> {
  const method = init?.method ?? "GET";
  if (method === "GET") return blockReads ? blockReads() : json(read(url))();
  if (url.startsWith("/api/gcal/")) return json({ connected: false, states: {} })();
  const s: Sent = { method, url, body: JSON.parse(String(init?.body ?? "{}")) };
  sent.push(s);
  const blocked = block(s);
  if (blocked) return blocked;
  store(s);
  return json({ ok: true, id: s.body.id, row: 7 })();
}

/** 캘린더 한 달 화면이 띄우는 창 — 바깥 창(BoardPopover)까지. */
function Calendar() {
  const d = useMonthData({ yyyyMM: "2026-12", selected: DAY, todayISO: DAY, order: "mon" });
  const [open, setOpen] = useState(true);
  const m = d.findMeeting("m1");
  return h(React.Fragment, null,
    open && m ? h(BoardPopover, { anchor: null, label: "미팅 창", title: "미팅 창", onClose: () => setOpen(false), children: h(BoardMeetingPop, { key: m.id, ...d.meetingProps(m) }) }) : null,
    d.elements, d.toast && h("p", { role: "status" }, d.toast));
}
/** 대시보드 「오늘 챙길 일」 — 줄의 「결과 입력」을 누르면 그 아래에 펼쳐진다. */
function Dashboard() {
  const { render, elements } = useFollowUpMeetingResult(DAY);
  return h(React.Fragment, null, h(DashboardFollowUps, { todayISO: DAY, renderInline: render }), elements);
}
/** 다른 화면으로 가는 단추가 있는 화면 — 못 저장한 글이 있으면 먼저 묻는다. */
async function openGuarded(Host: () => React.ReactElement | null) {
  const left = vi.fn();
  const Leave = () => { const go = useGuardedNav(); return h("button", { onClick: () => go(left) }, "다른 탭"); };
  await open(Host, {}, (inner) => h(DirtyProvider, null, inner, h(Leave)));
  return left;
}
const HOSTS: [string, () => React.ReactElement][] = [["캘린더", Calendar], ["대시보드", Dashboard]];

let host: HTMLDivElement;
let root: Root;
let client: QueryClient;
const flush = () => act(async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); });
const meeting = (over: Partial<Meeting>) => Meeting.parse({ id: "m1", 예약일: "2026-12-20", 예약시각: "10:00", 미팅날짜: DAY, 미팅시간: "10:00", channel: "매입DB", 업체명: "예시상사", 장소: "서울 강남구", ...over });
async function open(Host: () => React.ReactElement | null, over: Partial<Meeting> = {}, around?: (inner: React.ReactElement) => React.ReactElement) {
  db.set("m1", meeting(over));
  const inner = h(Host);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() => root.render(h(QueryClientProvider, { client, children: around ? around(inner) : inner })));
  await flush();
  if (Host === Dashboard) await click(button("결과 입력"));
}
/** 저장을 누르고, 화면이 바뀐 뒤에 연결이 끊긴다. 브라우저의 갱신 순서대로 돌린다 — act 는 갱신을 한꺼번에 모아, 잠깐 어긋나는 순간을 가린다. */
const failLive = async (press: () => void, saving = () => {}) => {
  const settle = async () => { for (let i = 0; i < 5; i++) { await new Promise((r) => setTimeout(r, 2)); await new Promise((r) => setImmediate(r)); } };
  let drop!: () => void;
  block = () => new Promise((_, reject) => { drop = () => reject(new TypeError("Failed to fetch")); });
  notifyManager.setScheduler((notify) => setTimeout(notify, 0));
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
  press(); await settle();
  saving(); drop(); await settle();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  notifyManager.setScheduler(queueMicrotask);
};
/** 목록을 다시 읽는다 — 잠시 뒤 화면으로 돌아왔을 때. */
const reload = async () => { await act(() => client.invalidateQueries()); await flush(); };
const button = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === text)!;
const click = async (el: Element) => { act(() => (el as HTMLElement).click()); await flush(); };
const field = (label: string) => {
  const l = [...host.querySelectorAll("label")].find((x) => x.textContent?.startsWith(label));
  return (l?.htmlFor ? document.getElementById(l.htmlFor) : l?.querySelector("input,textarea,select") ?? host.querySelector(`[aria-label="${label}"]`) ?? undefined) as HTMLInputElement;
};
const fill = (el: HTMLInputElement, value: string) => act(() => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
  el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
});
const warning = () => host.querySelector("[role=alert]")?.textContent ?? "";
const saves = (url: string, method: string) => sent.filter((s) => s.url === url && s.method === method).map((s) => s.body);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${DAY}T06:00:00Z`) });
  localStorage.clear();
  db = new Map(); gone = new Set(); sent = []; block = () => undefined; blockReads = undefined;
  vi.stubGlobal("fetch", vi.fn(server));
  // jsdom 에 없는 것 — 일정·계약 화면이 쓴다.
  vi.stubGlobal("CSS", { escape: String });
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => {};
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const RESULTS = [
  { act: "계약", save: "계약으로 저장", texts: { 수임비: "3,300,000", 메모: "착수 50%" }, body: { 상태: "계약", 계약여부: true, 수임비: 3300000, 계약조건: "착수 50%" } },
  { act: "완료", save: "완료로 저장", texts: { "미팅 결과": "예산이 내년에 난다고 함" }, body: { 상태: "완료", 계약여부: false, 미팅사유: "예산이 내년에 난다고 함" } },
  { act: "취소", save: "취소로 저장", texts: { "취소 사유": "대표 해외 출장" }, body: { 상태: "취소", 계약여부: false, 미팅사유: "대표 해외 출장" } },
];

describe.each(HOSTS)("%s — 계약과 첫 할 일", (_host, Host) => {
  const FIRST = "/api/meeting/m1/first-todo";
  const done = () => document.body.textContent ?? "";

  it("수임비를 눌러 저장하면 계약, 장부, 첫 할 일 차례로 가고 알림에 날짜가 보인다", async () => {
    await open(Host);
    await click(button("계약"));
    await click(button("330만"));
    await click(button("계약으로 저장"));
    expect(sent.map((s) => `${s.method} ${s.url}`)).toEqual(["PATCH /api/meeting/m1", "POST /api/contract-payment", `PUT ${FIRST}`]);
    expect(saves("/api/contract-payment", "POST")).toMatchObject([{ 수임비: 3_300_000 }]);
    expect(saves(FIRST, "PUT")).toEqual([{ 제목: "서류 수집", 예정일자: "2026-12-30" }]);
    expect(done()).toContain("첫 할 일 12/30 (수) 서류 수집");
  });

  it("첫 할 일만 실패하면 계약은 남고, 알림의 「다시 저장」이 그것만 다시 보낸다", async () => {
    await open(Host);
    await click(button("계약"));
    await click(button("330만"));
    block = (s) => (s.url === FIRST ? cut() : undefined);
    await click(button("계약으로 저장"));
    expect(db.get("m1")).toMatchObject({ 상태: "계약", 수임비: 3_300_000 });
    expect(done()).toContain("첫 할 일은 저장하지 못했어요");
    await click(button("다시 저장"));
    expect(done()).toContain("첫 할 일은 저장하지 못했어요");
    block = () => undefined;
    await click(button("다시 저장"));
    expect(done()).toContain("첫 할 일 12/30 (수) 서류 수집");
    expect([saves("/api/meeting/m1", "PATCH"), saves("/api/contract-payment", "POST"), saves(FIRST, "PUT")].map((x) => x.length)).toEqual([1, 1, 3]);
  });

  it("장부에 못 넣었으면 첫 할 일도 보내지 않는다 — 「실무/수납에 넣기」가 함께 잡는다", async () => {
    await open(Host);
    await click(button("계약"));
    await click(button("330만"));
    await click(button("현장 방문"));
    block = (s) => (s.url === "/api/contract-payment" ? cut() : undefined);
    await click(button("계약으로 저장"));
    expect(saves(FIRST, "PUT")).toEqual([]);
    if (Host === Dashboard) return; // 대시보드는 결과가 난 미팅을 목록에서 뺀다
    block = () => undefined;
    await click(button("실무/수납에 넣기"));
    expect(saves(FIRST, "PUT")).toEqual([{ 제목: "현장 방문", 예정일자: "2026-12-30" }]);
  });

  it("고르지 않으면 까닭을 알리고, 0원은 저장된다. 할 일을 지우면 만들지 않는다", async () => {
    await open(Host);
    await click(button("계약"));
    await click(button("계약으로 저장"));
    expect(warning()).toBe("수임비를 적거나 금액을 눌러 주세요");
    fill(field("수임비"), "300");
    await click(button("계약으로 저장"));
    expect(warning()).toBe("수임비가 300원이에요. 1만 원 이상으로 적어 주세요");
    expect(sent).toEqual([]);
    fill(field("수임비"), "0");
    fill(field("첫 할 일"), " ");
    await click(button("계약으로 저장"));
    expect(saves("/api/meeting/m1", "PATCH")).toMatchObject([{ 상태: "계약", 수임비: 0 }]);
    expect(saves("/api/contract-payment", "POST")).toMatchObject([{ 수임비: 0 }]);
    expect(saves(FIRST, "PUT")).toEqual([]);
  });
});

describe.each(HOSTS)("%s", (_host, Host) => {
  describe.each(FAILS)("%s", (_name, fail, why) => {
    it.each(RESULTS)("$act — 적은 글과 이유가 남고, 다시 누르면 같은 내용이 저장된다", async ({ act: result, save, texts, body }) => {
      await open(Host);
      await click(button(result));
      for (const [label, text] of Object.entries(texts)) fill(field(label), text);
      block = fail;
      await click(button(save));
      for (const [label, text] of Object.entries(texts)) expect(field(label)?.value).toBe(text);
      expect(warning()).toBe(`저장하지 못했어요. ${why}`);
      expect(host.textContent!.split(why)).toHaveLength(2); // 같은 이유를 알림으로 또 띄우지 않는다

      block = () => undefined;
      await click(button(save));
      expect(saves("/api/meeting/m1", "PATCH")).toEqual([body, body]);
      expect(db.get("m1")).toMatchObject(body);
      expect(host.querySelector("form")).toBeNull(); // 성공하면 전처럼 칸이 닫힌다
    });

    it("변경 — 새 일정을 못 잡으면 고른 날짜·사유가 남고, 다시 눌러도 미팅은 하나만 생긴다", async () => {
      await open(Host);
      await click(button("변경"));
      fill(field("새 시각"), "15:00"); fill(field("변경 사유"), "대표 일정");
      block = (s) => { store(s); return fail(); }; // 서버에는 닿았는데 답이 끊긴 경우
      await click(button("새 일정으로 옮기기"));
      expect([field("새 시각")?.value, field("변경 사유")?.value]).toEqual(["15:00", "대표 일정"]);
      expect(warning()).toBe(`일정을 옮기지 못했어요. ${why}`);

      block = () => undefined;
      await click(button("새 일정으로 옮기기"));
      expect(db.get("m1")).toMatchObject({ 상태: "변경", 미팅사유: "대표 일정" });
      expect(nextOf("m1")).toMatchObject([{ 미팅시간: "15:00", 상태: "예약" }]);
      expect(host.querySelector("form")).toBeNull();
    });

    it("변경 — 새 미팅만 생기고 원래 미팅을 못 고치면, 다시 눌러 원래 미팅만 마저 고친다", async () => {
      await open(Host);
      await click(button("변경"));
      fill(field("새 시각"), "15:00"); fill(field("변경 사유"), "대표 일정");
      block = (s) => (s.method === "PATCH" ? fail() : undefined);
      await click(button("새 일정으로 옮기기"));
      expect([field("새 시각")?.value, field("변경 사유")?.value]).toEqual(["15:00", "대표 일정"]);
      expect(warning()).toBe(`새 일정은 잡았지만 원래 미팅이 「예약」으로 남았어요. ${why}`);

      block = () => undefined;
      await click(button("새 일정으로 옮기기"));
      expect(saves("/api/meeting", "POST")).toHaveLength(1);
      expect(db.get("m1")).toMatchObject({ 상태: "변경", 미팅사유: "대표 일정" });
      expect(host.querySelector("form")).toBeNull();
    });
  });

  it("브라우저의 갱신 순서대로여도 적은 글과 이유가 남는다", async () => {
    await open(Host);
    await click(button("완료"));
    fill(field("미팅 결과"), "재방문 요청");
    await failLive(() => button("완료로 저장").click());
    expect(field("미팅 결과")?.value).toBe("재방문 요청");
    expect(warning()).toContain("저장하지 못했어요.");
  });

  it("고치던 업체정보도 다시 저장할 때 함께 간다", async () => {
    await open(Host);
    await click(button("업체정보")); await click(button("업체정보 적기"));
    fill(host.querySelector<HTMLInputElement>('[role=group][aria-label="대표자"] input')!, "김예시");
    await click(button("완료"));
    fill(field("미팅 결과"), "재방문 요청");
    block = cut;
    await click(button("완료로 저장"));
    expect(field("미팅 결과")?.value).toBe("재방문 요청");
    block = () => undefined;
    await click(button("완료로 저장"));
    const bodies = saves("/api/meeting/m1", "PATCH");
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[1]).toMatchObject({ 상태: "완료", 업체정보: { 대표자이름: "김예시" } });
  });

  it("서버의 우리말 이유는 그대로, 코드·개발용 문구는 내지 않는다", async () => {
    await open(Host);
    await click(button("계약"));
    fill(field("수임비"), "1,100,000");
    for (const [answer, shown] of [
      [json({ error: CONTRACT_KEY_TAKEN }, 409), CONTRACT_KEY_TAKEN],
      [json({ error: "[auth] 로그인이 필요합니다." }, 500), "로그인이 필요합니다."],
      [json({ error: "[meetings.ts] id를 찾을 수 없음: m1" }, 500), "잠시 뒤 다시 해 주세요."],
      [json({ error: "view_only" }, 403), "잠시 뒤 다시 해 주세요."],
    ] as const) {
      block = answer;
      await click(button("계약으로 저장"));
      expect(warning()).toBe(`저장하지 못했어요. ${shown}`);
    }
  });

  it("「저장하고 이동」 — 저장이 실패하면 그 자리에 남고, 저장되면 이동한다", async () => {
    const left = await openGuarded(Host);
    await click(button("완료"));
    fill(field("미팅 결과"), "재방문 요청");
    block = cut;
    await click(button("다른 탭")); await click(button("💾 저장하고 이동"));
    expect(left).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("1건 저장 실패");
    expect(field("미팅 결과")?.value).toBe("재방문 요청");

    block = () => undefined;
    await click(button("💾 저장하고 이동"));
    expect(left).toHaveBeenCalledOnce();
    expect(db.get("m1")).toMatchObject({ 상태: "완료", 미팅사유: "재방문 요청" });
  });

  it("저장하는 중에 「저장하고 이동」을 눌러도 한 번만 보내고, 그 저장이 끝나면 이동한다", async () => {
    const left = await openGuarded(Host);
    await click(button("완료"));
    fill(field("미팅 결과"), "재방문 요청");
    let answer!: () => void;
    block = (s) => new Promise((resolve) => { answer = () => { store(s); resolve(new Response("{}")); }; });
    await click(button("완료로 저장"));
    await click(button("다른 탭")); await click(button("💾 저장하고 이동"));
    expect(left).not.toHaveBeenCalled();
    act(() => answer()); await flush();
    expect(left).toHaveBeenCalledOnce();
    expect(saves("/api/meeting/m1", "PATCH")).toMatchObject([{ 미팅사유: "재방문 요청" }]);
  });

  it("답만 못 받고 저장은 됐으면 — 다시 읽어 결과가 보인 뒤에는 떠날 때 묻지 않는다", async () => {
    const left = await openGuarded(Host);
    await click(button("완료"));
    fill(field("미팅 결과"), "재방문 요청");
    block = (s) => { store(s); return cut(); };
    await click(button("완료로 저장"));
    expect(warning()).toContain("저장하지 못했어요.");
    await reload();
    await click(button("다른 탭"));
    expect(left).toHaveBeenCalledOnce();
  });
});

const screen = (width: number) => {
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("max-width") ? width <= 767 : width >= 1280, addEventListener() {}, removeEventListener() {} }));
  window.history.replaceState(null, "", "/schedule?focus=m1"); // 일정·계약은 이 주소로 그 미팅 창을 연다
};
const RELOAD_FAILED = "불러오지 못했어요. 네트워크를 확인하고 다시 시도해 주세요.";
it.each([
  ["대시보드", Dashboard, 1440, "오늘 챙길 일을 불러오지 못했어요."],
  ["일정·계약 폰", SchedulePage, 390, RELOAD_FAILED], ["일정·계약 태블릿", SchedulePage, 900, RELOAD_FAILED], ["일정·계약 PC", SchedulePage, 1440, RELOAD_FAILED],
] as const)("%s — 적는 동안 목록 다시 읽기가 끊겨도 창과 적은 글이 남고, 못 읽었다고 알린다", async (_name, Host, width, notice) => {
  screen(width);
  await open(Host);
  await click(button("완료"));
  fill(field("미팅 결과"), "재방문 요청");
  blockReads = cut;
  await reload();
  expect(field("미팅 결과")?.value).toBe("재방문 요청");
  expect(host.textContent).toContain(notice);
});

describe.each(FAILS)("결과가 난 미팅 — %s", (_name, fail, why) => {
  it("실무/수납에 넣기 — 이유를 보일 칸이 없으니 알림으로 알린다", async () => {
    await open(Calendar, { 상태: "계약", 계약여부: true, 수임비: 1_000_000 });
    block = fail;
    await click(button("실무/수납에 넣기"));
    expect(host.querySelector("[role=status]")?.textContent).toBe(`저장하지 못했어요. ${why}`);
  });

  it("업체명·장소 고치기 — 적은 이름과 이유가 남는다", async () => {
    await open(Calendar, { 상태: "완료", 미팅사유: "검토 중" });
    await click(button("업체명·장소 고치기"));
    fill(field("업체명"), "예시상사 본점");
    block = fail;
    await click(button("이름·장소 저장"));
    expect(field("업체명")?.value).toBe("예시상사 본점");
    expect(warning()).toBe(`저장하지 못했어요. ${why}`);
    block = () => undefined;
    await click(button("이름·장소 저장"));
    expect(db.get("m1")).toMatchObject({ 업체명: "예시상사 본점" });
    expect(field("업체명")).toBeUndefined();
  });

  it("추가 미팅 — 고른 날짜와 이유가 남고, 다시 눌러도 미팅은 하나만 생긴다", async () => {
    await open(Calendar, { 상태: "완료", 미팅사유: "검토 중" });
    await click(button("추가 미팅 잡기"));
    pickDate(host.querySelector('[aria-label="새 날짜"]')!, "2026-12-30");
    block = (s) => { store(s); return fail(); };
    await click(button("➕ 추가 확정"));
    expect(host.querySelector('[aria-label="새 날짜"]')?.textContent).toContain("2026-12-30");
    expect(warning()).toContain(`추가 미팅을 잡지 못했어요. ${why}`);
    block = () => undefined;
    await click(button("➕ 추가 확정"));
    expect(nextOf("m1")).toMatchObject([{ 미팅날짜: "2026-12-30", 상태: "예약" }]);
    expect(host.querySelector('[aria-label="새 날짜"]')).toBeNull();
  });
});

describe("다시 누를 때 새 미팅", () => {
  const moveTo = async (time: string) => {
    if (!field("새 시각")) await click(button("변경"));
    fill(field("새 시각"), time);
    await click(button("새 일정으로 옮기기"));
  };
  const addNext = async () => {
    if (!button("➕ 추가 확정")) await click(button("추가 미팅 잡기"));
    pickDate(host.querySelector('[aria-label="새 날짜"]')!, "2026-12-30");
    await click(button("➕ 추가 확정"));
  };
  const yes = (text: string) => click([...document.querySelectorAll("dialog button")].find((b) => b.textContent === text)!);
  const times = () => nextOf("m1").map((m) => m.미팅시간);
  /** 서버에는 저장됐는데 답이 끊긴다. */
  const lost = (s: Sent) => { store(s); return cut(); };

  it("반만 저장된 뒤 시각을 바꿔 다시 누르면, 이미 잡은 새 미팅이 그 시각으로 옮겨 간다", async () => {
    await open(Calendar);
    block = (s) => (s.method === "PATCH" ? cut() : undefined);
    await moveTo("15:00");
    expect(times()).toEqual(["15:00"]);
    block = () => undefined;
    await moveTo("16:00");
    expect(times()).toEqual(["16:00"]);
    expect(db.get("m1")).toMatchObject({ 상태: "변경" });
  });

  it("반만 저장된 뒤 — 새 미팅이 목록에 보이고, 창을 닫았다 열거나 다른 미팅을 지운 뒤 다시 옮겨도 하나다. 새 미팅을 지우고 옮기면 새로 생긴다", async () => {
    const reopen = async (name: string) => {
      act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
      await click([...host.querySelectorAll("button")].find((b) => b.textContent?.includes(name) && !b.closest("[role=dialog]"))!);
    };
    const erase = async (name: string) => { await reopen(name); await click(host.querySelector('[aria-label="더 보기"]')!); await click(button("미팅 삭제")); await yes("미팅 삭제"); };
    screen(1440);
    db.set("m2", meeting({ id: "m2", 미팅시간: "13:00", 업체명: "다른상사" }));
    await open(SchedulePage);
    block = (s) => (s.method === "PATCH" ? cut() : undefined);
    await moveTo("15:00");
    await erase("다른상사");
    await reopen("예시상사"); await moveTo("15:00");
    expect(live().map((m) => m.업체명).sort()).toEqual(["(변경) 예시상사", "예시상사"]);

    block = (s) => (s.method === "DELETE" ? lost(s) : undefined); // 지워졌는데 답만 못 받았다
    await erase("(변경) 예시상사");
    await reload();
    expect(times()).toEqual([]);
    await reopen("예시상사"); await moveTo("15:00");
    expect([db.get("m1")?.상태, times()]).toEqual(["변경", ["15:00"]]);
  });

  it("변경의 마지막 답만 못 받았으면 — 옮겨진 것이 보이고, 되돌린 뒤 다시 옮겨도 새 미팅이 보인다", async () => {
    await open(Calendar);
    block = (s) => (s.method === "PATCH" ? lost(s) : undefined);
    await moveTo("15:00");
    expect(host.textContent).toContain("일정 변경됨");
    block = lost; // 되돌리기도 답만 못 받는다
    await click(button("일정 변경 되돌리기")); await yes("일정 변경 되돌리기");
    await reload();
    expect([db.get("m1")?.상태, times()]).toEqual(["예약", []]);
    block = () => undefined;
    await moveTo("15:00");
    expect([db.get("m1")?.상태, times()]).toEqual(["변경", ["15:00"]]);
  });

  it("추가 미팅의 답만 못 받았으면 — 되살리기로 지운 뒤 다시 잡아도 보인다", async () => {
    await open(Calendar, { 상태: "완료", 미팅사유: "검토 중" });
    block = lost;
    await addNext();
    block = () => undefined;
    await reload();
    await click(button("추가 미팅에서 진행 중 · 되살리기")); await yes("추가 미팅 지우기");
    expect(times()).toEqual([]);
    await addNext();
    expect(times()).toEqual(["10:00"]);
  });

  it.each([["변경", {}, () => moveTo("15:00")], ["추가 미팅", { 상태: "완료" }, addNext]] as const)("%s — 잡은 미팅을 다른 기기에서 지웠어도, 다시 잡으면 보인다", async (_name, over, book) => {
    await open(Calendar, over);
    const before = db.get("m1")!;
    await book();
    nextOf("m1").forEach((m) => gone.add(m.id));
    db.set("m1", before);
    await reload();
    await book();
    expect(times()).toHaveLength(1);
  });
});

it.each([
  { where: "결과 칸", opens: "완료", input: () => field("미팅 결과"), save: () => click(button("완료로 저장")) },
  { where: "저절로 저장되는 칸", opens: "일정·업체명 고치기", input: () => [...host.querySelectorAll("input")].find((i) => i.value === "서울 강남구")!, save: () => act(() => new Promise<void>((r) => setTimeout(r, 650))) },
])("$where — 저장하는 동안에는 바깥·Esc·닫기로 창이 닫히지 않는다, 실패해도 적은 글이 남게", async ({ opens, input, save }) => {
  await open(Calendar);
  await click(button(opens));
  fill(input(), "재방문 요청");
  let drop!: () => void;
  block = () => new Promise((_, reject) => { drop = () => reject(new TypeError("Failed to fetch")); });
  await save();
  const close = {
    Esc: () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); },
    바깥: () => { document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })); },
    닫기: () => { host.querySelector<HTMLElement>('[aria-label="닫기"]')?.click(); },
  };
  for (const press of Object.values(close)) { act(press); expect(host.querySelector('[aria-label="미팅 창"]')).not.toBeNull(); }

  act(() => drop()); await flush();
  expect([...host.querySelectorAll<HTMLInputElement>("input,textarea")].map((i) => i.value)).toContain("재방문 요청");
  expect(host.textContent).toMatch(/저장하지 못했어요|저장 실패/);
  act(close.Esc);
  expect(host.querySelector('[aria-label="미팅 창"]')).toBeNull(); // 저장이 끝나면 전처럼 닫힌다
});

it("PC 창 — 저장하는 동안에는 뒤 보드를 덮는다: 빈칸이 눌리면 이 창 자리에 새 일정 창이 뜬다", () => {
  let hold!: (on: boolean) => void;
  const Inside = () => { const [on, set] = useState(false); hold = set; useBoardPopHold(on); return null; };
  const anchor = { left: 0, right: 100, top: 0 } as DOMRect; // 누른 칸 — 있으면 그 옆에 뜨는 PC 창
  act(() => root.render(h(BoardPopover, { anchor, label: "미팅 창", title: "", onClose: () => {}, children: h(Inside) })));
  const cover = () => host.querySelector('[aria-label="미팅 창"]')!.previousElementSibling;
  expect(cover()).toBeNull();
  act(() => hold(true));
  expect(cover()?.className).toContain("fixed inset-0");
  act(() => hold(false));
  expect(cover()).toBeNull();
});

it("결과 저장이 실패해도 「일정·업체명 고치기」에 적던 글이 남는다", async () => {
  await open(Calendar);
  await click(button("일정·업체명 고치기"));
  const place = () => [...host.querySelectorAll<HTMLInputElement>(".wb-basic input")].map((i) => i.value);
  block = cut;
  fill([...host.querySelectorAll<HTMLInputElement>(".wb-basic input")].find((i) => i.value === "서울 강남구")!, "경기 김포시");
  await act(() => new Promise<void>((r) => setTimeout(r, 650)));
  await click(button("완료"));
  fill(field("미팅 결과"), "재방문 요청");
  await failLive(() => button("완료로 저장").click(), () => expect(host.querySelector("[hidden] .wb-basic")).not.toBeNull()); // 저장하는 동안은 전처럼 결과만 보인다
  expect(place()).toContain("경기 김포시");
  expect(field("미팅 결과").value).toBe("재방문 요청");
  block = () => undefined;
  await click(button("완료로 저장"));
  expect(place()).toEqual([]); // 저장되면 전처럼 결과만 보인다
});

it("길찾기에서 적은 주소를 업체정보에 저장하지 못하면, 다음 저장에 함께 간다", async () => {
  await open(Calendar);
  await click(button("길찾기"));
  fill(host.querySelector<HTMLInputElement>('[aria-label="주소 직접 적기"]')!, "경기 김포시 황금로 117");
  await click(button("이 주소로"));
  block = cut;
  await click(button("업체정보 소재지로 저장"));
  block = () => undefined;
  await click(button("완료")); await click(button("완료로 저장"));
  expect(db.get("m1")).toMatchObject({ 상태: "완료", 업체정보: { 소재지: "경기 김포시 황금로 117" } });
});

it("이름을 저장하는 동안에는 「그만두기」도 기다린다 — 닫으면 실패를 알릴 자리가 없다", async () => {
  await open(Calendar, { 상태: "완료" });
  await click(button("업체명·장소 고치기"));
  fill(field("업체명"), "예시상사 본점");
  block = () => new Promise(() => {});
  await click(button("이름·장소 저장"));
  expect(button("그만두기").disabled).toBe(true);
});

it("실패가 온 뒤 아직 떠 있는 「저장하고 있어요」 가림막을 눌러도 창과 적은 글이 남는다", async () => {
  await open(Calendar, {}, (inner) => h(LoadingProvider, null, inner));
  await click(button("완료"));
  fill(field("미팅 결과"), "재방문 요청");
  let drop!: () => void;
  block = () => new Promise((_, reject) => { drop = () => reject(new TypeError("Failed to fetch")); });
  await click(button("완료로 저장"));
  await act(() => new Promise<void>((r) => setTimeout(r, 200))); // 가림막은 0.15초 뒤에 떠서 0.35초는 남는다
  act(() => drop()); await flush();
  expect(warning()).toContain("저장하지 못했어요.");
  act(() => { document.querySelector('[data-testid="loading-overlay-backdrop"]')!.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
  expect(field("미팅 결과")?.value).toBe("재방문 요청");
});
