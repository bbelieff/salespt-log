/**
 * 업무도구 안내 — 라이브 셸 목업(2026-12-03). 실제 DesktopNav·TopHeader·PageContainer·글꼴 안에 실제 WorkToolsDirectory.
 * /api/me 는 server.mjs 가 합성 값으로 답한다(NO_DRIVE=1 이면 드라이브 연결 전).
 */
import { createRoot } from "react-dom/client";
import "@/app/surfaces.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import DirtyProvider from "@/components/DirtyGuard";
import DesktopNav from "@/components/desktop/DesktopNav";
import TopHeader from "@/components/TopHeader";
import PageContainer from "@/components/PageContainer";
import WorkToolsDirectory from "@/components/work-tools/WorkToolsDirectory";

history.replaceState({}, "", "/work-tools");

function Shell() {
  return (
    <div className="desktop-shell pc:flex">
      <DesktopNav />
      <div className="min-w-0 pc:flex-1">
        <main className="app-shell-main">
          <TopHeader pageEmoji="🧰" pageTitle="업무도구" />
          <section className="px-4">
            <PageContainer width="xwide">
              <WorkToolsDirectory />
            </PageContainer>
          </section>
        </main>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <DirtyProvider><Shell /></DirtyProvider>
  </QueryClientProvider>,
);
