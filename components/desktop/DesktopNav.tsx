/**
 * DesktopNav — 좌측 사이드탭. pc(1024px+)는 본문을 밀고 붙어 있고(접기·펼치기),
 * 1024px 미만은 하단 탭 대신 본문을 덮는 서랍(2026-11-07 belie) — 닫혀 있으면 화면 밖에 숨고,
 * 페이지 배너 왼쪽 메뉴 버튼(TopHeader)으로 연다. 분기는 CSS(`pc:`)로만 가른다 — JS 로 폭을 재서
 * 렌더를 가르지 않는다(hydration 깨짐 방지, SPEC §1). 열림 상태는 mobile-nav.ts.
 * 영업 4단계 정의는 TabBar.NAV_STEPS 단일 원천(두 벌 금지).
 * 앱 내부 이동은 useGuardedRouter 경유 — 미저장 이탈 가드를 받는다.
 * 이 컴포넌트는 (app) layout 의 DirtyProvider 안에서 렌더된다.
 * 글래스 도장은 루트 `desktop-nav` 클래스에 걸고, 실체는 전부
 * globals.css 의 `.desktop-shell` 스코프 안에만 둔다(모바일 무변경).
 */
"use client";

import Link from "next/link";
import { isAdminSession } from "@/components/auth/nav-entitlements";
import { usePathname } from "next/navigation";
import type { Route } from "next";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { Bot, BookOpen, CalendarDays, ChevronRight, FileKey2, FileStack, FolderOpen, LayoutDashboard, MessagesSquare, Newspaper, NotebookPen, PanelLeftClose, PanelLeftOpen, ScanSearch, Shield, ShieldCheck, Target, Users, Wrench, X } from "lucide-react";
import { NAV_STEPS } from "@/components/TabBar";
import { useGuardedRouter } from "@/components/DirtyGuard";
import { DRIVE_CONNECT_HREF, WORK_TOOL_GROUPS, feedbackDriveUrl, workToolGroupsFor, type WorkTool, type WorkToolGroupId, type WorkToolId } from "@/config/work-tools";
import { useMe } from "@/query/me-hook";
import { useMcpConnections } from "@/query/mcp-hooks";
import StepBadge, { type StepId } from "@/components/ui/StepBadge";
import NavSymbol from "./NavSymbol";
import SideIdentity from "./SideIdentity";
import { isOrgCohortLabel } from "@/types";
import { MOBILE_NAV_ID, claimEdgeTouch, edgeTapTarget, getMobileNavOpen, setMobileNavOpen, swipeBlocked, swipeIntent, swipeSkipped, useMobileNavOpen, viewportWidth } from "./mobile-nav";

/** 단계 번호 배지 — 단계색 연한 배경 + 진한 글자 (표준 팔레트). */
const STEP_BADGE: Record<string, string> = {
  blue: "bg-blue-100 text-blue-800",
  emerald: "bg-emerald-100 text-emerald-800",
  violet: "bg-violet-100 text-violet-800",
  rose: "bg-rose-100 text-rose-800",
};
const STEP_ACTIVE: Record<string, string> = {
  blue: "bg-blue-100 font-bold text-blue-800 shadow-sm",
  emerald: "bg-emerald-100 font-bold text-emerald-800 shadow-sm",
  violet: "bg-violet-100 font-bold text-violet-800 shadow-sm",
  rose: "bg-rose-100 font-bold text-rose-800 shadow-sm",
};
const NAV_COLLAPSED_KEY = "salespt:desktop-nav:collapsed";
/** 펼쳐 둔 업무도구 묶음(브라우저마다 기억, belie 2026-12-04 「메인은 4STEP」 — 도구는 기본 접힘). */
const TOOL_GROUPS_OPEN_KEY = "salespt:desktop-nav:tool-groups";

/** ↗ — 장식이 아니라 약속. 새 탭으로 열리는 링크에만 붙인다. */
function ExternalArrow() {
  return (
    <svg
      className="h-3.5 w-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"
      />
    </svg>
  );
}

/** 메뉴 행 색 — 활성/비활성. SPEC §3.3 고정. step = 영업 4단계 판(비활성도 굵게, 사이드탭의 주인공). */
function rowClass(active: boolean, activeClass?: string, step = false): string {
  return active
    ? activeClass ?? "bg-red-50 font-bold text-red-800"
    : step ? "font-bold text-slate-800 hover:bg-white" : "font-medium text-slate-700 hover:bg-slate-50";
}

