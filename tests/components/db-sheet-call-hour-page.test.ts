// @vitest-environment jsdom
/**
 * DB 목록 화면을 통째로 열어 보는 「건 시각」(2026-12-26) — 표에서 부재를 고르면 한국의 지금 시각이 함께 저장되고,
 * 알림이 뜨고, 거기서 고른 시각이 그 업체에 저장된다. 서버만 가짜(메모리), 합성 업체.
 */
import React, { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import DirtyProvider from "@/components/DirtyGuard";
import DbSheetPage from "@/app/(app)/db-sheet/page";
import { DbSheetLeadInput, type DbSheetAbsence, type DbSheetLead } from "@/types/db-sheet";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }), usePathname: () => "/db-sheet", useSearchParams: () => new URLSearchParams() }));
Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222", today = "2026-12-26";
const lead = (id: string, company: string): DbSheetLead => ({ ...DbSheetLeadInput.parse({ id, date: "2026-12-20", channel: "매입DB", supplier: "합성공급", company }), revision: 1, result: "미컨택", first: "", stage: "미컨택", meetingId: null });
let host: HTMLDivElement, root: Root, rows: Map<string, DbSheetLead>, sent: Record<string, unknown>[];
/** 저장하는 사이와 실패를 보려고 서버가 답을 붙잡거나(held) 다음 하나를 거절한다(refuse). */
let held: Promise<void>, refuse: boolean;
const hold = () => { let release = () => {}; held = new Promise((r) => { release = r; }); return () => act(async () => release()); };
/** 저장 규칙은 lib/repo/db/db-sheet.ts 를 줄인 것 — 자세한 규칙은 pglite 시험이 본다. */
function save(c: Record<string, unknown>) {
  const old = rows.get(String(c.id))!, same = (a: DbSheetAbsence, b?: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const add = c.action === "contact" ? (c.hour === undefined ? null : { date: String(c.date), hour: Number(c.hour) }) : c.entry as DbSheetAbsence;
  const left = (old.absences ?? []).filter((a) => !same(a, add) && !same(a, c.replace));
  rows.set(old.id, { ...old, revision: old.revision + 1, ...(c.action === "contact" ? { result: c.result as DbSheetLead["result"] } : {}), absences: add && !c.remove ? [...left, add] : left });
  return [rows.get(old.id)!];
}
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T04:20:00Z") }); // 한국 13:20
  vi.spyOn(Date.prototype, "getHours").mockReturnValue(5); // 기기 시간대가 한국이 아니어도 같아야 한다
  rows = new Map([[A, lead(A, "가나 업체")], [B, lead(B, "다라 업체")]]); sent = []; held = Promise.resolve(); refuse = false;
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const reply = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 404, json: async () => body }) as Response;
    if (!String(url).startsWith("/api/db-sheet") || String(url).includes("/feeds")) return reply({}, false);
    if (!init?.body) return reply({ leads: [...rows.values()], suppliers: ["합성공급"] });
    const command = JSON.parse(String(init.body)) as Record<string, unknown>; sent.push(command);
    await held;
    if (refuse) { refuse = false; return reply({ error: "합성 저장 실패" }, false); }
    return reply({ leads: save(command) });
  });
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  await act(async () => root.render(h(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }, h(DirtyProvider, null, h(DbSheetPage)))));
  await until(() => cell("가나 업체"));
}, 30_000);
afterEach(() => { act(() => root.unmount()); host.remove(); localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

/** 화면이 그렇게 될 때까지 기다린다 — 바쁜 컴퓨터에서도 정해진 시간에 기대지 않는다. */
async function until<T>(read: () => T): Promise<NonNullable<T>> {
  for (let i = 0; i < 500; i++) {
    const found = read(); if (found) return found as NonNullable<T>;
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
  }
  throw new Error(`화면이 바뀌지 않았다: ${read}`);
}
const find = <T extends Element>(selector: string) => document.body.querySelector<T>(selector);
const click = (selector: string) => act(async () => find<HTMLButtonElement>(selector)!.click());
const cell = (company: string) => find<HTMLButtonElement>(`button[aria-label^="${company} 컨택결과"]`);
const editor = (company: string) => find<HTMLSelectElement>(`select[aria-label="${company} 컨택결과 편집"]`)!;
const toast = () => find(".app-toast"), hour = () => find<HTMLSelectElement>(".app-toast select");
const toastSays = (text: string) => until(() => toast()?.textContent?.includes(text));
const set = (select: HTMLSelectElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, value);
  select.dispatchEvent(new Event("change", { bubbles: true }));
});
async function choose(company: string, result: string) { await act(async () => cell(company)!.click()); await set(editor(company), result); }
const saved = (company: string, result: string) => until(() => cell(company)?.textContent?.includes(result));
async function pickResult(company: string, result: string) { await choose(company, result); await saved(company, result); }
async function openInfo(company: string) { await click(`button.company-cell[aria-label^="${company}"]`); await until(() => find('dialog[aria-label="DB정보"]')); }
async function closeInfo() { await click('button[aria-label="DB정보 닫기"]'); await until(() => !find('dialog[aria-label="DB정보"]')); }

