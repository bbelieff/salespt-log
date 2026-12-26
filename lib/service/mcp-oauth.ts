/**
 * Layer: service. MCP 커넥터 OAuth 2.1 인가 서버(mcp-connector PR-2, ADR-0041).
 * 사람 확인은 기존 구글 로그인, 그 위에 경영일지 자체 토큰을 발급한다. 토큰·코드는 원문을 응답으로만 내보내고 DB 에는 해시만.
 * 표준: RFC 9728(보호 자원 정보) · RFC 8414(인가 서버 정보) · RFC 7591(DCR) · CIMD · PKCE S256 · RFC 8707(resource) · RFC 9207(iss).
 */
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { appBaseUrl, isAllowedMcpRedirect, isMcpConnectorUser } from "@/config";
import {
  MCP_ACCESS_TTL_SEC, MCP_CODE_TTL_SEC, MCP_REFRESH_TTL_SEC, McpScope,
} from "@/types/mcp";
import {
  consumeMcpAuthCode, findLiveMcpAccessToken, getMcpClient, insertMcpAuthCode, insertMcpTokens, listMcpGrants,
  openMcpGrant, revokeMcpGrant, rotateMcpRefreshToken, upsertMcpClient, type McpClientRow, type McpGrantSummary,
} from "@/repo/db/mcp-oauth";
import { fetchClientMetadata, isFetchableClientIdUrl } from "@/repo/mcp-client-metadata";
import { isPausedAccount } from "./paused-member";

const ALL_SCOPES = McpScope.options;
const DEFAULT_SCOPES: McpScope[] = ["records:read", "records:write", "offline_access"];
const CIMD_REFRESH_MS = 24 * 60 * 60 * 1000;
const allowLocal = () => process.env.NODE_ENV !== "production";

export const mcpIssuer = (): string => appBaseUrl();
export const mcpResourceUrl = (): string => `${appBaseUrl()}/api/mcp`;

export const sha256Hex = (raw: string): string => createHash("sha256").update(raw).digest("hex");
const newSecret = (): string => randomBytes(32).toString("base64url");

/** PKCE S256 — base64url(SHA-256(verifier)) 와 challenge 비교. verifier 는 RFC 7636 문자·길이. */
export function verifyPkce(verifier: string, challenge: string): boolean {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false;
  const got = Buffer.from(createHash("sha256").update(verifier).digest("base64url"));
  const want = Buffer.from(challenge);
  return got.length === want.length && timingSafeEqual(got, want);
}

/* ── 메타데이터 ─────────────────────────────────────────── */

export function protectedResourceMetadata() {
  return {
    resource: mcpResourceUrl(),
    authorization_servers: [mcpIssuer()],
    scopes_supported: ALL_SCOPES,
    bearer_methods_supported: ["header"],
    resource_name: "경영일지",
  };
}

export function authorizationServerMetadata() {
  const base = mcpIssuer();
  return {
    issuer: base,
    authorization_endpoint: `${base}/oauth/authorize`,
    token_endpoint: `${base}/api/oauth/token`,
    registration_endpoint: `${base}/api/oauth/register`,
    scopes_supported: ALL_SCOPES,
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["none"],
    code_challenge_methods_supported: ["S256"],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
  };
}

/* ── 클라이언트 등록 ───────────────────────────────────── */

export type OAuthError = { error: string; error_description: string };
const oerr = (error: string, error_description: string): OAuthError => ({ error, error_description });

const cleanName = (v: unknown, fallback: string): string => {
  const s = typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 100) : "";
  return s || fallback;
};

