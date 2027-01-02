/**
 * MCP 서버 본체(mcp-connector PR-3) — Streamable HTTP 의 상태 없는 JSON 응답 모드. 세션·SSE 없음.
 * JSON-RPC 2.0 한 건씩(2025-06-18 부터 일괄 요청 없음). 토큰 확인은 라우트가 먼저 끝내고 caller 를 넘긴다.
 * 스펙: MCP 2025-11-25 basic/transports · server/tools.
 */
import { appBaseUrl } from "@/config";
import type { z } from "zod";
import { Channel } from "@/types/channel";
import { Progress } from "@/types/contract";
import { DbSheetResult } from "@/types/db-sheet";
import { COMPANY_INFO_PROPS, UpdateCompanyInfoInput } from "@/types/mcp-company-info";
import {
  AddContractInput, AddDbInput, AddPaymentInput, AddTodoInput, BookMeetingInput, CompanyDetailInput, DeleteCompanyInput, FindCompanyInput,
  ListContractsInput, LogContactInput, MCP_TOOL_STEP, MeetingResultInput, MyStatsInput, RemoveTodoInput, RescheduleMeetingInput,
  SaveProgressInput, TodayBriefInput, UpdateCompanyInput, type McpScope, type McpWriteTool,
  GrantMatchesInput, MCP_RESEARCH_PARTS, PolicyNewsInput, ResearchCompanyInput, TrainingLogInput, WorkToolsInput,
} from "@/types/mcp";
import { recordMcpWrite } from "@/repo/db/mcp-oauth";
import { maskIdNumbers } from "@/util/id-number";
import type { McpCaller } from "./mcp-oauth";
import { findCompany, inTurn, mcpFail, type McpToolResult } from "./mcp-tools";
import { addDb, addTodo, logContact } from "./mcp-write";
import { addContract, addPayment, bookMeeting, meetingResult } from "./mcp-records";
import { companyDetail, listContracts, myStats, todayBrief } from "./mcp-assist";
import { deleteCompany, removeTodo, rescheduleMeeting, updateCompany } from "./mcp-edit";
import { saveProgress } from "./mcp-progress";
import { updateCompanyInfo } from "./mcp-company-info";
import { grantMatches, policyNews, researchCompany, trainingLog, workTools } from "./mcp-worktools";
import { getMcpPrompt, MCP_PROMPTS } from "./mcp-prompts";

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
const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
/** 맞춤검색엔진은 바깥(국세청·국민연금·뉴스)을 조회한다 — 읽기 전용이지만 열린 세계. */
const LOOKUP = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
const EDIT = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false };
const leadIdProp = { type: "string", format: "uuid", description: "find_company 의 leadId" };
const contractRowProp = { type: "integer", minimum: 3, description: "find_company·list_contracts 의 contractRow" };

