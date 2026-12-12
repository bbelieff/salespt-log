## 2026-12-13 · MCP 커넥터 PR-1 계약
- 브랜치 `chore/mcp-connector-contract`. 요청: belie 「mcp 커넥터를 만들어서 step1~3 에 자동으로 기록」, 결정 D1~D4(수강생 전체·claude.ai+ChatGPT·말로 기록·미팅/계약/수납만 확인), 목업 승인 「승인, 시작해」.
- 변경: `lib/types/mcp.ts` · `lib/repo/db/migrations/0023_mcp_oauth.sql` · `lib/config` 스위치 `MCP_CONNECTOR_EMAILS`·`isAllowedMcpRedirect` · ADR-0041 · data-model · 승인 목업(`components/mcp/*`, `tests/browser/mcp-connector-live`, `public/brands/*`, 토큰 `partner.*`).
- 사용자 화면 변화 없음(컴포넌트는 아직 어느 페이지에도 안 붙음, 스위치 미설정).
- 운영 DB 적용은 PR-2 병합 전 DB Migrate 로. [plan](../plans/active/mcp-connector.md)
