// @vitest-environment jsdom
/**
 * 미팅예약을 골랐거나 미팅 날짜·시간을 채우면 스스로 [예약 등록](2026-11-08 belie 「미팅예약인데 STEP 3 누락 0건」).
 * 예전에 채워 두기만 한 칸(이번에 손대지 않음)은 자동 등록하지 않고 안내만 — 일별 기록에 따로 잡은 미팅과 겹칠 수 있다. 합성 데이터만.
 */
import * as React from "react";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CompanyInfo } from "@/types";
import { blank } from "@/app/(app)/db-sheet/_components/model";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
vi.mock("@/query/contact-hooks", () => ({ usePatchMeeting: () => ({ mutateAsync: vi.fn() }) }));
vi.mock("@/components/DirtyGuard", () => ({ useDirtyEntry: () => undefined }));
vi.mock("@/components/meeting-safety/DeletedMeetings", () => ({ default: () => null }));
vi.mock("@/components/CompanyInfoEditor", () => ({
  default: ({ value, onChange }: { value: CompanyInfo; onChange: (v: CompanyInfo) => void }) =>
    h("div", null, ...(["업종주생산품목", "소재지"] as const).map((key) => h("button", { key, type: "button", onClick: () => onChange({ ...value, [key]: value[key] + "가" }) }, key))),
}));
// 날짜·시간 칸은 자리만 — 버튼이 값을 채운다.
vi.mock("@/app/(app)/contact/_components/MeetingSlotForm", () => ({
  DateTimeRow: ({ onDate, onTime }: { onDate: (v: string) => void; onTime: (v: string) => void }) =>
    h("div", null, h("button", { type: "button", onClick: () => onDate("2026-11-12") }, "날짜"), h("button", { type: "button", onClick: () => onTime("15:00") }, "시간")),
  FieldNote: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => h("button", { type: "button", onClick: () => onChange(value + "가") }, "비고"),
}));

const { ContactPanel, contactDraft } = await import("@/app/(app)/db-sheet/_components/ContactPanel");
const { DbDetail } = await import("@/app/(app)/db-sheet/_components/DbDetail");
type Draft = ReturnType<typeof contactDraft>;
let host: HTMLDivElement, root: Root;
beforeEach(() => { vi.useFakeTimers(); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

/** 예약을 보내는 중(답을 기다림)으로 바꾸거나 되돌린다. */
let send: (sending: boolean) => void;
/** DB정보에서 미팅예약(true)이나 다른 것(false — 다른 결과·진행종료·삭제)을 고른다. */
let choose: (book: boolean) => void;
/** 저장 답이 와서 화면의 값이 바뀐다. */
let answer: (patch: Partial<Draft>) => void;
function mount(opts: { result?: string; book?: boolean; sending?: boolean; draft?: Partial<Draft> }) {
  const row = { ...blank(), company: "가상상회", result: opts.result ?? "미컨택", meetingId: null };
  let draft: Draft = { ...contactDraft(row), ci: CompanyInfo.parse({ 소재지: "가상시 1" }), date: "2026-11-08", ...opts.draft };
  const onRegister = vi.fn();
  let { sending, book } = opts, picks = 0;
  send = (v) => act(() => { sending = v; render(); });
  choose = (v) => act(() => { book = v; picks++; render(); });
  answer = (patch) => act(() => { draft = { ...draft, ...patch }; render(); });
  const render = () => root.render(h(ContactPanel, { row, draft, book, picks, sending, onChange: (v: Draft) => { draft = v; render(); }, onResult: vi.fn(), onRegister, onCompany: vi.fn() }));
  act(render);
  return onRegister;
}
const click = (label: string) => act(() => { [...host.querySelectorAll("button")].find(b => b.textContent === label)!.click(); });
const text = () => host.textContent ?? "";

it("미팅예약을 고르면 미팅 칸이 열리고, 날짜·시간을 채우면 1.2초 뒤 스스로 예약 등록", () => {
  const onRegister = mount({ book: true });
  expect(text()).toContain("미팅 일정·시간 칸을 채우면 바로 예약돼요");
  click("날짜"); click("시간");
  expect(text()).toContain("곧 예약돼요");
  act(() => { vi.advanceTimersByTime(1100); });
  expect(onRegister).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(200); });
  expect(onRegister).toHaveBeenCalledTimes(1);
});