/**
 * 앱 내부 이동 행 — 미저장 가드 라우터 경유(hover prefetch 유지용 Link).
 * sub=true 면 업무도구 박스 안의 작은 행, step=true 면 영업 4단계 판의 큰 행. 축소 시에도 전체 라벨을 제공한다.
 */
function SideLink({
  href,
  active,
  label,
  sub = false,
  step = false,
  compact = false,
  activeClass,
  children,
}: {
  href: Route;
  active: boolean;
  label: string;
  sub?: boolean;
  step?: boolean;
  compact?: boolean;
  activeClass?: string;
  children: ReactNode;
}) {
  const { push } = useGuardedRouter();
  return (
    <Link
      href={href}
      onClick={(e) => {
        e.preventDefault();
        push(href);
      }}
      aria-label={label}
      title={compact ? label : undefined}
      aria-current={active ? "page" : undefined}
      className={
        sub
          ? `flex min-h-9 items-center gap-2 rounded-lg py-1 text-sm transition-colors ${compact ? "justify-center px-0" : "px-2"} ${rowClass(active, activeClass)}`
          : step
            ? `flex min-h-12 items-center gap-2 rounded-lg text-base transition-colors ${compact ? "justify-center px-0" : "px-2.5"} ${rowClass(active, activeClass, true)}`
            : `flex min-h-11 items-center gap-2 rounded-lg transition-colors ${compact ? "justify-center px-0" : "px-3"} ${rowClass(active, activeClass)}`
      }
    >
      {children}
    </Link>
  );
}

/** 업무도구 줄 아이콘 — 이름·순서·묶음은 lib/config/work-tools.ts(안내 페이지와 같은 원천). */
const WORK_TOOL_ICON: Record<WorkToolId, typeof Wrench> = {
  research: ScanSearch, news: Newspaper, "simple-auth": ShieldCheck, "cert-docs": FileKey2, "business-plan": FileStack,
  drive: FolderOpen, "training-log": NotebookPen, manual: BookOpen, cafe: MessagesSquare,
};

/**
 * 업무도구 묶음 색 = 쓰는 영업 단계 색(belie 2026-12-04): 미팅 전 준비 보라(STEP 3 일정·계약) · 계약 후 실무 빨강(STEP 4 실무/수납) · 배우고 묻기 주황.
 * 안내 페이지 입체 아이콘 판도 같은 색. 닫혀 있을 때는 점만, 펼치면(마우스 올림·열어 둠) 묶음 제목 줄만 같은 색 띠로 칠해 영역을 나눈다(belie 「제목행만」). 축소 사이드탭은 같은 색 선.
 */
const TOOL_GROUP_CHIP: Record<WorkToolGroupId, { dot: string; line: string; band: string; label: string }> = {
  prepare: { dot: "bg-violet-500", line: "border-violet-300", band: "bg-violet-50 ring-violet-200", label: "text-violet-800" },
  practice: { dot: "bg-rose-500", line: "border-rose-300", band: "bg-rose-50 ring-rose-200", label: "text-rose-800" },
  learn: { dot: "bg-amber-500", line: "border-amber-300", band: "bg-amber-50 ring-amber-200", label: "text-amber-800" },
};

/**
 * 업무도구는 영업 단계와 독립된 묶음. 쓰는 때(미팅 전 준비 → 계약 후 실무 → 배우고 묻기) 순서로,
 * 펼친 사이드탭에서는 묶음 이름 줄(점 + 이름 + 개수)을 눌러 여닫는다 — 기본은 닫힘, 지금 보는 도구가 든 묶음은 늘 열림,
 * 열어 둔 묶음은 브라우저가 기억(belie 2026-12-04 「메인은 4STEP」). PC 마우스를 업무도구 영역에 0.15초 올리면(또는 Tab 으로 들어오면)
 * 세 묶음이 미끄러지듯 펼쳐지고, 벗어나 0.3초 지나면 다시 접힌다(.nav-tools-fold). 터치는 마우스 올림이 없어 누르기만. 축소 사이드탭은 아이콘 전부 + 묶음 사이 색 선. 새 탭으로 열리는 것에만 ↗.
 */
