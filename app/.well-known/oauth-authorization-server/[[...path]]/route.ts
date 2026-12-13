/** RFC 8414 인가 서버 정보(mcp-connector PR-2). */
import { authorizationServerMetadata } from "@/service/mcp-oauth";
import { oauthJson, oauthPreflight } from "@/util/oauth-http";

export const dynamic = "force-dynamic";
export const GET = () => oauthJson(authorizationServerMetadata());
export const OPTIONS = oauthPreflight;