it("예약비고를 적는 동안은 기다렸다가, 멈추고 1.2초 뒤에 예약한다 — 예약되면 이 칸이 잠겨 이어 적은 글이 사라진다", () => {
  const onRegister = mount({ book: true });
  click("날짜"); click("시간");
  for (let i = 0; i < 5; i++) { act(() => { vi.advanceTimersByTime(800); }); click("비고"); }
  expect(onRegister).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(1300); });
  expect(onRegister).toHaveBeenCalledTimes(1);
});

it.each([300, 1100])("예약비고를 적고 %dms 만에 창을 닫거나 접어도 한 번 예약한다 — 「곧 예약돼요」라고 알려 둔 것이다", (gap) => {
  const onRegister = mount({ book: true });
  click("날짜"); click("시간"); act(() => { vi.advanceTimersByTime(800); }); click("비고");
  act(() => { vi.advanceTimersByTime(gap); });
  expect(onRegister).not.toHaveBeenCalled();
  act(() => root.unmount()); act(() => { vi.advanceTimersByTime(5000); });
  expect(onRegister).toHaveBeenCalledTimes(1);
});

it.each([
  ["보낸 뒤", {}, () => { click("날짜"); click("시간"); act(() => { vi.advanceTimersByTime(1300); }); }, 1],
  ["칸이 덜 찬 채", { draft: { ci: CompanyInfo.parse({}) } }, () => { click("날짜"); click("시간"); }, 0],
  ["다 찬 칸을 열어만 보고", { draft: { meetingDate: "2026-11-12", time: "15:00" } }, () => {}, 0],
])("%s 닫으면 더 예약하지 않는다", (_name, opts, type, times) => {
  const onRegister = mount({ book: true, ...opts });
  type(); act(() => root.unmount()); act(() => { vi.advanceTimersByTime(5000); });
  expect(onRegister).toHaveBeenCalledTimes(times);
});

it.each(["저절로", "[예약 등록]으로"])("%s 보낸 예약이 안 되면 그렇게 알리고, 값을 고칠 때까지 또 보내지 않는다", (how) => {
  const onRegister = mount({ book: true });
  click("날짜"); click("시간");
  if (how === "저절로") act(() => { vi.advanceTimersByTime(1300); }); else click("예약 등록");
  send(true); expect(text()).toContain("예약하는 중…");
  send(false); act(() => { vi.advanceTimersByTime(5000); });
  expect(text()).toContain("아직 일정에 안 들어갔어요 · [예약 등록]을 눌러 주세요");
  expect(onRegister).toHaveBeenCalledTimes(1);
  click("비고"); expect(text()).toContain("곧 예약돼요");
  act(() => { vi.advanceTimersByTime(1300); }); expect(onRegister).toHaveBeenCalledTimes(2);
});

it.each([[true, "예약하는 중…"], [false, "곧 예약돼요"]])("예약을 보내는 동안(%s)만 칸을 잠그고 그렇게 알린다", (sending, line) => {
  mount({ book: true, sending, draft: { meetingDate: "2026-11-12", time: "15:00" } });
  expect([...host.querySelectorAll("button")].every((b) => b.matches(":disabled"))).toBe(sending);
  expect(text()).toContain(line);
});

it("미팅예약을 안 골라도 이번에 날짜·시간을 채우면 예약 등록", () => {
  const onRegister = mount({});
  click("미팅예약"); click("날짜"); click("시간");
  act(() => { vi.advanceTimersByTime(1300); });
  expect(onRegister).toHaveBeenCalledTimes(1);
});

