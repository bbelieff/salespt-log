/**
 * Layer: repo — 02 계약이 DB 에서 이미 쓴 줄 번호(지운 줄 포함).
 * 새 계약은 이 번호를 피해 줄을 잡는다: 지운 줄을 다시 쓰면 jsonb 병합으로 지운 계약의 진행건·수납액이 새 계약에 되살아난다.
 * DB 를 못 읽으면 실패로 끝낸다 — 아직 아무것도 쓰기 전이라 다시 눌러도 계약이 두 줄 생기지 않는다.
 */
import { dbEnabled, ensureSchema, getDbPool } from "./db/client";

export async function contractRowsInDb(
  spreadsheetId: string,
): Promise<{ used: ReadonlySet<number>; cleared: ReadonlySet<number> }> {
  const used = new Set<number>(), cleared = new Set<number>();
  if (!dbEnabled()) return { used, cleared };
  await ensureSchema();
  const res = await getDbPool().query<{ row_key: string; cleared: boolean }>(
    `select row_key, coalesce((payload->>'_cleared')::boolean, false) as cleared from sheet_rows
     where spreadsheet_id = $1 and tab = 'contracts'`,
    [spreadsheetId],
  );
  for (const r of res.rows) {
    const n = Number(r.row_key.replace(/^r/, ""));
    if (!Number.isInteger(n)) continue;
    used.add(n);
    if (r.cleared) cleared.add(n);
  }
  return { used, cleared };
}
