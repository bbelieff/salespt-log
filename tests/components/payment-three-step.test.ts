// @vitest-environment jsdom
/**
 * 3STEP 개편 — 실무/수납(STEP 3) 묶음 가드.
 *  ① 정렬: 기본 D-day순 + 기기에 기억 · 주소(?row=)로 찾아온 카드가 잠깐 빛남
 *  ③ 「계약 메모」 한 칸(계약비고 저장, 비면 미팅 계약조건)
 *  ④ 삭제 뒤 「그 미팅 카드로 이동」은 날짜·미팅 주소로
 *  ⑤ 진행건 펼침: 돈 칸이 맨 위, 진행률은 한 곳
 *  ⑥ 할 일 지우기: 44px 칸 + 5초 되돌리기
 * 합성 데이터만.
 */
import * as React from "react";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContractPayment, PaymentSlot, Todo } from "@/types";
import PaymentSortControl, { usePaymentSort } from "@/app/(app)/payment/_components/PaymentSortControl";
import ContractListTable from "@/app/(app)/payment/_components/ContractListTable";
import { meetingCardHref } from "@/app/(app)/payment/_components/PostDeleteNavModal";
import { contractMemo, withContractMemo } from "@/app/(app)/payment/_lib/contract-memo";
import { buildCompanyWorkItems } from "@/app/(app)/payment/_lib/company-work-view";
import { buildInstitutionWorkItems } from "@/app/(app)/payment/_lib/institution-view";
import MobileRecord from "@/app/(app)/payment/MobileRecord";
import PaymentSlotForm from "@/app/(app)/payment/_components/PaymentSlotForm";
import TodoSection from "@/app/(app)/payment/_components/TodoSection";
import TodoRow from "@/app/(app)/payment/_components/TodoRow";
import { TODO_UNDO_MS } from "@/app/(app)/payment/_components/useUndoableTodoRemove";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
const mocks = vi.hoisted(() => ({ remove: vi.fn(), create: vi.fn() }));
vi.mock("@/query/todos-hooks", () => ({
  newTodoOperationId: () => "11111111-1111-4111-8111-111111111111",
  useCreateTodo: () => ({ mutateAsync: mocks.create, isPending: false }),
  usePatchTodo: () => ({ mutate: vi.fn() }),
  useRemoveTodo: () => ({ mutate: mocks.remove }),
}));
vi.mock("@/app/(app)/payment/_components/MeetingLinkPicker", () => ({ default: () => null }));

const slot = (over: Partial<PaymentSlot> = {}): PaymentSlot => ({ 진행기관: "", 진행상품: "", 진행률: "", 현황: "", 승인금액: 0, 수납액: 0, 수납일: "", 메모: "", ...over });
const cp = (over: Partial<ContractPayment> = {}): ContractPayment => ({
  row: 3, 계약일: "2026-09-04", 업체명: "합성상사", 수임비: 1_000_000, 계약비고: "",
  공동인증서: false, 임대차계약서: false, 신분증: false, 드라이브업로드: false, 사업계획서초안발송: false, 컨설팅5종서류발송: false, 플러그이관: false,
  수납1: slot({ 진행기관: "합성재단" }), 수납2: slot(), 수납3: slot(), 로드맵메모: "", 해지일: "", 해지사유: "", 반환액: 0, 해지숨김: false, ...over,
} as ContractPayment);
const todo = (over: Partial<Todo> = {}): Todo => ({
  id: "t1", contractRef: "2026-09-04|합성상사", institutionRef: "합성재단", 업체명: "합성상사", 기록종류: "todo", type: "기타", 제목: "서류 받기",
  예정일자: "2026-12-08", 예정시각: "09:00", 장소: "", 상세: "", showOnCalendar: true, 완료여부: false, 생성시각: "2026-12-01T00:00:00Z", 분류: "기타", slot: 1, result: "", prevId: "", ...over,
} as Todo);