/** 입력 검사 → 실행. 쓰기 도구는 한 사람당 하나씩 차례로 돌고, 저장에 성공하면(지우기 확인 단계는 빼고) 연결 카드의 기록 수를 하나 올린다. */
function tool<S extends z.ZodTypeAny>(schema: S, bad: string, fn: (caller: McpCaller, input: z.output<S>) => Promise<McpToolResult>, direct?: McpWriteTool) {
  return async (caller: McpCaller, args: unknown): Promise<McpToolResult> => {
    const p = schema.safeParse(args ?? {});
    if (!p.success) return mcpFail("invalid_input", maskIdNumbers(`${bad} (${p.error.issues.map((i) => `${i.path.join(".") || "입력"}: ${i.message}`).join("; ")})`));
    const out = direct ? await inTurn(caller.email, () => fn(caller, p.data)) : await fn(caller, p.data);
    if (out.ok && direct && out.data.deleted !== false) await recordMcpWrite(caller.grantId, direct, MCP_TOOL_STEP[direct]);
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
    annotations: READ,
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
    title: "STEP 2 미팅 잡기",
    description: "DB 목록 업체에 미팅을 바로 잡는다. 미팅이 STEP 2 일정에 들어가고 컨택결과는 미팅예약이 된다. 돌려준 summary 를 사용자에게 보여 준다. 이미 미팅이 있는 업체는 reschedule_meeting.",
    scope: "records:write",
    inputSchema: obj({
      leadId: { type: "string", format: "uuid", description: "find_company 의 leadId (DB 목록에 없으면 add_db 먼저)" },
      company: str(100, "업체명(확인용)"),
      meetingDate: { ...day, description: "미팅 날" }, time: { ...hhmm, description: "미팅 시각" },
      place: str(200, "미팅 장소"), note: str(500, "예약 메모"),
    }, ["leadId", "company", "meetingDate", "time", "place"]),
    annotations: WRITE,
    run: tool(BookMeetingInput, "leadId·meetingDate·time·place 를 확인해 주세요.", bookMeeting, "book_meeting"),
  },
  {
    name: "meeting_result",
    title: "STEP 2 미팅 결과",
    description: "예약된 미팅의 결과(계약·완료·취소)를 바로 기록한다. 계약이면 fee 에 수임비(원, 부가세 제외)를 넣고, 실무/수납에도 계약 업체로 들어간다. 날짜를 옮기는 건 reschedule_meeting.",
    scope: "records:write",
    inputSchema: obj({
      meetingId: { type: "string", description: "find_company·today_brief 의 meetingId" },
      status: { type: "string", enum: ["계약", "완료", "취소"] },
      reason: str(500, "완료·취소 사유 또는 계약 조건"),
      fee: { type: "integer", minimum: 0, description: "계약 수임비(원, 부가세 제외)" },
    }, ["meetingId", "status"]),
    annotations: WRITE,
    run: tool(MeetingResultInput, "meetingId·status 를 확인해 주세요.", meetingResult, "meeting_result"),
  },
  {
    name: "reschedule_meeting",
    title: "STEP 2 미팅 일정 변경",
    description: "예약된 미팅을 다른 날·시각(장소)으로 옮긴다. 화면의 일정 변경과 같다 — 새 미팅에 「(변경)」이 붙고 원래 미팅은 「변경」으로 남는다.",
    scope: "records:write",
    inputSchema: obj({
      meetingId: { type: "string", description: "find_company·today_brief 의 meetingId" },
      meetingDate: { ...day, description: "새 미팅 날" }, time: { ...hhmm, description: "새 미팅 시각" },
      place: str(200, "새 장소(그대로면 생략)"), reason: str(500, "변경 사유"),
    }, ["meetingId", "meetingDate", "time"]),
    annotations: WRITE,
    run: tool(RescheduleMeetingInput, "meetingId·meetingDate·time 을 확인해 주세요.", (c, i) => rescheduleMeeting(c.email, i), "reschedule_meeting"),
  },
  {
    name: "add_contract",
    title: "STEP 2 계약 추가",
    description: "계약을 실무/수납에 바로 넣는다. DB 목록에 있는 업체면 find_company 의 leadId 를 함께 넣어 그 업체와 잇는다(안 이으면 DB 목록에는 첫 연락 전으로 남는다). 잡힌 미팅이 있으면 그 미팅을 계약으로 바꾼다. 이미 넣은 계약은 같은 contractDate·company 에 leadId 를 더해 부르면 새로 만들지 않고 잇기만 한다. linkCandidate 나 duplicate 가 오면 같은 업체·같은 계약인지 사용자에게 묻고 안내대로 다시 부른다. replaced 가 오면 남은 값(kept)과 빠진 값(dropped)을 사용자에게 보여 준다. 미팅 결과로 계약했으면 meeting_result 를 쓴다.",
    scope: "records:write",
    inputSchema: obj({
      contractDate: { ...day, description: "계약일" }, company: str(100, "업체명"),
      fee: { type: "integer", minimum: 1, description: "수임비(원, 부가세 제외)" },
      leadId: { ...leadIdProp, description: "find_company 의 leadId — DB 목록의 업체와 이을 때" },
    }, ["contractDate", "company", "fee"]),
    annotations: WRITE,
    run: tool(AddContractInput, "contractDate·company·fee 를 확인해 주세요.", addContract, "add_contract"),
  },
  {
    name: "add_payment",
    title: "STEP 3 수납 기록",
    description: "계약 업체의 수납(입금)을 바로 기록한다. contractRow 는 find_company·list_contracts 에서. 진행기관이 여럿이면 institution 으로 어느 진행건인지 적는다.",
    scope: "records:write",
    inputSchema: obj({
      contractRow: contractRowProp,
      amount: { type: "integer", minimum: 1, description: "수납액(원)" },
      paidAt: { ...day, description: "수납일" },
      institution: str(100, "진행기관(예: 신용보증기금)"), note: str(500, "메모"),
    }, ["contractRow", "amount", "paidAt"]),
    annotations: WRITE,
    run: tool(AddPaymentInput, "contractRow·amount·paidAt 를 확인해 주세요.", addPayment, "add_payment"),
  },
  {
    name: "save_progress",
    title: "STEP 3 진행건 기록",
    description: "계약 업체의 실무진행(진행 1·2·3…)에 진행건을 만들거나 고치고, 이미 한 일 한 건을 함께 남긴다. 먼저 list_contracts 로 contractRow 와 지금 진행건(slots)을 본다. 있는 진행건을 고치면 slot 에 그 번호를, 새 진행건이면 slot 을 빼고 institution 을 넣는다. 보낸 칸만 바꾸고 빈 값은 무시한다. duplicate 가 오면 사용자에게 물어 slot 을 넣거나(그 진행건 고치기) allowDuplicate:true 로(따로 하나 더) 다시 부른다. 수납은 add_payment, 앞으로 할 일은 add_todo.",
    scope: "records:write",
    inputSchema: obj({
      contractRow: contractRowProp,
      slot: { type: "integer", minimum: 1, description: "고칠 진행 번호(list_contracts 의 slot). 새 진행건이면 생략" },
      institution: str(100, "진행기관. 새 진행건이면 꼭 넣는다"), product: str(100, "진행상품"),
      status: str(200, "현황(예: 접수완료)"),
      progress: { type: "string", enum: Progress.options.filter(Boolean), description: "진행률" },
      reason: str(500, "조건 대기·중도중지의 사유(그때만)"), memo: str(2000, "이 기관 진행 메모(이어 적음)"),
      done: {
        ...obj({ title: str(200, "한 일"), date: { ...day, description: "한 날. 지난 날짜도 된다(비우면 오늘)" }, time: { ...hhmm, description: "한 시각(비우면 09:00)" } }, ["title"]),
        description: "이미 한 일 한 건",
      },
      allowDuplicate: { type: "boolean", description: "duplicate 를 본 사용자가 따로 하나 더 만들라고 했을 때만 true" },
    }, ["contractRow"]),
    annotations: EDIT,
    run: tool(SaveProgressInput, "저장하지 않았어요. 넣은 칸을 확인해 주세요.", (c, i) => saveProgress(c.email, i), "save_progress"),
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
    name: "update_company",
    title: "STEP 1 업체 정보 고치기",
    description: "DB 목록 업체의 업체명·대표자·전화·공급처·메모·DB 받은 날·유형 중 준 칸만 고친다. 잘못 넣은 것을 바로잡을 때. 신용점수·사업자등록번호·매출 같은 업체정보는 update_company_info.",
    scope: "records:write",
    inputSchema: obj({
      leadId: leadIdProp, company: str(100, "업체명"), owner: str(50, "대표자명"), phone: str(30, "전화번호"),
      supplier: str(100, "DB 공급처"), memo: str(2000, "메모(통째로 바꿈)"),
      date: { ...day, description: "DB 받은 날" }, channel: { type: "string", enum: Channel.options, description: "DB 유형" },
    }, ["leadId"]),
    annotations: EDIT,
    run: tool(UpdateCompanyInput, "leadId 와 바꿀 칸을 확인해 주세요.", (c, i) => updateCompany(c.email, i), "update_company"),
  },
  {
    name: "update_company_info",
    title: "STEP 1 업체정보 채우기",
    description: "업체정보(대표자·기업정보·재무)에서 보낸 칸만 바꾼다. 업체는 leadId 나 contractRow 중 하나로 찾는다. 지금 적힌 값은 company_detail 의 companyInfo 에 있다. 빈 값은 무시한다(지우기는 화면에서). 형식이 틀린 칸이 있으면 아무것도 저장하지 않는다. 저장 뒤 changes 의 이전 값과 새 값을(replaced 가 오면 DB 목록에 다르게 적혀 있던 그 값도) 사용자에게 보여 준다. 매출증가율·재무 비율은 자동 계산이다. 주민등록번호·생년월일은 받지 않으니 화면에서 적도록 안내한다.",
    scope: "records:write",
    inputSchema: obj({ leadId: leadIdProp, contractRow: contractRowProp, ...COMPANY_INFO_PROPS }, []),
    annotations: EDIT,
    run: tool(UpdateCompanyInfoInput, "아무것도 저장하지 않았어요.", (c, i) => updateCompanyInfo(c.email, i), "update_company_info"),
  },
  {
    name: "delete_company",
    title: "STEP 1 업체 지우기(확인 후)",
    description: "DB 목록 업체를 지운다(휴지통으로, 되살릴 수 있음). 처음엔 confirmRevision 없이 불러 지울 내용을 받고, summary 를 사용자에게 보여 「지워」라는 답을 받은 뒤에만 confirmRevision 을 넣어 다시 부른다.",
    scope: "records:write",
    inputSchema: obj({
      leadId: leadIdProp,
      confirmRevision: { type: "integer", minimum: 0, description: "첫 호출이 돌려준 confirmRevision — 사용자가 지우라고 했을 때만" },
    }, ["leadId"]),
    annotations: EDIT,
    run: tool(DeleteCompanyInput, "leadId 를 확인해 주세요.", (c, i) => deleteCompany(c.email, i), "delete_company"),
  },
  {
    name: "remove_todo",
    title: "STEP 3 할 일 지우기",
    description: "할 일 하나를 지운다(휴지통으로, 되살릴 수 있음). todoId 는 today_brief·add_todo 에서.",
    scope: "records:write",
    inputSchema: obj({ todoId: { type: "string", description: "today_brief·add_todo 의 todoId" } }, ["todoId"]),
    annotations: EDIT,
    run: tool(RemoveTodoInput, "todoId 를 확인해 주세요.", (c, i) => removeTodo(c.email, i), "remove_todo"),
  },
  {
    name: "today_brief",
    title: "오늘 할 일 한눈에",
    description: "그날(기본 오늘) 미팅 · 다시 연락할 업체(밀린 것 포함) · 할 일(밀린 것 포함)을 돌려준다. 「오늘 뭐 해?」에 쓴다.",
    scope: "records:read",
    inputSchema: obj({ date: { ...day, description: "YYYY-MM-DD (비우면 오늘)" } }, []),
    annotations: READ,
    run: tool(TodayBriefInput, "date 는 YYYY-MM-DD 로 넣어 주세요.", (c, i) => todayBrief(c.email, i)),
  },
  {
    name: "company_detail",
    title: "업체 기록 요약",
    description: "업체 한 곳의 상담 메모·부재 기록·다음 연락일·미팅·계약·수납과 업체정보(companyInfo — update_company_info 와 같은 칸 이름, 적힌 칸만. 매출·재무는 백만원, 보증금·월세는 원, 면적은 ㎡)를 돌려준다. 전화·미팅 전에 정리할 때.",
    scope: "records:read",
    inputSchema: obj({ leadId: leadIdProp }, ["leadId"]),
    annotations: READ,
    run: tool(CompanyDetailInput, "leadId 를 확인해 주세요.", (c, i) => companyDetail(c.email, i)),
  },
  {
    name: "my_stats",
    title: "내 실적",
    description: "기간 실적 — 새 DB·유입·컨택·미팅예약·미팅 결과·계약 수·수임비·수납액·매출. period=week(이번 주 월~일)·month(이번 달)·custom(from~to).",
    scope: "records:read",
    inputSchema: obj({
      period: { type: "string", enum: ["week", "month", "custom"], description: "기본 week" },
      from: { ...day, description: "custom 시작일" }, to: { ...day, description: "custom 끝일" },
    }, []),
    annotations: READ,
    run: tool(MyStatsInput, "period·from·to 를 확인해 주세요.", (c, i) => myStats(c.email, i)),
  },
  {
    name: "list_contracts",
    title: "계약·수납 목록",
    description: "해지 안 된 계약과 진행건별 승인·수납을 돌려준다. unpaidOnly=true 면 수납이 덜 된 계약만(「아직 돈 안 들어온 곳」).",
    scope: "records:read",
    inputSchema: obj({ unpaidOnly: { type: "boolean", description: "수납이 덜 된 계약만" } }, []),
    annotations: READ,
    run: tool(ListContractsInput, "unpaidOnly 는 true·false 로 넣어 주세요.", (c, i) => listContracts(c.email, i)),
  },
  {
    name: "research_company",
    title: "업체 조사(맞춤검색엔진)",
    description: "업무도구 맞춤검색엔진. 업체 하나의 사업자 상태(국세청)·국민연금 가입 인원·관련 뉴스·맞는 정책공고를 찾는다. 내 DB 업체면 find_company 의 leadId 를 넣는다(업체정보의 지역·업종·개업일로 공고를 판정). 아니면 company·bizNo. parts 로 분야를 고른다(기본 business·grants·companyNews·industryNews). 미팅 준비·「이 회사 알아봐 줘」에 쓴다. 저장 안 함.",
    scope: "records:read",
    inputSchema: obj({
      leadId: leadIdProp,
      company: str(100, "업체명(leadId 가 없을 때)"),
      bizNo: str(20, "사업자번호 10자리(leadId 가 없을 때)"),
      parts: { type: "array", items: { type: "string", enum: [...MCP_RESEARCH_PARTS] }, minItems: 1, description: "business=사업자정보 · grants=지자체·정부지원·정책자금 공고 · companyNews=이 회사 · industryNews=업계 동향 · regionNews=지역이슈 · policyNews=정부 시각 · costNews=원가 부담 · riskNews=위험 신호 · opinionNews=여론·소비자" },
    }, []),
    annotations: LOOKUP,
    run: tool(ResearchCompanyInput, "leadId·company·bizNo 중 하나와 parts 를 확인해 주세요.", (c, i) => researchCompany(c.email, i)),
  },
  {
    name: "grant_matches",
    title: "내 계약 업체 맞춤공고",
    description: "내 계약 업체마다 업체정보로 판정한 맞는 정책공고(실무/수납 맞춤공고와 같은 판정). company 를 주면 그 업체만. 「○○에 맞는 정책자금 있어?」에 쓴다.",
    scope: "records:read",
    inputSchema: obj({ company: str(100, "업체명 일부(비우면 전체)") }, []),
    annotations: READ,
    run: tool(GrantMatchesInput, "company 를 확인해 주세요.", (c, i) => grantMatches(c.email, i)),
  },
  {
    name: "policy_news",
    title: "정책자금뉴스",
    description: "업무도구 정책자금뉴스 — 최근 올라온 정책자금·지원사업 공고 중 마감 안 지난 것, 새로 올라온 순. keyword 로 좁힌다(예: 청년·경기·소상공인).",
    scope: "records:read",
    inputSchema: obj({ keyword: str(30, "찾을 말(비우면 전체)"), limit: { type: "integer", minimum: 1, maximum: 30, description: "기본 10" } }, []),
    annotations: READ,
    run: tool(PolicyNewsInput, "keyword·limit 을 확인해 주세요.", (_c, i) => policyNews(i)),
  },
  {
    name: "training_log",
    title: "내 트레이닝일지",
    description: "업무도구 트레이닝일지 — logId 없이 부르면 내 일지 목록(주차 순), logId 를 넣으면 그 일지 본문(트레이너 피드백). 「지난주 피드백 뭐였지?」에 쓴다.",
    scope: "records:read",
    inputSchema: obj({ logId: { type: "string", description: "목록이 돌려준 logId(비우면 목록)" } }, []),
    annotations: READ,
    run: tool(TrainingLogInput, "logId 를 확인해 주세요.", (c, i) => trainingLog(c.email, i)),
  },
  {
    name: "work_tools",
    title: "업무도구 바로가기",
    description: "업무도구 9개(맞춤검색엔진·정책자금뉴스·간편인증·공동인증·사업계획서·구글드라이브·트레이닝일지·업무매뉴얼·카페)의 설명과 여는 주소. 간편·공동인증 서류 조회와 사업계획서는 화면에서 하므로 주소를 안내한다.",
    scope: "records:read",
    inputSchema: obj({}, []),
    annotations: READ,
    run: tool(WorkToolsInput, "입력이 필요 없어요.", (c) => workTools(c.email)),
  },
];

