/** /settings/connections — 연결된 AI 앱(mcp-connector PR-2, ADR-0041). */
import TopHeader from "@/components/TopHeader";
import PageContainer from "@/components/PageContainer";
import McpConnectionsPanel from "@/components/mcp/McpConnectionsPanel";

export const metadata = { title: "AI 앱 연결" };

export default function ConnectionsPage() {
  return <>
    <TopHeader pageEmoji="🔗" pageTitle="AI 앱 연결" pageSubtitle="Claude · ChatGPT" />
    <section className="px-4">
      <PageContainer width="narrow">
        <McpConnectionsPanel />
      </PageContainer>
    </section>
  </>;
}
