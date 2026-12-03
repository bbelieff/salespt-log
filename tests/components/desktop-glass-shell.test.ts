/**
 * Desktop glass polish (desktop-glass-polish-existing-20260925) — DOM + scope tests.
 *
 * Source-level desktop-nav.test.ts already pins the CSS-split contract
 * (hidden/pc:flex, NAV_STEPS SSOT, guarded routing, no width branching).
 * Here we render the REAL components (jsdom) and assert behavior:
 *   ① sidebar root carries the desktop-nav glass scope class
 *   ② Drive resource: linked/legacy → external folder link; missing/error →
 *      guarded /payment#drive-link (existing DriveLinkBar connect UI)
 *   ③ folder id is URL-encoded; admin item keeps the useMe-only guard
 *   ④ WeeklyGoalPage STUDENT mode reuses the same desktop shell/sidebar,
 *      trainer assist view stays single-column, no mobile TabBar is added
 *   ⑤ globals.css glass stays scoped: >=1024px + inside .desktop-shell,
 *      @supports fallback + reduced-transparency, no global paint rules
 */
 // @vitest-environment jsdom
import * as React from "react";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
vi.stubGlobal("React", React);

const state = vi.hoisted(() => ({
  pathname: "/dashboard",
  me: {} as Record<string, unknown>,
  pushes: [] as string[],
}));

vi.mock("next/link", () => ({
  default: (props: React.ComponentProps<"a">) => React.createElement("a", props),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => state.pathname,
  useRouter: () => ({
    push: (href: string) => {
      state.pushes.push(href);
    },
    replace: (href: string) => {
      state.pushes.push(href);
    },
    prefetch: () => {},
  }),
}));
vi.mock("next-auth/react", () => ({ signOut: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: { canStudent: false, canTrainer: false } }),
}));
vi.mock("@/query/me-hook", () => ({ useMe: () => ({ data: state.me }) }));
vi.mock("@/query/announcements-hook", () => ({
  useAnnouncements: () => ({ data: null }),
}));
vi.mock("@/config", () => ({ guideUrl: () => "" }));
vi.mock("@/analytics", () => ({
  identifyUser: vi.fn(),
  resetUser: vi.fn(),
  markInternal: vi.fn(),
  clearInternal: vi.fn(),
}));
vi.mock("@/components/announcements/AnnouncementsGate", () => ({
  ANNOUNCEMENTS_SEEN_EVENT: "synthetic-news",
  hasUnseenUpdates: () => false,
}));
vi.mock("@/components/weekly-goals/client", () => ({
  useGoalView: () => ({ isPending: true }),
  goalAccessDenied: () => false,
}));
vi.mock("@/components/weekly-goals/WeeklyGoalEditor", () => ({
  default: () => null,
}));

import DesktopNav from "@/components/desktop/DesktopNav";
import { setMobileNavOpen } from "@/components/desktop/mobile-nav";
import WeeklyGoalPage from "@/components/weekly-goals/WeeklyGoalPage";
import { SALESPT_CAFE_URL, WORK_MANUAL_URL } from "@/config/links";

const host = document.createElement("div");
document.body.append(host);
let root = createRoot(host);

beforeEach(() => {
  state.pathname = "/dashboard";
  state.me = {};
  state.pushes = [];
  localStorage.removeItem("salespt:desktop-nav:collapsed");
});
afterEach(() => {
  act(() => root.unmount());
  host.innerHTML = "";
  root = createRoot(host);
});

function render(el: React.ReactElement) {
  act(() => root.render(el));
}

function driveAnchor(): Element | null {
  const all = Array.from(host.querySelectorAll('nav[aria-label="주 메뉴"] a'));
  return all.find((a) => (a.textContent ?? "").startsWith("구글드라이브")) ?? null;
}

