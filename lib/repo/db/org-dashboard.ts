/**
 * Layer: repo(db) — 조직 관리 「현황」 탭(ADR-0046) 배치 읽기. 조직원 N명의 계약·할 일과 「마지막 기록」 시각을
 * 쿼리 몇 번으로 한꺼번에 가져온다(사람마다 readContractsFromDb·readTodosFromDb 를 부르면 N×2회).
 * 행 해석은 단건 함수와 같은 것을 쓴다(contractFromDbPayload·todoFromDbPayload) — 화면마다 규칙이 갈리지 않게.
 * 호출부(service)가 조직 명단의 사람 번호만 넘긴다(게이트를 다시 걸지 않음 — 형제 함수와 같은 「호출부 책임」).
 */
import type { ContractPayment, Todo } from "@/types";
import { dbEnabled, ensureSchema, getDbPool } from "./client";
import { contractFromDbPayload, isContractHeaderZoneJunk, todoFromDbPayload } from "./read-daily";

export interface OrgDashRawRows {
  contracts: ContractPayment[];
  todos: Todo[];
}

function need(): void {
  if (!dbEnabled()) throw new Error("[org-dashboard] DATABASE_URL 미설정");
}

/** 사람 번호마다 계약(02)·할 일(05) — 지운 행(_cleared) 제외. 요청한 번호는 늘 항목이 있다. */
export async function readOrgDashRows(keys: string[]): Promise<Map<string, OrgDashRawRows>> {
  need();
  const out = new Map<string, OrgDashRawRows>();
  for (const k of keys) out.set(k, { contracts: [], todos: [] });
  if (keys.length === 0) return out;
  await ensureSchema();
  const { rows } = await getDbPool().query<{ spreadsheet_id: string; tab: string; row_key: string; payload: Record<string, unknown> }>(
    `select spreadsheet_id, tab, row_key, payload from sheet_rows
      where spreadsheet_id = any($1) and tab in ('contracts', 'todos')
        and coalesce((payload->>'_cleared')::boolean, false) = false`,
    [keys],
  );
  for (const r of rows) {
    const bucket = out.get(r.spreadsheet_id);
    if (!bucket) continue;
    if (r.tab === "todos") {
      const t = todoFromDbPayload(r.payload);
      if (t) bucket.todos.push(t);
      continue;
    }
    const n = Number(r.row_key.replace(/^r/, ""));
    if (!Number.isFinite(n)) continue;
    const cp = contractFromDbPayload(r.payload, n);
    if (cp && !isContractHeaderZoneJunk(r.payload, cp)) bucket.contracts.push(cp);
  }
  return out;
}

/** 사람 번호마다 기록이 마지막으로 바뀐 시각(어느 탭이든, 지운 것도 기록) — 기록이 없으면 항목이 없다. */
export async function readOrgLastRecordAt(keys: string[]): Promise<Map<string, Date>> {
  need();
  const out = new Map<string, Date>();
  if (keys.length === 0) return out;
  await ensureSchema();
  const { rows } = await getDbPool().query<{ spreadsheet_id: string; last: Date | string | null }>(
    `select spreadsheet_id, max(updated_at) as last from sheet_rows
      where spreadsheet_id = any($1) group by spreadsheet_id`,
    [keys],
  );
  for (const r of rows) {
    if (!r.last) continue;
    const d = r.last instanceof Date ? r.last : new Date(r.last);
    if (!Number.isNaN(d.getTime())) out.set(r.spreadsheet_id, d);
  }
  return out;
}