/** RFC 7591 동적 등록 — 리다이렉트가 전부 허용 목록 안이어야 한다. 공개 클라이언트(none)로만 등록. */
export async function registerClient(body: unknown): Promise<{ status: 201; body: Record<string, unknown> } | { status: 400; body: OAuthError }> {
  if (!body || typeof body !== "object") return { status: 400, body: oerr("invalid_client_metadata", "JSON body required") };
  const b = body as Record<string, unknown>;
  const uris = b.redirect_uris;
  if (!Array.isArray(uris) || uris.length < 1 || uris.length > 10 || uris.some((u) => typeof u !== "string")) {
    return { status: 400, body: oerr("invalid_redirect_uri", "redirect_uris must be 1-10 strings") };
  }
  if ((uris as string[]).some((u) => !isAllowedMcpRedirect(u, { allowLocal: allowLocal() }))) {
    return { status: 400, body: oerr("invalid_redirect_uri", "redirect_uri not allowed") };
  }
  const clientId = `mcp_${randomBytes(16).toString("hex")}`;
  const name = cleanName(b.client_name, "AI 앱");
  await upsertMcpClient({ clientId, kind: "dcr", name, redirectUris: uris as string[] });
  return {
    status: 201,
    body: {
      client_id: clientId,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: name,
      redirect_uris: uris,
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    },
  };
}

/** client_id 로 앱 찾기 — https 주소면 CIMD 를 받아(하루 캐시) 등록, 아니면 DCR 로 받은 것. */
export async function resolveClient(clientId: string): Promise<McpClientRow | null> {
  if (!clientId || clientId.length > 500) return null;
  const cached = await getMcpClient(clientId);
  if (!clientId.startsWith("https://")) return cached?.kind === "dcr" ? cached : null;
  if (!isFetchableClientIdUrl(clientId)) return null;
  if (cached && Date.now() - cached.createdAt.getTime() < CIMD_REFRESH_MS) return cached;
  let doc: unknown;
  try { doc = await fetchClientMetadata(clientId); } catch { return cached ?? null; }
  if (!doc || typeof doc !== "object") return null;
  const d = doc as Record<string, unknown>;
  if (d.client_id !== clientId) return null;
  const uris = Array.isArray(d.redirect_uris) ? d.redirect_uris.filter((u): u is string => typeof u === "string") : [];
  const allowed = uris.filter((u) => isAllowedMcpRedirect(u, { allowLocal: allowLocal() })).slice(0, 10);
  if (allowed.length === 0) return null;
  const row = { clientId, kind: "cimd" as const, name: cleanName(d.client_name, new URL(clientId).hostname), redirectUris: allowed };
  await upsertMcpClient(row);
  return { ...row, createdAt: new Date() };
}

/* ── 인가(authorize) ────────────────────────────────────── */

export type AuthorizeParams = Record<string, string | undefined>;

export type AuthorizeRequest = {
  client: McpClientRow; redirectUri: string; state: string; codeChallenge: string; scopes: McpScope[]; resource: string;
};

/**
 * 검증 결과
 * - fatal: client·redirect_uri 를 믿을 수 없다 → 리다이렉트하지 말고 화면에 오류.
 * - redirect: 앱으로 오류를 돌려보낸다(error·state·iss).
 */
export type AuthorizeCheck =
  | { kind: "ok"; req: AuthorizeRequest }
  | { kind: "fatal"; message: string }
  | { kind: "redirect"; url: string };

export function parseScopes(raw: string | undefined): McpScope[] {
  const asked = (raw ?? "").split(/\s+/).filter((s): s is McpScope => (ALL_SCOPES as readonly string[]).includes(s));
  return asked.length ? Array.from(new Set(asked)) : DEFAULT_SCOPES;
}

const sameResource = (r: string): boolean => r.replace(/\/$/, "") === mcpResourceUrl();

export function errorRedirect(redirectUri: string, state: string, error: string, description?: string): string {
  const u = new URL(redirectUri);
  u.searchParams.set("error", error);
  if (description) u.searchParams.set("error_description", description);
  if (state) u.searchParams.set("state", state);
  u.searchParams.set("iss", mcpIssuer());
  return u.toString();
}

