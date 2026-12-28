/**
 * MCP save_progress(2026-12-29 belie) — 실무진행의 진행건(진행 1·2·3…)을 만들거나 고치고, 한 일을 함께 남긴다.
 * 화면과 같은 저장 함수(patchContractPayment · createTodo)를 부른다. 보낸 칸만 바꾸고, 바뀐 칸은 이전 값과 새 값을 돌려준다.
 */
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { appBaseUrl } from "@/config";
import { HALTED_PROGRESS, WAITING_PROGRESS, type ContractPayment, type PaymentSlot } from "@/types";
import type { SaveProgressInput } from "@/types/mcp";
import { slotCount, slotHasData, slotOf, slotsOf, withSlot } from "@/lib/analytics/contract-slots";
import { contractRef } from "@/util/contract-ref";
import { companyKey } from "@/util/db-sheet-identity";
import { maskIdNumbers } from "@/util/id-number";
import { todayKST } from "@/util/week";
import { loadContractPayments, patchContractPayment } from "./contract-payment";
import { createTodo } from "./todos";
import { appendOnce, isMcpFail, mcpDbContext, mcpFail, type McpToolResult } from "./mcp-tools";

type Input = z.output<typeof SaveProgressInput>;

/** 도구 칸 이름 → 진행건 저장 칸. */
const FIELDS = { institution: "진행기관", product: "진행상품", status: "현황", progress: "진행률", reason: "대기사유", memo: "메모" } as const;

const slotLabel = (s: PaymentSlot) => maskIdNumbers([s.진행기관, s.진행상품].map((v) => v.trim()).filter(Boolean).join(" "));
/** 돌려주는 진행건 — 화면에서 적은 글에 섞인 주민등록번호는 가린다. */
const slotView = (slot: number, s: PaymentSlot) => ({ slot, institution: maskIdNumbers(s.진행기관), product: maskIdNumbers(s.진행상품), status: maskIdNumbers(s.현황), progress: s.진행률 });
const slotBrief = (cp: ContractPayment) => slotsOf(cp).filter(([, s]) => slotHasData(s)).map(([slot, s]) => slotView(slot, s));

/** 같은 기관이고 상품이 같거나 한쪽이 비어 있는 진행건. */
const twinOf = (cp: ContractPayment, institution: string, product: string) => slotsOf(cp).find(([, s]) =>
  companyKey(s.진행기관) === companyKey(institution) && (!product || !s.진행상품.trim() || companyKey(s.진행상품) === companyKey(product)));

/** 받은 칸을 얹은 진행건. 중도중지는 화면에 사유 칸이 없어 메모에 적는다. */
function nextSlot(cur: PaymentSlot, input: Input): PaymentSlot {
  const progress = input.progress ?? cur.진행률;
  const notes = [input.memo, progress === HALTED_PROGRESS && input.reason ? `중도중지 사유: ${input.reason}` : ""].filter((v): v is string => !!v);
  return {
    ...cur,
    진행기관: input.institution ?? cur.진행기관, 진행상품: input.product ?? cur.진행상품, 현황: input.status ?? cur.현황, 진행률: progress,
    메모: notes.reduce(appendOnce, cur.메모),
    ...(progress === WAITING_PROGRESS ? { 대기사유: input.reason ?? cur.대기사유 ?? "", 대기기간: cur.대기기간 ?? "단기" } : {}),
  };
}