function WorkTools({ pathname, compact }: { pathname: string; compact: boolean }) {
  const me = useMe();
  // driveLinkStatus 는 레거시 행에서 비어 있을 수 있다 — 폴더가 있으면 연결된 것으로 본다.
  // 명시적 "error" 또는 폴더 없음일 때만 /payment#drive-link 로 보내 기존 연결 UI 로 이어 준다.
  const driveUrl = feedbackDriveUrl(me.data?.feedbackFolderId ?? undefined, me.data?.driveLinkStatus ?? undefined);
  const groups = workToolGroupsFor(isOrgCohortLabel(me.data?.cohort ?? ""));
  const toolsActive = pathname === "/work-tools";
  const [openGroups, setOpenGroups] = useState<WorkToolGroupId[]>([]);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(TOOL_GROUPS_OPEN_KEY) || "[]");
      if (Array.isArray(saved)) setOpenGroups(WORK_TOOL_GROUPS.map(g => g.id).filter(id => saved.includes(id)));
    } catch { /* 저장소가 막혀도 묶음은 눌러서 열 수 있다 */ }
  }, []);
  const toggleGroup = (id: WorkToolGroupId) => setOpenGroups(old => {
    const next = old.includes(id) ? old.filter(g => g !== id) : [...old, id];
    try { localStorage.setItem(TOOL_GROUPS_OPEN_KEY, JSON.stringify(next)); } catch { /* 기억은 부가 기능 */ }
    return next;
  });
  // 마우스 올림 펼침 — 스쳐 지나갈 때 출렁이지 않게 머문 시간·떠난 시간을 둔다.
  const [peek, setPeek] = useState(false);
  const peekTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const setPeekLater = (next: boolean, ms: number) => { clearTimeout(peekTimer.current); peekTimer.current = setTimeout(() => setPeek(next), ms); };
  useEffect(() => () => clearTimeout(peekTimer.current), []);
  const holdsCurrent = (tools: readonly WorkTool[]) => tools.some(t => t.kind === "internal" && pathname.startsWith(t.href));
  const externalClass = `flex min-h-9 items-center gap-2 rounded-lg py-1 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 ${compact ? "justify-center px-0" : "px-2"}`;
  const row = (tool: WorkTool) => {
    const Icon = WORK_TOOL_ICON[tool.id];
    const icon = <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />;
    const href = tool.kind === "drive" ? driveUrl : tool.href;
    if (tool.kind === "drive" && !driveUrl) return (
      <SideLink key={tool.id} sub compact={compact} href={DRIVE_CONNECT_HREF as Route} active={false} label={`${tool.label} — 연결 필요`}>
        {icon}
        {!compact && <>{tool.label} <span className="rounded-full bg-amber-100 px-1.5 text-xs font-bold text-amber-800">연결 필요</span></>}
      </SideLink>
    );
    if (tool.kind === "internal") return (
      <SideLink key={tool.id} sub compact={compact} href={tool.href as Route} active={pathname.startsWith(tool.href)} activeClass="bg-slate-100 font-bold text-slate-900" label={tool.label}>
        {icon}
        {!compact && tool.label}
      </SideLink>
    );
    return (
      <a key={tool.id} href={href} target="_blank" rel="noopener noreferrer" aria-label={`${tool.label} (새 탭에서 열림)`} title={compact ? `${tool.label} (새 탭)` : undefined} className={externalClass}>
        {icon}
        {!compact && <>{tool.label} <ExternalArrow /></>}
      </a>
    );
  };
  return (
    <section aria-label="업무도구" className={`mt-5 border-t border-slate-100 ${compact ? "pt-2" : "pt-3"}`}
      onPointerEnter={e => { if (!compact && e.pointerType === "mouse") setPeekLater(true, 150); }}
      onPointerLeave={e => { if (e.pointerType === "mouse") setPeekLater(false, 300); }}
      onFocus={() => { if (!compact) setPeekLater(true, 0); }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPeekLater(false, 0); }}>
      {/* 제목 줄 = 업무도구 안내(/work-tools) 링크(belie 2026-12-03). 접혔을 때는 공구 아이콘 한 칸. */}
      <SideLink sub compact={compact} href={"/work-tools" as Route} active={toolsActive} label="업무도구 — 전체 보기" activeClass="bg-blue-50 font-bold text-blue-700">
        {compact
          ? <Wrench className="h-4 w-4 shrink-0" aria-hidden="true" />
          : <span className="flex w-full items-center justify-between gap-2 text-xs font-bold text-slate-500">업무도구<span className="inline-flex items-center font-medium text-slate-400">전체 보기<ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /></span></span>}
      </SideLink>
      {groups.map((group, i) => {
        const kept = openGroups.includes(group.id) || holdsCurrent(group.tools);
        const open = compact || kept || peek;
        const listId = `nav-tools-${group.id}`;
        return (
          <div key={group.id} role="group" aria-label={group.label} data-tool-group={group.id}
            className={compact ? undefined : "mt-1"}>
            {compact
              ? <div className={`mx-2 my-1 border-t-2 ${TOOL_GROUP_CHIP[group.id].line}`} aria-hidden="true" />
              : <button type="button" onClick={() => toggleGroup(group.id)} aria-expanded={open} aria-controls={listId}
                  className={`flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-sm transition-[background-color,color,box-shadow] duration-200 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 ring-inset ${open ? `font-bold ring-1 ${TOOL_GROUP_CHIP[group.id].band} ${TOOL_GROUP_CHIP[group.id].label}` : "font-medium text-slate-600 ring-transparent hover:bg-slate-50"}`}>
                  <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${TOOL_GROUP_CHIP[group.id].dot}`} />
                  {group.label}
                  <span className="ml-auto text-xs text-slate-400">{group.tools.length}</span>
                  <ChevronRight aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`} />
                </button>}
            {compact
              ? <div id={listId}>{group.tools.map(row)}</div>
              : <div id={listId} data-open={open} inert={!open} aria-hidden={!open} className="nav-tools-fold" style={{ transitionDelay: open && !kept ? `${i * 40}ms` : "0ms" }}>
                  <div className="pl-3">{group.tools.map(row)}</div>
                </div>}
          </div>
        );
      })}
    </section>
  );
}

