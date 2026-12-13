/**
 * MCP 커넥터 계약(mcp-connector PR-1, belie 2026-12-13). 수강생이 Claude·ChatGPT 에 말로 시키면 STEP 1~3 에 기록한다.
 * 경영일지가 OAuth 2.1 인가 서버를 겸한다(ADR-0041). 토큰·코드는 원문을 저장하지 않고 SHA-256 해시(hex 64자)만 다룬다.
 * SSOT: data-model.md 「MCP 커넥터」 · plan docs/plans/active/mcp-connector.md.
 */
import { z } from "zod";
import { Channel } from "./channel";
import { DbSheetResult } from "./db-sheet";

/** records:read = 내 DB 목록 찾기 · records:write = STEP 1~3 기록 · offline_access = 갱신 토큰. */
export const McpScope = z.enum(["records:read", "records:write", "offline_access"]);
export type McpScope = z.infer<typeof McpScope>;

/** cimd = client_id 가 https 주소(Client ID Metadata Document) · dcr = 동적 등록(RFC 7591)으로 발급. */
export const McpClientKind = z.enum(["cimd", "dcr"]);
export type McpClientKind = z.infer<typeof McpClientKind>;

/** SHA-256 hex — 토큰·코드 원문이 아닌 해시만 저장·전달한다. */
export const TokenHash = z.string().regex(/^[0-9a-f]{64}$/);

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const iso = z.string().datetime({ offset: true });

export const McpClient = z.object({
  clientId: z.string().min(1).max(500),
  kind: McpClientKind,
  name: z.string().min(1).max(100),
  redirectUris: z.array(z.string().url()).min(1).max(10),
  createdAt: iso,
});
export type McpClient = z.infer<typeof McpClient>;

/** 연결 하나 = 한 사람이 한 앱에 허용한 것. 끊기(revokedAt) = 그 연결의 모든 토큰 폐기. */
export const McpGrant = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  clientId: z.string().min(1),
  scopes: z.array(McpScope).min(1),
  createdAt: iso,
  lastUsedAt: iso.nullable(),
  revokedAt: iso.nullable(),
});
export type McpGrant = z.infer<typeof McpGrant>;

/** 저장된 토큰 행 — 원문 칸은 없다(계약 시험). access 1시간 · refresh 30일 회전. */
export const McpToken = z.object({
  tokenHash: TokenHash,
  grantId: z.string().uuid(),
  kind: z.enum(["access", "refresh"]),
  resource: z.string().url(),
  expiresAt: iso,
  revokedAt: iso.nullable(),
}).strict();
export type McpToken = z.infer<typeof McpToken>;

export const MCP_ACCESS_TTL_SEC = 60 * 60;
export const MCP_REFRESH_TTL_SEC = 30 * 24 * 60 * 60;
export const MCP_CODE_TTL_SEC = 10 * 60;
export const MCP_PREVIEW_TTL_SEC = 10 * 60;

/* ── 도구 입력(PR-3·4 가 그대로 쓴다) ─────────────────────────── */

const company = z.string().trim().min(1).max(100);
const phone = z.string().trim().max(30).default("");
const memo = z.string().max(2000).default("");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/** 내 DB 목록에서 업체 찾기 — 이름·전화·사업자번호 중 하나. */
export const FindCompanyInput = z.object({ query: z.string().trim().min(1).max(100) });

/** STEP 1 DB 추가 — 날짜·유형은 필수(DbSheetLeadInput 과 같은 규칙). */
export const AddDbInput = z.object({
  date: day,
  channel: Channel,
  company,
  owner: z.string().trim().max(50).default(""),
  phone,
  supplier: z.string().trim().max(100).default(""),
  memo,
  /** 중복 경고를 본 사람이 「그래도 추가」라고 했을 때만 true. */
  allowDuplicate: z.boolean().default(false),
});

/** STEP 1 컨택 기록 — 결과·메모, 부재면 걸었던 시각, 다음 연락일. */
export const LogContactInput = z.object({
  leadId: z.string().uuid(),
  date: day,
  result: DbSheetResult,
  note: memo,
  absenceHours: z.array(z.number().int().min(8).max(21)).max(10).default([]),
  next: z.union([day, z.literal("")]).default(""),
});

/** STEP 2 미팅 예약 — leadId 가 있으면 DB 목록 경로, 없으면 단독 미팅. 미리보기 → confirm. */
export const BookMeetingInput = z.object({
  leadId: z.string().uuid().optional(),
  company,
  meetingDate: day,
  time: hhmm,
  place: z.string().trim().min(1).max(200),
  note: z.string().max(500).default(""),
});

export const MeetingResultInput = z.object({
  meetingId: z.string().min(1),
  status: z.enum(["계약", "완료", "변경", "취소"]),
  reason: z.string().max(500).default(""),
  fee: z.number().int().min(0).optional(),
});

/** STEP 2 계약 — addFromContract 와 같은 세 칸(부가세 제외 원 단위). */
export const AddContractInput = z.object({
  contractDate: day,
  company,
  fee: z.number().int().min(0).max(10_000_000_000),
});

/** STEP 3 수납 — 계약 줄의 빈 수납 칸 하나에. 원 단위. */
export const AddPaymentInput = z.object({
  contractRow: z.number().int().min(3),
  amount: z.number().int().min(1).max(10_000_000_000),
  paidAt: day,
  institution: z.string().trim().max(100).default(""),
  note: z.string().max(500).default(""),
});

export const AddTodoInput = z.object({
  title: z.string().trim().min(1).max(200),
  dueDate: day,
  time: z.union([hhmm, z.literal("")]).default(""),
  company: z.string().trim().max(100).default(""),
  detail: z.string().max(2000).default(""),
});

/** 미리보기에서 받은 토큰(10분·1회용)으로 저장. */
export const ConfirmInput = z.object({ previewId: z.string().uuid() });

/** 미리보기가 필요한 도구(D4 — 돈·일정이 걸린 기록). 나머지 쓰기는 바로 저장. */
export const MCP_CONFIRM_TOOLS = ["book_meeting", "meeting_result", "add_contract", "add_payment"] as const;
export const MCP_DIRECT_TOOLS = ["add_db", "log_contact", "add_todo"] as const;
export const McpWriteTool = z.enum([...MCP_CONFIRM_TOOLS, ...MCP_DIRECT_TOOLS]);
export type McpWriteTool = z.infer<typeof McpWriteTool>;

/** 연결 관리 화면의 STEP 별 기록 수 — 도구 → 단계. */
export const MCP_TOOL_STEP: Record<McpWriteTool, 1 | 2 | 3> = {
  add_db: 1, log_contact: 1,
  book_meeting: 2, meeting_result: 2, add_contract: 2,
  add_payment: 3, add_todo: 3,
};