export async function checkAuthorizeRequest(p: AuthorizeParams): Promise<AuthorizeCheck> {
  const client = await resolveClient(p.client_id ?? "");
  if (!client) return { kind: "fatal", message: "등록되지 않은 앱이에요." };
  const redirectUri = p.redirect_uri ?? (client.redirectUris.length === 1 ? client.redirectUris[0]! : "");
  if (!client.redirectUris.includes(redirectUri) || !isAllowedMcpRedirect(redirectUri, { allowLocal: allowLocal() })) {
    return { kind: "fatal", message: "돌아갈 주소가 등록된 주소와 달라요." };
  }
  const state = (p.state ?? "").slice(0, 500);
  const back = (error: string, d: string): AuthorizeCheck => ({ kind: "redirect", url: errorRedirect(redirectUri, state, error, d) });
  if (p.response_type !== "code") return back("unsupported_response_type", "response_type must be code");
  if (p.code_challenge_method !== "S256") return back("invalid_request", "PKCE S256 required");
  if (!/^[A-Za-z0-9_-]{43}$/.test(p.code_challenge ?? "")) return back("invalid_request", "invalid code_challenge");
  const resource = p.resource ?? mcpResourceUrl();
  if (!sameResource(resource)) return back("invalid_target", "unknown resource");
  return { kind: "ok", req: { client, redirectUri, state, codeChallenge: p.code_challenge!, scopes: parseScopes(p.scope), resource: mcpResourceUrl() } };
}

/** 허용 → 코드 발급(10분·1회) 후 앱으로 돌아갈 주소. 스위치 밖 사람은 access_denied. */
export async function approveAuthorization(email: string, req: AuthorizeRequest): Promise<string> {
  if (!isMcpConnectorUser(email)) return errorRedirect(req.redirectUri, req.state, "access_denied", "not enabled for this account");
  const grantId = await openMcpGrant(randomUUID(), email, req.client.clientId, req.scopes);
  const code = newSecret();
  await insertMcpAuthCode({
    codeHash: sha256Hex(code), grantId, redirectUri: req.redirectUri, codeChallenge: req.codeChallenge,
    resource: req.resource, scopes: req.scopes, expiresAt: new Date(Date.now() + MCP_CODE_TTL_SEC * 1000),
  });
  const u = new URL(req.redirectUri);
  u.searchParams.set("code", code);
  if (req.state) u.searchParams.set("state", req.state);
  u.searchParams.set("iss", mcpIssuer());
  return u.toString();
}

/* ── 토큰 ─────────────────────────────────────────────── */

export type TokenResult = { status: 200; body: Record<string, unknown> } | { status: 400 | 401; body: OAuthError };

async function issueTokens(grantId: string, resource: string, scopes: McpScope[]): Promise<TokenResult> {
  const access = newSecret();
  const refresh = newSecret();
  const now = Date.now();
  await insertMcpTokens([
    { tokenHash: sha256Hex(access), grantId, kind: "access", resource, expiresAt: new Date(now + MCP_ACCESS_TTL_SEC * 1000) },
    { tokenHash: sha256Hex(refresh), grantId, kind: "refresh", resource, expiresAt: new Date(now + MCP_REFRESH_TTL_SEC * 1000) },
  ]);
  return {
    status: 200,
    body: { access_token: access, token_type: "Bearer", expires_in: MCP_ACCESS_TTL_SEC, refresh_token: refresh, scope: scopes.join(" ") },
  };
}

const bad = (error: string, d: string, status: 400 | 401 = 400): TokenResult => ({ status, body: oerr(error, d) });

/** POST /api/oauth/token — authorization_code(PKCE) · refresh_token(회전, 재사용 = 연결 폐기). */
export async function exchangeToken(form: Record<string, string>): Promise<TokenResult> {
  const clientId = form.client_id ?? "";
  if (!clientId) return bad("invalid_client", "client_id required", 401);
  if (form.resource !== undefined && !sameResource(form.resource)) return bad("invalid_target", "unknown resource");

  if (form.grant_type === "authorization_code") {
    if (!form.code || !form.code_verifier) return bad("invalid_request", "code and code_verifier required");
    const got = await consumeMcpAuthCode(sha256Hex(form.code));
    if (got.status === "reused") { await revokeMcpGrant(got.grantId); return bad("invalid_grant", "code already used"); }
    if (got.status === "invalid") return bad("invalid_grant", "code invalid or expired");
    const c = got.code;
    if (clientId !== c.clientId) return bad("invalid_grant", "client mismatch");
    if ((form.redirect_uri ?? c.redirectUri) !== c.redirectUri) return bad("invalid_grant", "redirect_uri mismatch");
    if (!verifyPkce(form.code_verifier, c.codeChallenge)) return bad("invalid_grant", "PKCE verification failed");
    if (!isMcpConnectorUser(c.email)) return bad("invalid_grant", "not enabled for this account");
    return issueTokens(c.grantId, c.resource, c.scopes);
  }

  if (form.grant_type === "refresh_token") {
    if (!form.refresh_token) return bad("invalid_request", "refresh_token required");
    const got = await rotateMcpRefreshToken(sha256Hex(form.refresh_token));
    if (got.status === "reused") { await revokeMcpGrant(got.grantId); return bad("invalid_grant", "refresh token reused"); }
    if (got.status === "invalid") return bad("invalid_grant", "refresh token invalid or expired");
    const t = got.token;
    if (clientId !== t.clientId) return bad("invalid_grant", "client mismatch");
    if (!isMcpConnectorUser(t.email)) return bad("invalid_grant", "not enabled for this account");
    return issueTokens(t.grantId, t.resource, t.scopes);
  }

  return bad("unsupported_grant_type", "authorization_code or refresh_token");
}