describe("① sidebar root — glass scope class, CSS-split display", () => {
  it("carries desktop-nav and stays hidden below pc", () => {
    state.me = { feedbackFolderId: "abc", driveLinkStatus: "ok" };
    render(createElement(DesktopNav));
    const nav = host.querySelector('nav[aria-label="주 메뉴"]');
    expect(nav).not.toBeNull();
    const tokens = (nav!.getAttribute("class") ?? "").split(/\s+/);
    expect(tokens).toContain("desktop-nav");
    // 1024px 미만: 닫힌 서랍은 화면 밖·안 보임(2026-11-07 ADR-0036). PC: 붙은 사이드탭.
    expect(tokens).toEqual(expect.arrayContaining(["fixed", "invisible", "-translate-x-full", "pc:sticky", "pc:translate-x-0", "pc:visible"]));
    expect(nav!.getAttribute("data-open")).toBe("false");
  });

  it("서랍: 열면 덮개와 함께 보이고, 덮개·Esc·닫기 버튼으로 닫힌다", async () => {
    state.me = { feedbackFolderId: "abc", driveLinkStatus: "ok" };
    render(createElement(DesktopNav));
    const nav = () => host.querySelector('nav[aria-label="주 메뉴"]')!;
    act(() => setMobileNavOpen(true));
    expect(nav().getAttribute("data-open")).toBe("true");
    expect(nav().getAttribute("class")).toContain("translate-x-0");
    expect(nav().getAttribute("class")).not.toContain("invisible");
    expect(nav().getAttribute("data-collapsed")).toBe("false");
    await act(async () => { await new Promise((r) => requestAnimationFrame(() => r(null))); });
    expect(document.activeElement?.getAttribute("aria-label")).toBe("메뉴 닫기");
    act(() => (host.querySelector(".app-nav-scrim") as HTMLElement).click());
    expect(nav().getAttribute("data-open")).toBe("false");
    act(() => setMobileNavOpen(true));
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(nav().getAttribute("data-open")).toBe("false");
    act(() => setMobileNavOpen(true));
    act(() => (host.querySelector('button[aria-label="메뉴 닫기"]') as HTMLElement).click());
    expect(nav().getAttribute("data-open")).toBe("false");
    expect(host.querySelector(".app-nav-scrim")).toBeNull();
  });
});