export async function saveProgress(email: string, input: Input): Promise<McpToolResult> {
  const ctx = await mcpDbContext(email);
  if (isMcpFail(ctx)) return ctx;
  const cp = (await loadContractPayments(email)).find((c) => c.row === input.contractRow && !c.해지일);
  if (!cp) return mcpFail("not_found", "실무/수납에 없는 계약이에요. find_company 나 list_contracts 의 contractRow 를 다시 확인해 주세요.");
  if (input.slot !== undefined && input.slot > slotCount(cp)) return mcpFail("invalid_input", `진행 ${input.slot} 은 없는 진행건이에요. 새로 만들려면 slot 을 빼 주세요.`, { slots: slotBrief(cp) });
  if (input.slot === undefined && input.institution && !input.allowDuplicate) {
    const twin = twinOf(cp, input.institution, input.product ?? "");
    if (twin) {
      return mcpFail("duplicate", `「${slotLabel(twin[1])}」 진행건이 진행 ${twin[0]} 에 이미 있어요. 그 진행건을 고칠지 사용자에게 묻고, 맞으면 slot 에 ${twin[0]} 을 넣어 주세요. 따로 하나 더 만들라고 하면 allowDuplicate:true 를 넣어 주세요.`,
        { slots: slotBrief(cp).filter((s) => s.slot === twin[0]) });
    }
  }
  const slot = input.slot ?? slotsOf(cp).find(([, s]) => !slotHasData(s))?.[0] ?? slotCount(cp) + 1;
  const cur = slotOf(cp, slot);
  const isNew = !slotHasData(cur);
  if (isNew && !input.institution) return mcpFail("invalid_input", "새 진행건은 institution(진행기관)이 필요해요. 있는 진행건을 고치려면 slot 에 진행 번호를 넣어 주세요.", { slots: slotBrief(cp) });
  const next = nextSlot(cur, input);
  if (input.reason && next.진행률 !== WAITING_PROGRESS && next.진행률 !== HALTED_PROGRESS) return mcpFail("invalid_input", "reason 은 progress 가 조건 대기나 중도중지일 때만 적어요. 다른 내용은 memo 에 적어 주세요.");
  const { done } = input;
  const today = todayKST();
  const date = done?.date ?? today;
  if (date > today) return mcpFail("invalid_input", "done 은 이미 한 일이에요. 앞으로 할 일은 add_todo 로 적어 주세요.");
  if (done && !next.진행기관.trim()) return mcpFail("invalid_input", `진행 ${slot} 에 진행기관이 없어 한 일을 묶을 수 없어요. institution 도 함께 넣어 주세요.`);

  const changes = Object.entries(FIELDS).flatMap(([field, key]) => {
    const [before, after] = [cur[key] ?? "", next[key] ?? ""];
    return before === after ? [] : [{ field, label: key, before: maskIdNumbers(before), after: maskIdNumbers(after) }];
  });
  if (!changes.length && !done && !Object.keys(FIELDS).some((f) => input[f as keyof typeof FIELDS])) {
    return mcpFail("invalid_input", "바꿀 칸(institution·product·status·progress·reason·memo)이나 done 을 넣어 주세요.");
  }
  if (changes.length) await patchContractPayment(email, withSlot(cp, slot, next));

  let doneSaved: Record<string, string> | undefined;
  if (done) {
    try {
      // 화면 할 일 칸의 「한 일」과 같은 모양(TodoSection.quickAdd).
      const todo = await createTodo(email, {
        contractRef: contractRef(cp.계약일, cp.업체명), institutionRef: next.진행기관.trim(), slot, 업체명: cp.업체명,
        기록종류: "history", type: "기타", 분류: "", 제목: done.title, 예정일자: date, 예정시각: done.time ?? "09:00", 장소: "", 상세: "", showOnCalendar: true,
      }, { operationId: randomUUID() });
      doneSaved = { todoId: todo.id, title: todo.제목, date: todo.예정일자, time: todo.예정시각 };
    } catch (e) {
      if (!changes.length) throw e;
      console.error("[mcp] 진행건 저장 뒤 한 일 저장 실패:", e instanceof Error ? e.message : e);
    }
  }
  const lost = !!done && !doneSaved;
  const what = changes.filter((c) => c.field !== "institution" && c.field !== "product").map((c) => (c.field === "memo" ? "메모" : `${c.label} ${c.before ? `${c.before} → ` : ""}${c.after}`));
  return {
    ok: true,
    data: {
      summary: [
        `${cp.업체명} · 진행 ${slot}(${slotLabel(next) || "기관 미입력"})${isNew ? "을 새로 만들었어요" : changes.length ? "을 고쳤어요" : "은 이미 같은 내용이에요"}${what.length ? ` — ${what.join(" · ")}` : ""}.`,
        doneSaved ? `한 일 「${doneSaved.title}」(${doneSaved.date} ${doneSaved.time})을 남겼어요.` : "",
      ].filter(Boolean).join(" "),
      saved: { company: cp.업체명, contractRow: input.contractRow, ...slotView(slot, next), ...(doneSaved ? { done: doneSaved } : {}) },
      changes,
      ...(lost ? { warning: `진행건은 저장했지만 한 일은 남기지 못했어요. contractRow·slot ${slot}·done 만 넣어 다시 불러 주세요.` } : {}),
      openUrl: `${appBaseUrl()}/payment`,
    },
  };
}
