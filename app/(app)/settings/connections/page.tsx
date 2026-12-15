/** /settings/connections — AI 비서: 연결 방법·사용법·연결된 앱(mcp-connector PR-2, ADR-0041 · 비서 안내 2026-12-16). */
import TopHeader from "@/components/TopHeader";
import PageContainer from "@/components/PageContainer";
import McpConnectionsPanel from "@/components/mcp/McpConnectionsPanel";

export const metadata = { title: "AI 비서" };

export default function ConnectionsPage() {
  return <>
    <TopHeader pageEmoji="🤖" pageTitle="AI 비서" pageSubtitle="Claude · ChatGPT 에 말로 기록·조회" />
    <section className="px-4">
      <PageContainer width="narrow">
        <McpConnectionsPanel />
      </PageContainer>
    </section>
  </>;
}
