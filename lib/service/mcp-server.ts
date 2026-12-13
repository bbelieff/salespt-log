/**
 * MCP 서버 본체(mcp-connector PR-3) — Streamable HTTP 의 상태 없는 JSON 응답 모드. 세션·SSE 없음.
 * JSON-RPC 2.0 한 건씩(2025-06-18 부터 일괄 요청 없음). 토큰 확인은 라우트가 먼저 끝내고 caller 를 넘긴다.
 * 스펙: MCP 2025-11-25 basic/transports · server/tools.
 */
import { appBaseUrl } from "@/config";
import type { z } from "zod";
import { Channel } from "@/types/channel";
import { DbSheetResult } from "@/types/db-sheet";
import {
  AddContractInput, AddDbInput, AddPaymentInput, AddTodoInput, BookMeetingInput, ConfirmInput, FindCompanyInput,
  LogContactInput, MCP_TOOL_STEP, MeetingResultInput, type McpScope, type McpWriteTool,
} from "@/types/mcp";
import { recordMcpWrite } from "@/repo/db/mcp-oauth";
import type { McpCaller } from "./mcp-oauth";
import { findCompany, mcpFail, type McpToolResult } from "./mcp-tools";
import { addDb, addTodo, logContact } from "./mcp-write";
import { confirmPreview, previewAddContract, previewAddPayment, previewBookMeeting, previewMeetingResult } from "./mcp-confirm";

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
  run: (caller: McpCaller, args: unknown) => Promise<McpToolResult>;
};

const day = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", description: "YYYY-MM-DD (한국 날짜)" };
const hhmm = { type: "string", pattern: "^([01]\\d|2[0-3]):[0-5]\\d$", description: "HH:MM 24시간" };
const str = (max: number, description: string) => ({ type: "string", maxLength: max, description });
const obj = (properties: Record<string, unknown>, required: string[]) => ({ type: "object", properties, required, additionalProperties: false });
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const PREVIEW = { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false };

