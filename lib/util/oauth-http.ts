/** OAuth·MCP 공개 주소의 공통 응답 머리 — 토큰이 든 응답은 캐시 금지, 브라우저형 MCP 클라이언트를 위해 CORS 허용(쿠키 없음). */
export const OAUTH_CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, MCP-Protocol-Version",
  "Access-Control-Max-Age": "600",
};

export const OAUTH_NO_STORE: Record<string, string> = { "Cache-Control": "no-store", Pragma: "no-cache" };

export function oauthJson(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...OAUTH_CORS, ...OAUTH_NO_STORE, ...extra },
  });
}

export const oauthPreflight = (): Response => new Response(null, { status: 204, headers: OAUTH_CORS });
