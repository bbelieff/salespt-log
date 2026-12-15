/**
 * MCP 고치기·지우기·일정 변경(2026-12-15 belie 「A~Z 비서」 1차) — update_company · delete_company · reschedule_meeting · remove_todo.
 * 화면과 같은 service 명령을 그대로 부른다. 지운 것은 화면 휴지통에서 되살릴 수 있다(DB 목록·할 일 모두).
 * 지우기만 두 번 부른다: 처음엔 지울 내용(함께 빠지는 실적)만 돌려주고, 사람이 보고 「지워」라고 하면 confirmRevision 으로 다시.
 */
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { appBaseUrl } from "@/config";
import { DbSheetLeadInput, type DbSheetImpact } from "@/types/db-sheet";
import type { Meeting } from "@/types";
import type { DeleteCompanyInput, RemoveTodoInput, RescheduleMeetingInput, UpdateCompanyInput } from "@/types/mcp";
import { hasRescheduleMark, stripRescheduleMark } from "@/util/reschedule-mark";
import { executeDbSheet, loadDbSheet } from "./db-sheet";
import { appendNewMeeting, patchMeeting, resolveCtx as meetingCtx } from "./contact";
import { getMeetingRecord } from "./meetings-write";
import { listAllTodos, removeTodo as removeTodoRow } from "./todos";
import { isMcpFail, mcpDbContext, mcpFail, type McpToolResult } from "./mcp-tools";
import { dbSheetFail, leadView } from "./mcp-write";

const NOT_MINE = "내 DB 목록에 없는 업체예요. find_company 로 leadId 를 다시 찾아 주세요.";

/** update_company — 준 칸만 바꾼다. 유형(channel)은 화면처럼 따로(미팅·일별 숫자를 함께 옮긴다). */
export async function updateCompany(email: string, input: z.output<typeof UpdateCompanyInput>): Promise<McpToolResult> {
  const { leadId, channel, ...fields } = input;
  const changes = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
  if (!Object.keys(changes).length && !channel) return mcpFail("invalid_input", "바꿀 칸(company·owner·phone·supplier·memo·date·channel)을 하나 이상 넣어 주세요.");
  const ctx = await mcpDbContext(email);
  if (isMcpFail(ctx)) return ctx;
  const lead = (await loadDbSheet(ctx)).find((l) => l.id === leadId);
  if (!lead) return mcpFail("not_found", NOT_MINE);
  try {
    let out = { leads: [lead] };
    if (Object.keys(changes).length) {
      out = await executeDbSheet(ctx, { action: "save", lead: DbSheetLeadInput.parse({ ...lead, ...changes }), revision: lead.revision });
    }
    if (channel && channel !== lead.channel) {
      out = await executeDbSheet(ctx, { action: "channel", id: lead.id, revision: out.leads[0]!.revision, channel });
    }
    const changed = [...Object.keys(changes), ...(channel ? ["channel"] : [])];
    return { ok: true, data: { summary: `${lead.company} 정보를 고쳤어요(${changed.join(", ")}).`, saved: leadView(out.leads[0]!), changed, openUrl: `${appBaseUrl()}/db-sheet` } };
  } catch (e) { return dbSheetFail(e); }
}

/** delete_company — confirmRevision 이 없으면 지울 내용만, 있으면(그사이 안 바뀌었으면) 휴지통으로. */
export async function deleteCompany(email: string, input: z.output<typeof DeleteCompanyInput>): Promise<McpToolResult> {
  const ctx = await mcpDbContext(email);
  if (isMcpFail(ctx)) return ctx;
  const lead = (await loadDbSheet(ctx)).find((l) => l.id === input.leadId);
  if (!lead) return mcpFail("not_found", NOT_MINE);
  try {
    if (input.confirmRevision === undefined) {
      const impact: DbSheetImpact = (await executeDbSheet(ctx, { action: "delete-preview", id: lead.id, revision: lead.revision })).impact;
      if (impact.blockedReason) return mcpFail("conflict", impact.blockedReason);
      const lost = [impact.inflow && `유입 ${impact.inflow}`, impact.contacts && `컨택 ${impact.contacts}`, impact.meetings && `미팅예약 ${impact.meetings}`].filter(Boolean);
      return {
        ok: true,
        data: {
          deleted: false, leadId: lead.id, company: lead.company, confirmRevision: lead.revision,
          summary: `${lead.company}(${lead.date} · ${lead.channel})을 DB 목록에서 지웁니다${lost.length ? ` — 실적에서 ${lost.join(" · ")}건이 함께 빠져요` : ""}. 휴지통에서 되살릴 수 있어요.`,
          next: "아직 지우지 않았어요. summary 를 사용자에게 보여 주고 「지워」라는 답을 받은 뒤에만 confirmRevision 을 넣어 다시 부르세요.",
        },
      };
    }
    if (input.confirmRevision !== lead.revision) return mcpFail("conflict", "그사이 이 업체 기록이 바뀌었어요. 지울 내용을 다시 확인해 주세요(confirmRevision 없이 다시 부르기).");
    await executeDbSheet(ctx, { action: "delete", id: lead.id, revision: lead.revision, confirmed: true });
    return { ok: true, data: { deleted: true, summary: `${lead.company}을 DB 목록에서 지웠어요. 휴지통에서 되살릴 수 있어요.`, openUrl: `${appBaseUrl()}/trash` } };
  } catch (e) { return dbSheetFail(e); }
}