/** 입력 검사 → 실행. 바로 저장 도구는 성공하면 연결 카드의 기록 수를 하나 올린다. */
function tool<S extends z.ZodTypeAny>(schema: S, bad: string, fn: (caller: McpCaller, input: z.output<S>) => Promise<McpToolResult>, direct?: McpWriteTool) {
  return async (caller: McpCaller, args: unknown): Promise<McpToolResult> => {
    const p = schema.safeParse(args ?? {});
    if (!p.success) return mcpFail("invalid_input", `${bad} (${p.error.issues.map((i) => `${i.path.join(".") || "입력"}: ${i.message}`).join("; ")})`);
    const out = await fn(caller, p.data);
    if (out.ok && direct) await recordMcpWrite(caller.grantId, direct, MCP_TOOL_STEP[direct]);
    return out;
  };
}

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
    run: tool(FindCompanyInput, "query 는 1~100자 글자여야 합니다.", (c, i) => findCompany(c.email, i.query)),
  },
  {
    name: "add_db",
    title: "STEP 1 DB 추가",
    description: "새 업체를 DB 목록(STEP 1)에 바로 추가한다. 먼저 find_company 로 이미 있는지 확인한다. 같은 업체가 있으면 duplicate 를 돌려주니 사용자에게 묻고, 「그래도 추가」라고 하면 allowDuplicate:true 로 다시 부른다.",
    scope: "records:write",
    inputSchema: obj({
      date: { ...day, description: "DB 받은 날(YYYY-MM-DD). 모르면 오늘" },
      channel: { type: "string", enum: Channel.options, description: "DB 유형" },
      company: str(100, "업체명"), owner: str(50, "대표자명"), phone: str(30, "전화번호"),
      supplier: str(100, "DB 공급처"), memo: str(2000, "메모"),
      allowDuplicate: { type: "boolean", description: "중복 경고 뒤 사용자가 그래도 추가하라고 했을 때만 true" },
    }, ["date", "channel", "company"]),
    annotations: WRITE,
    run: tool(AddDbInput, "date·channel·company 를 확인해 주세요.", (c, i) => addDb(c.email, i), "add_db"),
  },
  {
    name: "log_contact",
    title: "STEP 1 컨택 기록",
    description: "DB 목록 업체에 통화(컨택) 결과를 바로 기록한다. 부재면 absenceHours 에 건 시각(8~21시)을, 다시 연락할 날이 있으면 next 를 넣는다. 메모는 기존 상담메모 뒤에 이어 적는다. 미팅을 잡았으면 이 도구 대신 book_meeting.",
    scope: "records:write",
    inputSchema: obj({
      leadId: { type: "string", format: "uuid", description: "find_company 의 leadId" },
      date: { ...day, description: "통화한 날" },
      result: { type: "string", enum: DbSheetResult.options.filter((r) => r !== "컨택진행"), description: "컨택 결과" },
      note: str(2000, "상담 메모(이어 적음)"),
      absenceHours: { type: "array", items: { type: "integer", minimum: 8, maximum: 21 }, maxItems: 10, description: "부재일 때 건 시각(시)" },
      next: { type: "string", description: "다음 연락일 YYYY-MM-DD (없으면 생략)" },
    }, ["leadId", "date", "result"]),
    annotations: WRITE,
    run: tool(LogContactInput, "leadId·date·result 를 확인해 주세요.", (c, i) => logContact(c.email, i), "log_contact"),
  },
  {
    name: "book_meeting",
    title: "STEP 2 미팅 잡기(미리보기)",
    description: "DB 목록 업체에 미팅을 잡는 미리보기를 만든다 — 아직 저장하지 않는다. 돌려준 summary 를 사용자에게 보여 주고 확인을 받은 뒤 confirm(previewId) 로 저장한다. 저장하면 미팅이 STEP 2 일정에 들어가고 컨택결과는 미팅예약이 된다.",
    scope: "records:write",
    inputSchema: obj({
      leadId: { type: "string", format: "uuid", description: "find_company 의 leadId (DB 목록에 없으면 add_db 먼저)" },
      company: str(100, "업체명(확인용)"),
      meetingDate: { ...day, description: "미팅 날" }, time: { ...hhmm, description: "미팅 시각" },
      place: str(200, "미팅 장소"), note: str(500, "예약 메모"),
    }, ["leadId", "company", "meetingDate", "time", "place"]),
    annotations: PREVIEW,
    run: tool(BookMeetingInput, "leadId·meetingDate·time·place 를 확인해 주세요.", previewBookMeeting),
  },
  {
    name: "meeting_result",
    title: "STEP 2 미팅 결과(미리보기)",
    description: "예약된 미팅의 결과(계약·완료·취소) 미리보기를 만든다 — 아직 저장하지 않는다. 계약이면 fee 에 수임비(원, 부가세 제외)를 넣는다. summary 를 사용자에게 보여 주고 확인을 받은 뒤 confirm(previewId).",
    scope: "records:write",
    inputSchema: obj({
      meetingId: { type: "string", description: "find_company 의 meetingId" },
      status: { type: "string", enum: ["계약", "완료", "취소"] },
      reason: str(500, "완료·취소 사유 또는 계약 조건"),
      fee: { type: "integer", minimum: 0, description: "계약 수임비(원, 부가세 제외)" },
    }, ["meetingId", "status"]),
    annotations: PREVIEW,
    run: tool(MeetingResultInput, "meetingId·status 를 확인해 주세요.", previewMeetingResult),
  },
  {
    name: "add_contract",
    title: "STEP 2 계약 추가(미리보기)",
    description: "계약을 실무/수납에 넣는 미리보기를 만든다 — 아직 저장하지 않는다. 그날 그 업체 예약 미팅이 있으면 그 미팅을 계약으로 바꾼다. 미팅 결과로 계약했으면 meeting_result 를 쓴다. summary 를 보여 주고 확인을 받은 뒤 confirm(previewId).",
    scope: "records:write",
    inputSchema: obj({
      contractDate: { ...day, description: "계약일" }, company: str(100, "업체명"),
      fee: { type: "integer", minimum: 1, description: "수임비(원, 부가세 제외)" },
    }, ["contractDate", "company", "fee"]),
    annotations: PREVIEW,
    run: tool(AddContractInput, "contractDate·company·fee 를 확인해 주세요.", previewAddContract),
  },
  {
    name: "add_payment",
    title: "STEP 3 수납 기록(미리보기)",
    description: "계약 업체의 수납(입금) 미리보기를 만든다 — 아직 저장하지 않는다. 진행기관이 여럿이면 institution 으로 어느 진행건인지 적는다. summary 를 보여 주고 확인을 받은 뒤 confirm(previewId).",
    scope: "records:write",
    inputSchema: obj({
      contractRow: { type: "integer", minimum: 3, description: "find_company 의 contractRow" },
      amount: { type: "integer", minimum: 1, description: "수납액(원)" },
      paidAt: { ...day, description: "수납일" },
      institution: str(100, "진행기관(예: 신용보증기금)"), note: str(500, "메모"),
    }, ["contractRow", "amount", "paidAt"]),
    annotations: PREVIEW,
    run: tool(AddPaymentInput, "contractRow·amount·paidAt 를 확인해 주세요.", previewAddPayment),
  },
  {
    name: "add_todo",
    title: "STEP 3 할 일 추가",
    description: "할 일·일정을 바로 추가한다. company 가 계약 업체 하나와 맞으면 그 업체의 실무 할 일로, 아니면 캘린더 일반 일정으로 들어간다.",
    scope: "records:write",
    inputSchema: obj({
      title: str(200, "할 일"), dueDate: { ...day, description: "할 날" },
      time: { type: "string", description: "HH:MM (없으면 생략)" },
      company: str(100, "관련 업체명"), detail: str(2000, "자세한 내용"),
    }, ["title", "dueDate"]),
    annotations: WRITE,
    run: tool(AddTodoInput, "title·dueDate 를 확인해 주세요.", (c, i) => addTodo(c.email, i), "add_todo"),
  },
  {
    name: "confirm",
    title: "미리보기 저장",
    description: "book_meeting·meeting_result·add_contract·add_payment 미리보기를 저장한다. 사용자가 summary 를 보고 저장하라고 답했을 때만 부른다. 같은 previewId 를 두 번 불러도 한 번만 저장된다. 10분 지나면 만료.",
    scope: "records:write",
    inputSchema: obj({ previewId: { type: "string", format: "uuid" } }, ["previewId"]),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: tool(ConfirmInput, "previewId 를 확인해 주세요.", (c, i) => confirmPreview(c, i.previewId)),
  },
];

const INSTRUCTIONS = [
  "경영일지 — 영업 기록 앱. 사용자가 말한 영업 활동을 본인 경영일지에 기록한다.",
  "업체를 언급하면 find_company 로 먼저 찾아 leadId·meetingId·contractRow 를 확인한다. DB 목록에 없으면 add_db 로 추가한다.",
  "DB 추가·컨택 기록·할 일은 바로 저장된다. 미팅·미팅 결과·계약·수납은 미리보기만 만들어지니 summary 를 사용자에게 보여 주고, 저장하라는 답을 받은 뒤에만 confirm 한다.",
  "날짜는 한국 날짜, 금액은 원 단위(부가세 제외).",
].join(" ");

function toolResult(r: Awaited<ReturnType<ToolDef["run"]>>) {
  if (r.ok) return { content: [{ type: "text", text: JSON.stringify(r.data) }], structuredContent: r.data, isError: false };
  return { content: [{ type: "text", text: `${r.code}: ${r.message}${r.data ? ` ${JSON.stringify(r.data)}` : ""}` }], isError: true };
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
