/**
 * MCP 서버 본체(mcp-connector PR-3) — Streamable HTTP 의 상태 없는 JSON 응답 모드. 세션·SSE 없음.
 * JSON-RPC 2.0 한 건씩(2025-06-18 부터 일괄 요청 없음). 토큰 확인은 라우트가 먼저 끝내고 caller 를 넘긴다.
 * 스펙: MCP 2025-11-25 basic/transports · server/tools.
 */
import { appBaseUrl } from "@/config";
import { FindCompanyInput, type McpScope } from "@/types/mcp";
import type { McpCaller } from "./mcp-oauth";
import { findCompany, type McpToolResult } from "./mcp-tools";

export const MCP_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;
export const MCP_LATEST_PROTOCOL = MCP_PROTOCOL_VERSIONS[0];
export const isSupportedProtocol = (v: string): boolean => (MCP_PROTOCOL_VERSIONS as readonly string[]).includes(v);

type JsonRpcId = string | number;
type JsonRpcResponse = { jsonrpc: "2.0"; id: JsonRpcId | null } & ({ result: unknown } | { error: { code: number; message: string } });

export const rpcError = (id: JsonRpcId | null, code: number, message: string): JsonRpcResponse => ({ jsonrpc: "2.0", id, error: { code, message } });
const rpcResult = (id: JsonRpcId, result: unknown): JsonRpcResponse => ({ jsonrpc: "2.0", id, result });

type ToolDef = {
  name: string; title: string; description: string; scope: McpScope;
  inputSchema: Record<string, unknown>; annotations: Record<string, boolean>;
  run: (caller: McpCaller, args: unknown) => Promise<McpToolResult | { ok: false; code: "invalid_input"; message: string }>;
};

const TOOLS: ToolDef[] = [
  {
    name: "find_company",
    title: "내 DB에서 업체 찾기",
    description: "경영일지 DB 목록(STEP 1)에서 업체를 찾는다. 업체 이름 일부, 전화번호 4자리 이상, 사업자번호 10자리 중 하나로 검색. 본인 기록만, 최근 DB 순 최대 10건. 기록하기 전에 이 도구로 leadId 를 먼저 찾는다.",
    scope: "records:read",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", minLength: 1, maxLength: 100, description: "업체 이름 일부·전화번호·사업자번호" } },
      required: ["query"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (caller, args) => {
      const p = FindCompanyInput.safeParse(args ?? {});
      if (!p.success) return { ok: false, code: "invalid_input", message: "query 는 1~100자 글자여야 합니다." };
      return findCompany(caller.email, p.data.query);
    },
  },
];

const INSTRUCTIONS = "경영일지 — 영업 기록 앱. 사용자가 말한 영업 활동을 본인 경영일지에 기록한다. 업체를 언급하면 find_company 로 먼저 찾아 leadId 를 확인한다.";

function toolResult(r: Awaited<ReturnType<ToolDef["run"]>>) {
  if (r.ok) return { content: [{ type: "text", text: JSON.stringify(r.data) }], structuredContent: r.data, isError: false };
  return { content: [{ type: "text", text: `${r.code}: ${r.message}` }], isError: true };
}

/** 한 메시지 처리. 알림·응답(답할 필요 없는 것)은 null → 라우트가 202. */
export async function handleMcpMessage(msg: unknown, caller: McpCaller): Promise<JsonRpcResponse | null> {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return rpcError(null, -32600, "Invalid Request");
  const m = msg as { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
  if (m.jsonrpc !== "2.0") return rpcError(null, -32600, "Invalid Request");
  const hasId = typeof m.id === "string" || typeof m.id === "number";
  if (typeof m.method !== "string") return hasId ? rpcError(m.id as JsonRpcId, -32600, "Invalid Request") : null; // 클라이언트가 보낸 응답
  if (!hasId) return null; // 알림(notifications/initialized 등)
  const id = m.id as JsonRpcId;
  const params = (m.params && typeof m.params === "object" ? m.params : {}) as Record<string, unknown>;

  switch (m.method) {
    case "initialize": {
      const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      return rpcResult(id, {
        protocolVersion: isSupportedProtocol(asked) ? asked : MCP_LATEST_PROTOCOL,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "salespt-log", title: "경영일지", version: "1.0.0", websiteUrl: appBaseUrl() },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return rpcResult(id, {});
    case "tools/list":
      return rpcResult(id, {
        tools: TOOLS.filter((t) => caller.scopes.includes(t.scope))
          .map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations })),
      });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) return rpcError(id, -32602, `Unknown tool: ${String(params.name)}`);
      if (!caller.scopes.includes(tool.scope)) return rpcResult(id, toolResult({ ok: false, code: "unavailable", message: `이 연결에는 ${tool.scope} 권한이 없습니다. 연결을 다시 해 주세요.` }));
      return rpcResult(id, toolResult(await tool.run(caller, params.arguments)));
    }
    default:
      return rpcError(id, -32601, "Method not found");
  }
}
