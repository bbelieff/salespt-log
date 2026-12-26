/**
 * MCP 커넥터 OAuth 인가 서버(mcp-connector PR-2) — 일회성 PGlite 위 실제 SQL(0023).
 * 잘못된 verifier·만료 코드·다른 resource·폐기·재사용 토큰은 모두 거절, 토큰 원문은 DB·로그에 없다. 가상 값만 쓴다.
 */
import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({ db: null as PGlite | null, cimd: null as unknown, user: null as { cohort: string; status: string } | null }));
vi.mock("@/repo/users", () => ({ findUserByEmail: async () => fixture.user }));
vi.mock("pg", () => ({
  Pool: class {
    async query(text: string, params?: unknown[]) {
      const r = await fixture.db!.query(text, (params ?? []) as never[]);
      return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
    }
  },
}));
vi.mock("@/repo/mcp-client-metadata", async (orig) => ({
  ...(await orig<typeof import("@/repo/mcp-client-metadata")>()),
  fetchClientMetadata: vi.fn(async () => fixture.cimd),
}));

const ENV = { ...process.env };
const BASE = "https://log.example.test";
const RESOURCE = `${BASE}/api/mcp`;
const CLAUDE_CB = "https://claude.ai/api/mcp/auth_callback";
const me = "student@example.test";
let svc: typeof import("@/service/mcp-oauth");

beforeAll(async () => {
  fixture.db = new PGlite();
  await fixture.db.exec(readFileSync("lib/repo/db/migrations/0023_mcp_oauth.sql", "utf8"));
  process.env.DATABASE_URL = "postgres://isolated.invalid/unused";
  process.env.AUTH_URL = BASE;
  process.env.MCP_CONNECTOR_EMAILS = me;
  vi.resetModules();
  svc = await import("@/service/mcp-oauth");
}, 60_000);
afterAll(async () => {
  await fixture.db?.close();
  for (const k of ["DATABASE_URL", "AUTH_URL", "MCP_CONNECTOR_EMAILS"]) {
    if (ENV[k] === undefined) delete process.env[k]; else process.env[k] = ENV[k];
  }
});
beforeEach(async () => {
  process.env.MCP_CONNECTOR_EMAILS = me;
  await fixture.db!.exec("delete from mcp_writes; delete from mcp_tokens; delete from mcp_auth_codes; delete from mcp_grants; delete from mcp_clients;");
});

const pkce = () => {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
};

async function register(redirect = CLAUDE_CB): Promise<string> {
  const r = await svc.registerClient({ client_name: "Claude", redirect_uris: [redirect] });
  expect(r.status).toBe(201);
  return (r.body as { client_id: string }).client_id;
}

async function authorize(clientId: string, extra: Record<string, string> = {}) {
  const { verifier, challenge } = pkce();
  const check = await svc.checkAuthorizeRequest({
    client_id: clientId, redirect_uri: CLAUDE_CB, response_type: "code", state: "st-1",
    code_challenge: challenge, code_challenge_method: "S256", scope: "records:read records:write offline_access", resource: RESOURCE, ...extra,
  });
  if (check.kind !== "ok") throw new Error(`authorize ${check.kind}`);
  const url = new URL(await svc.approveAuthorization(me, check.req));
  return { verifier, code: url.searchParams.get("code")!, url };
}

async function tokens(clientId: string) {
  const a = await authorize(clientId);
  const t = await svc.exchangeToken({ grant_type: "authorization_code", code: a.code, code_verifier: a.verifier, client_id: clientId, redirect_uri: CLAUDE_CB, resource: RESOURCE });
  expect(t.status).toBe(200);
  return t.body as { access_token: string; refresh_token: string; expires_in: number; scope: string };
}

