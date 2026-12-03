import TopHeader from "@/components/TopHeader";
import PageContainer from "@/components/PageContainer";
import WorkToolsDirectory from "@/components/work-tools/WorkToolsDirectory";

export const metadata = { title: "업무도구" };

/** /work-tools — 업무도구 안내(belie 2026-12-03). 사이드바 「업무도구」 제목 줄이 여기로 온다. 로그인은 middleware. */
export default function WorkToolsPage() {
  return (
    <>
      <TopHeader pageEmoji="🧰" pageTitle="업무도구" />
      <section className="px-4">
        <PageContainer width="xwide">
          <WorkToolsDirectory />
        </PageContainer>
      </section>
    </>
  );
}
