/**
 * MCP 커넥터 목업(2026-12-13). 동의 화면은 단독 페이지, 연결 관리는 실제 사이드바·헤더 안.
 * ?s=consent|consent-busy|consent-error|denied|list|empty|off|chat — 모두 합성 데이터.
 */
import { useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import DirtyProvider from "@/components/DirtyGuard";
import DesktopNav from "@/components/desktop/DesktopNav";
import TopHeader from "@/components/TopHeader";
import PageContainer from "@/components/PageContainer";
import McpConsent from "@/components/mcp/McpConsent";
import McpAuthError from "@/components/mcp/McpAuthError";
import McpConnections, { type McpConnection } from "@/components/mcp/McpConnections";

const s = new URLSearchParams(location.search).get("s") || "consent";
const SERVER = "https://salesptlog.online/api/mcp";
const LIST: McpConnection[] = [
  { id: "c1", clientName: "Claude", clientHost: "claude.ai", connectedAt: "2026-12-10", lastUsedAt: "2026-12-13 09:42", writes7d: [9, 3, 2] },
  { id: "c2", clientName: "ChatGPT", clientHost: "chatgpt.com", connectedAt: "2026-12-12", lastUsedAt: null, writes7d: [0, 0, 0] },
];

function Consent() {
  const [busy, setBusy] = useState<"allow" | "deny" | null>(s === "consent-busy" ? "allow" : null);
  return <McpConsent clientName="Claude" clientHost="claude.ai" email="yeonseup.sayongja@example.invalid"
    busy={busy} error={s === "consent-error" ? "연결하지 못했어요. Claude에서 연결을 다시 시작해 주세요." : null}
    onAllow={() => setBusy("allow")} onDeny={() => setBusy("deny")} />;
}

function Settings() {
  const [list, setList] = useState(s === "empty" ? [] : LIST);
  return <>
    <TopHeader pageEmoji="🔌" pageTitle="연결된 AI 앱" pageSubtitle="Claude · ChatGPT" />
    <section className="px-4 pb-10">
      <PageContainer width="narrow">
        <McpConnections serverUrl={SERVER} enabled={s !== "off"} connections={list}
          onDisconnect={async (id) => { await new Promise((r) => setTimeout(r, 400)); setList((l) => l.filter((c) => c.id !== id)); }} />
      </PageContainer>
    </section>
  </>;
}

/** 대화 예시 — 실제 화면이 아니라 AI 앱 안에서 어떻게 쓰이는지 보여 주는 그림(승인용). */
function Chat() {
  const turns: { who: "me" | "ai" | "tool"; text: string }[] = [
    { who: "me", text: "달빛분식 사장님이랑 통화했어. 다음 주 화요일 오후 2시에 가게에서 미팅하기로 했어." },
    { who: "tool", text: "경영일지 · find_company 「달빛분식」 → DB 목록 1건 (2026-12-02 매입DB)" },
    { who: "tool", text: "경영일지 · book_meeting → 미리보기" },
    { who: "ai", text: "이렇게 저장할까요?\n· 업체: 달빛분식 (매입DB)\n· 미팅: 12월 15일(화) 14:00 · 장소: 가게\n· 컨택 결과: 컨택진행" },
    { who: "me", text: "응 저장해" },
    { who: "tool", text: "경영일지 · confirm → 저장됨" },
    { who: "ai", text: "STEP 2 일정에 넣었어요. 일정 보기: salesptlog.online/schedule" },
    { who: "me", text: "그리고 한결인쇄는 오늘 두 번 전화했는데 안 받았어. 목요일에 다시 걸게." },
    { who: "tool", text: "경영일지 · log_contact → 부재 2회 · 다음 연락 12월 17일(목) 저장됨" },
    { who: "ai", text: "한결인쇄에 부재 2번, 다음 연락일 목요일로 적었어요." },
  ];
  return (
    <main className="mx-auto max-w-xl space-y-3 bg-slate-100 px-4 py-8">
      <p className="text-sm text-slate-500">AI 앱 대화 예시(합성) — 미팅은 미리보기 뒤 저장, 부재·메모는 바로 저장</p>
      {turns.map((t, i) => t.who === "tool"
        ? <p key={i} className="mx-auto w-fit rounded-full bg-slate-200 px-3 py-1 text-xs text-slate-600">{t.text}</p>
        : <p key={i} className={`max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm ${t.who === "me" ? "ml-auto bg-blue-700 text-white" : "border border-slate-200 bg-white text-slate-800"}`}>{t.text}</p>)}
    </main>
  );
}

const shell = (body: ReactNode) => (
  <div className="desktop-shell pc:flex"><DesktopNav /><div className="min-w-0 pc:flex-1"><main className="app-shell-main">{body}</main></div></div>
);

history.replaceState({}, "", `/settings/connections?s=${s}`);
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <DirtyProvider>
      {s === "denied" ? <McpAuthError title="아직 열리지 않았어요" message="이 계정은 AI 앱 연결을 아직 쓸 수 없어요. 열리면 새소식으로 알려 드릴게요." /> : s.startsWith("consent") ? <Consent /> : s === "chat" ? <Chat /> : shell(<Settings />)}
    </DirtyProvider>
  </QueryClientProvider>,
);
