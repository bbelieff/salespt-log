/** 공용 헤더: 모든 화면에서 로고·이름·역할 전환 한 행. 페이지 배너는 헤더 바로 아래. */
"use client";

import Link from "next/link";
import { headerEntitlements } from "@/components/auth/nav-entitlements";
import type { Route } from "next";
import RoleViewSwitch, { useTrainerState } from "./auth/RoleViewSwitch";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { signOut } from "next-auth/react";
import { guideUrl } from "@/config";
import { consumeSignIn } from "./ui/motion-once";
import { useMe } from "@/query/me-hook";
import { forgetPushOnThisDevice, usePushState } from "@/query/push-hooks";
import { useInbox } from "@/query/inbox-hooks";
import { useMcpConnections } from "@/query/mcp-hooks";
import { useAnnouncements } from "@/query/announcements-hook";
import { useBadges } from "@/query/badge-hooks";
import { BADGES_SEEN_EVENT, newBadgeIds, readSeen } from "./badges/badge-seen";
import { BADGES } from "@/lib/analytics/badge-catalog";
import { todayKST } from "@/util/week";
import { hasRealSheet } from "@/util/tenant-key"; // ADR-0038: 시트 없는 수강생은 「시트 열기」 링크 없음
import { brandForCohort, isOrgCohortLabel, orgNameFromLabel, type Brand } from "@/types";
import { BRAND_ASSETS } from "@/config/brand";
import { rememberBrand, useRememberedBrand } from "./ui/brand-memory";
import PageContainer from "./PageContainer";
import { Link2, Menu } from "lucide-react";
import InboxCount from "./desktop/InboxCount";
import { MOBILE_NAV_ID, setMobileNavOpen, useMobileNavOpen } from "./desktop/mobile-nav";
import { ACCOUNT_MENU_EVENT, setHeaderIdentity } from "./desktop/header-identity";
import { identifyUser, resetUser, markInternal, clearInternal } from "@/analytics";
import {
  ANNOUNCEMENTS_SEEN_EVENT,
  hasUnseenUpdates,
} from "./announcements/AnnouncementsGate";

interface Props {
  /** 로고를 이 브랜드로 고정 — 아직 기수에 연결되지 않은 /claim 처럼 누가 들어올지 모르는 화면(ADR-0044 PRE_LOGIN_BRAND). */
  brand?: Brand;
  pageEmoji: string;
  pageTitle: string;
  pageSubtitle?: string;
  /** 페이지 제목 대신 같은 배너에 표시하는 관련 화면 이동. */
  pageNavigation?: ReactNode;
  roleMode?: "student" | "trainer";
  /** 서버가 확인한 접속 계정. 트레이너 화면에서는 대리접속 대상과 구분한다. */
  sessionIdentity?: { name: string; email: string };
  /**
   * 페이지 배너 우측 액션 링크 — /admin 하위 관리 화면처럼 "← 마스터 메뉴" 복귀
   * 진입점을 페이지 최상단 행에 두기 위한 슬롯(수리3 ①). 미지정 시 렌더 안 함.
   */
  pageAction?: { href: Route; label: string };
}

/** 시트 B3가 "7"이면 "7기"로, "7기"면 그대로 유지. */
function formatCohort(cohort: string): string {
  const trimmed = cohort.trim();
  if (!trimmed) return "";
  return /기\s*$/.test(trimmed) ? trimmed : `${trimmed}기`;
}

/** "7기 김믿음 대표님" — 비어있으면 "—". 상시형 조직은 기수·대표님 대신 "한빛영업 김하늘님"(ADR-0044). */
function formatDisplay(cohort: string, name: string): string {
  const n = name.trim();
  const org = orgNameFromLabel(cohort);
  if (org) return n ? `${org} ${n}님` : org;
  const c = formatCohort(cohort);
  if (!c && !n) return "—";
  if (!n) return c;
  if (!c) return `${n} 대표님`;
  return `${c} ${n} 대표님`;
}

