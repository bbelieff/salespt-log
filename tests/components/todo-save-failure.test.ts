// @vitest-environment jsdom
/**
 * 실무/수납 할 일 — 저장이 실패하면 말없이 되돌아가지 않고 이유가 보이며, 적은 결과 글이 남는다(2026-12-29).
 * 목록(TodoSection)·담은 공고(GrantMatchBox)·줄(TodoRow)·저장 함수는 진짜를 쓰고 서버 답만 흉내 낸다. 합성값.
 */
import * as React from "react";
import { act, createElement as h, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider, notifyManager } from "@tanstack/react-query";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

import { Todo } from "@/types";
import DirtyProvider, { useGuardedNav } from "@/components/DirtyGuard";
import { useTodosByContract } from "@/query/todos-hooks";
import GrantMatchBox from "@/app/(app)/payment/_components/GrantMatchBox";
import TodoSection from "@/app/(app)/payment/_components/TodoSection";
import { TODO_UNDO_MS } from "@/app/(app)/payment/_components/useUndoableTodoRemove";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
notifyManager.setScheduler(queueMicrotask); // 조회 알림을 타이머로 미루지 않는다 — 시험이 빨라진다

const REF = "2026-12-01|예시상사";
/** 저장 요청에 대한 서버의 답. save = 서버에 저장한다. */
type Answer = (save?: () => void) => Promise<Response>;
const json = (body: unknown, status = 200): Answer => async () => new Response(JSON.stringify(body), { status });
const cut: Answer = async () => { throw new TypeError("Failed to fetch"); };
const html: Answer = async () => new Response("<!DOCTYPE html><h1>502 Bad Gateway</h1>", { status: 502, headers: { "content-type": "text/html" } });
const FAILS: [string, Answer, string][] = [
  ["연결이 끊기면", cut, "서버에 연결하지 못했으니 인터넷을 확인하고 다시 시도해 주세요."],
  ["서버가 502 를 보내면", html, "서버가 응답하지 않으니 잠시 뒤 다시 시도해 주세요."],
];

let db: Todo[];
/** 시험마다 다른 할 일 — 못 저장한 글은 화면 밖에 남으므로, 같은 id 를 쓰면 다음 시험으로 샌다. */
let id = "t0";
let sent: { method: string; body: unknown }[];
let block: Answer | null;
async function server(url: string, init?: RequestInit): Promise<Response> {
  const method = init?.method ?? "GET";
  if (method === "GET") return json({ todos: db })();
  const body = init?.body ? (JSON.parse(String(init.body)) as Partial<Todo>) : {};
  sent.push({ method, body });
  const target = url.slice("/api/todos/".length);
  const save = () => { db = method === "DELETE" ? db.filter((t) => t.id !== target) : db.map((t) => (t.id === target ? { ...t, ...body } : t)); };
  if (block) return block(save);
  save();
  return json({ ok: true })();
}
/** 답이 오지 않는 저장. 돌려준 것을 부르면 그때 연결이 끊긴다. */
function hang() {
  let drop!: () => void;
  block = () => new Promise((_, reject) => { drop = () => reject(new TypeError("Failed to fetch")); });
  return async () => { act(() => drop()); await flush(); };
}

/** 저장을 누르고, 화면이 바뀐 뒤에 연결이 끊긴다. 브라우저의 갱신 순서대로 돌린다 — act 는 갱신을 한꺼번에 모아, 잠깐 어긋나는 순간을 가린다. */
const failLive = async (press: () => void) => {
  const settle = async () => { for (let i = 0; i < 5; i++) { await new Promise((r) => setTimeout(r, 2)); await new Promise((r) => setImmediate(r)); } };
  let drop!: () => void;
  block = () => new Promise((_, reject) => { drop = () => reject(new TypeError("Failed to fetch")); });
  notifyManager.setScheduler((notify) => setTimeout(notify, 0));
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
  press(); await settle();
  drop(); await settle();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  notifyManager.setScheduler(queueMicrotask);
};

const useTodos = () => useTodosByContract(REF).data?.todos ?? [];
const List = () => h(TodoSection, { contractRef: REF, institutionRef: "미소재단", companyName: "예시상사", todos: useTodos(), slot: 1, ambiguousIds: new Set([id]) });
const Taken = () => h(GrantMatchBox, { 계약일: "2026-12-01", 업체명: "예시상사", todos: useTodos() });
const PLACES: [string, () => React.ReactElement, Partial<Todo>][] = [["할 일", List, {}], ["담은 공고", Taken, { 분류: "공고:P1" }]];