/** MCP 요청의 Bearer 토큰 → 누구인지. aud(resource)·연결·스위치가 모두 맞아야 한다(PR-3 이 쓴다). */
export type McpCaller = { email: string; grantId: string; scopes: McpScope[] };

/** MCP 요청의 Bearer 토큰 확인 — invalid = 401(다시 연결), forbidden = 스위치 밖 403, paused = 보관한 조직원 403(둘 다 연결은 살아 있어 되돌리면 그대로 쓴다). */
export async function authenticateMcp(raw: string | null | undefined): Promise<{ ok: true; caller: McpCaller } | { ok: false; reason: "invalid" | "forbidden" | "paused" }> {
  if (!raw || raw.length > 200) return { ok: false, reason: "invalid" };
  const t = await findLiveMcpAccessToken(sha256Hex(raw));
  if (!t || !sameResource(t.resource)) return { ok: false, reason: "invalid" };
  if (!isMcpConnectorUser(t.email)) return { ok: false, reason: "forbidden" };
  if (await isPausedAccount(t.email)) return { ok: false, reason: "paused" };
  return { ok: true, caller: { email: t.email, grantId: t.grantId, scopes: t.scopes } };
}

export async function verifyAccessToken(raw: string | null | undefined): Promise<McpCaller | null> {
  const r = await authenticateMcp(raw);
  return r.ok ? r.caller : null;
}

/* ── 연결 관리 ─────────────────────────────────────────── */

export type McpConnectionView = {
  id: string; clientName: string; clientHost: string; connectedAt: string; lastUsedAt: string | null; writes7d: [number, number, number];
};

const kst = (d: Date, withTime: boolean): string =>
  d.toLocaleString("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}) }).slice(0, withTime ? 16 : 10);

/** 앱 주소의 호스트 — CIMD 는 client_id, DCR 는 돌아갈 주소에서. */
function hostOf(g: McpGrantSummary, redirect?: string): string {
  for (const v of [g.clientId, redirect]) { try { if (v?.startsWith("https://")) return new URL(v).hostname; } catch { /* 다음 후보 */ } }
  return "";
}

/** 설정 › 연결된 AI 앱 — 스위치 밖이면 DB 를 읽지 않는다. 날짜는 한국 시각. */
export async function connectionsView(email: string): Promise<{ enabled: boolean; serverUrl: string; connections: McpConnectionView[] }> {
  const serverUrl = mcpResourceUrl();
  if (!isMcpConnectorUser(email)) return { enabled: false, serverUrl, connections: [] };
  const grants = await listMcpGrants(email);
  return {
    enabled: true,
    serverUrl,
    connections: grants.map((g) => ({
      id: g.id, clientName: g.clientName, clientHost: hostOf(g, g.redirectUri), connectedAt: kst(g.createdAt, false),
      lastUsedAt: g.lastUsedAt ? kst(g.lastUsedAt, true) : null, writes7d: g.writes7d,
    })),
  };
}

export const disconnect = (email: string, grantId: string): Promise<boolean> => revokeMcpGrant(grantId, email);
