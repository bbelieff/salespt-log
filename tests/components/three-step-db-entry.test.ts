// @vitest-environment jsdom
/**
 * 3STEP 목업(2026-12-06) — 입력 자리 하나로 모으기. 합성값만.
 *  - 콜·지·기·소 영업기회는 DB 목록에서만 등록: DB생산은 안내 + 옛 기록 보기 전용.
 *  - 미팅은 DB 목록에서만 잡기. 일별 기록 탭은 「오늘 활동」으로 흡수하되 1~2주 혼용 뒤 뺀다(belie 2026-12-07):
 *    혼용 기간엔 DB 목록 계정도 일별 기록이 그대로 열리고, 그날 「오늘 활동」으로 가는 길이 붙는다.
 *  - DB 목록을 쓰지 않는 기수(503)는 둘 다 예전 입력 그대로.
 *  - DB생산 매입DB 아래 「공급처별 비용」.
 */
import * as React from "react";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DbPage from "@/app/(app)/db/page";
import ContactPage from "@/app/(app)/contact/page";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import DirtyProvider from "@/components/DirtyGuard";
import { DbSheetLeadInput, type DbSheetLead } from "@/types/db-sheet";
Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
const mocks = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), book: { purchases: [] as unknown[], productions: [], banners: [], leads: [] as unknown[] } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push, replace: mocks.replace }) }));
vi.mock("next/link", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/components/TopHeader", () => ({ default: () => null }));
vi.mock("@/components/weekly-goals/WeeklyGoalSummary", () => ({ default: () => null }));
vi.mock("@/app/(app)/db/_components/DbNudgeBanner", () => ({ default: () => null }));
vi.mock("@/components/onboarding/FirstStepTourOffer", () => ({ default: () => null }));
vi.mock("@/app/(app)/contact/_components/RecordMoveModal", () => ({ default: () => null }));
vi.mock("@/query/db-hooks", () => ({
  useDBOverview: () => ({ data: mocks.book, isLoading: false }),
  useLeadCandidates: () => ({ data: [] }),
  useAppendDB: () => ({ mutateAsync: vi.fn() }),
  usePatchDB: () => ({ mutateAsync: vi.fn() }), useRemoveDB: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/query/contact-hooks", () => ({
  useDay: (date: string) => ({ data: { date, courseStart: "2026-09-04", channels: Object.fromEntries(["매입DB", "직접생산", "현수막", "콜·지·기·소"].map(c => [c, { production: 0, inflow: 2, contactProgress: 1, meetingReservation: 0 }])), meetings: [], inflowWaitBase: 100, bannerStockBase: 10 } }),
  useMeetingScheduleWeeks: () => [], useWeekMeetings: () => ({ data: undefined }), useSaveMetrics: () => ({ mutateAsync: vi.fn() }),
  useAppendMeeting: () => ({ mutateAsync: vi.fn() }), usePatchMeeting: () => ({ mutateAsync: vi.fn() }),
  useMoveDailyMetrics: () => ({ mutateAsync: vi.fn() }), useRemoveMeeting: () => ({ mutateAsync: vi.fn() }),
}));

let seq = 0;
function lead(supplier: string, funnel: "유입" | "미팅" | "계약"): DbSheetLead {
  seq += 1;
  const id = `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`;
  return { ...DbSheetLeadInput.parse({ id, supplier, date: "2026-10-05", channel: "매입DB", company: `샘플상사 ${seq}` }), revision: 1, result: "미컨택", first: "", stage: "미컨택", meetingId: null, funnel };
}

let root: Root, el: HTMLDivElement, queryClient: QueryClient;
beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  mocks.book = { purchases: [], productions: [], banners: [], leads: [] };
  vi.clearAllMocks(); globalThis.localStorage?.clear(); sessionStorage.clear(); history.replaceState({}, "", "/");
  el = document.createElement("div"); document.body.append(el); root = createRoot(el);
});
afterEach(() => { act(() => root.unmount()); queryClient.clear(); el.remove(); vi.unstubAllGlobals(); });
function render(page: React.ReactNode) { act(() => root.render(h(QueryClientProvider, { client: queryClient }, h(DirtyProvider, null, page)))); }
const buttons = () => [...el.querySelectorAll("button")].filter(b => !b.closest("[hidden]"));
const button = (text: string) => { const b = buttons().find(x => x.textContent?.trim() === text); if (!b) throw Error(`Missing ${text}`); return b; };
const click = (b: HTMLElement) => act(() => b.click());
/** DB 목록을 쓰지 않는 기수 — GET /api/db-sheet 503(lib/query/db-sheet-hooks isDbSheetUnsupported 문구). */
async function legacyCohort() {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "이 계정은 DB 목록을 쓰지 않아요" }), { status: 503 })));
}
/** 503 응답이 캐시에 오류로 앉을 때까지. */
const settle = () => act(async () => {
  await vi.waitFor(() => { if (!queryClient.getQueryState(["db-sheet"])?.error) throw new Error("db-sheet 응답 대기"); });
});