const accumulate = (prev: string, add: string) => {
  const p = prev.trim();
  const a = add.trim();
  return !a ? p : !p ? a : `${p}\n${p.split("\n").length + 1}회차: ${a}`;
};

/** reschedule_meeting — 화면 「일정 변경」과 같다: 새 미팅(「(변경)」 붙임, 예약) 추가 → 원래 미팅을 「변경」으로. */
export async function rescheduleMeeting(email: string, input: z.output<typeof RescheduleMeetingInput>): Promise<McpToolResult> {
  const ctx = await mcpDbContext(email);
  if (isMcpFail(ctx)) return ctx;
  const original = await getMeetingRecord(await meetingCtx(email), input.meetingId);
  if (!original) return mcpFail("not_found", "내 일정에 없는 미팅이에요. find_company 나 today_brief 의 meetingId 를 다시 확인해 주세요.");
  if (original.상태 !== "예약") return mcpFail("conflict", `결과가 「${original.상태}」로 기록된 미팅은 옮길 수 없어요. 새로 잡으려면 경영일지 STEP 2 에서 해 주세요.`);
  const name = hasRescheduleMark(original.업체명) ? original.업체명 : `(변경) ${original.업체명}`;
  const moved: Meeting = {
    ...original, id: randomUUID(), 업체명: name, 미팅날짜: input.meetingDate, 미팅시간: input.time, 장소: input.place || original.장소,
    상태: "예약", 계약여부: false, 수임비: 0, 미팅사유: "", 계약조건: "", previousMeetingId: original.id,
    표시상세: undefined, 표시요약: undefined, 계약합성라인: undefined, 주차: undefined,
  };
  await appendNewMeeting(email, moved);
  await patchMeeting(email, original.id, { 상태: "변경", 미팅사유: accumulate(original.미팅사유, input.reason) });
  const company = stripRescheduleMark(original.업체명);
  return {
    ok: true,
    data: {
      summary: `${company} 미팅을 ${original.미팅날짜} ${original.미팅시간} → ${input.meetingDate} ${input.time}${input.place ? ` · ${input.place}` : ""}로 옮겼어요.`,
      saved: { meetingId: moved.id, previousMeetingId: original.id, company, meetingDate: moved.미팅날짜, time: moved.미팅시간, place: moved.장소 },
      openUrl: `${appBaseUrl()}/schedule`,
    },
  };
}

/** remove_todo — 할 일 지우기(휴지통으로). 내 할 일에 있는 것만. */
export async function removeTodo(email: string, input: z.output<typeof RemoveTodoInput>): Promise<McpToolResult> {
  const ctx = await mcpDbContext(email);
  if (isMcpFail(ctx)) return ctx;
  const todo = (await listAllTodos(email)).find((t) => t.id === input.todoId);
  if (!todo) return mcpFail("not_found", "내 할 일에 없어요. today_brief 의 todoId 를 다시 확인해 주세요.");
  await removeTodoRow(email, todo.id);
  return { ok: true, data: { summary: `할 일 「${todo.제목}」(${todo.예정일자})을 지웠어요. 휴지통에서 되살릴 수 있어요.`, removed: { todoId: todo.id, title: todo.제목 }, openUrl: `${appBaseUrl()}/trash` } };
}
