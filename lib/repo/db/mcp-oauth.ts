/**
 * Layer: repo(db). MCP 커넥터 OAuth 저장소(mcp-connector PR-2, ADR-0041) — 마이그레이션 0023_mcp_oauth.sql.
 * 토큰·코드는 SHA-256 hex 만 받는다. 원문은 이 파일에 들어오지 않는다.
 * 1회용(코드·갱신 토큰)은 `update … where used/revoked is null returning` 한 문장으로 가져가 동시 요청에도 한 번만 성공한다.
 */
import { dbEnabled, getDbPool } from "./client";
import type { McpClientKind, McpScope } from "@/types/mcp";

function pool() { if (!dbEnabled()) throw new Error("mcp_oauth_unavailable"); return getDbPool(); }

export type McpClientRow = {
  clientId: string; kind: McpClientKind; name: string; redirectUris: string[]; createdAt: Date;
};

export async function getMcpClient(clientId: string): Promise<McpClientRow | null> {
  const r = await pool().query<{ client_id: string; kind: McpClientKind; name: string; redirect_uris: string[]; created_at: Date }>(
    `select client_id, kind, name, redirect_uris, created_at from public.mcp_clients where client_id=$1`, [clientId]);
  const row = r.rows[0];
  return row ? { clientId: row.client_id, kind: row.kind, name: row.name, redirectUris: row.redirect_uris, createdAt: new Date(row.created_at) } : null;
}

/** 등록·CIMD 갱신 — 같은 client_id 면 이름·리다이렉트만 새로 쓴다. */
export async function upsertMcpClient(c: Omit<McpClientRow, "createdAt">): Promise<void> {
  await pool().query(
    `insert into public.mcp_clients (client_id, kind, name, redirect_uris) values ($1,$2,$3,$4)
     on conflict (client_id) do update set name=excluded.name, redirect_uris=excluded.redirect_uris, created_at=now()`,
    [c.clientId, c.kind, c.name, c.redirectUris]);
}

/** 같은 사람·같은 앱의 살아 있는 연결이 있으면 그것을 쓰고(범위만 갱신), 없으면 새로 만든다. */
export async function openMcpGrant(id: string, email: string, clientId: string, scopes: McpScope[]): Promise<string> {
  const found = await pool().query<{ id: string }>(
    `update public.mcp_grants set scopes=$3 where id = (
       select id from public.mcp_grants where lower(email)=lower($1) and client_id=$2 and revoked_at is null order by created_at desc limit 1
     ) returning id`, [email, clientId, scopes]);
  if (found.rows[0]) return found.rows[0].id;
  await pool().query(`insert into public.mcp_grants (id, email, client_id, scopes) values ($1,$2,$3,$4)`, [id, email, clientId, scopes]);
  return id;
}

export async function insertMcpAuthCode(c: {
  codeHash: string; grantId: string; redirectUri: string; codeChallenge: string; resource: string; scopes: McpScope[]; expiresAt: Date;
}): Promise<void> {
  await pool().query(
    `insert into public.mcp_auth_codes (code_hash, grant_id, redirect_uri, code_challenge, resource, scopes, expires_at) values ($1,$2,$3,$4,$5,$6,$7)`,
    [c.codeHash, c.grantId, c.redirectUri, c.codeChallenge, c.resource, c.scopes, c.expiresAt]);
}

export type ConsumedCode = {
  grantId: string; clientId: string; email: string; redirectUri: string; codeChallenge: string; resource: string; scopes: McpScope[];
};

/**
 * 코드 한 번만 쓰기. 결과: ok = 이번에 가져감 · reused = 이미 쓴 코드(→ 연결 폐기는 호출자) · invalid = 없음·만료·끊긴 연결.
 */
export async function consumeMcpAuthCode(codeHash: string): Promise<{ status: "ok"; code: ConsumedCode } | { status: "reused"; grantId: string } | { status: "invalid" }> {
  const r = await pool().query<{ grant_id: string; client_id: string; email: string; redirect_uri: string; code_challenge: string; resource: string; scopes: McpScope[] }>(
    `update public.mcp_auth_codes c set used_at=now()
       from public.mcp_grants g
      where c.code_hash=$1 and c.used_at is null and c.expires_at > now() and g.id=c.grant_id and g.revoked_at is null
      returning c.grant_id, g.client_id, g.email, c.redirect_uri, c.code_challenge, c.resource, c.scopes`, [codeHash]);
  const row = r.rows[0];
  if (row) return { status: "ok", code: { grantId: row.grant_id, clientId: row.client_id, email: row.email, redirectUri: row.redirect_uri, codeChallenge: row.code_challenge, resource: row.resource, scopes: row.scopes } };
  const used = await pool().query<{ grant_id: string }>(`select grant_id from public.mcp_auth_codes where code_hash=$1 and used_at is not null`, [codeHash]);
  return used.rows[0] ? { status: "reused", grantId: used.rows[0].grant_id } : { status: "invalid" };
}

export async function insertMcpTokens(tokens: { tokenHash: string; grantId: string; kind: "access" | "refresh"; resource: string; expiresAt: Date }[]): Promise<void> {
  for (const t of tokens) {
    await pool().query(
      `insert into public.mcp_tokens (token_hash, grant_id, kind, resource, expires_at) values ($1,$2,$3,$4,$5)`,
      [t.tokenHash, t.grantId, t.kind, t.resource, t.expiresAt]);
  }
}

