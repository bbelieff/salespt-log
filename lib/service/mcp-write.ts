/**
 * MCP 쓰기 도구 — 바로 저장 3종(mcp-connector PR-4, D4). add_db · log_contact · add_todo.
 * 화면과 같은 service 명령을 그대로 부른다(executeDbSheet · createTodo) — 저장 출처·시트 미러·실적 집계가 화면과 같다.
 * 신원은 토큰의 이메일 하나뿐(대리 보기·sheetOverride 없음). 돌려주는 값에 민감 칸은 없다.
 */
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { appBaseUrl } from "@/config";
import { DbSheetLeadInput, type DbSheetLead } from "@/types/db-sheet";
import type { AddDbInput, AddTodoInput, LogContactInput } from "@/types/mcp";
import { contractRef } from "@/util/contract-ref";
import { companyKey } from "@/util/db-sheet-identity";
import { stripRescheduleMark } from "@/util/reschedule-mark";
import { DbSheetConflict, DbSheetDuplicate, DbSheetLinkedMeetingReadOnly, DbSheetOperationBlocked } from "@/repo/db/db-sheet";
import { executeDbSheet, loadDbSheet } from "./db-sheet";
import { loadContractPayments } from "./contract-payment";
import { createTodo } from "./todos";
import { isMcpFail, mcpDbContext, mcpFail, type McpFail, type McpToolResult } from "./mcp-tools";

/** DB 목록 저장 오류 → AI 가 사람에게 그대로 전할 수 있는 실패. 모르는 오류는 위로 던진다(500 → 라우트 로그). */
export function dbSheetFail(e: unknown): McpFail {
  if (e instanceof DbSheetDuplicate) {
    return mcpFail("duplicate", "같은 업체가 이미 DB 목록에 있어요. 기존 업체에 기록할지, 그래도 새로 추가할지 사용자에게 물어 주세요.",
      { duplicates: e.duplicates.map(({ id, company }) => ({ leadId: id, company })) });
  }
  if (e instanceof DbSheetConflict) return mcpFail("conflict", "그사이 이 업체 기록이 바뀌었어요. find_company 로 다시 확인한 뒤 해 주세요.");
  if (e instanceof DbSheetLinkedMeetingReadOnly || e instanceof DbSheetOperationBlocked) return mcpFail("conflict", e.message);
  throw e;
}

/** 리드 한 건을 AI 에게 돌려줄 모양 — 민감 칸 없이. */
export const leadView = (l: Pick<DbSheetLead, "id" | "company" | "date" | "channel" | "stage" | "result" | "next">) =>
  ({ leadId: l.id, company: l.company, dbDate: l.date, channel: l.channel, stage: l.stage, result: l.result, nextContact: l.next });

/** add_db — STEP 1 DB 추가. 중복이면 duplicate 로 돌려주고 사람이 「그래도 추가」하면 allowDuplicate. */
export async function addDb(email: string, input: z.output<typeof AddDbInput>): Promise<McpToolResult> {
  const ctx = await mcpDbContext(email);
  if (isMcpFail(ctx)) return ctx;
  const lead = DbSheetLeadInput.parse({
    id: randomUUID(), date: input.date, channel: input.channel, company: input.company,
    owner: input.owner, phone: input.phone, supplier: input.supplier, memo: input.memo,
  });
  try {
    const out = await executeDbSheet(ctx, { action: "save", lead, revision: null, ...(input.allowDuplicate ? { allowDuplicate: true } : {}) });
    const saved = out.leads[0];
    return { ok: true, data: { saved: saved ? leadView(saved) : { leadId: lead.id, company: lead.company }, openUrl: `${appBaseUrl()}/db-sheet` } };
  } catch (e) { return dbSheetFail(e); }
}

/** log_contact — STEP 1 컨택 결과·메모 · 부재 시각 · 다음 연락일. 미팅예약은 book_meeting 으로만(미팅 없이 저장 안 됨). */
export async function logContact(email: string, input: z.output<typeof LogContactInput>): Promise<McpToolResult> {
  if (input.result === "컨택진행") return mcpFail("invalid_input", "미팅예약은 book_meeting 으로 미팅 날짜·시간과 함께 기록해 주세요.");
  if (input.absenceHours.length && input.result !== "부재") return mcpFail("invalid_input", "absenceHours 는 결과가 부재일 때만 적어요.");
  const ctx = await mcpDbContext(email);
  if (isMcpFail(ctx)) return ctx;
  const lead = (await loadDbSheet(ctx)).find((l) => l.id === input.leadId);
  if (!lead) return mcpFail("not_found", "내 DB 목록에 없는 업체예요. find_company 로 leadId 를 다시 찾아 주세요.");
  // 상담메모는 칸 하나를 통째로 저장한다 — 화면처럼 이어 쓰고, 새 메모가 없으면 그대로 둔다.
  const old = lead.contact.note.trim();
  const add = input.note.trim();
  const note = !add ? lead.contact.note : old ? `${old}\n${input.date} ${add}` : add;
  try {
    let out = await executeDbSheet(ctx, { action: "contact", id: lead.id, revision: lead.revision, date: input.date, result: input.result, note });
    for (const hour of [...new Set(input.absenceHours)].sort((a, b) => a - b)) {
      out = await executeDbSheet(ctx, { action: "absence", id: lead.id, revision: out.leads[0]!.revision, entry: { date: input.date, hour } });
    }
    if (input.next) out = await executeDbSheet(ctx, { action: "schedule", id: lead.id, revision: out.leads[0]!.revision, next: input.next });
    return { ok: true, data: { saved: leadView(out.leads[0]!), openUrl: `${appBaseUrl()}/db-sheet` } };
  } catch (e) { return dbSheetFail(e); }
}

/** add_todo — STEP 3 할 일. 업체 이름이 살아 있는 계약 하나와 맞으면 그 계약의 할 일, 아니면 일반 일정. */
export async function addTodo(email: string, input: z.output<typeof AddTodoInput>): Promise<McpToolResult> {
  const ctx = await mcpDbContext(email);
  if (isMcpFail(ctx)) return ctx;
  const name = companyKey(stripRescheduleMark(input.company));
  const contracts = name
    ? (await loadContractPayments(email)).filter((c) => !c.해지일 && companyKey(stripRescheduleMark(c.업체명)) === name)
    : [];
  const c = contracts.length === 1 ? contracts[0]! : null;
  const todo = await createTodo(email, {
    contractRef: c ? contractRef(c.계약일, c.업체명) : "",
    institutionRef: "",
    업체명: c ? c.업체명 : input.company.trim(),
    type: c ? "기타" : "일반",
    분류: c ? "" : input.company.trim() ? "기존" : "기타",
    제목: input.title,
    예정일자: input.dueDate,
    예정시각: input.time,
    장소: "",
    상세: input.detail.trim(),
    showOnCalendar: true,
  }, { operationId: randomUUID() });
  return {
    ok: true,
    data: {
      saved: { todoId: todo.id, title: todo.제목, dueDate: todo.예정일자, time: todo.예정시각, company: todo.업체명, linkedContract: !!c },
      openUrl: `${appBaseUrl()}${c ? "/payment" : "/calendar"}`,
    },
  };
}