let root: Root | undefined;
let el: HTMLDivElement | undefined;
function mount(node: React.ReactElement) {
  el = document.createElement("div"); document.body.append(el); root = createRoot(el);
  act(() => root?.render(node)); return el;
}
// 기기 저장소 — 메모리 대역(Node 버전에 따라 jsdom 의 localStorage 가 가려지는 환경이 있다).
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() });
});
afterEach(() => { act(() => root?.unmount()); el?.remove(); root = undefined; el = undefined; vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("① 정렬 — 기본 D-day순, 고른 정렬은 기기에 기억", () => {
  function Harness() {
    const [sort, setSort] = usePaymentSort();
    return h(PaymentSortControl, { value: sort, onChange: setSort });
  }
  const pressed = () => [...el!.querySelectorAll("button")].find((b) => b.getAttribute("aria-pressed") === "true")?.textContent;

  it("처음엔 D-day순, 누르면 저장하고 다시 열어도 그대로", () => {
    mount(h(Harness));
    expect(pressed()).toBe("D-day순");
    act(() => [...el!.querySelectorAll("button")].find((b) => b.textContent === "최근 계약순")!.click());
    expect(localStorage.getItem("payment-sort")).toBe("date-desc");
    act(() => root?.unmount()); el?.remove();
    mount(h(Harness));
    expect(pressed()).toBe("최근 계약순");
  });

  it("모르는 값이 저장돼 있으면 기본으로", () => {
    localStorage.setItem("payment-sort", "date-weird");
    mount(h(Harness));
    expect(pressed()).toBe("D-day순");
  });

  it("폰 누름 칸은 44px(보이는 알약은 안쪽)", () => {
    mount(h(PaymentSortControl, { value: "date-desc", onChange: vi.fn() }));
    for (const b of el!.querySelectorAll("button")) expect(b.className).toContain("min-h-11");
  });
});

describe("① 주소로 찾아온 계약 카드가 잠깐 빛난다", () => {
  it("arrivalRow 와 같은 행 카드에만 fx-glow", () => {
    const rows = [cp({ row: 3, 업체명: "먼저" }), cp({ row: 4, 업체명: "방금저장" })];
    mount(h(ContractListTable, { items: buildCompanyWorkItems(rows, buildInstitutionWorkItems(rows)), selectedKey: null, onSelect: vi.fn(), arrivalRow: 4 }));
    expect(el!.querySelector('[data-row="4"]')!.className).toContain("fx-glow");
    expect(el!.querySelector('[data-row="3"]')!.className).not.toContain("fx-glow");
  });
});

describe("③ 「계약 메모」 한 칸", () => {
  it("계약비고가 있으면 그것, 비면 미팅 계약조건", () => {
    expect(contractMemo(cp({ 계약비고: "2회 분납" }))).toBe("2회 분납");
    expect(contractMemo({ ...cp(), 계약조건: " 성공보수 3% " })).toBe("성공보수 3%");
    expect(contractMemo({ ...cp({ 계약비고: "실무에서 고침" }), 계약조건: "미팅 때 메모" })).toBe("실무에서 고침");
  });
  it("초안 시작값은 계약비고 자리에 메모를 채운다 — 바뀔 게 없으면 같은 객체", () => {
    const plain = cp({ 계약비고: "그대로" });
    expect(withContractMemo(plain)).toBe(plain);
    expect(withContractMemo({ ...cp(), 계약조건: "미팅 때 메모" }).계약비고).toBe("미팅 때 메모");
    expect(withContractMemo({ ...cp(), 계약비고: undefined } as unknown as ContractPayment).계약비고).toBe("");
  });
});

describe("④ 삭제 뒤 미팅 카드 바로 열기", () => {
  it("날짜·미팅 id 주소(대시보드·알림과 같은 형식)", () => {
    expect(meetingCardHref({ 미팅날짜: "2026-12-05", meetingId: "m 1/2" })).toBe("/schedule?date=2026-12-05&focus=m%201%2F2");
  });
});

describe("⑤ 진행건 펼침 — 돈 칸이 맨 위, 진행률은 한 곳", () => {
  it("진행건 초기화 — 한 번 묻고, 취소면 그대로, 승인하면 칸만 비운다(2026-12-12)", () => {
    const onChange = vi.fn();
    mount(h(PaymentSlotForm, { index: 2, slot: slot({ 진행기관: "합성재단", 진행률: "60%", 메모: "합성 메모" }), onChange, autoOpen: true, contractRef: "2026-09-04|합성상사", companyName: "합성상사", savedInstitution: "합성재단", todos: [] }));
    const btn = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text);
    act(() => btn("진행 2 초기화")!.click());
    expect(document.body.textContent).toContain("진행 2번을 초기화할까요?");
    expect(document.body.textContent).toContain("할 일·한 일 기록은 남아요");
    act(() => btn("취소")!.click());
    expect(onChange).not.toHaveBeenCalled();
    act(() => btn("진행 2 초기화")!.click());
    const confirm = [...document.querySelectorAll('[role="alertdialog"] button')].find((b) => b.textContent === "진행 2 초기화") as HTMLButtonElement;
    act(() => confirm.click());
    expect(onChange).toHaveBeenCalledTimes(1);
    const blank = onChange.mock.calls[0]![0];
    expect([blank.진행기관, blank.진행률, blank.메모, blank.승인금액, blank.수납액]).toEqual(["", "", "", 0, 0]);
  });
  it("적힌 게 없는 진행건엔 초기화 버튼이 없다", () => {
    mount(h(PaymentSlotForm, { index: 1, slot: slot(), onChange: vi.fn(), autoOpen: true, contractRef: "2026-09-04|합성상사", companyName: "합성상사", savedInstitution: "", todos: [] }));
    expect([...el!.querySelectorAll("button")].some((b) => b.textContent === "진행 1 초기화")).toBe(false);
  });
  it("100% 미만에는 승인·수납 칸과 입력 버튼이 없다", () => {
    mount(h(PaymentSlotForm, { index: 1, slot: slot({ 진행기관: "합성재단", 진행률: "40%" }), onChange: vi.fn(), autoOpen: true, contractRef: "2026-09-04|합성상사", companyName: "합성상사", savedInstitution: "합성재단", todos: [] }));
    const labels = () => [...el!.querySelectorAll("label")].map((l) => l.textContent?.trim());
    expect(labels()).not.toContain("승인금액 (원)");
    expect(el!.textContent).not.toContain("＋ 승인·수납 적기");
    expect(el!.querySelector("[data-payment-slot-money]")).toBeNull();
  });
  it("100% 미만인 과거 기록은 금액을 지우지 않고 편집만 잠근다", () => {
    const onChange=vi.fn();
    const old=slot({ 진행기관:"합성재단", 진행률:"60%", 승인금액:30_000_000,수납액:10_000 });
    mount(h(PaymentSlotForm, {index:1,slot:old,onChange,autoOpen:true,contractRef:"2026-09-04|합성상사",companyName:"합성상사",savedInstitution:"합성재단",todos:[]}));
    expect(el!.querySelector("[data-payment-slot-money]")).toBeNull();
    expect(el!.textContent).not.toContain("＋ 승인·수납 적기");
    expect(onChange).not.toHaveBeenCalled();
    expect([old.승인금액,old.수납액]).toEqual([30_000_000,10_000]);
  });
  it("제목줄에 진행기관·진행상품, 본문은 승인금액·수납일·수납액 → 메모 → 할 일 → 진행률 순서, 진행도 막대 없음(2026-12-18)", () => {
    mount(h(PaymentSlotForm, { index: 1, slot: slot({ 진행기관: "합성재단", 진행률: "100%" }), onChange: vi.fn(), autoOpen: true, contractRef: "2026-09-04|합성상사", companyName: "합성상사", savedInstitution: "합성재단", todos: [] }));
    expect(el!.querySelector("[data-payment-slot-money]")).toBeNull();
    const open = [...el!.querySelectorAll("button")].find((b) => b.textContent === "＋ 승인·수납 적기")!;
    act(() => open.click());
    const labels = [...el!.querySelectorAll("label")].map((l) => l.textContent?.trim());
    const at = (text: string) => labels.findIndex((l) => l === text);
    expect(at("승인금액 (원)")).toBe(0);
    expect(at("수납일")).toBe(1);
    expect(at("수납액 (원)")).toBe(2);
    expect(at("메모")).toBeGreaterThan(at("수납액 (원)"));
    const head = el!.querySelector("[data-payment-slot-head]")!;
    expect((head.querySelector('[aria-label="진행 1 진행기관"]') as HTMLInputElement).value).toBe("합성재단");
    expect(head.querySelector('[aria-label="진행 1 진행상품"]')).not.toBeNull();
    const todoTitle = el!.querySelector('[aria-label="기록 제목"]')!;
    expect(el!.querySelector("textarea")!.compareDocumentPosition(todoTitle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const progress = [...el!.querySelectorAll("label")].find((l) => l.textContent?.trim() === "진행률")!;
    expect(todoTitle.compareDocumentPosition(progress) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(el!.querySelector('[aria-label^="진행도"]')).toBeNull();
    expect(labels.filter((l) => l === "진행률")).toHaveLength(1);
  });
});

describe("⑥ 할 일 지우기 — 44px 칸 + 5초 되돌리기", () => {
  beforeEach(() => { mocks.remove.mockReset(); });
  const section = (todos: Todo[]) => h(TodoSection, { contractRef: "2026-09-04|합성상사", institutionRef: "합성재단", companyName: "합성상사", todos, slot: 1 });
  const del = () => el!.querySelector<HTMLButtonElement>('[aria-label="기록 삭제"]');
  const toast = () => document.body.querySelector(".app-toast");
  const undoButton = () => [...document.body.querySelectorAll(".app-toast button")].find((b) => b.textContent === "되돌리기") as HTMLButtonElement | undefined;

  it("지우기 버튼은 폰 44px", () => {
    mount(h(TodoRow, { todo: todo(), onToggleDone: vi.fn(), onSaveResult: vi.fn(), onRemove: vi.fn() }));
    expect(del()!.className).toContain("h-11");
    expect(del()!.className).toContain("w-11");
  });

  it("누르면 줄만 숨기고 알림 → 되돌리기면 서버에 안 보낸다", () => {
    vi.useFakeTimers();
    mount(section([todo()]));
    act(() => del()!.click());
    expect(el!.textContent).not.toContain("서류 받기");
    expect(toast()?.textContent).toContain("「서류 받기」 지웠어요");
    act(() => undoButton()!.click());
    expect(el!.textContent).toContain("서류 받기");
    expect(toast()).toBeNull();
    act(() => { vi.advanceTimersByTime(TODO_UNDO_MS + 100); });
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("5초가 지나면 지우고, 그 사이 칸이 닫혀도 지운다", () => {
    vi.useFakeTimers();
    mount(section([todo(), todo({ id: "t2", 제목: "두 번째" })]));
    act(() => del()!.click());
    act(() => { vi.advanceTimersByTime(TODO_UNDO_MS - 1); });
    expect(mocks.remove).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(mocks.remove).toHaveBeenCalledWith({ contractRef: "2026-09-04|합성상사", id: "t1" }, expect.objectContaining({ onError: expect.any(Function) }));
    expect(el!.textContent).not.toContain("서류 받기"); // 목록이 새로 오기 전 깜빡이지 않게 숨긴 채
    expect(toast()).toBeNull();
    act(() => del()!.click()); // 남은 「두 번째」
    act(() => root?.unmount()); root = undefined;
    expect(mocks.remove).toHaveBeenCalledTimes(2);
    expect(mocks.remove.mock.calls[1]![0]).toEqual({ contractRef: "2026-09-04|합성상사", id: "t2" });
  });

  it("서버가 못 지우면 줄을 다시 보이고 알린다", () => {
    vi.useFakeTimers();
    mocks.remove.mockImplementation((_args: unknown, { onError }: { onError: () => void }) => onError());
    mount(section([todo()]));
    act(() => del()!.click());
    act(() => { vi.advanceTimersByTime(TODO_UNDO_MS); });
    expect(el!.textContent).toContain("서류 받기");
    expect(el!.querySelector('[role="alert"]')?.textContent).toContain("지우지 못했어요");
  });
});

describe("간편 기록 — 진행 목록·저장 대상·부분 실패", () => {
  const save = vi.fn(async () => {});
  const screen = (rows: ContractPayment[]) => h(MobileRecord, {
    companies: buildCompanyWorkItems(rows, buildInstitutionWorkItems(rows)),
    todos: [], save, full: vi.fn(), onEditing: vi.fn(), loading: false, summary: null,
  });
  const click = (selector: string) => act(() => el!.querySelector<HTMLButtonElement>(selector)!.click());
  beforeEach(() => {
    save.mockClear(); mocks.create.mockReset();
    vi.stubGlobal("scrollTo", vi.fn());
  });
  it("해지·중도중지·장기 대기는 추천에서 빼고 단기 조건 대기는 유지한다", () => {
    mount(screen([cp({수납2:slot({진행기관:"중지기관",진행률:"중도중지"}),
      수납3:slot({진행기관:"장기기관",진행률:"조건 대기",대기기간:"장기"})}),
      cp({row:4,업체명:"합성해지",해지일:"2026-09-05"}),
      cp({row:5,업체명:"합성단기",수납1:slot({진행기관:"단기기관",진행률:"조건 대기",대기기간:"단기",수납액:50_000})})]));
    expect(el!.querySelectorAll(".work")).toHaveLength(2);
    expect(el!.textContent).toContain("단기기관");
    expect(el!.textContent).not.toMatch(/중지기관|장기기관|합성해지/);
  });
  it("목록을 다시 읽어 같은 행에 다른 계약이 온 경우 원래 초안을 다른 업체에 쓰지 않는다", async () => {
    mount(screen([cp()])); click(".work"); click('[name="finish"]');
    expect(el!.querySelector<HTMLButtonElement>(".prime")!.disabled).toBe(false);
    act(() => root!.render(screen([cp({업체명:"다른합성업체"})])));
    expect(el!.querySelector("h1")!.textContent).toBe("합성상사");
    expect(el!.querySelector<HTMLButtonElement>(".prime")!.disabled).toBe(true);
    expect(save).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("100%에서만 수납을 제안하고 할 일 실패 시 같은 요청으로 할 일만 재시도한다", async () => {
    mocks.create.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({});
    mount(screen([cp()])); click(".work");
    expect(el!.querySelector(".add-receipt")).toBeNull();
    click('[name="finish"]');
    expect(el!.querySelector(".add-receipt")).not.toBeNull();
    click(".add-task");
    const task=el!.querySelector<HTMLInputElement>('[name="todo"]')!;
    act(()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(task,"추가 확인");
      task.dispatchEvent(new Event("input",{bubbles:true}));
    });
    const submit=async()=>act(async()=>{el!.querySelector<HTMLButtonElement>(".prime")!.click();});
    await submit();
    expect(el!.querySelector('[role="alert"]')!.textContent).toContain("할 일만");
    await submit();
    expect(save).toHaveBeenCalledTimes(1);
    expect(mocks.create).toHaveBeenCalledTimes(2);
    expect(mocks.create.mock.calls[1]![0]).toEqual(mocks.create.mock.calls[0]![0]);
    expect(el!.querySelector(".result")!.textContent).toContain("추가 확인");
  });
});