let host: HTMLDivElement;
let root: Root;
/** 다른 업체를 열면 이 업체의 목록은 화면에서 사라진다. */
let showOther: (other: boolean) => void;
/** 다른 화면으로 가려 한다 — 못 저장한 글이 있으면 먼저 묻는다. */
let leave: (go: () => void) => void;
const flush = () => act(async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); });
async function open(Place: () => React.ReactElement, over: Partial<Todo> = {}) {
  db = [Todo.parse({
    id, contractRef: REF, institutionRef: "미소재단", 업체명: "예시상사", type: "기타", 제목: "서류 요청", 예정일자: "2026-12-28", 예정시각: "09:00",
    장소: "", 상세: "", showOnCalendar: true, 완료여부: true, 생성시각: "2026-12-20T00:00:00.000Z", ...over,
  })];
  const Page = () => { const [other, set] = useState(false); showOther = set; leave = useGuardedNav(); return other ? null : h(Place); };
  act(() => root.render(h(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }), children: h(DirtyProvider, null, h(Page)) })));
  await flush();
}
const find = <T extends HTMLElement = HTMLElement>(label: string) => host.querySelector<T>(`[aria-label="${label}"]`);
const memo = () => find<HTMLInputElement>("결과 메모");
/** 누른 그 줄 안에 보이는 이유. */
const warning = () => host.querySelector(`[data-todo-id=${id}] [role=alert]`)?.textContent ?? "";
const click = async (el: HTMLElement) => { act(() => el.click()); await flush(); };
const write = (text: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(memo(), text);
  memo()!.dispatchEvent(new Event("input", { bubbles: true }));
});
/** 지우고 되돌리기를 기다리는 시간까지 보낸다(담은 공고는 바로 지운다). */
const erase = async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  act(() => find("기록 삭제")!.click());
  act(() => { vi.advanceTimersByTime(TODO_UNDO_MS); });
  vi.useRealTimers();
  await flush();
};
/** 결과를 적었는데 저장하지 못했다. */
const writeUnsaved = async () => {
  await click(find("서류 요청 결과 적기")!);
  write("담당자 부재");
  block = cut;
  await enter();
};
const enter = async () => { act(() => { memo()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); }); await flush(); };

