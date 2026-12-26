/**
 * /api/mcp — 경영일지 MCP 서버(mcp-connector PR-3). Bearer 토큰만 받는다(쿠키 로그인 무관).
 * 토큰 없음·무효 = 401 + WWW-Authenticate(resource_metadata, RFC 9728) → AI 앱이 OAuth 로 다시 연결.
 * 스위치(MCP_CONNECTOR_EMAILS) 밖·보관한 조직원(ADR-0046) = 403. 상태 없는 JSON 응답 — GET 스트림·세션 삭제는 405.
 */
import { appBaseUrl } from "@/config";
import { authenticateMcp } from "@/service/mcp-oauth";
import { handleMcpMessage, isSupportedProtocol, rpcError } from "@/service/mcp-server";
import { OAUTH_CORS, OAUTH_NO_STORE, oauthPreflight } from "@/util/oauth-http";
import { withApiTiming } from "@/lib/analytics/api-timing";

export const dynamic = "force-dynamic";

const MAX_BODY = 64 * 1024;
const CORS = { ...OAUTH_CORS, "Access-Control-Expose-Headers": "WWW-Authenticate" };

const json = (body: unknown, status: number, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...CORS, ...OAUTH_NO_STORE, ...extra } });

const bearer = (h: string | null): string | null => (h && /^Bearer /i.test(h) ? h.slice(7).trim() : null);

async function POST_handler(req: Request) {
  const auth = await authenticateMcp(bearer(req.headers.get("authorization")));
  if (!auth.ok && auth.reason === "invalid") {
    const metadata = `${appBaseUrl()}/.well-known/oauth-protected-resource/api/mcp`;
    return json(rpcError(null, -32001, "Unauthorized"), 401, {
      "WWW-Authenticate": `Bearer resource_metadata="${metadata}", scope="records:read records:write offline_access"`,
    });
  }
  if (!auth.ok) {
    const why = auth.reason === "paused" ? "접속이 멈춘 계정이에요. 조직 관리자에게 문의해 주세요." : "경영일지 AI 연결이 아직 이 계정에 열리지 않았어요.";
    return json(rpcError(null, -32003, why), 403);
  }

  const version = req.headers.get("mcp-protocol-version");
  if (version && !isSupportedProtocol(version)) return json(rpcError(null, -32600, `Unsupported MCP-Protocol-Version: ${version}`), 400);

  const text = await req.text();
  if (text.length > MAX_BODY) return json(rpcError(null, -32600, "Request too large"), 413);
  let msg: unknown;
  try { msg = JSON.parse(text); } catch { return json(rpcError(null, -32700, "Parse error"), 400); }
  if (Array.isArray(msg)) return json(rpcError(null, -32600, "Batch requests are not supported"), 400);

  const out = await handleMcpMessage(msg, auth.caller);
  return out ? json(out, 200) : new Response(null, { status: 202, headers: CORS });
}

const notAllowed = () => new Response(null, { status: 405, headers: { ...CORS, Allow: "POST, OPTIONS" } });

export const POST = withApiTiming("api/mcp:POST", POST_handler);
export const GET = notAllowed;
export const DELETE = notAllowed;
export const OPTIONS = oauthPreflight;