describe("메타데이터", () => {
  it("보호 자원은 이 서버를 인가 서버로, 인가 서버는 S256 만", () => {
    expect(svc.protectedResourceMetadata()).toMatchObject({ resource: RESOURCE, authorization_servers: [BASE], bearer_methods_supported: ["header"] });
    const as = svc.authorizationServerMetadata();
    expect(as).toMatchObject({ issuer: BASE, authorization_endpoint: `${BASE}/oauth/authorize`, token_endpoint: `${BASE}/api/oauth/token`, registration_endpoint: `${BASE}/api/oauth/register` });
    expect(as.code_challenge_methods_supported).toEqual(["S256"]);
    expect(as.client_id_metadata_document_supported).toBe(true);
  });
});

describe("등록", () => {
  it("공식 콜백만 등록되고, 하나라도 밖이면 전부 거절", async () => {
    expect((await svc.registerClient({ redirect_uris: ["https://evil.example/cb"] })).status).toBe(400);
    expect((await svc.registerClient({ redirect_uris: [CLAUDE_CB, "https://evil.example/cb"] })).status).toBe(400);
    expect((await svc.registerClient({})).status).toBe(400);
    const ok = await svc.registerClient({ client_name: "Claude\u0000", redirect_uris: [CLAUDE_CB] });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ client_name: "Claude", token_endpoint_auth_method: "none" });
  });

  it("CIMD — 문서의 client_id 가 주소와 같고, 허용 콜백만 남긴다", async () => {
    const id = "https://ai.example.test/oauth/client.json";
    fixture.cimd = { client_id: "https://other.example.test/x.json", client_name: "X", redirect_uris: [CLAUDE_CB] };
    expect(await svc.resolveClient(id)).toBeNull();
    fixture.cimd = { client_id: id, client_name: "Claude", redirect_uris: ["https://evil.example/cb", CLAUDE_CB] };
    expect(await svc.resolveClient(id)).toMatchObject({ kind: "cimd", name: "Claude", redirectUris: [CLAUDE_CB] });
    fixture.cimd = { client_id: id, redirect_uris: ["https://evil.example/cb"] };
    await fixture.db!.exec("delete from mcp_clients");
    expect(await svc.resolveClient(id)).toBeNull();
  });

  it("IP·사설 주소 CIMD 는 열지 않는다", async () => {
    const { isFetchableClientIdUrl, isPrivateAddress } = await import("@/repo/mcp-client-metadata");
    expect(isFetchableClientIdUrl("https://127.0.0.1/c.json")).toBe(false);
    expect(isFetchableClientIdUrl("http://ai.example.test/c.json")).toBe(false);
    expect(isFetchableClientIdUrl("https://ai.example.test/")).toBe(false);
    expect(isFetchableClientIdUrl("https://ai.example.test/c.json")).toBe(true);
    for (const ip of ["10.0.0.1", "127.0.0.1", "169.254.169.254", "172.16.0.1", "192.168.1.1", "::1", "fd00::1", "::ffff:10.0.0.1"]) expect(isPrivateAddress(ip)).toBe(true);
    expect(isPrivateAddress("8.8.8.8")).toBe(false);
  });
});

