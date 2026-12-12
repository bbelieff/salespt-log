/** MCP 커넥터 계약(mcp-connector PR-1) — 토큰 원문은 실리지 않고, 공식 콜백만 받고, 도구 입력은 화면과 같은 규칙. 가상 값만 쓴다. */
import { describe, expect, it } from "vitest";
import { afterEach } from "vitest";
import {
  AddContractInput, AddDbInput, AddPaymentInput, BookMeetingInput, LogContactInput, McpToken, McpWriteTool,
  MCP_CONFIRM_TOOLS, MCP_DIRECT_TOOLS, MCP_TOOL_STEP, TokenHash,
} from "@/types/mcp";
import { isAllowedMcpRedirect, isMcpConnectorUser } from "@/config";

const HASH = "a".repeat(64);
const token = { tokenHash: HASH, grantId: "00000000-0000-4000-8000-000000000001", kind: "access", resource: "https://salesptlog.online/api/mcp", expiresAt: "2026-12-13T10:00:00+09:00", revokedAt: null };

describe("토큰은 해시만", () => {
  it("SHA-256 hex 64자만 받는다", () => {
    expect(TokenHash.safeParse(HASH).success).toBe(true);
    expect(TokenHash.safeParse("mcp_live_abc").success).toBe(false);
    expect(TokenHash.safeParse("A".repeat(64)).success).toBe(false);
  });
  it("토큰 행에 원문 칸을 끼워 넣을 수 없다", () => {
    expect(McpToken.parse(token).tokenHash).toBe(HASH);
    expect(() => McpToken.parse({ ...token, token: "raw-secret" })).toThrow();
  });
});

describe("돌아갈 주소(redirect_uri)", () => {
  it("claude.ai·ChatGPT 공식 콜백만", () => {
    expect(isAllowedMcpRedirect("https://claude.ai/api/mcp/auth_callback")).toBe(true);
    expect(isAllowedMcpRedirect("https://chatgpt.com/connector_platform_oauth_redirect")).toBe(true);
    expect(isAllowedMcpRedirect("https://chatgpt.com/connector/oauth/abc_123-X")).toBe(true);
  });
  it("비슷한 가짜 주소·꼬리 붙은 주소는 거절", () => {
    for (const bad of [
      "https://claude.ai/api/mcp/auth_callback/../x", "https://claude.ai.evil.test/api/mcp/auth_callback",
      "http://claude.ai/api/mcp/auth_callback", "https://claude.ai/api/mcp/auth_callback?next=evil",
      "https://user@claude.ai/api/mcp/auth_callback", "https://chatgpt.com/connector/oauth/a/b",
      "https://chatgpt.com/connector/oauth/abc?x=1", "https://evil.test/cb", "not a url",
    ]) expect(isAllowedMcpRedirect(bad), bad).toBe(false);
  });
  it("localhost 는 개발에서만", () => {
    expect(isAllowedMcpRedirect("http://localhost:6274/oauth/callback")).toBe(false);
    expect(isAllowedMcpRedirect("http://localhost:6274/oauth/callback", { allowLocal: true })).toBe(true);
  });
});

describe("스위치 MCP_CONNECTOR_EMAILS", () => {
  const prev = process.env.MCP_CONNECTOR_EMAILS;
  afterEach(() => { if (prev === undefined) delete process.env.MCP_CONNECTOR_EMAILS; else process.env.MCP_CONNECTOR_EMAILS = prev; });
  it("미설정이면 아무도 안 켜진다", () => {
    delete process.env.MCP_CONNECTOR_EMAILS;
    expect(isMcpConnectorUser("a@example.test")).toBe(false);
  });
  it("목록·대소문자·* ", () => {
    process.env.MCP_CONNECTOR_EMAILS = " A@example.test ,b@example.test";
    expect(isMcpConnectorUser("a@EXAMPLE.test")).toBe(true);
    expect(isMcpConnectorUser("c@example.test")).toBe(false);
    process.env.MCP_CONNECTOR_EMAILS = "*";
    expect(isMcpConnectorUser("c@example.test")).toBe(true);
  });
});

describe("도구 입력", () => {
  it("미리보기 도구 + 바로 저장 도구 = 쓰기 도구 전부, 모두 단계가 있다", () => {
    expect([...MCP_CONFIRM_TOOLS, ...MCP_DIRECT_TOOLS].sort()).toEqual([...McpWriteTool.options].sort());
    for (const t of McpWriteTool.options) expect([1, 2, 3]).toContain(MCP_TOOL_STEP[t]);
  });
  it("DB 추가는 날짜·유형·업체명 필수, 유형은 4채널만", () => {
    expect(AddDbInput.parse({ date: "2026-12-13", channel: "매입DB", company: "가상식당" }).allowDuplicate).toBe(false);
    expect(() => AddDbInput.parse({ date: "2026-12-13", channel: "기타", company: "가상식당" })).toThrow();
    expect(() => AddDbInput.parse({ date: "12/13", channel: "매입DB", company: "가상식당" })).toThrow();
  });
  it("컨택 결과는 DB관리 결과 값만, 부재 시각은 8~21시", () => {
    const base = { leadId: "00000000-0000-4000-8000-000000000002", date: "2026-12-13" };
    expect(LogContactInput.parse({ ...base, result: "부재", absenceHours: [10, 15] }).absenceHours).toEqual([10, 15]);
    expect(() => LogContactInput.parse({ ...base, result: "통화함" })).toThrow();
    expect(() => LogContactInput.parse({ ...base, result: "부재", absenceHours: [23] })).toThrow();
  });
  it("미팅은 장소·시간 필수", () => {
    expect(() => BookMeetingInput.parse({ company: "가상식당", meetingDate: "2026-12-15", time: "14:00", place: "" })).toThrow();
    expect(BookMeetingInput.parse({ company: "가상식당", meetingDate: "2026-12-15", time: "14:00", place: "가게" }).note).toBe("");
  });
  it("계약·수납 금액은 0 이상 정수, 수납은 1원 이상", () => {
    expect(() => AddContractInput.parse({ contractDate: "2026-12-13", company: "가상식당", fee: -1 })).toThrow();
    expect(() => AddContractInput.parse({ contractDate: "2026-12-13", company: "가상식당", fee: 1.5 })).toThrow();
    expect(() => AddPaymentInput.parse({ contractRow: 3, amount: 0, paidAt: "2026-12-13" })).toThrow();
    expect(() => AddPaymentInput.parse({ contractRow: 2, amount: 100, paidAt: "2026-12-13" })).toThrow();
  });
});