it("예전에 미팅예약만 저장되고 칸이 채워진 줄은 자동 등록하지 않고 [예약 등록]을 안내", () => {
  const onRegister = mount({ result: "컨택진행", draft: { meetingDate: "2026-11-05", time: "15:00" } });
  act(() => { vi.advanceTimersByTime(3000); });
  expect(onRegister).not.toHaveBeenCalled();
  expect(text()).toContain("아직 일정에 안 들어갔어요 · [예약 등록]을 눌러 주세요");
});

it("소재지가 비면 무엇이 빠졌는지 알려 주고 등록하지 않는다", () => {
  const onRegister = mount({ book: true, draft: { ci: CompanyInfo.parse({}) } });
  click("날짜"); click("시간");
  act(() => { vi.advanceTimersByTime(3000); });
  expect(onRegister).not.toHaveBeenCalled();
  expect(text()).toContain("소재지 칸을 채우면 바로 예약돼요");
});

it.each([["미팅예약을 골라 채운 뒤", true], ["칸만 채운 뒤", false]])("%s 다른 결과를 고르면 그 값으로는 저절로 예약하지 않는다 — 나중에 고른 것이 이긴다", (_name, book) => {
  const onRegister = mount({ book });
  if (!book) click("미팅예약");
  click("날짜"); click("시간"); choose(false);
  act(() => { vi.advanceTimersByTime(5000); });
  expect(onRegister).not.toHaveBeenCalled();
  expect(text()).toContain("아직 일정에 안 들어갔어요 · [예약 등록]을 눌러 주세요");
  choose(true); expect(text()).toContain("곧 예약돼요");
  choose(false); act(() => root.unmount());
  expect(onRegister).not.toHaveBeenCalled();
});

it.each([["비고", 0], ["업종주생산품목", 0], ["소재지", 0], ["날짜", 1], ["시간", 1]])("다른 결과를 고른 뒤 %s 칸을 고치면 예약 %d번 — 날짜·시간을 고친 것만 예약하려는 것으로 본다", (label, times) => {
  const onRegister = mount({ book: true });
  click("날짜"); click("시간"); choose(false); click(label);
  act(() => { vi.advanceTimersByTime(5000); root.unmount(); });
  expect(onRegister).toHaveBeenCalledTimes(times);
});

it("다른 결과를 고른 뒤 미팅예약을 다시 고르거나 값을 고치면 예약한다", () => {
  const onRegister = mount({ book: true });
  click("날짜"); click("시간"); choose(false); choose(true);
  act(() => { vi.advanceTimersByTime(1300); }); expect(onRegister).toHaveBeenCalledTimes(1);
  choose(false); act(() => { vi.advanceTimersByTime(5000); }); expect(onRegister).toHaveBeenCalledTimes(1);
  click("날짜"); act(() => { vi.advanceTimersByTime(1300); }); expect(onRegister).toHaveBeenCalledTimes(2);
  choose(true); act(() => { vi.advanceTimersByTime(1300); }); expect(onRegister).toHaveBeenCalledTimes(3); // 안 된 예약도 미팅예약을 다시 고르면 다시 보낸다
});

it.each([["다른 결과를 고른 뒤", 0], ["예약이 안 된 뒤", 1]])("%s 저장 답이 옛 줄의 빈 칸을 채워도 저절로 예약하지 않는다", (when, times) => {
  const onRegister = mount({ book: true, draft: { ci: { 소재지: "가상시 1" } as CompanyInfo } });
  click("날짜"); click("시간");
  if (times) act(() => { vi.advanceTimersByTime(1300); }); else choose(false);
  answer({ ci: CompanyInfo.parse({ 소재지: "가상시 1" }) });
  act(() => { vi.advanceTimersByTime(5000); root.unmount(); });
  expect(onRegister, when).toHaveBeenCalledTimes(times);
});