describe("authorize", () => {
  it("모르는 앱·다른 돌아갈 주소는 앱으로 돌려보내지 않는다(fatal)", async () => {
    const id = await register();
    const { challenge } = pkce();
    const base = { response_type: "code", code_challenge: challenge, code_challenge_method: "S256" };
    expect((await svc.checkAuthorizeRequest({ ...base, client_id: "mcp_nope", redirect_uri: CLAUDE_CB })).kind).toBe("fatal");
    expect((await svc.checkAuthorizeRequest({ ...base, client_id: id, redirect_uri: "https://chatgpt.com/connector_platform_oauth_redirect" })).kind).toBe("fatal");
  });

  it("plain PKCE·다른 resource 는 오류를 앱으로 돌려보낸다(state·iss 포함)", async () => {
    const id = await register();
    const { challenge } = pkce();
    const plain = await svc.checkAuthorizeRequest({ client_id: id, redirect_uri: CLAUDE_CB, response_type: "code", state: "s", code_challenge: challenge, code_challenge_method: "plain" });
    expect(plain.kind).toBe("redirect");
    const u = new URL((plain as { url: string }).url);
    expect([u.searchParams.get("error"), u.searchParams.get("state"), u.searchParams.get("iss")]).toEqual(["invalid_request", "s", BASE]);
    const other = await svc.checkAuthorizeRequest({ client_id: id, redirect_uri: CLAUDE_CB, response_type: "code", code_challenge: challenge, code_challenge_method: "S256", resource: "https://other.example.test/mcp" });
    expect(new URL((other as { url: string }).url).searchParams.get("error")).toBe("invalid_target");
  });

  it("스위치 밖 사람은 코드 대신 access_denied", async () => {
    process.env.MCP_CONNECTOR_EMAILS = "someone-else@example.test";
    const id = await register();
    const { challenge } = pkce();
    const c = await svc.checkAuthorizeRequest({ client_id: id, redirect_uri: CLAUDE_CB, response_type: "code", code_challenge: challenge, code_challenge_method: "S256" });
    if (c.kind !== "ok") throw new Error("expected ok");
    const u = new URL(await svc.approveAuthorization(me, c.req));
    expect(u.searchParams.get("error")).toBe("access_denied");
    expect(u.searchParams.get("code")).toBeNull();
  });

  it("같은 앱을 다시 연결하면 연결은 하나로 남는다", async () => {
    const id = await register();
    await authorize(id); await authorize(id);
    expect((await svc.connectionsView(me)).connections).toHaveLength(1);
  });
});