beforeEach(() => {
  sent = []; block = null; id = `t${Number(id.slice(1)) + 1}`;
  vi.stubGlobal("fetch", vi.fn(server));
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe.each(PLACES)("%s", (_place, Place, over) => {
  describe.each(FAILS)("%s", (_name, fail, why) => {
    it("완료 체크 — 체크가 풀리면서 이유가 보이고, 다시 저장되면 이유가 사라진다", async () => {
      await open(Place, { ...over, 완료여부: false });
      const box = () => find<HTMLInputElement>("완료 토글")!;
      block = fail;
      await click(box());
      expect(box().checked).toBe(false);
      expect(warning()).toBe(`저장하지 못했어요. ${why}`);
      block = null;
      await click(box());
      expect(box().checked).toBe(true);
      expect(warning()).toBe("");
      await click(box());
      expect(box().checked).toBe(false);
      expect(warning()).toBe(""); // 체크를 풀어도 지난 이유가 되살아나지 않는다
    });

    it.each(["Enter", "다른 곳 누르기"])("결과 적기(%s) — 적은 글이 다시 보이고, 다시 누르면 저장된다", async (how) => {
      await open(Place, over);
      await click(find("서류 요청 결과 적기")!);
      write("담당자 부재");
      block = fail;
      if (how === "Enter") await enter();
      else { act(() => memo()!.blur()); await flush(); }
      expect(memo()?.value).toBe("담당자 부재");
      expect(warning()).toBe(`저장하지 못했어요. ${why}`);
      expect(document.activeElement).not.toBe(memo()); // 다른 칸을 쓰는 중이면 초점을 빼앗지 않는다

      block = null;
      await enter();
      expect(sent.map((s) => s.body)).toEqual([{ result: "담당자 부재" }, { result: "담당자 부재" }]);
      expect(memo()).toBeNull();
      expect(find("결과 고치기")?.textContent).toBe("결과 · 담당자 부재");
      expect(warning()).toBe("");
    });

    it("지우기 — 줄이 다시 보이고 이유가 보이며, 다시 누르면 지워진다", async () => {
      await open(Place, over);
      block = fail;
      await erase();
      expect(warning()).toBe(`지우지 못했어요. ${why}`);
      block = null;
      await erase();
      expect(host.textContent).not.toContain("서류 요청");
    });
  });

  it("체크가 실패한 줄에 결과를 저장하면 앞의 이유가 사라진다", async () => {
    await open(Place, over);
    block = cut;
    await click(find("완료 토글")!);
    expect(warning()).toContain("저장하지 못했어요.");
    block = null;
    await click(find("서류 요청 결과 적기")!);
    write("담당자 부재");
    await enter();
    expect(find("결과 고치기")?.textContent).toBe("결과 · 담당자 부재");
    expect(warning()).toBe("");
  });

  it("답만 못 받고 저장은 됐으면 — 다시 읽어 완료로 보일 때 이유가 사라진다", async () => {
    await open(Place, { ...over, 완료여부: false });
    block = (save) => { save!(); return cut(); };
    await click(find("완료 토글")!);
    expect(find<HTMLInputElement>("완료 토글")!.checked).toBe(true);
    expect(warning()).toBe("");
  });

  it("브라우저의 갱신 순서대로여도 적은 글과 이유가 남는다", async () => {
    await open(Place, over);
    await click(find("서류 요청 결과 적기")!);
    write("담당자 부재");
    await failLive(() => memo()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(memo()?.value).toBe("담당자 부재");
    expect(warning()).toContain("저장하지 못했어요.");
  });

  it.each([["완료 체크", "완료 토글", "저장하지"], ["지우기", "기록 삭제", "지우지"]])("%s — 누르고 바로 다른 업체를 연 뒤에 실패해도, 돌아오면 이유가 보인다", async (_name, label, what) => {
    await open(Place, over);
    const drop = hang();
    await click(find(label)!);
    act(() => showOther(true)); await flush();
    await drop();
    act(() => showOther(false)); await flush();
    expect(warning()).toContain(`${what} 못했어요. 서버에 연결하지 못했으니`);
  });

  it("못 저장한 결과가 있는 할 일 지우기 — 못 지웠으면 글이 남고, 지워졌으면 떠날 때 묻지 않는다", async () => {
    await open(Place, over);
    await writeUnsaved();
    await erase();
    expect(memo()?.value).toBe("담당자 부재");
    expect(warning()).toContain("지우지 못했어요.");
    block = null;
    await erase();
    const left = vi.fn();
    act(() => leave(left));
    expect(left).toHaveBeenCalledOnce();
  });

  it("못 저장한 결과가 보이는 채로 「저장하고 이동」 — 또 실패하면 그 자리에 남고, 저장되면 이동한다", async () => {
    await open(Place, over);
    await writeUnsaved();
    const left = vi.fn();
    act(() => leave(left));
    const save = () => [...document.querySelectorAll<HTMLElement>("dialog button")].find((b) => b.textContent?.includes("저장하고 이동"))!;
    await click(save());
    expect(left).not.toHaveBeenCalled();
    expect(document.querySelector("dialog")!.textContent).toContain("1건 저장 실패");
    expect(memo()?.value).toBe("담당자 부재");
    block = null;
    await click(save());
    expect(left).toHaveBeenCalledOnce();
    expect(db[0]?.result).toBe("담당자 부재");
  });

  /** 결과를 적자마자 다른 업체를 열고, 그 뒤에 저장이 실패한다. */
  const failAfterLeaving = async () => {
    await open(Place, over);
    await click(find("서류 요청 결과 적기")!);
    write("담당자 부재");
    const drop = hang();
    act(() => memo()!.blur());
    await flush();
    act(() => showOther(true));
    await drop();
  };

  it("줄이 안 보이는 채로 다른 화면에 가려 하면 못 저장한 결과가 있다고 묻고, 거기서 저장할 수 있다", async () => {
    await failAfterLeaving();
    const left = vi.fn();
    act(() => leave(left));
    expect(left).not.toHaveBeenCalled();
    const ask = document.querySelector("dialog")!;
    expect(ask.textContent).toContain("예시상사 · 서류 요청 결과");
    block = null;
    await click([...ask.querySelectorAll("button")].find((b) => b.textContent?.includes("저장하고 이동"))!);
    expect(left).toHaveBeenCalledOnce();
    expect(db[0]?.result).toBe("담당자 부재");
  });

  it("다른 업체를 연 뒤에 저장이 실패하면, 돌아왔을 때 적은 글과 이유가 보인다", async () => {
    await failAfterLeaving();
    act(() => showOther(false)); await flush();
    expect(memo()?.value).toBe("담당자 부재");
    expect(warning()).toContain("저장하지 못했어요.");

    act(() => { memo()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); }); // 그만두면 다시 나오지 않는다
    act(() => showOther(true)); act(() => showOther(false)); await flush();
    expect(memo()).toBeNull();
    expect(warning()).toBe("");
  });
});

it.each([
  ["이유까지 보이면 화면을 움직이지 않는다", 600, 0],
  ["이유가 화면 아래로 걸리면 보일 만큼 올린다", 740, 1],
  ["줄이 화면 밖이면 움직이지 않는다 — 다른 칸을 적는 중일 수 있다", 800, 0],
])("저장이 실패했을 때 %s", async (_name, top, times) => {
  await open(List, { 완료여부: false });
  const scrolled = vi.fn();
  Element.prototype.scrollIntoView = scrolled; // jsdom 에 없는 것
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top, bottom: top + 60 } as DOMRect); // 화면 높이는 768
  block = cut;
  await click(find("완료 토글")!);
  expect(warning()).toContain("저장하지 못했어요.");
  expect(scrolled).toHaveBeenCalledTimes(times);
});

it("진행건 지정 — 실패하면 이유가 보인다", async () => {
  await open(List);
  block = cut;
  await click([...host.querySelectorAll("button")].find((b) => b.textContent === "진행 1 기록으로")!);
  expect(warning()).toContain("저장하지 못했어요. 서버에 연결하지 못했으니");
});

it("못 저장한 결과가 있는 할 일을 지웠다가 되돌리면 적은 글이 그대로 있다", async () => {
  await open(List);
  await writeUnsaved();
  await click(find("기록 삭제")!);
  expect(memo()).toBeNull();
  await click([...document.querySelectorAll("button")].find((b) => b.textContent === "되돌리기")!);
  expect(memo()?.value).toBe("담당자 부재");
});
