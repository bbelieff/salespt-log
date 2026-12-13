/** POST /api/oauth/token — 코드(PKCE)·갱신 토큰 → 접근 토큰(mcp-connector PR-2). 공개 클라이언트, form-urlencoded. */
import { exchangeToken } from "@/service/mcp-oauth";
import { oauthJson, oauthPreflight } from "@/util/oauth-http";
import { withApiTiming } from "@/lib/analytics/api-timing";

/** client_secret_basic 으로 보내는 앱도 있다 — client_id 만 꺼낸다(공개 클라이언트라 비밀은 쓰지 않는다). */
function basicClientId(header: string | null): string | undefined {
  if (!header?.startsWith("Basic ")) return undefined;
  try {
    const [id] = Buffer.from(header.slice(6), "base64").toString("utf8").split(":");
    return id ? decodeURIComponent(id) : undefined;
  } catch { return undefined; }
}

async function POST_handler(req: Request) {
  const type = req.headers.get("content-type") ?? "";
  if (!type.includes("application/x-www-form-urlencoded")) {
    return oauthJson({ error: "invalid_request", error_description: "application/x-www-form-urlencoded required" }, 400);
  }
  const text = await req.text();
  if (text.length > 8 * 1024) return oauthJson({ error: "invalid_request", error_description: "body too large" }, 400);
  const form: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(text)) if (!(k in form)) form[k] = v;
  if (!form.client_id) { const id = basicClientId(req.headers.get("authorization")); if (id) form.client_id = id; }
  const r = await exchangeToken(form);
  return oauthJson(r.body, r.status);
}

export const POST = withApiTiming("api/oauth/token:POST", POST_handler);
export const OPTIONS = oauthPreflight;