it("표에서 부재를 고르면 한국의 지금 시각을 남기고, 알림에서 고른 시각을 그 업체에 저장한다", async () => {
  expect(toast()).toBeNull();
  await pickResult("가나 업체", "부재");
  expect(sent).toEqual([expect.objectContaining({ action: "contact", id: A, date: today, result: "부재", hour: 13 })]);
  await toastSays("가나 업체 · 부재");
  await set(hour()!, "10"); await until(() => sent.length === 2);
  expect(rows.get(A)!.absences).toEqual([{ date: today, hour: 10 }]);
  // 다른 업체를 재통화로 적어도 떠 있던 알림은 남고, 부재로 적으면 그 업체 알림으로 바뀐다.
  await pickResult("다라 업체", "재통화");
  expect(toast()?.textContent).toContain("가나 업체 · 부재");
  await pickResult("다라 업체", "부재");
  await toastSays("다라 업체 · 부재");
  expect(hour()!.value).toBe("13");
  // DB정보를 열면 그 안의 부재 기록이 대신한다. 알림과 창은 같은 업체여도 React key 가 다르다.
  const errors = vi.spyOn(console, "error");
  await openInfo("다라 업체");
  await until(() => find('[aria-label="부재 기록"]')?.textContent?.includes("13시"));
  expect(toast()).toBeNull();
  expect(errors.mock.calls.flat().join(" ")).not.toContain("same key");
}, 30_000);

it("저장하는 사이 DB정보를 열면 알림은 나중에 다시 뜨지 않고, 저장하지 못한 시각은 창 안에 — 창을 닫으면 목록 위에 — 알린다", async () => {
  await pickResult("가나 업체", "부재"); await toastSays("가나 업체 · 부재");
  let release = hold(); refuse = true;
  await set(hour()!, "10"); await openInfo("가나 업체");
  expect(toast()).toBeNull();
  await release();
  await until(() => find('dialog[aria-label="DB정보"] p.sheet-error[role=alert]')?.textContent?.includes("가나 업체 건 시각을 바꾸지 못했어요."));
  await closeInfo();
  expect(find("p.sheet-error[role=alert]")?.textContent).toContain("가나 업체 건 시각을 바꾸지 못했어요.");
  expect(toast()).toBeNull();
  release = hold(); await choose("다라 업체", "부재"); await openInfo("가나 업체");
  await release(); await saved("다라 업체", "부재"); await closeInfo();
  expect(toast()).toBeNull();
}, 30_000);

it("「기록 안 함」으로 뺀 업체를 같은 시각에 다시 부재로 적으면 새 알림이 그 시각을 보여 준다", async () => {
  await pickResult("가나 업체", "부재"); await toastSays("가나 업체 · 부재");
  await set(hour()!, ""); await until(() => rows.get(A)!.absences!.length === 0);
  const release = hold();
  await act(async () => cell("가나 업체")!.click());
  await act(async () => { editor("가나 업체").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
  expect(toast()).toBeNull(); // 앞 알림은 다시 저장을 시작할 때 닫힌다
  await release(); await until(() => hour()?.value === "13");
  expect(rows.get(A)!.absences).toEqual([{ date: today, hour: 13 }]);
}, 30_000);
