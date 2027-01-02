/**
 * 3STEP 개편 라이브 목업 — 실제 앱 셸(사이드탭·페이지)을 그대로 띄우고 /api 는 mock.js 가 가상 값으로 답한다.
 * 같은 파일을 지금(origin/master) 코드와 바뀐 코드에 각각 묶어 before/after 두 벌을 만든다(build.mjs).
 * 실제 이름·전화·계정 없음. 운영 API·OAuth 호출 없음.
 */
import React, { Suspense } from "react";
// app/layout.tsx 가 globals.css(=style.css, Tailwind) 다음에 싣는 공용 판 모양.
import "@/app/surfaces.css";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import DirtyProvider from "@/components/DirtyGuard";
import DesktopNav from "@/components/desktop/DesktopNav";
import FollowUpsLauncher from "@/components/dashboard/FollowUpsLauncher";
// 기본 묶음은 빈 껍데기(build.mjs stub), --with-guide 면 진짜 새소식 게이트 → 영업 3단계 첫 안내.
import AnnouncementsGate from "@/components/announcements/AnnouncementsGate";
import { LoadingProvider } from "@/components/ui/LoadingProvider";
import Dashboard from "@/app/(app)/dashboard/page";
import Db from "@/app/(app)/db/page";
import DbSheet from "@/app/(app)/db-sheet/page";
import Contact from "@/app/(app)/contact/page";
import Schedule from "@/app/(app)/schedule/page";
import Payment from "@/app/(app)/payment/page";
import Calendar from "@/app/(app)/calendar/page";
import Trash from "@/app/(app)/trash/page";
import WeeklyGoalPage from "@/components/weekly-goals/WeeklyGoalPage";

const ROUTES: Record<string, () => React.ReactElement> = {
  "/dashboard": () => <Dashboard />,
  "/db": () => <Db />,
  "/db-sheet": () => <DbSheet />,
  "/contact": () => <Contact />,
  "/schedule": () => <Schedule />,
  "/payment": () => <Payment />,
  "/calendar": () => <Calendar />,
  "/trash": () => <Trash />,
};

function Missing({ path }: { path: string }) {
  return (
    <div className="mx-auto max-w-md p-10 text-center text-sm text-slate-500">
      <p className="text-base font-bold text-slate-700">목업에 없는 화면</p>
      <p className="mt-1">{path}</p>
    </div>
  );
}

function Shell() {
  const path = usePathname();
  // 주간목표는 지금 앱 공통 틀 밖(app/weekly-goals) — 바뀐 뒤에는 틀 안. 빌드 변수로 고른다.
  if (path === "/weekly-goals" && !(globalThis as { __WEEKLY_IN_SHELL?: boolean }).__WEEKLY_IN_SHELL) {
    return <WeeklyGoalPage student="" date="" week="" trainer={false} />;
  }
  const page = path === "/weekly-goals" ? <WeeklyGoalPage student="" date="" week="" trainer={false} /> : ROUTES[path]?.() ?? <Missing path={path} />;
  return (
    <div className="min-h-dvh bg-slate-100">
      <DirtyProvider>
        <div className="desktop-shell pc:flex">
          <DesktopNav />
          <div className="min-w-0 pc:flex-1">
            <main className="app-shell-main" key={path}>
              <Suspense fallback={null}>{page}</Suspense>
            </main>
          </div>
        </div>
        <FollowUpsLauncher />
        <AnnouncementsGate />
      </DirtyProvider>
    </div>
  );
}

const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <LoadingProvider>
      <Shell />
    </LoadingProvider>
  </QueryClientProvider>,
);