describe("② Drive resource — linked vs fallback", () => {
  it("status ok + folder → external Drive link, no connect badge", () => {
    state.me = { feedbackFolderId: "abc123", driveLinkStatus: "ok" };
    render(createElement(DesktopNav));
    const a = driveAnchor()!;
    expect(a.getAttribute("href")).toBe("https://drive.google.com/drive/folders/abc123");
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toContain("noopener");
    expect(host.textContent).not.toContain("연결 필요");
  });

  it("legacy unset status + folder → still linked (good links never break)", () => {
    state.me = { feedbackFolderId: "legacy-folder" };
    render(createElement(DesktopNav));
    const a = driveAnchor()!;
    expect(a.getAttribute("href")).toBe("https://drive.google.com/drive/folders/legacy-folder");
    expect(a.getAttribute("target")).toBe("_blank");
    expect(host.textContent).not.toContain("연결 필요");
  });

  it("explicit error status → guarded /payment#drive-link fallback, click pushes it", () => {
    state.me = { feedbackFolderId: "stale-folder", driveLinkStatus: "error" };
    render(createElement(DesktopNav));
    const a = driveAnchor()!;
    expect(a.getAttribute("href")).toBe("/payment#drive-link");
    expect(a.getAttribute("aria-label")).toBe("구글드라이브 — 연결 필요");
    expect(a.textContent).toContain("연결 필요");
    act(() => {
      a.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    // SideLink goes through the guarded router, not a raw anchor jump.
    expect(state.pushes).toEqual(["/payment#drive-link"]);
  });

  it("missing folder → same /payment#drive-link fallback", () => {
    state.me = { driveLinkStatus: "" };
    render(createElement(DesktopNav));
    const a = driveAnchor()!;
    expect(a.getAttribute("href")).toBe("/payment#drive-link");
    expect(a.textContent).toContain("연결 필요");
  });

  it("folder id is URL-encoded in the external link", () => {
    state.me = { feedbackFolderId: "a/b?c=d e", driveLinkStatus: "ok" };
    render(createElement(DesktopNav));
    const a = driveAnchor()!;
    expect(a.getAttribute("href")).toBe(
      `https://drive.google.com/drive/folders/${encodeURIComponent("a/b?c=d e")}`,
    );
  });
});

describe("③ admin item + payment sub-tab routing preserved", () => {
  it("shows 관리자 only for useMe-provided admin signals", () => {
    state.me = {};
    render(createElement(DesktopNav));
    expect(host.querySelector('a[aria-label="관리자"]')).toBeNull();

    state.me = { isAdmin: true };
    render(createElement(DesktopNav));
    expect(host.querySelector('a[aria-label="관리자"]')!.getAttribute("href")).toBe("/admin");

    state.me = { sessionRole: "admin" };
    render(createElement(DesktopNav));
    expect(host.querySelector('a[aria-label="관리자"]')).not.toBeNull();
  });

  it("keeps manual/news routing: news is internal, manual is the only new tab", () => {
    state.pathname = "/payment/news";
    state.me = { feedbackFolderId: "abc", driveLinkStatus: "ok" };
    render(createElement(DesktopNav));
    const news = host.querySelector('a[href="/payment/news"]')!;
    expect(news.getAttribute("target")).toBeNull();
    expect(news.getAttribute("aria-current")).toBe("page");
    const manual = host.querySelector(`a[href="${WORK_MANUAL_URL}"]`)!;
    expect(manual.getAttribute("target")).toBe("_blank");
    expect(manual.getAttribute("aria-label")).toBe("업무매뉴얼 (새 탭에서 열림)");
  });
});

describe("PC 사이드탭 계층과 축소 모드", () => {
  it("대시보드 다음 캘린더·주간목표, 4단계 다음 업무도구 순서로 이동할 수 있다", () => {
    render(createElement(DesktopNav));
    const nav = host.querySelector('nav[aria-label="주 메뉴"]')!;
    const links = Array.from(nav.querySelectorAll("a"));
    const labels = links.map((link) => link.getAttribute("aria-label"));
    // 주간목표는 캘린더 바로 아래(belie 2026-10-09).
    expect(labels.slice(0, 7)).toEqual([
      "대시보드", "캘린더", "주간목표", "STEP 1 DB생산", "STEP 2 DB관리",
      "STEP 3 일정·계약", "STEP 4 실무/수납",
    ]);
    expect(links[2]!.getAttribute("href")).toBe("/weekly-goals");
    const tools = nav.querySelector('section[aria-label="업무도구"]')!;
    // 메인은 영업 4단계(belie 2026-12-04) — 단계는 판 하나에 큰 행, 업무도구는 바탕 없는 조용한 목록.
    const stepPanel = nav.querySelector("[data-step-panel]")!;
    expect(stepPanel.className).toContain("rounded-xl");
    expect(stepPanel.querySelectorAll('a[aria-label^="STEP "]')).toHaveLength(4);
    expect(stepPanel.querySelector("a")!.className).toContain("min-h-12");
    expect(tools.className).not.toContain("bg-slate-200/65");
    // 맨 앞 = 「업무도구」 제목 줄(안내 페이지, belie 2026-12-03).
    expect(Array.from(tools.querySelectorAll("a")).map((link) => link.getAttribute("href"))).toEqual([
      "/work-tools", "/work-tools/research", "/payment/news", "/work-tools/simple-auth", "/work-tools/cert-docs", "/work-tools/business-plan", "/payment#drive-link", "/training-log", WORK_MANUAL_URL, SALESPT_CAFE_URL,
    ]);
    // 쓰는 때 순서 묶음(belie 2026-12-03) — 안내 페이지와 같은 이름.
    expect(Array.from(tools.querySelectorAll("[data-tool-group]")).map((group) => group.getAttribute("aria-label"))).toEqual(["미팅 전 준비", "계약 후 실무", "배우고 묻기"]);
    // 묶음 칩 색 = 안내 페이지 아이콘 판 색(준비 파랑·실무 초록·배우기 주황).
    // 묶음 색 = 쓰는 영업 단계 색(준비 보라 = STEP 3 · 실무 빨강 = STEP 4 · 배우기 주황), 안내 페이지 아이콘 판과 같은 색.
    expect(Array.from(tools.querySelectorAll("[data-tool-group] button > span[aria-hidden]")).map((dot) => dot.className.match(/bg-(\w+)-500/)?.[1])).toEqual(["violet", "rose", "amber"]);
    // 펼친 묶음(지금 도구가 든 묶음 포함)은 같은 색 띠로 영역을 나눈다.
    expect(Array.from(tools.querySelectorAll('[data-tool-group="practice"] a')).map((link) => link.getAttribute("aria-label"))).toEqual(["공동인증 서류 조회", "사업계획서 작성도구", "구글드라이브 — 연결 필요"]);
    // 간편인증 = 미팅 전 준비, 공동인증 = 계약 후 실무 — 한 화면이지만 사이드바에서는 따로(belie 2026-12-04).
    expect(Array.from(tools.querySelectorAll('[data-tool-group="prepare"] a')).map((link) => link.getAttribute("aria-label"))).toEqual(["맞춤검색엔진", "정책자금뉴스", "간편인증 서류 조회"]);
  });

  it("업무도구 묶음은 기본 닫힘 — 지금 보는 도구가 든 묶음은 열리고, 눌러 연 묶음은 기억한다", () => {
    localStorage.removeItem("salespt:desktop-nav:tool-groups");
    state.pathname = "/work-tools/cert-docs";
    render(createElement(DesktopNav));
    const list = (id: string) => ({ get hidden() { return host!.querySelector<HTMLElement>(`#nav-tools-${id}`)!.dataset.open !== "true"; } });
    const btn = (label: string) => host.querySelector<HTMLButtonElement>(`[data-tool-group][aria-label="${label}"] button`)!;
    expect(list("prepare").hidden).toBe(true);
    expect(list("practice").hidden).toBe(false);
    expect(btn("계약 후 실무").getAttribute("aria-expanded")).toBe("true");
    expect(btn("미팅 전 준비").getAttribute("aria-expanded")).toBe("false");
    act(() => btn("미팅 전 준비").click());
    expect(list("prepare").hidden).toBe(false);
    expect(JSON.parse(localStorage.getItem("salespt:desktop-nav:tool-groups")!)).toEqual(["prepare"]);
    act(() => root.unmount());
    root = createRoot(host);
    state.pathname = "/dashboard";
    render(createElement(DesktopNav));
    expect(list("prepare").hidden).toBe(false);
    expect(list("learn").hidden).toBe(true);
    // 닫힌 묶음은 키보드·화면낭독기에서도 빠진다.
    expect(host.querySelector("#nav-tools-learn")!.hasAttribute("inert")).toBe(true);
  });

  it("PC 마우스를 업무도구에 잠시 올리면 세 묶음이 펼쳐지고, 벗어나면 다시 접힌다", () => {
    vi.useFakeTimers();
    try {
      localStorage.removeItem("salespt:desktop-nav:tool-groups");
      state.pathname = "/dashboard";
      render(createElement(DesktopNav));
      const section = host.querySelector<HTMLElement>('section[aria-label="업무도구"]')!;
      const opened = () => ["prepare", "practice", "learn"].map(id => host.querySelector<HTMLElement>(`#nav-tools-${id}`)!.dataset.open);
      expect(opened()).toEqual(["false", "false", "false"]);
      const pointer = (type: string) => { const ev = new MouseEvent(type, { bubbles: type !== "pointerenter" && type !== "pointerleave" }); Object.defineProperty(ev, "pointerType", { value: "mouse" }); section.dispatchEvent(ev); };
      act(() => { pointer("pointerover"); pointer("pointerenter"); vi.advanceTimersByTime(100); });
      expect(opened()).toEqual(["false", "false", "false"]);
      act(() => { vi.advanceTimersByTime(60); });
      expect(opened()).toEqual(["true", "true", "true"]);
      expect(Array.from(section.querySelectorAll<HTMLElement>("[data-tool-group]")).map(g => g.className.match(/bg-(\w+)-50/)?.[1])).toEqual(["violet", "rose", "amber"]);
      act(() => { pointer("pointerout"); pointer("pointerleave"); vi.advanceTimersByTime(310); });
      expect(opened()).toEqual(["false", "false", "false"]);
    } finally { vi.useRealTimers(); }
  });

  it("축소 시 단계 숫자와 전체 접근성 이름을 유지하고 다시 열어도 축소 상태를 복원한다", () => {
    render(createElement(DesktopNav));
    const nav = host.querySelector('nav[aria-label="주 메뉴"]')!;
    act(() => {
      (nav.querySelector('button[aria-label="사이드탭 축소하기"]') as HTMLButtonElement).click();
    });
    expect(nav.getAttribute("data-collapsed")).toBe("true");
    expect(localStorage.getItem("salespt:desktop-nav:collapsed")).toBe("1");
    const steps = Array.from(nav.querySelectorAll('a[aria-label^="STEP "]'));
    expect(steps.map((link) => link.getAttribute("aria-label"))).toEqual([
      "STEP 1 DB생산", "STEP 2 DB관리", "STEP 3 일정·계약", "STEP 4 실무/수납",
    ]);
    expect(steps.map((link) => link.textContent?.trim())).toEqual(["1", "2", "3", "4"]);
    expect(nav.querySelector('section[aria-label="업무도구"] a[title="업무매뉴얼 (새 탭)"]')).not.toBeNull();

    act(() => root.unmount());
    root = createRoot(host);
    render(createElement(DesktopNav));
    expect(host.querySelector('nav[aria-label="주 메뉴"]')?.getAttribute("data-collapsed")).toBe("true");
    act(() => {
      (host.querySelector('button[aria-label="사이드탭 펼치기"]') as HTMLButtonElement).click();
    });
    expect(localStorage.getItem("salespt:desktop-nav:collapsed")).toBe("0");
  });
});

describe("④ WeeklyGoalPage — student shell reuses DesktopNav, trainer view does not", () => {
  const studentProps = { student: "", date: "", week: "", trainer: false };

  it("STUDENT mode renders the same sidebar shell and no mobile TabBar", () => {
    state.me = { feedbackFolderId: "abc", driveLinkStatus: "ok" };
    render(createElement(WeeklyGoalPage, studentProps));
    expect(host.querySelector(".desktop-shell")).not.toBeNull();
    expect(host.querySelector('nav[aria-label="주 메뉴"]')).not.toBeNull();
    expect(host.querySelector('nav[aria-label="업무 단계 내비게이션"]')).toBeNull();
    expect(host.querySelector("header")).not.toBeNull();
    expect(host.querySelector(".weeklygoal-main")).not.toBeNull();
    expect(host.textContent).toContain("목표를 불러오는 중");
  });

  it("trainer assist view stays single-column with no sidebar", () => {
    render(
      createElement(WeeklyGoalPage, { ...studentProps, student: "a@b.c", trainer: true }),
    );
    expect(host.querySelector(".desktop-shell")).toBeNull();
    expect(host.querySelector('nav[aria-label="주 메뉴"]')).toBeNull();
    expect(host.querySelector("header")).not.toBeNull();
  });

  it("sidebar moves go through the wrapping DirtyProvider (no parallel provider)", () => {
    // Functional proof: the student shell renders sidebar + content inside one
    // live provider, so a sidebar click is guarded-navigated, not a raw jump.
    state.me = {};
    render(createElement(WeeklyGoalPage, studentProps));
    const nav = host.querySelector('nav[aria-label="주 메뉴"]')!;
    const fallback = Array.from(nav.querySelectorAll("a")).find((a) =>
      (a.textContent ?? "").startsWith("구글드라이브"),
    )!;
    expect(fallback.getAttribute("href")).toBe("/payment#drive-link");
    act(() => {
      fallback.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    expect(state.pushes).toEqual(["/payment#drive-link"]);
    // Structural proof: trainer/student branches each wrap in exactly one
    // provider — never nested, never a second parallel context.
    const src = readFileSync("components/weekly-goals/WeeklyGoalPage.tsx", "utf8");
    const tags = src.match(/<\/?DirtyProvider>/g) ?? [];
    let depth = 0;
    for (const tag of tags) {
      depth += tag === "<DirtyProvider>" ? 1 : -1;
      expect(depth).toBeLessThanOrEqual(1);
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
    expect(tags.filter((t) => t === "<DirtyProvider>")).toHaveLength(2);
  });
});

describe("⑤ glass CSS stays scoped — desktop shell only, with fallback", () => {
  const css = readFileSync("app/globals.css", "utf8");
  // Strip comments — prose may name tokens/prefixes; only rules count.
  // (The slice starts mid-header-comment, so first drop through its closer.)
  const glass = css
    .slice(css.indexOf("Desktop glass shell"))
    .replace(/^[\s\S]*?\*\//, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");

  it("paints only inside .desktop-shell at >=1024px", () => {
    expect(glass).toContain("@media (min-width: 1024px)");
    expect(glass).toContain(".desktop-shell .desktop-nav");
    expect(glass).toContain(".desktop-shell .desktop-glass-header");
    expect(glass).toContain("width: 224px");
    // Every rule selector in the block is scoped under .desktop-shell.
    const selectors = glass
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.endsWith("{") && !line.startsWith("@"));
    expect(selectors.length).toBeGreaterThan(0);
    for (const sel of selectors) expect(sel.startsWith(".desktop-shell")).toBe(true);
    // No phone-prefix utilities in the new rules (sm/md/lg/xl are phone widths).
    expect(glass).not.toMatch(/[\s("'](sm|md|lg|xl):/);
  });

  it("uses @supports fallback and reduced-transparency flat paint", () => {
    expect(glass).toContain("@supports");
    expect(glass).toContain("rgb(255 255 255 / 55%)");
    expect(glass).toContain("blur(24px) saturate(150%)");
    expect(glass).toContain("prefers-reduced-transparency");
  });

  it("never force-paints generic surfaces or traps modals", () => {
    expect(glass).not.toMatch(/\.bg-white\s*\{/);
    // Bare `main` element selector (not `.weeklygoal-main` etc.).
    expect(glass).not.toMatch(/(^|[\s,}])main\s*\{/m);
    // No backdrop-filter/transform on the shell itself or content — modals stay safe.
    expect(glass).not.toMatch(/\.desktop-shell\s*\{[^}]*backdrop-filter/);
    expect(glass).not.toMatch(/\.desktop-shell\s*\{[^}]*transform/);
    expect(glass).not.toMatch(/\.weeklygoal-main\s*\{[^}]*backdrop-filter/);
  });

  it("DriveLinkBar exposes the #drive-link anchor with sticky offset", () => {
    const bar = readFileSync("app/(app)/payment/_components/DriveLinkBar.tsx", "utf8");
    expect(bar).toContain('id="drive-link"');
    expect(bar).toContain("scroll-mt-");
    expect(bar).not.toContain("pluuug.com");
    expect(bar).not.toContain("플러그 바로가기");
  });
});
