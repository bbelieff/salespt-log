"use client";
/**
 * 인증 서류 조회 화면 — 간편인증(/work-tools/simple-auth, 미팅 전 준비)과 공동인증(/work-tools/cert-docs, 계약 후 실무)이
 * 같은 화면·같은 목록을 쓴다(belie 2026-12-04 「페이지 안에선 묶여 있되 탭에서는 분리」). 들어온 주소가 처음 탭을 정하고,
 * 화면 안에서 탭을 바꾸면 주소·제목도 바꿔 사이드바 강조가 따라온다(입력값은 그대로).
 */
import { useState } from "react";
import TopHeader from "@/components/TopHeader";
import PageContainer from "@/components/PageContainer";
import SimpleAuthPanel from "./SimpleAuthPanel";
import type { Mode } from "./RequestForm";

const SCREEN: Record<Mode, { path: string; title: string }> = {
  simple: { path: "/work-tools/simple-auth", title: "간편인증 서류 조회" },
  cert: { path: "/work-tools/cert-docs", title: "공동인증 서류 조회" },
};

export default function SimpleAuthScreen({ initialMode }: { initialMode: Mode }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  function change(m: Mode) {
    setMode(m);
    window.history.replaceState(null, "", SCREEN[m].path);
    document.title = document.title.replace(SCREEN[m === "cert" ? "simple" : "cert"].title, SCREEN[m].title);
  }
  return (
    <>
      <TopHeader pageEmoji="🔐" pageTitle={SCREEN[mode].title} />
      <section className="px-4">
        <PageContainer width="fluid">
          <SimpleAuthPanel initialMode={initialMode} onModeChange={change} />
        </PageContainer>
      </section>
    </>
  );
}
