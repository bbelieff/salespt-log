/** POST /api/oauth/register — RFC 7591 동적 등록(mcp-connector PR-2). 리다이렉트는 claude.ai·ChatGPT 공식 콜백만 받는다. */
import { registerClient } from "@/service/mcp-oauth";
import { oauthJson, oauthPreflight } from "@/util/oauth-http";
import { withApiTiming } from "@/lib/analytics/api-timing";

const MAX_BODY = 8 * 1024;
/** 프로세스당 10분에 60건 — 허용 목록 밖은 어차피 거절이지만 표가 쓰레기로 차는 것을 막는다. */
const WINDOW_MS = 10 * 60 * 1000, LIMIT = 60;
let hits: number[] = [];

async function POST_handler(req: Request) {
  const now = Date.now();
  hits = hits.filter((t) => now - t < WINDOW_MS);
  if (hits.length >= LIMIT) return oauthJson({ error: "temporarily_unavailable", error_description: "too many registrations" }, 429);
  hits.push(now);
  const text = await req.text();
  if (text.length > MAX_BODY) return oauthJson({ error: "invalid_client_metadata", error_description: "body too large" }, 400);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return oauthJson({ error: "invalid_client_metadata", error_description: "JSON body required" }, 400); }
  const r = await registerClient(body);
  return oauthJson(r.body, r.status);
}

export const POST = withApiTiming("api/oauth/register:POST", POST_handler);
export const OPTIONS = oauthPreflight;