export default function TopHeader({
  pageEmoji,
  pageTitle,
  pageSubtitle,
  pageNavigation,
  roleMode,
  pageAction,
  sessionIdentity,
  brand: brandOverride,
}: Props) {
  const me = useMe();
  // 로고(ADR-0044): 내 정보가 오면 그 기수 라벨로, 오기 전엔 이 기기에 기억한 브랜드(기억 없으면 세일즈PT).
  const rememberedBrand = useRememberedBrand();
  const brand = brandOverride ?? (me.data ? brandForCohort(me.data.cohort) : rememberedBrand);
  useEffect(() => {
    if (me.data && !me.data.impersonating) rememberBrand(brandForCohort(me.data.cohort));
  }, [me.data]);
  const push = usePushState(!sessionIdentity);
  const ownPush = !!push.data?.available && !push.data.viewingOther;
  const inboxUnread = useInbox(ownPush).data?.unread ?? 0;
  const mcpOn = !!useMcpConnections(!sessionIdentity).data?.enabled;
  const trainer = useTrainerState();
  const pathname = usePathname();
  // 머리의 「← 대시보드」 링크는 없다(2026-11-16 belie 「다른 화면에서도 없애줘」) — 대시보드 복귀는 사이드 메뉴·메뉴 서랍의
  // 「대시보드」 항목으로 한다. 트레이너 화면에서 수강생 화면으로 가는 길은 RoleViewSwitch 하나다: /api/role-view 로
  // self-view 를 세운 뒤 이동하므로 (app)/layout 의 트레이너 가드에 튕기지 않는다(2026-09-14 사고 — 직행 Link 가 튕겼다).
  //  - roleMode 는 WeeklyGoalPage 한 곳에서만 넘어온다 → RoleViewSwitch 와 **같은** pathname 폴백.
  const nav = headerEntitlements({ me: me.data, trainer: trainer.data, pathname, roleMode });
  // PostHog 식별 + 내부 트래픽 태깅 (ADR-0009/0013).
  //  - 관리자 본인 또는 대리접속(impersonating) = 내부 → is_internal super property.
  //  - 대리접속 중에는 대상 학생 PII 로 identify 하지 않음(ADR-0009). 비-대리 관리자는
  //    기존대로 role=admin 으로 identify 유지(+ 내부 태그).
  //  - 일반 수강생은 내부 태그 제거 후 identify.
  // 운영 환경 + init 된 경우에만 실제 전송(각 함수 내부 no-op 가드).
  useEffect(() => {
    const d = me.data;
    if (!d) return;
    const isInternal = d.sessionRole === "admin" || !!d.impersonating;
    if (isInternal) {
      markInternal(d.sessionRole ?? "admin");
    } else {
      clearInternal();
    }
    // 내부(관리자·대리접속) 세션은 PostHog person 으로 identify 하지 않는다 — is_internal
    // 태그만으로 필터(ADR-0009/0013). 관리자 본인 브라우징이 이름 가진 '사람'(예: "이승익")으로
    // 잡혀 person 목록·DAU 를 오염시키던 문제 해결. 실제 수강생만 identify.
    if (isInternal || !d.email) return;
    identifyUser(d.sessionEmail ?? d.email, {
      cohort: d.cohort,
      name: d.name,
      role: d.sessionRole,
    });
  }, [
    me.data?.email,
    me.data?.sessionEmail,
    me.data?.impersonating,
    me.data?.cohort,
    me.data?.name,
    me.data?.sessionRole,
  ]);
  const display = sessionIdentity
    ? sessionIdentity.name || sessionIdentity.email
    : formatDisplay(me.data?.cohort ?? "", me.data?.name ?? "");
  const [popupOpen, setPopupOpen] = useState(false);
  const logoRef = useRef<HTMLButtonElement>(null);
  const [welcome, setWelcome] = useState(false);
  useEffect(() => {
    if ((me.data || sessionIdentity) && consumeSignIn()) setWelcome(true);
  }, [me.data, sessionIdentity]);
  const [popupPosition, setPopupPosition] = useState({ left: 8, top: 56 });
  const positionPopup = () => {
    const rect = logoRef.current?.getBoundingClientRect();
    // PC 학생 화면은 머리 줄이 숨어 있다(로고는 사이드탭) — 사이드탭이 정해 준 자리를 그대로 둔다.
    if (!rect || rect.width === 0) return;
    const width = Math.min(16 * parseFloat(getComputedStyle(document.documentElement).fontSize), window.innerWidth - 16);
    setPopupPosition({ left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)), top: rect.bottom + 4 });
  };
  useEffect(() => {
    if (!popupOpen) return;
    // 계정 메뉴는 로고 아래 붙는 메뉴라 AppDialog 대신 같은 닫기 규칙만: Esc 로 닫고 로고 버튼으로 초점 복귀(2026-11-10 결정 4).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setPopupOpen(false);
      logoRef.current?.focus();
    };
    window.addEventListener("resize", positionPopup);
    window.addEventListener("scroll", positionPopup, true);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", positionPopup);
      window.removeEventListener("scroll", positionPopup, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [popupOpen]);

  // 새소식 점 뱃지 — 안 본 새 업데이트가 있을 때만 (announcement-popup §3).
  // localStorage 는 클라 전용 → mount/[확인] 이벤트 시점에만 재계산 (SSR 안전).
  const ann = useAnnouncements();
  const [hasNews, setHasNews] = useState(false);
  useEffect(() => {
    const recompute = () => setHasNews(hasUnseenUpdates(ann.data?.latestPr ?? 0));
    recompute();
    window.addEventListener(ANNOUNCEMENTS_SEEN_EVENT, recompute);
    return () => window.removeEventListener(ANNOUNCEMENTS_SEEN_EVENT, recompute);
  }, [ann.data?.latestPr]);

  // 배지 수집 — 수강생 화면에서만(트레이너 화면은 sessionIdentity). 안 본 새 배지가 있으면 로고 점을 함께 켠다.
  const badgeMenuShown = !sessionIdentity;
  const badges = useBadges({ enabled: badgeMenuShown && !!me.data?.email });
  const badgeOwner = me.data?.email ?? "";
  const badgeList = Array.isArray(badges.data?.badges) ? badges.data.badges : null;
  const [hasNewBadge, setHasNewBadge] = useState(false);
  // 「배지 수집」 NEW — 이 기기에서 배지 화면을 한 번 열 때까지(본 기록이 생기면 끔).
  const [badgesVisited, setBadgesVisited] = useState(true);
  useEffect(() => {
    const recompute = () => {
      const seen = readSeen(badgeOwner);
      setBadgesVisited(!badgeOwner || seen !== null);
      setHasNewBadge(!!badgeList && newBadgeIds(badgeList, seen, todayKST()).length > 0);
    };
    recompute();
    window.addEventListener(BADGES_SEEN_EVENT, recompute);
    return () => window.removeEventListener(BADGES_SEEN_EVENT, recompute);
  }, [badgeList, badgeOwner]);
  const navOpen = useMobileNavOpen();
  // PC 학생 화면(.desktop-shell)은 로고·이름을 사이드탭 맨 위에 보인다(2026-11-22 belie) — 같은 값을 사이드탭에 넘긴다.
  // 점 = 새소식 한 가지 뜻(2026-12-06 목업). 새 배지는 계정 메뉴의 「배지 수집」 점, 사서함은 숫자 배지로 따로.
  const dotLabel = hasNews ? "새소식 있음" : null;
  const inboxCount = ownPush ? inboxUnread : 0;
  const sheetHref = !sessionIdentity && me.data?.spreadsheetId && hasRealSheet(me.data.spreadsheetId) ? `https://docs.google.com/spreadsheets/d/${me.data.spreadsheetId}/edit` : null;
  const shownName = trainer.data?.name && display === "—" ? trainer.data.name : display;
  const identityBrand = me.data ? brand : undefined;
  useEffect(() => { setHeaderIdentity({ display: shownName, sheetHref, dotLabel, brand: identityBrand }); }, [shownName, sheetHref, dotLabel, identityBrand]);
  useEffect(() => {
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent<{ left: number; bottom: number }>).detail;
      const width = Math.min(16 * parseFloat(getComputedStyle(document.documentElement).fontSize), window.innerWidth - 16);
      setPopupPosition({ left: Math.max(8, Math.min(d.left, window.innerWidth - width - 8)), top: d.bottom + 4 });
      setPopupOpen(true);
    };
    window.addEventListener(ACCOUNT_MENU_EVENT, onOpen);
    return () => window.removeEventListener(ACCOUNT_MENU_EVENT, onOpen);
  }, []);
  const badgeCount = badgeList ? badgeList.filter(b => b.earned).length : null;

  return (
    <>
      <header className="desktop-glass-header sticky top-0 z-50 h-app-header border-b border-slate-100 bg-white">
        <PageContainer width="wide" className="flex h-full flex-nowrap items-center gap-x-1 px-2 sm:gap-x-2 sm:px-3">
          <button ref={logoRef} type="button" onClick={()=>{ positionPopup(); setPopupOpen(v=>!v); }} className="relative order-1 flex h-14 shrink-0 items-center" aria-label="계정 메뉴 열기" aria-expanded={popupOpen}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {welcome && <span aria-hidden className="motion-lights" onAnimationEnd={() => setWelcome(false)}>
              {Array.from({ length: 14 }, (_, i) => <i key={i} style={{ rotate: i * 360 / 14 + "deg" }} />)}
            </span>}
            <img src={BRAND_ASSETS[brand].logo} alt={BRAND_ASSETS[brand].alt} className="h-5 w-auto sm:h-6" />
            {dotLabel && <span className="h-2 w-2 rounded-full bg-brand-red" aria-label={dotLabel} />}
          </button>
          {/* 남은 폭은 이름에 배분하고 긴 이름만 말줄임 */}
          <div data-header-info className="order-2 flex h-14 min-w-0 flex-1 items-center">
            {!sessionIdentity && me.data?.spreadsheetId && hasRealSheet(me.data.spreadsheetId) ? <a href={`https://docs.google.com/spreadsheets/d/${me.data.spreadsheetId}/edit`} target="_blank" rel="noopener noreferrer" className="min-w-8 truncate text-xs font-black text-slate-900 hover:underline sm:text-sm">{display}</a>
              : <span className="min-w-8 truncate text-xs font-black text-slate-900 sm:text-sm">{trainer.data?.name && display === "—" ? trainer.data.name : display}</span>}


          </div>
          {/* 역할 전환(두 역할 계정만) — 「← 대시보드」 링크는 2026-11-16 에 없앴다 */}
          <div data-header-actions className="order-3 ml-auto flex h-14 shrink-0 items-center gap-1 whitespace-nowrap">
            {inboxCount > 0 && <InboxCount count={inboxCount} />}
            <RoleViewSwitch modeHint={roleMode} />
          </div>
        </PageContainer>
      </header>

      {/* 로고 클릭 팝업 — 로그아웃 + 내 시트 열기 */}
      {popupOpen && (
        <>
          <div
            className="fixed inset-0 z-[55]"
            onClick={() => setPopupOpen(false)}
          />
          <div style={popupPosition} className="fixed z-[56] w-64 max-w-[calc(100vw-16px)] overflow-hidden rounded-xl border border-slate-100 bg-white shadow-xl">
            <div className="border-b border-slate-100 px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-sm font-bold text-brand-red">
                  {(sessionIdentity?.name ?? me.data?.name)?.[0] ?? "?"}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-slate-900">{display}</div>
                  <div className="truncate text-px-11 text-slate-500">
                    {sessionIdentity?.email ?? me.data?.email ?? ""}
                  </div>
                </div>
              </div>
            </div>
            {/* 새소식 — 보관함(/updates)으로 (announcement-popup §7-4) */}
            <Link
              href="/updates"
              onClick={() => setPopupOpen(false)}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/>
              </svg>
              <span className="flex items-center gap-1.5">
                새소식
                {hasNews && <span className="h-1.5 w-1.5 rounded-full bg-brand-red" />}
              </span>
            </Link>
            {/* 배지 수집 — 승인 목업 2026-10-24: 새소식 아래, 트로피 + 모은 개수 */}
            {badgeMenuShown && (
              <Link
                href="/badges"
                onClick={() => setPopupOpen(false)}
                className="flex w-full items-center gap-3 border-t border-slate-100 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-amber-100"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/badges/trophy.png" alt="" className="h-5 w-5" />
                <span className="flex items-center gap-1.5">
                  배지 수집
                  {hasNewBadge && <span className="h-1.5 w-1.5 rounded-full bg-brand-red" aria-label="새 배지 있음" />}
                  {!badgesVisited && <span className="inline-flex shrink-0 items-center rounded-full bg-brand-red px-1.5 text-xs font-bold leading-tight text-white">NEW</span>}
                </span>
                {badgeCount !== null && <span className="ml-auto text-xs font-bold tabular-nums text-amber-800">{badgeCount} / {BADGES.length}</span>}
              </Link>
            )}
            {/* 비서 사서함 — 아침·저녁 하루요약 (web-push-notifications §16) */}
            {ownPush && (
              <Link
                href="/inbox"
                onClick={() => setPopupOpen(false)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 13.5h3.86a2.25 2.25 0 012.012 1.244l.256.512a2.25 2.25 0 002.013 1.244h3.218a2.25 2.25 0 002.013-1.244l.256-.512a2.25 2.25 0 012.013-1.244h3.859M2.25 13.5V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18v-4.5M2.25 13.5l2.4-7.2A2.25 2.25 0 016.79 4.75h10.42a2.25 2.25 0 012.14 1.55l2.4 7.2"/>
                </svg>
                <span>비서 사서함</span>
                {inboxUnread > 0 && <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-brand-red px-1.5 text-xs font-bold leading-5 text-white tabular-nums" aria-label={`안 읽은 요약 ${inboxUnread}건`}>{inboxUnread}</span>}
              </Link>
            )}
            {/* 알림 설정 — 웹 푸시 시범 대상에게만 (web-push-notifications §2-2 4번) */}
            {ownPush && (
              <Link
                href="/settings/notifications"
                onClick={() => setPopupOpen(false)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 11-3 0m3 0a1.5 1.5 0 10-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-9.75 0h9.75"/>
                </svg>
                <span>알림 설정</span>
              </Link>
            )}
            {/* AI 앱 연결 — 스위치(MCP_CONNECTOR_EMAILS)가 켜진 사람에게만 (mcp-connector PR-2) */}
            {mcpOn && (
              <Link
                href="/settings/connections"
                onClick={() => setPopupOpen(false)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Link2 aria-hidden className="h-4 w-4" />
                <span>AI 비서</span>
              </Link>
            )}
            {/* 휴지통 — 지운 할 일·미팅·DB를 한 곳에서 되살리기(2026-10-28). */}
            <Link
              href="/trash"
              onClick={() => setPopupOpen(false)}
              className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"/>
              </svg>
              <span>휴지통</span>
            </Link>
            {/* 내 기록 다운로드 — BBE-71(R7-#22). 본인 세션 인증만으로 xlsx 다운로드,
                  Content-Disposition:attachment 를 브라우저가 그대로 처리(별도 JS fetch 불요). */}
            <a
              href="/api/export"
              onClick={() => setPopupOpen(false)}
              className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H8a2 2 0 01-2-2V5a2 2 0 012-2h6l6 6v11a2 2 0 01-2 2z"/>
              </svg>
              <span>📥 내 기록 다운로드</span>
            </a>
            {/* 사용 가이드(노션) — env 설정 시 모든 (app) 페이지에서 상시 진입점. 새 탭. */}
            {guideUrl() && (
              <a
                href={guideUrl()}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setPopupOpen(false)}
                className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>
                </svg>
                <span>📚 사용 가이드</span>
              </a>
            )}
            {nav.showTrainerApply && (
              <Link href="/trainer/apply" onClick={()=>setPopupOpen(false)} className="flex h-11 items-center border-t border-slate-100 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                {nav.trainerApplyPending ? "승인 대기 · 신청 확인" : "트레이너 신청"}
              </Link>
            )}
            {nav.isAdmin && (
              <Link
                href="/admin"
                onClick={() => setPopupOpen(false)}
                className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/>
                </svg>
                <span>관리자 페이지 →</span>
              </Link>
            )}
            {nav.showTrainerPage && (
              <Link
                href="/trainer"
                onClick={() => setPopupOpen(false)}
                className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/>
                </svg>
                <span>트레이너 페이지 →</span>
              </Link>
            )}
            {me.data?.archivedSpreadsheetId && hasRealSheet(me.data.archivedSpreadsheetId) && (
              <a
                href={`https://docs.google.com/spreadsheets/d/${me.data.archivedSpreadsheetId}/edit`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setPopupOpen(false)}
                className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
                </svg>
                <span>
                  이전 {me.data.archivedCohort ? `${me.data.archivedCohort}기` : "기수"} 일지
                  보기 (읽기전용) →
                </span>
              </a>
            )}
            {me.data?.captainOf && !isOrgCohortLabel(me.data.captainOf) /* 조직 관리자는 「조직 관리」로(ADR-0046) */ && (
              <Link
                href="/captain"
                onClick={() => setPopupOpen(false)}
                className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-2.5 text-sm font-semibold text-amber-700 hover:bg-amber-50"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.196-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.783-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"/>
                </svg>
                <span>기수임원 페이지 →</span>
              </Link>
            )}
            <button
              type="button"
              onClick={async () => {
                setPopupOpen(false);
                resetUser(); // 식별 해제 (다음 로그인과 세션 분리)
                await forgetPushOnThisDevice(); // 이 기기 알림 끄기 — 다른 기기는 그대로
                signOut({ callbackUrl: "/" });
              }}
              className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/>
              </svg>
              <span>로그아웃</span>
            </button>
            <div className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-px-10 text-slate-400">
              {brand === "gyeongyeong" ? "© 경영일지 · v1.0" : "© SalesPT · v1.0"}
            </div>
          </div>
        </>
      )}

      {/* Admin/Trainer 상태바 제거 — TopHeader 가 이미 impersonation 대상의
            cohort·이름 표시. 중복 정보. 진입점은 로고 popup 메뉴로. */}

      {/* 페이지 배너 — 배경 full-bleed + 내용은 본문과 같은 fluid 전폭(헤더 통일 정책).
          구 6xl 중앙정렬 캡은 학생 desktop-shell 에서 해제 — 헤더 로고/액션과
          같은 거터(pc:px-6)로 좌우가 일치한다. */}
      <div className="page-banner sticky top-app-header z-40 h-12 border-b border-slate-200 bg-slate-100">
        <PageContainer
          width="wide"
          className="flex h-full items-center gap-2 px-3 sm:gap-3 sm:px-4"
        >
          {/* 1024px 미만 학생 화면(.desktop-shell)은 하단 탭 대신 이 버튼으로 메뉴 서랍을 연다(2026-11-07 belie). 다른 화면·PC는 막대 그대로. */}
          <button type="button" onClick={() => setMobileNavOpen(true)} aria-label="메뉴 열기" aria-controls={MOBILE_NAV_ID} aria-expanded={navOpen} className="app-nav-open -ml-2 hidden h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-blue-500">
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="app-banner-bar h-5 w-1 shrink-0 rounded-sm bg-slate-500" />
          {/* PC 학생 화면에서 사이드탭을 접었을 때만 보인다(globals.css .banner-identity) — 이름이 사이드탭에서 이리로 온다. */}
          <span className="banner-identity hidden min-w-0 items-center gap-1.5 text-sm font-black text-slate-900">
            <span className="truncate">{shownName}</span>
            {dotLabel && <span className="h-2 w-2 shrink-0 rounded-full bg-brand-red" aria-label={dotLabel} />}
            <span aria-hidden="true" className="font-medium text-slate-400">›</span>
          </span>
          <h1 className={pageNavigation ? "sr-only" : "flex min-w-0 items-center gap-1.5 text-sm font-semibold text-slate-700 sm:gap-2"}>
            <span className="shrink-0 text-base leading-none">{pageEmoji}</span>
            <span className="truncate">{pageTitle}</span>
          </h1>
          {pageNavigation}
          {pageSubtitle && (
            <span className="ml-auto shrink-0 truncate text-px-10 text-slate-500 sm:text-xs">
              {pageSubtitle}
            </span>
          )}
          {pageAction && (
            <Link
              href={pageAction.href}
              className={`${pageSubtitle ? "" : "ml-auto "}shrink-0 whitespace-nowrap rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-bold text-red-700 transition-colors hover:bg-red-100`}
            >
              {pageAction.label}
            </Link>
          )}
          {/* PC 학생 화면은 머리 줄이 숨으므로 역할 전환을 배너 오른쪽에 둔다(globals.css .banner-role). */}
          <div className="banner-role hidden shrink-0 items-center"><RoleViewSwitch modeHint={roleMode} /></div>
        </PageContainer>
      </div>
    </>
  );
}
