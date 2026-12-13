/** RFC 9728 보호 자원 정보 — `/.well-known/oauth-protected-resource` 와 경로 붙은 형태(`…/api/mcp`) 모두 같은 답. */
import { protectedResourceMetadata } from "@/service/mcp-oauth";
import { oauthJson, oauthPreflight } from "@/util/oauth-http";

export const dynamic = "force-dynamic";
export const GET = () => oauthJson(protectedResourceMetadata());
export const OPTIONS = oauthPreflight;