it("저절로 보내는 바로 그 순간에 닫아도 요청은 한 번이다", () => {
  const onRegister = mount({ book: true });
  click("날짜"); click("시간"); act(() => { vi.advanceTimersByTime(1200); root.unmount(); });
  expect(onRegister).toHaveBeenCalledTimes(1);
});

it.each([["업종주생산품목", "가상시 1", 0], ["소재지", "가상시 1", 0], ["소재지", "", 1], ["소재지", " ", 1]])("예전에 날짜·시간을 채워 둔 업체에서 업체정보의 %s 칸을 고치고 닫으면(전의 소재지 「%s」) 예약 %d번 — 빈 소재지를 채운 것만 예약하려는 것으로 본다", (label, address, times) => {
  const onRegister = mount({ draft: { meetingDate: "2026-11-12", time: "15:00", ci: CompanyInfo.parse({ 소재지: address }) } });
  click(label); act(() => root.unmount());
  expect(onRegister).toHaveBeenCalledTimes(times);
});

/** DB정보 창을 통째로 — did = 창이 알린 일. */
function openDetail(opts: { bookMeeting?: boolean; manualStage?: "장기관리"; draft?: Partial<Draft> }) {
  const row = { ...blank(), company: "가상상회", result: "미컨택", meetingId: null, manualStage: opts.manualStage }, did: string[] = [], noop = () => {};
  let draft: Draft = { ...contactDraft(row), ci: CompanyInfo.parse({ 소재지: "가상시 1" }), date: "2026-11-08", ...opts.draft };
  const render = () => root.render(h(DbDetail, { row, draft, bookMeeting: opts.bookMeeting, onChange: (v: Draft) => { draft = v; render(); }, onEdit: noop, onClose: noop, onAsInfo: noop, onResult: (v: string) => { did.push(v); }, onStage: async (v: string) => { did.push(v); }, onDelete: () => { did.push("삭제"); }, onRegister: () => { did.push("예약"); } }));
  act(render);
  return did;
}
const pickResult = (value: string) => act(() => {
  const select = host.querySelector<HTMLSelectElement>('select[aria-label="DB정보 컨택결과"]')!;
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, value); select.dispatchEvent(new Event("change", { bubbles: true }));
});
/** 창을 바로 닫거나(0) 5초 머문 뒤 닫는다. */
const leave = (stay: number) => { act(() => { vi.advanceTimersByTime(stay); root.unmount(); }); act(() => { vi.advanceTimersByTime(5000); }); };

it.each(["단순거절", "진행종료", "장기관리로 넘기기", "삭제"].flatMap((what) => [[what, 0], [what, 5000]] as const))("DB정보 창에서 미팅 칸을 다 채운 뒤 「%s」을 누르고 %dms 뒤에 닫으면 누른 것만 한다", async (what, stay) => {
  const did = openDetail({ bookMeeting: true });
  click("날짜"); click("시간"); expect(text()).toContain("곧 예약돼요");
  if (what === "단순거절") pickResult(what); else await act(async () => { click(what); });
  leave(stay);
  expect(did).toEqual([what.slice(0, 4)]);
});

it("장기관리에서 「다시 챙기기」를 누른 것은 예약을 그만둔 것이 아니다", async () => {
  const did = openDetail({ bookMeeting: true, manualStage: "장기관리" });
  click("날짜"); click("시간"); await act(async () => { click("다시 챙기기"); });
  leave(0);
  expect(did).toEqual(["DB컨택중", "예약"]);
});

it.each([["창에서 미팅예약을 고르고", false, ["예약"]], ["표에서 미팅예약을 골라 열기만 하고", true, []]])("칸이 이미 다 찬 업체 — %s 바로 닫으면", (_name, bookMeeting, expected) => {
  const did = openDetail({ bookMeeting, draft: { meetingDate: "2026-11-12", time: "15:00" } });
  if (!bookMeeting) pickResult("컨택진행");
  expect(text()).toContain("곧 예약돼요");
  leave(0);
  expect(did).toEqual(expected);
});