export type LiveRefresh = { grantId: string; clientId: string; email: string; resource: string; scopes: McpScope[] };

/** 갱신 토큰 회전 — 살아 있는 것만 한 번 폐기하며 가져간다. 이미 폐기된 것을 다시 내밀면 reused. */
export async function rotateMcpRefreshToken(tokenHash: string): Promise<{ status: "ok"; token: LiveRefresh } | { status: "reused"; grantId: string } | { status: "invalid" }> {
  const r = await pool().query<{ grant_id: string; client_id: string; email: string; resource: string; scopes: McpScope[] }>(
    `update public.mcp_tokens t set revoked_at=now()
       from public.mcp_grants g
      where t.token_hash=$1 and t.kind='refresh' and t.revoked_at is null and t.expires_at > now() and g.id=t.grant_id and g.revoked_at is null
      returning t.grant_id, g.client_id, g.email, t.resource, g.scopes`, [tokenHash]);
  const row = r.rows[0];
  if (row) return { status: "ok", token: { grantId: row.grant_id, clientId: row.client_id, email: row.email, resource: row.resource, scopes: row.scopes } };
  const old = await pool().query<{ grant_id: string }>(`select grant_id from public.mcp_tokens where token_hash=$1 and kind='refresh' and revoked_at is not null`, [tokenHash]);
  return old.rows[0] ? { status: "reused", grantId: old.rows[0].grant_id } : { status: "invalid" };
}

/** 접근 토큰 확인 — 살아 있고, 연결도 살아 있을 때만. 쓸 때마다 last_used_at 을 남긴다. */
export async function findLiveMcpAccessToken(tokenHash: string): Promise<{ grantId: string; clientId: string; email: string; resource: string; scopes: McpScope[] } | null> {
  const r = await pool().query<{ grant_id: string; client_id: string; email: string; resource: string; scopes: McpScope[] }>(
    `update public.mcp_grants g set last_used_at=now()
       from public.mcp_tokens t
      where t.token_hash=$1 and t.kind='access' and t.revoked_at is null and t.expires_at > now() and g.id=t.grant_id and g.revoked_at is null
      returning g.id as grant_id, g.client_id, g.email, t.resource, g.scopes`, [tokenHash]);
  const row = r.rows[0];
  return row ? { grantId: row.grant_id, clientId: row.client_id, email: row.email, resource: row.resource, scopes: row.scopes } : null;
}

/** 연결 끊기 — 연결과 그 아래 모든 토큰을 폐기. email 을 주면 그 사람 연결만. */
export async function revokeMcpGrant(grantId: string, email?: string): Promise<boolean> {
  const r = await pool().query(
    `update public.mcp_grants set revoked_at=now() where id=$1 and revoked_at is null ${email ? "and lower(email)=lower($2)" : ""}`,
    email ? [grantId, email] : [grantId]);
  const hit = (r.rowCount ?? 0) > 0;
  if (email && !hit) return false; // 남의 연결 — 토큰도 건드리지 않는다.
  await pool().query(`update public.mcp_tokens set revoked_at=now() where grant_id=$1 and revoked_at is null`, [grantId]);
  return hit;
}

export type McpGrantSummary = {
  id: string; clientId: string; clientName: string; redirectUri: string; createdAt: Date; lastUsedAt: Date | null; writes7d: [number, number, number];
};

/** 내 연결 목록 — 살아 있는 연결만, 최근 7일 STEP 별 기록 수와 함께. */
export async function listMcpGrants(email: string): Promise<McpGrantSummary[]> {
  const r = await pool().query<{ id: string; client_id: string; name: string; redirect_uri: string; created_at: Date; last_used_at: Date | null; s1: number; s2: number; s3: number }>(
    `select g.id, g.client_id, c.name, c.redirect_uris[1] as redirect_uri, g.created_at, g.last_used_at,
            count(*) filter (where w.step=1)::int as s1, count(*) filter (where w.step=2)::int as s2, count(*) filter (where w.step=3)::int as s3
       from public.mcp_grants g
       join public.mcp_clients c on c.client_id=g.client_id
       left join public.mcp_writes w on w.grant_id=g.id and w.created_at > now() - interval '7 days'
      where lower(g.email)=lower($1) and g.revoked_at is null
      group by g.id, c.name, c.redirect_uris
      order by g.created_at desc`, [email]);
  return r.rows.map((row) => ({
    id: row.id, clientId: row.client_id, clientName: row.name, redirectUri: row.redirect_uri, createdAt: new Date(row.created_at),
    lastUsedAt: row.last_used_at ? new Date(row.last_used_at) : null, writes7d: [row.s1, row.s2, row.s3],
  }));
}


/* ── 기록 수 ─────────────────────────────────────────────────
 * mcp_previews 표(0023)는 미리보기 → 확정을 쓰던 PR-4 때 것 — 2026-12-15 바로 저장으로 바꾼 뒤 쓰지 않는다(표는 그대로 둔다).
 */

/** 연결 관리 카드의 7일 STEP 별 기록 수 — 내용 없이 도구·단계만. */
export async function recordMcpWrite(grantId: string, tool: string, step: 1 | 2 | 3): Promise<void> {
  await pool().query(`insert into public.mcp_writes (grant_id, tool, step) values ($1,$2,$3)`, [grantId, tool, step]);
}
