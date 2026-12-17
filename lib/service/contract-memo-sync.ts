/**
 * Layer: service — 계약 메모 한 칸(2026-12-17 belie 「스텝2와 스텝3의 계약메모가 연동되어야 함」).
 *
 * 저장 칸은 둘이다: 미팅의 계약조건(일정·계약 「메모」) · 계약수납의 계약비고(실무/수납 「계약 메모」).
 * 어느 쪽에서 고쳐도 다른 쪽을 같은 글로 맞춘다. 계약비고는 DB 에만 있는 칸이라 DB 기수만 맞춘다.
 *   - 일정·계약에서 새 계약 → 계약수납 행에 메모를 실어 만든다(addFromContract 가 부른다).
 *   - 일정·계약에서 계약 메모 수정 → syncContractMemo
 *   - 실무/수납에서 계약 메모 수정 → syncMeetingMemo(patchContractPayment 가 부른다)
 *   - 예전 계약(계약비고 빈 칸) → 목록에 미팅 계약조건을 실어 화면이 보여 준다(withMeetingTerms)
 */
import { findContractRow } from "@/repo/contract-row-lookup";
import { persistContractRow } from "@/repo/db/contracts-clear";
import { queueContractRowSync } from "@/repo/contract-sheet-sync";
import type { ContractPayment } from "@/types";
import { meetingIdFromLink } from "@/util/contract-link";
import { getMeetingRecord, listAllMeetingsRecord, patchMeetingRecord, type MeetingCtx } from "./meetings-write";
import { resolveSheetWithSyncDb } from "./contract-payment";

/** 계약수납 행 하나의 계약비고만 바꾼다(DB 정본 + 시트 수렴 잡). */
export async function writeContractMemo(spreadsheetId: string, row: number, memo: string): Promise<void> {
  await persistContractRow(spreadsheetId, row, { 계약비고: memo }, { syncDb: true });
  queueContractRowSync(spreadsheetId, row);
}

/** 일정·계약에서 이미 계약된 미팅의 메모를 고쳤을 때 — 연결된 계약수납 행의 계약비고를 맞춘다. 행이 없으면 null. */
export async function syncContractMemo(
  spreadsheetId: string,
  key: { meetingId?: string; 계약일: string; 업체명: string },
  memo: string,
): Promise<{ row: number } | null> {
  const row = await findContractRow(spreadsheetId, key, { syncDb: true });
  if (!row) return null;
  await writeContractMemo(spreadsheetId, row, memo.trim());
  return { row };
}

/**
 * 실무/수납에서 계약 메모를 고쳤을 때 — 연결 미팅의 계약조건을 맞춘다. 다를 때만 쓴다(자동 저장마다 쓰지 않게).
 * 빈 메모로는 미팅 쪽을 지우지 않는다: 메모가 실리지 않은 옛 화면·도구의 저장이 미팅 원래 기록을 지우면 안 된다.
 */
export async function syncMeetingMemo(ctx: MeetingCtx, cp: ContractPayment): Promise<void> {
  const id = meetingIdFromLink(cp.linkedMeetingId);
  const memo = (cp.계약비고 ?? "").trim();
  if (!id || !memo) return;
  const m = await getMeetingRecord(ctx, id);
  if (!m || (m.계약조건 ?? "").trim() === memo) return;
  await patchMeetingRecord(ctx, id, { 계약조건: memo });
}

/** 목록 응답 — 계약비고가 빈 연결 계약에 미팅 계약조건을 실어 보낸다(읽기만, 저장은 안 바꾼다). */
export async function withMeetingTerms(
  ctx: MeetingCtx,
  rows: ContractPayment[],
): Promise<Array<ContractPayment & { 계약조건?: string }>> {
  const need = rows.filter((c) => !(c.계약비고 ?? "").trim() && meetingIdFromLink(c.linkedMeetingId));
  if (!need.length) return rows;
  const terms = new Map((await listAllMeetingsRecord(ctx)).map((m) => [m.id, (m.계약조건 ?? "").trim()]));
  return rows.map((c) => {
    const t = !(c.계약비고 ?? "").trim() && terms.get(meetingIdFromLink(c.linkedMeetingId) ?? "");
    return t ? { ...c, 계약조건: t } : c;
  });
}

/** API 용 — 일정·계약의 계약 메모 수정. 계약비고는 DB 기수만 있는 칸이라 시트 기수는 맞출 곳이 없다(null). */
export async function syncContractMemoFor(
  email: string,
  key: { meetingId?: string; 계약일: string; 업체명: string },
  memo: string,
): Promise<{ row: number } | null> {
  const { spreadsheetId, syncDb } = await resolveSheetWithSyncDb(email);
  return syncDb ? syncContractMemo(spreadsheetId, key, memo) : null;
}

/** API 용 — 계약수납 목록의 빈 계약 메모 자리에 미팅 계약조건을 싣는다(DB 기수). 실패는 목록을 막지 않는다. */
export async function attachMeetingTerms(email: string, rows: ContractPayment[]) {
  try {
    const { syncDb, ctx } = await resolveSheetWithSyncDb(email);
    return syncDb ? await withMeetingTerms(ctx, rows) : rows;
  } catch (e) {
    console.warn("[contract-memo] 미팅 계약조건 싣기 실패(목록은 그대로):", e instanceof Error ? e.message : e);
    return rows;
  }
}
