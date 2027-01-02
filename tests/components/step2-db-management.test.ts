// @vitest-environment jsdom
/** STEP 1.5·2 통합(belie 2026-11-07) → 영업 3단계(2026-12-06 목업): STEP 1 DB관리 = DB생산 + DB 목록(일별 기록이 하던 일은 「오늘 활동」),
 *  일별 기록 탭은 1~2주 혼용 뒤 뺀다(belie 2026-12-07, DAILY_RECORD_TAB_OPEN). DB 전환 전 기수는 일별 기록으로. 합성 값만. */
import * as React from "react";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }), usePathname: () => "/db-sheet" }));
vi.mock("next/link", () => ({ default: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => h("a", { ...p, href }, children) }));

import DbManagementTabs, { DAILY_RECORD_TAB_OPEN } from "@/components/DbManagementTabs";
import { NAV_STEPS } from "@/components/TabBar";
import { DbSheetLoadError, isDbSheetUnsupported } from "@/lib/query/db-sheet-hooks";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
let root: Root | null = null, host: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; push.mockClear(); });

describe("STEP 2 DB관리 탭", () => {
  it("일하는 순서대로 DB생산 · DB 목록, 혼용 기간엔 일별 기록 탭이 맨 뒤에 남음. 지금 화면은 aria-current, 다른 탭은 미저장 확인을 거쳐 이동", () => {
    expect(DAILY_RECORD_TAB_OPEN).toBe(true);
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    const qc = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
    act(() => root!.render(h(QueryClientProvider, { client: qc }, h(DbManagementTabs, { current: "/db-sheet" }))));
    const links = [...host.querySelectorAll("a")];
    expect(links.map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("aria-current")])).toEqual([["DB생산", "/db", null], ["DB 목록", "/db-sheet", "page"], ["일별 기록", "/contact", null]]);
    act(() => links[0]!.click());
    expect(push).toHaveBeenCalledWith("/db");
    act(() => links[1]!.click());
    expect(push).toHaveBeenCalledTimes(1); // 지금 화면은 다시 이동하지 않는다
  });

  it("구매 기록이 빈 매입DB 공급처가 있으면 DB생산 옆에 그 수 — 두 조회가 다 와야 센다", async () => {
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    const qc = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
    let seq = 0;
    const lead = (supplier: string) => ({ id: `lead-${++seq}`, channel: "매입DB", supplier, company: `샘플상사 ${seq}`, date: "2026-11-01", result: "미컨택", stage: "미컨택", funnel: "유입", meetingId: null });
    qc.setQueryData(["db-sheet"], { leads: [lead("샘플디비A"), lead("샘플디비B"), lead("샘플디비B")] });
    act(() => root!.render(h(QueryClientProvider, { client: qc }, h(DbManagementTabs, { current: "/db-sheet" }))));
    expect(host.querySelector('a[href="/db"]')!.textContent).toBe("DB생산"); // 구매목록을 아직 못 읽었으면 숫자 없음
    await act(async () => { qc.setQueryData(["db"], { purchases: [{ 업체명: "샘플디비A", 개당단가: 10_000, 주문개수: 5 }], productions: [], banners: [], leads: [] }); await new Promise((r) => setTimeout(r, 0)); });
    expect(host.querySelector('a[href="/db"]')!.textContent).toBe("DB생산구매 기록이 없는 공급처 1곳");
  });

  it("메뉴(PC 왼쪽·폰 서랍 공용) — STEP 1 은 DB관리, DB생산·DB 목록·옛 일별 기록 주소 어디서든 켜진다", () => {
    expect(NAV_STEPS.map((t) => `${t.step} ${t.label}`)).toEqual(["1 DB관리", "2 일정·계약", "3 실무/수납"]);
    const [one] = NAV_STEPS;
    expect(one!.href).toBe("/db-sheet");
    expect([one!.match("/db-sheet"), one!.match("/contact"), one!.match("/db"), one!.match("/schedule")]).toEqual([true, true, true, false]);
  });

  it("DB 전환 전 기수: 서버 문구가 대시보드 「지원 안 함」 판정과 짝이고, DB 목록 화면은 일별 기록으로 보낸다", () => {
    const service = readFileSync("lib/service/db-sheet.ts", "utf8");
    const message = /new DbSheetUnavailable\("([^"]+)", "unsupported"\)/.exec(service)?.[1];
    expect(message).toBeTruthy();
    expect(isDbSheetUnsupported(new DbSheetLoadError(message!, 503))).toBe(true);
    expect(readFileSync("app/api/db-sheet/route.ts", "utf8")).toContain("code: error.code");
    const page = readFileSync("app/(app)/db-sheet/page.tsx", "utf8");
    expect(page).toMatch(/errorCode==='unsupported'\)router\.replace\('\/contact'\)/);
    // 옮겨 갈 때 「저장하지 않은 변경」을 묻지 않는다 — 묻는 것은 저장하지 못한 업체(failed)뿐이고, 불러오기 실패는 거기 들지 않는다(db-sheet-store 시험).
    expect(readFileSync("app/(app)/db-sheet/_components/use-db-sheet.ts", "utf8")).toContain("const blocking = state.failed.length > 0;");
  });

  it("일별 기록 주소: 혼용 기간엔 그대로 보이고 탭도 붙는다. 빼는 날(false)부터 DB 목록이 있으면 DB 목록으로(?date= → ?day=)", () => {
    const page = readFileSync("app/(app)/contact/page.tsx", "utf8");
    const gate = readFileSync("app/(app)/contact/_lib/use-daily-record-gate.ts", "utf8");
    expect(page).toContain("return useDailyRecordGate() ? <DailyRecordPage /> : null;");
    expect(gate).toContain("const forward = !DAILY_RECORD_TAB_OPEN && !!dbSheet.data;");
    expect(gate).toContain("if (DAILY_RECORD_TAB_OPEN) return true;");
    expect(gate).toMatch(/router\.replace\(d && isValidISODate\(d\) \? `\/db-sheet\?day=\$\{d\}` : "\/db-sheet"\)/);
    expect(page).toContain('pageNavigation={DAILY_RECORD_TAB_OPEN ? <DbManagementTabs current="/contact" /> : undefined}');
  });

  it("빼는 날을 정할 근거 — 숫자 저장 이벤트에 어느 화면에서 저장했는지 붙는다(같은 저장 주소)", () => {
    expect(readFileSync("lib/query/contact-hooks.ts", "utf8")).toMatch(/track\(EVENTS\.METRICS_SAVED, \{\s+channel_count: [^\n]+\n\s+source: opts\?\.source,/);
    expect(readFileSync("app/(app)/contact/page.tsx", "utf8")).toContain('useSaveMetrics({ silent: true, source: "daily-record" })');
    expect(readFileSync("app/(app)/db-sheet/_components/TodayActivity.tsx", "utf8")).toContain('useSaveMetrics({ silent: true, source: "today-activity" })');
  });

  it("「＋ DB 추가」 바로 옆 「DB생산」 — DB생산으로 이동, 빈 공급처 수는 탭 배지와 같은 수(belie 2026-12-07)", () => {
    const page = readFileSync("app/(app)/db-sheet/page.tsx", "utf8");
    expect(page).toContain("const missingBuy=useMissingPurchase();");
    const make = page.indexOf('className="sheet-btn sheet-make-btn"');
    const add = page.indexOf('className="sheet-btn primary" aria-label="DB 추가"');
    expect(make).toBeGreaterThan(-1);
    expect(add).toBeGreaterThan(make);
    const btn = page.slice(make, add);
    expect(btn).toContain("onClick={()=>router.push('/db')}");
    expect(btn).toContain("DB생산");
    expect(btn.endsWith("</button><button ")).toBe(true); // 사이에 다른 단추 없이 바로 옆
    expect(btn.match(/<button /g)).toHaveLength(1);
    // 폰은 둥근 아이콘 단추 대신 글자 알약(아이콘만이면 못 알아본다)
    expect(readFileSync("app/(app)/db-sheet/compact.css", "utf8")).toMatch(/\.sheet-add-actions \.sheet-make-btn \.sheet-toolbar-pill\{display:inline-flex/);
  });

  it("사이드탭엔 비서 사서함이 없다 — 이름 줄에 두면 이름이 잘리고, 하루요약은 「오늘 챙길 일」과 같은 목록이라(belie 2026-12-07). 알림·계정 메뉴로 연다", () => {
    expect(readFileSync("components/desktop/SideIdentity.tsx", "utf8")).not.toContain("InboxCount");
    expect(readFileSync("components/desktop/DesktopNav.tsx", "utf8")).not.toContain("/inbox");
    expect(readFileSync("components/TopHeader.tsx", "utf8")).toMatch(/\{ownPush && \(\s+<Link\s+href="\/inbox"/); // 계정 메뉴 입구는 그대로
  });
});
