/** 0023_mcp_oauth — 다시 돌려도 안전, 해시만 받는다, 연결을 지우면 토큰·코드·미리보기·기록 수도 지워진다. 가상 값만 쓴다. */
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";

let db: PGlite;
const H = (c: string) => c.repeat(64);
beforeAll(async () => {
  db = new PGlite();
  const sql = readFileSync("lib/repo/db/migrations/0023_mcp_oauth.sql", "utf8");
  await db.exec(sql);
  await db.exec(sql);
  await db.query("insert into mcp_clients(client_id,kind,name,redirect_uris) values('https://claude.ai/oauth/claude-code-client-metadata','cimd','Claude',array['https://claude.ai/api/mcp/auth_callback'])");
}, 60000);
afterAll(async () => { await db?.close(); });

const grant = async () => {
  const id = randomUUID();
  await db.query("insert into mcp_grants(id,email,client_id,scopes) values($1,'mcp@example.test','https://claude.ai/oauth/claude-code-client-metadata',array['records:write'])", [id]);
  return id;
};
const tokenRow = (g: string, hash: string, kind = "access") =>
  db.query("insert into mcp_tokens(token_hash,grant_id,kind,resource,expires_at) values($1,$2,$3,'https://salesptlog.online/api/mcp',now()+interval '1 hour')", [hash, g, kind]);

it("토큰은 SHA-256 hex 만 들어간다(원문 거절)", async () => {
  const g = await grant();
  await tokenRow(g, H("b"));
  await expect(tokenRow(g, "mcp_raw_token_value")).rejects.toThrow();
  await expect(tokenRow(g, H("c"), "id")).rejects.toThrow();
});

it("인가 코드도 해시만, PKCE challenge 는 S256 길이(43자)만", async () => {
  const g = await grant();
  const ins = (hash: string, challenge: string) => db.query("insert into mcp_auth_codes(code_hash,grant_id,redirect_uri,code_challenge,resource,scopes,expires_at) values($1,$2,'https://claude.ai/api/mcp/auth_callback',$3,'https://salesptlog.online/api/mcp',array['records:write'],now()+interval '10 minutes')", [hash, g, challenge]);
  await ins(H("d"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  await expect(ins(H("e"), "plain-verifier")).rejects.toThrow();
  await expect(ins("raw-code", "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")).rejects.toThrow();
});

it("미리보기는 돈·일정 도구만", async () => {
  const g = await grant();
  const ins = (tool: string) => db.query("insert into mcp_previews(id,grant_id,tool,payload,expires_at) values($1,$2,$3,'{}',now()+interval '10 minutes')", [randomUUID(), g, tool]);
  await ins("add_payment");
  await expect(ins("add_db")).rejects.toThrow();
});

it("연결을 지우면 아래 행이 모두 지워진다", async () => {
  const g = await grant();
  await tokenRow(g, H("f"), "refresh");
  await db.query("insert into mcp_previews(id,grant_id,tool,payload,expires_at) values($1,$2,'add_contract','{}',now())", [randomUUID(), g]);
  await db.query("insert into mcp_writes(grant_id,tool,step) values($1,'add_db',1)", [g]);
  await expect(db.query("insert into mcp_writes(grant_id,tool,step) values($1,'add_db',4)", [g])).rejects.toThrow();
  await db.query("delete from mcp_grants where id=$1", [g]);
  for (const t of ["mcp_tokens", "mcp_previews", "mcp_writes"]) {
    const r = await db.query(`select count(*)::int as n from ${t} where grant_id=$1`, [g]);
    expect((r.rows[0] as { n: number }).n, t).toBe(0);
  }
});

it("등록되지 않은 앱에는 연결을 못 만든다", async () => {
  await expect(db.query("insert into mcp_grants(id,email,client_id,scopes) values($1,'x@example.test','unknown',array['records:read'])", [randomUUID()])).rejects.toThrow();
});
