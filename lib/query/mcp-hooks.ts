/** React Query — 설정 › 연결된 AI 앱(mcp-connector PR-2). 스위치 밖 사람은 enabled:false 만 받는다. */
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export interface McpConnectionsView {
  enabled: boolean;
  serverUrl: string;
  connections: { id: string; clientName: string; clientHost: string; connectedAt: string; lastUsedAt: string | null; writes7d: [number, number, number] }[];
}
const key = ["mcp-connections"] as const;

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error((body as { error?: string }).error ?? `mcp ${res.status}`), { status: res.status });
  return body as T;
}

export function useMcpConnections(enabled = true) {
  return useQuery({
    queryKey: key,
    queryFn: () => fetch("/api/oauth/connections", { cache: "no-store" }).then((r) => json<McpConnectionsView>(r)),
    enabled, staleTime: 10 * 60_000, refetchOnWindowFocus: false, retry: 1,
  });
}

export function useDisconnectMcp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => fetch(`/api/oauth/connections/${encodeURIComponent(id)}`, { method: "DELETE" }).then((r) => json<{ removed: boolean }>(r)),
    onSuccess: (_r, id) => qc.setQueryData<McpConnectionsView>(key, (s) => (s ? { ...s, connections: s.connections.filter((c) => c.id !== id) } : s)),
  });
}
