import TopHeader from "@/components/TopHeader";
import PageContainer from "@/components/PageContainer";
import ResearchPanel from "@/components/research/ResearchPanel";

export const metadata = { title: "맞춤검색엔진" };

/** 업무도구 — 맞춤검색엔진(docs/plans/active/research-engine.md). 로그인은 middleware, 권한은 API 가 본다. */
export default function ResearchPage() {
  return (
    <>
      <TopHeader pageEmoji="🔎" pageTitle="맞춤검색엔진" />
      <section className="px-4">
        <PageContainer width="fluid">
          <ResearchPanel />
        </PageContainer>
      </section>
    </>
  );
}
