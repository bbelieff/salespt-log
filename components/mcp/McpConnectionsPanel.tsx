"use client";
/** 설정 › 연결된 AI 앱 — 서버 목록을 승인 목업 McpConnections 에 연결(mcp-connector PR-2). */
import { useDisconnectMcp, useMcpConnections } from "@/query/mcp-hooks";
import McpConnections from "./McpConnections";

export default function McpConnectionsPanel() {
  const q = useMcpConnections();
  const off = useDisconnectMcp();
  if (q.isPending) return <p className="py-10 text-center text-sm text-slate-500">불러오는 중…</p>;
  if (q.isError || !q.data) return <p role="alert" className="py-10 text-center text-sm text-red-700">연결 목록을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>;
  return <McpConnections serverUrl={q.data.serverUrl} connections={q.data.connections} enabled={q.data.enabled}
    onDisconnect={async (id) => { await off.mutateAsync(id); }} />;
}
