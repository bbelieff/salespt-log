/**
 * MCP 커넥터 계약(mcp-connector PR-1, belie 2026-12-13). 수강생이 Claude·ChatGPT 에 말로 시키면 STEP 1~3 에 기록한다.
 * 경영일지가 OAuth 2.1 인가 서버를 겸한다(ADR-0041). 토큰·코드는 원문을 저장하지 않고 SHA-256 해시(hex 64자)만 다룬다.
 * SSOT: data-model.md 「MCP 커넥터」 · plan docs/plans/active/mcp-connector.md.
 */
import { z } from "zod";
import { hasIdNumber } from "@/util/id-number";
import { isValidISODate } from "@/util/week";
import { Channel } from "./channel";
import { Progress } from "./contract";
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

/** STEP 2 계약 — addFromContract 와 같은 세 칸(부가세 제외 원 단위). leadId 가 있으면 그 DB 업체와 잇는다. */
export const AddContractInput = z.object({
  contractDate: day,
  company,
  fee: z.number().int().min(0).max(10_000_000_000),
  leadId: z.preprocess(dropEmpty, z.string().uuid("find_company 의 leadId 를 넣어 주세요").optional()),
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

/* ── 비서 1차(belie 2026-12-15) — 조회 · 고치기·지우기 · 일정 변경 ─────── */

const optDay = z.union([day, z.literal("")]).default("");
const leadId = z.string().uuid();

/** 오늘(또는 그날) 할 일 한눈에 — 미팅 · 다시 연락할 곳 · 할 일. 날짜를 비우면 오늘(한국). */
export const TodayBriefInput = z.object({ date: optDay });
/** 업체 한 곳의 기록 요약(상담 메모·부재·미팅·계약·수납). */
export const CompanyDetailInput = z.object({ leadId });
/** 기간 실적 — 이번 주(월~일)·이번 달·직접(from~to). */
export const MyStatsInput = z.object({
  period: z.enum(["week", "month", "custom"]).default("week"),
  from: optDay,
  to: optDay,
});
/** 계약 목록 — unpaidOnly 면 수납이 덜 된 계약만. */
export const ListContractsInput = z.object({ unpaidOnly: z.boolean().default(false) });

/** DB 목록 업체 고치기 — 준 칸만 바꾼다. */
export const UpdateCompanyInput = z.object({
  leadId,
  company: company.optional(),
  owner: z.string().trim().max(50).optional(),
  phone: z.string().trim().max(30).optional(),
  supplier: z.string().trim().max(100).optional(),
  memo: z.string().max(2000).optional(),
  date: day.optional(),
  channel: Channel.optional(),
});
/** DB 목록 업체 지우기(휴지통으로) — confirmRevision 없이 부르면 지울 내용만 보여 준다. */
export const DeleteCompanyInput = z.object({ leadId, confirmRevision: z.number().int().min(0).optional() });
/** 예약된 미팅을 다른 날·시각으로 옮기기(화면 「일정 변경」과 같다 — 새 미팅 + 원래 미팅은 「변경」). */
export const RescheduleMeetingInput = z.object({
  meetingId: z.string().min(1).max(100),
  meetingDate: day,
  time: hhmm,
  place: z.string().trim().max(200).default(""),
  reason: z.string().max(500).default(""),
});
/** 할 일 지우기(휴지통으로). */
export const RemoveTodoInput = z.object({ todoId: z.string().min(1).max(100) });

/* ── 업무도구(2026-12-16 belie 「mcp가 업무도구에도 접근」) — 모두 읽기 전용 ── */

/** 맞춤검색엔진이 찾는 분야 — 사업자정보·공고·뉴스 칸(lib/types/research.ts ResearchFetch 와 같은 이름). */
export const MCP_RESEARCH_PARTS = ["business", "grants", "companyNews", "industryNews", "regionNews", "policyNews", "costNews", "riskNews", "opinionNews"] as const;
/** 업체 조사 — 내 DB 업체(leadId) 또는 업체명·사업자번호. 둘 다 없으면 거절. */
export const ResearchCompanyInput = z.object({
  leadId: leadId.optional(),
  company: z.string().trim().max(100).default(""),
  bizNo: z.string().trim().max(20).default(""),
  parts: z.array(z.enum(MCP_RESEARCH_PARTS)).min(1).max(MCP_RESEARCH_PARTS.length).default(["business", "grants", "companyNews", "industryNews"]),
}).refine((v) => !!v.leadId || !!v.company || !!v.bizNo, { message: "leadId·company·bizNo 중 하나는 필요해요" });
/** 내 계약 업체별 맞춤공고 — company 를 주면 그 업체(이름 일부)만. */
export const GrantMatchesInput = z.object({ company: z.string().trim().max(100).default("") });
/** 정책자금뉴스 — 최근 공고, keyword 로 좁힘. */
export const PolicyNewsInput = z.object({
  keyword: z.string().trim().max(30).default(""),
  limit: z.number().int().min(1).max(30).default(10),
});
/** 트레이닝일지 — logId 없으면 목록, 있으면 그 일지 본문. */
export const TrainingLogInput = z.object({ logId: z.string().regex(/^[0-9a-f-]{32,36}$/i).optional() });
/** 업무도구 바로가기 목록(입력 없음). */
export const WorkToolsInput = z.object({});

/* ── 진행건·업체정보(2026-12-29 belie) — 보낸 칸만 바꾼다 ─────────────── */

/** 빈 글자·null 은 「안 보냄」 — AI 가 모르는 칸을 비워 보내도 적힌 기록을 지우지 않는다(지우기는 화면에서만). */
function dropEmpty(v: unknown): unknown {
  if (Array.isArray(v)) {
    const rows = v.map(dropEmpty).filter((x) => x !== undefined);
    return rows.length ? rows : undefined;
  }
  if (v && typeof v === "object") {
    const kept = Object.entries(v).map(([k, x]) => [k, dropEmpty(x)] as const).filter(([, x]) => x !== undefined);
    return kept.length ? Object.fromEntries(kept) : undefined;
  }
  return v === null || (typeof v === "string" && !v.trim()) ? undefined : v;
}

function refuseIdNumbers(v: unknown, ctx: z.RefinementCtx, path: string[] = []): void {
  if (typeof v === "string" && hasIdNumber(v)) {
    ctx.addIssue({ code: "custom", path, message: "주민등록번호처럼 보이는 13자리 번호는 AI 로 받지 않아요. 경영일지 화면에서 적어 주세요" });
  } else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) refuseIdNumbers(x, ctx, [...path, k]);
}

/** 모르는 칸은 버리지 않고 거절한다 — 버리면 저장된 줄 안다. 주민등록번호 칸을 만들어 보내도 여기서 걸린다. */
const refuseUnknown: z.ZodErrorMap = (issue, ctx) => ({
  message: issue.code === "unrecognized_keys" ? `받지 않는 칸이에요(${issue.keys.join(", ")}). 주민등록번호·생년월일은 경영일지 화면에서만 적어요` : ctx.defaultError,
});

/** 보낸 칸만 바꾸는 도구의 입력 — 빈 값 무시 · 모르는 칸 거절 · 주민등록번호 거절. */
export const partialInput = <S extends z.ZodRawShape>(shape: S) =>
  z.preprocess((v) => dropEmpty(v) ?? {}, z.object(shape, { errorMap: refuseUnknown }).strict().superRefine((v, ctx) => refuseIdNumbers(v, ctx)));

export const realDay = z.string().refine(isValidISODate, "있는 날짜를 YYYY-MM-DD 로 적어 주세요");

/** STEP 3 진행건 — slot 이 없으면 새 진행건(institution 필수). done = 이미 한 일 한 건. */
export const SaveProgressInput = partialInput({
  contractRow: z.number().int().min(3),
  slot: z.number().int().min(1).optional(),
  institution: z.string().trim().max(100).optional(),
  product: z.string().trim().max(100).optional(),
  status: z.string().trim().max(200).optional(),
  progress: Progress.optional(),
  reason: z.string().trim().max(500).optional(),
  memo: z.string().trim().max(2000).optional(),
  done: z.object({ title: z.string().trim().max(200), date: realDay.optional(), time: hhmm.optional() }).strict("title·date·time 만 받아요").optional(),
  /** 「이미 있는 진행건」을 본 사람이 따로 하나 더 만들라고 했을 때만 true. */
  allowDuplicate: z.boolean().default(false),
});

/**
 * 확인이 필요한 쓰기 = 지우기뿐(2026-12-15 belie 「확인 단계 줄이기」 — D4 를 바꿈). 미팅·계약·수납도 바로 저장하고,
 * 잘못 넣으면 고치기·지우기·일정 변경으로 되돌린다. 지우기는 두 번 부른다(내용 확인 → confirmRevision).
 */
export const MCP_CONFIRM_TOOLS = ["delete_company"] as const;
export const MCP_DIRECT_TOOLS = [
  "add_db", "log_contact", "add_todo", "book_meeting", "meeting_result", "add_contract", "add_payment",
  "update_company", "reschedule_meeting", "remove_todo", "save_progress", "update_company_info",
] as const;
export const McpWriteTool = z.enum([...MCP_CONFIRM_TOOLS, ...MCP_DIRECT_TOOLS]);
export type McpWriteTool = z.infer<typeof McpWriteTool>;

/** 연결 관리 화면의 STEP 별 기록 수 — 도구 → 단계. */
export const MCP_TOOL_STEP: Record<McpWriteTool, 1 | 2 | 3> = {
  add_db: 1, log_contact: 1, update_company: 1, delete_company: 1, update_company_info: 1,
  book_meeting: 2, meeting_result: 2, add_contract: 2, reschedule_meeting: 2,
  add_payment: 3, add_todo: 3, remove_todo: 3, save_progress: 3,
};