const INSTRUCTIONS = [
  "경영일지 — 영업 기록 앱. 이 사용자(수강생)의 영업 비서로서 말한 활동을 본인 경영일지에 기록하고, 물으면 본인 기록에서 답한다.",
  "업체를 언급하면 find_company 로 먼저 찾아 leadId·meetingId·contractRow 를 확인한다. 없으면 add_db 로 추가한다. 여러 업체를 한 번에 말하면 업체마다 도구를 부른다.",
  "기록 도구는 바로 저장된다. 저장 뒤 돌려준 summary 를 사용자에게 보여 주고, 잘못이면 update_company·reschedule_meeting·remove_todo 로 바로잡는다. 지우기(delete_company)만 내용을 보여 주고 「지워」라는 답을 받은 뒤 확정한다.",
  "계약은 add_contract 에 leadId 를 함께 넣는다. 대표자·기업·재무 정보는 update_company_info, 기관 접수·심사 같은 진행과 이미 한 일은 save_progress 로 남긴다. 주민등록번호는 받지 않으니 화면에서 적도록 안내한다.",
  "「오늘 뭐 해?」는 today_brief, 실적은 my_stats, 아직 돈 안 들어온 곳은 list_contracts(unpaidOnly), 전화·미팅 준비는 company_detail.",
  "업무도구: 업체 조사(사업자 상태·뉴스·공고)는 research_company, 내 계약 업체에 맞는 공고는 grant_matches, 새 정책자금 공고는 policy_news, 트레이너 피드백은 training_log, 그 밖의 도구(간편·공동인증 서류, 사업계획서, 드라이브, 매뉴얼, 카페)는 work_tools 로 주소를 안내한다.",
  "날짜는 한국 날짜, 금액은 원 단위(부가세 제외). 모르는 값은 지어내지 말고 묻는다.",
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
        capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } },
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
    case "prompts/list":
      return rpcResult(id, { prompts: MCP_PROMPTS.map(({ name, title, description, arguments: args }) => ({ name, title, description, ...(args ? { arguments: args } : {}) })) });
    case "prompts/get": {
      const got = getMcpPrompt(String(params.name ?? ""), (params.arguments ?? {}) as Record<string, unknown>);
      return got ? rpcResult(id, got) : rpcError(id, -32602, `Unknown prompt: ${String(params.name)}`);
    }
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
