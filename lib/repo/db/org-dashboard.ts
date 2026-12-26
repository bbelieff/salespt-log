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

/**
 * 사람 번호마다 마지막으로 기록한 때 — 기록이 없으면 항목이 없다. 둘 중 늦은 것:
 * - r = 기록 행(sheet_rows)이 바뀐 시각 — 어느 탭이든, 지운 것도 기록.
 * - c = DB 목록에 적은 통화 날짜(결과의 기록일·「부재 기록」) — 부재·재통화·단순거절은 기록 행을 안 바꾼다.
 * 업체의 updated_at 은 구글시트 자동 연결처럼 저절로도 바뀌어 기록으로 안 센다. 미래로 잘못 적은 통화 날짜를 그 업체가
 * 마지막으로 바뀐 때로 당기는 데만 쓴다 — 그래서 r 보다 먼저 바뀐 업체는 답을 못 바꾸므로 열지 않는다.
 * 0000년은 앱의 날짜 검사는 지나가지만 Postgres 에 없는 해다 — 한 건이 조직 전체를 막지 않게 뺀다.
 */
export async function readOrgLastRecordAt(keys: string[]): Promise<Map<string, Date>> {
  need();
  const out = new Map<string, Date>();
  if (keys.length === 0) return out;
  await ensureSchema();
  const { rows } = await getDbPool().query<{ spreadsheet_id: string; last: Date | string | null }>(
    `select k.id as spreadsheet_id, greatest(r.at, c.at) as last
       from unnest($1::text[]) as k(id)
      cross join lateral (select max(updated_at) as at from sheet_rows where spreadsheet_id = k.id) r
      cross join lateral (
        select max(least(d.day::timestamp at time zone 'Asia/Seoul', l.updated_at)) as at
          from db_sheet_leads l
         cross join lateral (
           select contact_date as day from db_sheet_contacts where spreadsheet_id = l.spreadsheet_id and lead_id = l.id
           union all
           select (a->>'date')::date from jsonb_array_elements(l.data->'absences') a where a->>'date' not like '0000-%'
         ) d
         where l.spreadsheet_id = k.id and l.updated_at > coalesce(r.at, '-infinity')
      ) c`,
    [keys],
  );
  for (const r of rows) {
    if (!r.last) continue;
    const d = r.last instanceof Date ? r.last : new Date(r.last);
    if (!Number.isNaN(d.getTime())) out.set(r.spreadsheet_id, d);
  }
  return out;
}