describe("token", () => {
  it("맞는 verifier 면 토큰, 접근 토큰은 MCP 주소에서만 통한다", async () => {
    const id = await register();
    const t = await tokens(id);
    expect(t).toMatchObject({ expires_in: 3600, scope: "records:read records:write offline_access" });
    expect(await svc.verifyAccessToken(t.access_token)).toMatchObject({ email: me });
    expect(await svc.verifyAccessToken(t.refresh_token)).toBeNull();
    expect(await svc.verifyAccessToken("nope")).toBeNull();
  });

  it("틀린 verifier·다른 client·다른 resource 는 거절", async () => {
    const id = await register();
    const a = await authorize(id);
    expect((await svc.exchangeToken({ grant_type: "authorization_code", code: a.code, code_verifier: pkce().verifier, client_id: id })).body).toMatchObject({ error: "invalid_grant" });
    const b = await authorize(id);
    expect((await svc.exchangeToken({ grant_type: "authorization_code", code: b.code, code_verifier: b.verifier, client_id: "mcp_other" })).body).toMatchObject({ error: "invalid_grant" });
    const c = await authorize(id);
    expect((await svc.exchangeToken({ grant_type: "authorization_code", code: c.code, code_verifier: c.verifier, client_id: id, resource: "https://other.example.test/mcp" })).body).toMatchObject({ error: "invalid_target" });
    expect((await svc.exchangeToken({ grant_type: "authorization_code", code: c.code, code_verifier: c.verifier })).status).toBe(401);
  });

  it("만료된 코드는 거절", async () => {
    const id = await register();
    const a = await authorize(id);
    await fixture.db!.exec("update mcp_auth_codes set expires_at = now() - interval '1 second'");
    expect((await svc.exchangeToken({ grant_type: "authorization_code", code: a.code, code_verifier: a.verifier, client_id: id })).body).toMatchObject({ error: "invalid_grant" });
  });

  it("코드를 두 번 쓰면 거절하고 그 연결의 토큰을 모두 폐기", async () => {
    const id = await register();
    const a = await authorize(id);
    const first = await svc.exchangeToken({ grant_type: "authorization_code", code: a.code, code_verifier: a.verifier, client_id: id });
    expect(first.status).toBe(200);
    const again = await svc.exchangeToken({ grant_type: "authorization_code", code: a.code, code_verifier: a.verifier, client_id: id });
    expect(again.body).toMatchObject({ error: "invalid_grant" });
    expect(await svc.verifyAccessToken((first.body as { access_token: string }).access_token)).toBeNull();
  });

  it("갱신은 회전 — 옛 갱신 토큰을 다시 내밀면 연결 전체 폐기", async () => {
    const id = await register();
    const t = await tokens(id);
    const next = await svc.exchangeToken({ grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: id });
    expect(next.status).toBe(200);
    const n = next.body as { access_token: string; refresh_token: string };
    expect(n.refresh_token).not.toBe(t.refresh_token);
    expect(await svc.verifyAccessToken(n.access_token)).not.toBeNull();
    const reuse = await svc.exchangeToken({ grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: id });
    expect(reuse.body).toMatchObject({ error: "invalid_grant" });
    expect(await svc.verifyAccessToken(n.access_token)).toBeNull();
    expect((await svc.exchangeToken({ grant_type: "refresh_token", refresh_token: n.refresh_token, client_id: id })).status).toBe(400);
  });

  it("끊은 연결·스위치에서 빠진 사람의 토큰은 통하지 않는다, 남의 연결은 못 끊는다", async () => {
    const id = await register();
    const t = await tokens(id);
    const [conn] = (await svc.connectionsView(me)).connections;
    expect(await svc.disconnect("other@example.test", conn!.id)).toBe(false);
    expect(await svc.verifyAccessToken(t.access_token)).not.toBeNull();
    process.env.MCP_CONNECTOR_EMAILS = "";
    expect(await svc.verifyAccessToken(t.access_token)).toBeNull();
    expect((await svc.exchangeToken({ grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: id })).status).toBe(400);
    process.env.MCP_CONNECTOR_EMAILS = me;
    const t2 = await tokens(id);
    expect(await svc.disconnect(me, conn!.id)).toBe(true);
    expect(await svc.verifyAccessToken(t2.access_token)).toBeNull();
    expect((await svc.connectionsView(me)).connections).toHaveLength(0);
  });

  it("보관(퇴사)한 조직원의 연결은 쉬고, 되돌리면 다시 연결하지 않아도 그대로 쓴다(ADR-0046)", async () => {
    const t = await tokens(await register());
    try {
      fixture.user = { cohort: "한길컨설팅(조직)", status: "archived" };
      expect(await svc.authenticateMcp(t.access_token)).toEqual({ ok: false, reason: "paused" });
      fixture.user = { cohort: "한길컨설팅(조직)", status: "active" };
      expect(await svc.authenticateMcp(t.access_token)).toMatchObject({ ok: true, caller: { email: me } });
      fixture.user = { cohort: "9", status: "archived" }; // 수료생
      expect(await svc.authenticateMcp(t.access_token)).toMatchObject({ ok: true });
    } finally {
      fixture.user = null;
    }
  });

  it("토큰·코드 원문은 DB 어디에도 없고 로그로도 나가지 않는다", async () => {
    const spies = (["log", "info", "warn", "error"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const id = await register();
    const a = await authorize(id);
    const t = (await svc.exchangeToken({ grant_type: "authorization_code", code: a.code, code_verifier: a.verifier, client_id: id })).body as { access_token: string; refresh_token: string };
    const dump = JSON.stringify((await fixture.db!.query(
      "select (select json_agg(c) from mcp_auth_codes c) as codes, (select json_agg(t) from mcp_tokens t) as tokens, (select json_agg(g) from mcp_grants g) as grants")).rows);
    for (const raw of [a.code, t.access_token, t.refresh_token]) expect(dump).not.toContain(raw);
    const logged = spies.flatMap((s) => s.mock.calls.flat().map(String)).join("\n");
    for (const raw of [a.code, t.access_token, t.refresh_token]) expect(logged).not.toContain(raw);
    spies.forEach((s) => s.mockRestore());
  });
});