describe("콜·지·기·소 영업기회는 DB 목록에서만 등록", () => {
  it("DB생산은 DB 목록 등록 안내만, 옛 영업기회는 보기 전용", () => {
    queryClient.setQueryData(["db-sheet"], { leads: [] });
    mocks.book.leads = [{ row: 2, 구분: "콜드콜", 접수일: "2026-10-01", 대표자명: "김가상", 업체명: "샘플상사", 소개처: "", 연락처: "", 조건: "" }];
    render(h(DbPage)); click(button("콜·지·기·소"));
    expect(el.textContent).toContain("영업기회는 DB 목록에 등록해요");
    expect(buttons().some(b => b.textContent?.includes("영업기회 추가"))).toBe(false);
    expect(el.querySelector('[data-first-steps="db-add-form"]')).toBeNull();
    expect(el.textContent).toContain("보기 전용");
    expect(el.textContent).toContain("샘플상사");
    expect(el.querySelector('[role="button"][aria-expanded]')).toBeNull(); // 펼쳐 고치는 줄이 없다
    click(button("DB 목록에 등록"));
    expect(mocks.push).toHaveBeenCalledWith(`/db-sheet?add=${encodeURIComponent("콜·지·기·소")}`);
  });

  it("DB 목록을 쓰지 않는 기수는 예전 추가 그대로", async () => {
    await legacyCohort();
    render(h(DbPage)); click(button("콜·지·기·소")); await settle();
    // 예전 입력 그대로 — 추가 칸(또는 「+ 영업기회 추가」)이 있다.
    expect(el.textContent).toContain("영업기회 추가");
    expect(el.textContent).not.toContain("DB 목록에 등록해요");
  });
});

describe("미팅은 DB 목록에서만 잡기", () => {
  it("혼용 기간(belie 2026-12-07): DB 목록 계정도 일별 기록을 그대로 쓴다 — 넘기지 않고, 미팅예약은 숫자만, 그날 「오늘 활동」으로 여는 길", () => {
    queryClient.setQueryData(["db-sheet"], { leads: [] });
    history.replaceState({}, "", "/contact?date=2026-10-05&channel=매입DB");
    render(h(ContactPage));
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(el.querySelector('[aria-label="컨택완료 증가"]')).not.toBeNull();
    expect(el.querySelector('[aria-label="미팅예약 증가"]')).toBeNull();
    click(button("오늘 활동에서 열기"));
    expect(mocks.push).toHaveBeenCalledWith(expect.stringMatching(/^\/db-sheet\?day=\d{4}-\d{2}-\d{2}$/));
  });

  it("DB 목록을 쓰지 않는 기수는 예전처럼 ＋로 잡고, 「오늘 활동」 길은 없다", async () => {
    await legacyCohort();
    render(h(ContactPage)); await settle();
    expect(el.querySelector('[aria-label="미팅예약 증가"]')).not.toBeNull();
    expect(el.textContent).not.toContain("DB 목록에서 잡기");
    expect(el.textContent).not.toContain("오늘 활동에서 열기");
  });
});

describe("DB생산 매입DB 「공급처별 비용」", () => {
  it("구매목록과 DB 목록을 공급처로 이어 구매비·DB·미팅·계약·단가를 보인다", () => {
    queryClient.setQueryData(["db-sheet"], { leads: [lead("샘플디비A", "미팅"), lead("샘플디비A", "계약"), lead("샘플디비A", "유입")] });
    mocks.book.purchases = [{ row: 2, 구매일: "2026-10-01", 업체명: "샘플디비A", 개당단가: 10_000, 주문개수: 30, 주문금액: 300_000, 기타: "", 부가세여부: false }];
    render(h(DbPage)); click(button("매입DB"));
    const panel = el.querySelector('[data-testid="supplier-cost"]')!;
    expect(panel).not.toBeNull();
    expect(panel.textContent).toContain("부가세 제외 · 전체 기간");
    const cells = [...panel.querySelectorAll("tbody tr")].map(tr => [...tr.children].map(c => c.textContent?.trim()));
    // 미팅·계약 밑은 앞 단계에서 넘어간 비율(DB 3 → 미팅 2 = 67%, 미팅 2 → 계약 1 = 50%).
    expect(cells).toEqual([["샘플디비A구매 30건", "300,000원", "3", "2DB의 67%", "1미팅의 50%", "100,000원", "150,000원", "300,000원"]]);
    expect(panel.querySelector("thead")!.textContent).toContain("쓴 돈얻은 것1건에 든 돈");
  });

  it("DB 목록을 쓰지 않는 기수는 판을 그리지 않는다", async () => {
    await legacyCohort();
    mocks.book.purchases = [{ row: 2, 구매일: "2026-10-01", 업체명: "샘플디비A", 개당단가: 10_000, 주문개수: 30 }];
    render(h(DbPage)); click(button("매입DB")); await settle();
    expect(el.querySelector('[data-testid="supplier-cost"]')).toBeNull();
  });
});