export default function DesktopNav() {
  const pathname = usePathname() ?? "";
  const me = useMe();
  // AI 비서(MCP 커넥터) — 스위치(MCP_CONNECTOR_EMAILS)가 켜진 사람에게만. 계정 메뉴 안에만 있어 안 보였다(belie 2026-12-16).
  const mcpOn = !!useMcpConnections().data?.enabled;
  const [collapsed, setCollapsed] = useState(false);
  const open = useMobileNavOpen();
  const closeRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  // 손가락으로 오른쪽으로 밀면 열고, 열린 채 왼쪽으로 밀면 닫는다. PC(붙은 사이드탭 = sticky)는 무시 — 폭은 CSS 가 정한다.
  // touchmove 는 passive(스크롤을 막지 않음). 다른 팝업(aria-modal)이 떠 있으면 열지 않는다.
  // ★화면 왼쪽·오른쪽 끝(EDGE_ZONE)에서 시작한 밀기는 브라우저 「뒤로/앞으로 가기」 제스처가 가져가므로
  // touchstart 에서 기본 동작을 막는다(2026-11-07 왼쪽 → 2026-11-16 오른쪽·버튼 위도). 막은 터치가 제자리 누르기면
  // 대신 눌러 준다(edgeTapTarget). 입력 칸 위 터치는 그대로.
  useEffect(() => {
    let start: { x: number; y: number } | null = null;
    let edge: { x: number; y: number; target: EventTarget | null } | null = null;
    const onStart = (e: TouchEvent) => {
      const nav = navRef.current;
      start = null; edge = null;
      if (!nav || e.touches.length !== 1 || getComputedStyle(nav).position === "sticky" || swipeSkipped(e.target)) return;
      const at = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY };
      if (claimEdgeTouch(at.x, viewportWidth()) && e.cancelable) { e.preventDefault(); edge = { ...at, target: e.target }; }
      if (swipeBlocked(e.target)) return;
      if (!getMobileNavOpen() && document.querySelector('[aria-modal="true"]')) return;
      start = at;
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const intent = swipeIntent(getMobileNavOpen(), e.touches[0]!.clientX - start.x, e.touches[0]!.clientY - start.y);
      if (intent) { setMobileNavOpen(intent === "open"); start = null; edge = null; }
    };
    const onEnd = (e: TouchEvent) => {
      const t = e.changedTouches?.[0];
      if (edge && t && e.type === "touchend") edgeTapTarget(edge.target, t.clientX - edge.x, t.clientY - edge.y)?.click();
      start = null; edge = null;
    };
    document.addEventListener("touchstart", onStart, { passive: false });
    document.addEventListener("touchmove", onMove, { passive: true });
    document.addEventListener("touchend", onEnd, { passive: true });
    document.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onEnd);
    };
  }, []);
  // 서랍: 다른 화면으로 가면 닫고, 열려 있는 동안 Esc 로 닫는다. 뒤 화면 스크롤 잠금은 CSS(globals.css, 1024px 미만만).
  useEffect(() => { setMobileNavOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMobileNavOpen(false); };
    window.addEventListener("keydown", onKey);
    // 닫힌 서랍은 invisible 이라 같은 순간에는 초점을 못 받는다 — 보이게 된 다음 틱에 닫기 버튼으로.
    const frame = requestAnimationFrame(() => closeRef.current?.focus());
    return () => { cancelAnimationFrame(frame); window.removeEventListener("keydown", onKey); opener?.focus?.(); };
  }, [open]);
  // 서랍은 늘 펼친 모양(아이콘만 보이는 접힘은 PC 전용).
  const compact = collapsed && !open;
  useEffect(() => {
    try { setCollapsed(localStorage.getItem(NAV_COLLAPSED_KEY) === "1"); } catch { /* 저장소 접근이 막혀도 펼친 메뉴는 사용 가능 */ }
  }, []);
  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem(NAV_COLLAPSED_KEY, next ? "1" : "0"); } catch { /* 선택 저장은 부가 기능 */ }
  }
  // 관리자 항목 노출 — 서버가 준 값(useMe)으로만 판정. 클라이언트에서 이메일
  // 직접 판정 같은 임의 판단 금지. 둘 다 없으면 숨긴다(생략이 오판보다 낫다).
  const isAdmin = isAdminSession(me.data);
  // 조직 관리자(captainOf = 조직 라벨, ADR-0046) — 맨 아래 「조직 관리」. 마스터 관리자는 관리자 › 기수 관리에서 들어간다.
  const orgManager = !isAdmin && isOrgCohortLabel(me.data?.captainOf ?? "");
  // 관리만 하는 관리자 — 영업 메뉴가 없고 「조직 관리」 하나만 맨 위에 둔다.
  const manageOnly = orgManager && me.data?.orgManageOnly === true;
  const orgLink = (
    <SideLink href={"/org" as Route} active={pathname.startsWith("/org")} label="조직 관리" compact={compact}>
      <Users className="h-5 w-5 shrink-0" aria-hidden="true" />
      {!compact && "조직 관리"}
    </SideLink>
  );
  return (
    <>
    {open && <div aria-hidden="true" className="app-nav-scrim fixed inset-0 z-[60] bg-slate-900/40 pc:hidden" onClick={() => setMobileNavOpen(false)} />}
    <nav
      ref={navRef}
      id={MOBILE_NAV_ID}
      aria-label="주 메뉴"
      data-collapsed={compact}
      data-open={open}
      className={`desktop-nav fixed inset-y-0 left-0 z-[61] flex h-dvh w-72 max-w-[85vw] shrink-0 flex-col border-r border-slate-200 bg-white shadow-xl duration-200 ease-out motion-reduce:transition-none pc:sticky pc:top-0 pc:z-auto pc:max-w-none pc:translate-x-0 pc:shadow-none pc:visible ${open ? "translate-x-0 transition-transform" : "invisible -translate-x-full transition-[transform,visibility]"}`}
    >
      {/* 맨 위: 폰 서랍 = 「경영일지」 + 닫기 / PC = 로고·이름(SideIdentity) + 축소 단추. 높이는 본문 배너(h-12)와 맞춘다(2026-11-22). */}
      <div className={`flex h-16 shrink-0 items-center border-b border-slate-100 pc:h-12 ${compact ? "justify-center px-1" : "gap-2 px-4 pc:px-2.5"}`}>
        <SideIdentity compact={compact} />
        {!compact && (
          <button type="button" onClick={toggleCollapsed} aria-label="사이드탭 축소하기" title="축소하기" className="ml-auto hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-500 pc:flex">
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        <button ref={closeRef} type="button" onClick={() => setMobileNavOpen(false)} aria-label="메뉴 닫기" className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-500 pc:hidden">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* 메뉴 */}
      <div className={`min-h-0 flex-1 overflow-y-auto ${compact ? "p-2" : "p-3"}`}>
        {/* 접힘: 맨 위 칸은 앱 아이콘 자리라 펼치기 단추를 메뉴 첫 줄로 내린다. */}
        {compact && (
          <button type="button" onClick={toggleCollapsed} aria-label="사이드탭 펼치기" title="펼치기" className="mx-auto mb-1 hidden h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-500 pc:flex">
            <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
        {manageOnly ? orgLink : <>
        <SideLink
          href={"/dashboard" as Route}
          active={pathname.startsWith("/dashboard")}
          label="대시보드"
          compact={compact}
        >
          <NavSymbol page="/dashboard" active={pathname.startsWith("/dashboard")}><LayoutDashboard className="h-5 w-5 shrink-0" aria-hidden="true" /></NavSymbol>
          {!compact && "대시보드"}
        </SideLink>
        <SideLink href={"/calendar" as Route} active={pathname.startsWith("/calendar")} label="캘린더" compact={compact}>
          <NavSymbol page="/calendar" active={pathname.startsWith("/calendar")}><CalendarDays className="h-5 w-5 shrink-0" aria-hidden="true" /></NavSymbol>
          {!compact && "캘린더"}
        </SideLink>
        {/* 주간목표 — 캘린더 바로 아래(belie 2026-10-09). 수강생 주간목표·PT과제 화면(/weekly-goals). */}
        <SideLink href={"/weekly-goals" as Route} active={pathname.startsWith("/weekly-goals")} label="주간목표" compact={compact}>
          <NavSymbol page="/weekly-goals" active={pathname.startsWith("/weekly-goals")}><Target className="h-5 w-5 shrink-0" aria-hidden="true" /></NavSymbol>
          {!compact && "주간목표"}
        </SideLink>
        {mcpOn && (
          <SideLink href={"/settings/connections" as Route} active={pathname.startsWith("/settings/connections")} label="AI 비서" compact={compact}>
            <span className="nav-slot"><Bot className="h-5 w-5 shrink-0" aria-hidden="true" /></span>
            {!compact && "AI 비서"}
          </SideLink>
        )}
        {!compact && <p className="px-3 pb-1.5 pt-4 text-xs font-bold text-slate-500">영업 3단계</p>}
        {compact && <div className="mx-2 my-3 border-t border-slate-200" aria-hidden="true" />}
        {/* 영업 4단계 = 사이드탭의 주인공(belie 2026-12-04 「메인은 포스텝」) — 판 하나에 모아 큰 행·굵은 글자. */}
        <div data-step-panel className={compact ? undefined : "rounded-xl border border-slate-200 bg-slate-50 p-1"}>
        {NAV_STEPS.map((tab) => (
          <div key={tab.href}>
            <SideLink step href={tab.href} active={tab.match(pathname)} activeClass={STEP_ACTIVE[tab.color]} label={`STEP ${tab.step} ${tab.label}`} compact={compact}>
              <span
                aria-hidden="true"
                className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${tab.match(pathname) ? "bg-white shadow-sm" : ""}`}
              >
                <NavSymbol page={tab.href} active={tab.match(pathname)}><tab.Icon active={tab.match(pathname)} /></NavSymbol>
                {compact && <span className={`absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-white text-px-10 font-bold ${STEP_BADGE[tab.color] ?? "bg-slate-100 text-slate-600"}`}>{tab.step}</span>}
              </span>
              {!compact && <><StepBadge aria-hidden step={String(tab.step) as StepId} /><span className="truncate">{tab.label}</span></>}
            </SideLink>
          </div>
        ))}
        </div>
        <WorkTools pathname={pathname} compact={compact} />
        </>}
      </div>

      {/* 맨 아래 — 관리자 / 조직 관리자 */}
      {orgManager && !manageOnly && (
        <div className={`mt-auto shrink-0 border-t border-slate-100 ${compact ? "p-2" : "p-3"}`}>{orgLink}</div>
      )}
      {isAdmin && (
        <div className={`mt-auto shrink-0 border-t border-slate-100 ${compact ? "p-2" : "p-3"}`}>
          <SideLink
            href={"/admin" as Route}
            active={pathname.startsWith("/admin")}
            label="관리자"
            compact={compact}
          >
            <span className="nav-slot"><Shield className="h-5 w-5 shrink-0" aria-hidden="true" /></span>
            {!compact && "관리자"}
          </SideLink>
        </div>
      )}
    </nav>
    </>
  );
}
