## 2026-12-13 · MCP 커넥터 PR-3 MCP 서버·업체 찾기
- 브랜치 `feat/mcp-server`. belie 「PR-3 시작해」. 선행: PR-2 #1533(f83948a1) 배포 success · 운영 주소 확인.
- 변경: `app/api/mcp/route.ts`(Bearer 확인 → 401 `WWW-Authenticate resource_metadata` / 스위치 밖 403) · `lib/service/mcp-server.ts`(JSON-RPC: initialize·ping·tools/list·tools/call) · `lib/service/mcp-tools.ts`(`find_company` — 토큰 주인 DB 만, 민감 칸 빼고 10건) · `lib/service/mcp-oauth.ts` `authenticateMcp`(무효·스위치 밖 구분).
- 사용자 화면 변화: 없음 — 스위치 `MCP_CONNECTOR_EMAILS` 미설정이라 모든 토큰이 없다. 쓰기 도구는 PR-4.
- 검증: `tests/service/mcp-server.pglite.test.ts` 10 · `mcp-oauth.pglite.test.ts` 15, check.sh. 위험·복구: 스위치 비우기 = 모든 MCP 호출 403. [plan](../plans/active/mcp-connector.md)
- 결과: #1534 squash a447276c · Deploy to VPS 49119393233 success · health 200 · 운영 토큰 없음 401(+WWW-Authenticate)·가짜 토큰 401·GET 405·OPTIONS 204 확인.
