/**
 * 맞춤검색엔진 — 라이브 셸 목업(2026-11-30). 실제 DesktopNav·TopHeader·PageContainer·글꼴 안에 실제 ResearchPanel.
 * ?drawer=1 이면 같은 화면 위에 실제 ResearchDrawer(서랍, 시안 C)를 합성 업체 기록으로 연다. /api 는 server.mjs 가 합성 값으로 답한다.
 */
import { useState } from "react";
import { createRoot } from "react-dom/client";
import "@/app/surfaces.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import DirtyProvider from "@/components/DirtyGuard";
import DesktopNav from "@/components/desktop/DesktopNav";
import TopHeader from "@/components/TopHeader";
import PageContainer from "@/components/PageContainer";
import ResearchPanel from "@/components/research/ResearchPanel";
import ResearchDrawer from "@/components/research/ResearchDrawer";
import { queryFromRecord } from "@/lib/analytics/research";

/** mock-data.mjs LEADS[0] 과 같은 합성 업체(가짜). */
const SAMPLE = queryFromRecord("예시정밀(주)", { 사업자등록번호: "123-81-67899", 소재지: "경기도 안산시 단원구 가상로 12", 업태: "제조", 업종주생산품목: "금속 가공·CNC 부품", 주생산품목: "자동차 브래킷, 하우징", 과년도매출: "1800", 신용점수: "NICE 820", 사업자구분: "법인", 개업일: "2019.03.11", 사대보험직원: "12명" });

// 캡처용 주소 옵션: ?auto=1(합성 업체로 검색까지) · &kw=관광(키워드) · ?drawer=1&run=1(서랍 열고 검색) · &open=정책자금,업계 동향(그 분야 누르기)
const params = new URLSearchParams(location.search);
const drawer = params.get("drawer") === "1";
if (params.get("auto") === "1") {
  const keywords = (params.get("kw") ?? "").split(",").filter(Boolean);
  sessionStorage.setItem("research:handoff", JSON.stringify({ query: { ...SAMPLE, keywords }, run: true }));
}
history.replaceState({}, "", "/work-tools/research");
setTimeout(() => {
  const scope = document.querySelector("dialog[open]") ?? document;
  if (params.get("run") === "1") scope.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
  setTimeout(() => {
    for (const label of (params.get("open") ?? "").split(",").filter(Boolean)) {
      [...scope.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.trim().startsWith(label))?.click();
    }
  }, 300);
}, 500);

function Shell() {
  const [open, setOpen] = useState(drawer);
  return (
    <div className="desktop-shell pc:flex">
      <DesktopNav />
      <div className="min-w-0 pc:flex-1">
        <main className="app-shell-main">
          <TopHeader pageEmoji="🔎" pageTitle="맞춤검색엔진" />
          <section className="px-4">
            <PageContainer width="fluid">
              <ResearchPanel />
            </PageContainer>
          </section>
        </main>
      </div>
      {open && <ResearchDrawer initial={SAMPLE} onClose={() => setOpen(false)} />}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <DirtyProvider><Shell /></DirtyProvider>
  </QueryClientProvider>,
);
