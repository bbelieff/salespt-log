## 2026-12-14 · MCP 커넥터 PR-4 쓰기 도구
- 브랜치 `feat/mcp-write-tools`. belie 「PR-4 시작해」. 선행: PR-3 #1534(a447276c) 배포 success · 운영 401 확인.
- 변경: `lib/service/mcp-write.ts`(바로 저장 `add_db`·`log_contact`·`add_todo`) · `lib/service/mcp-confirm.ts`(미리보기 `book_meeting`·`meeting_result`·`add_contract`·`add_payment` → `confirm`) · `lib/service/mcp-server.ts`(도구 9개 등록·권한별 목록) · `lib/repo/db/mcp-oauth.ts`(미리보기 잡기·끝내기·풀기, 기록 수) · `lib/service/mcp-tools.ts`(실패 코드·DB 맥락 공용).
- 모든 저장은 화면과 같은 service(executeDbSheet·patchMeeting·addFromContract·addStandaloneContract·patchContractPayment·createTodo). 결정 ①~⑦은 plan Log.
- 사용자 화면 변화: 없음 — 스위치 `MCP_CONNECTOR_EMAILS` 미설정. 실제 AI 연결은 PR-5.
- 검증: `tests/service/mcp-write.pglite.test.ts` 19 · `mcp-server.pglite.test.ts` 10(도구 목록 기대값 갱신) · `mcp-oauth.pglite.test.ts` 15, check.sh. 위험·복구: 스위치 비우기 = 모든 MCP 호출 403. [plan](../plans/active/mcp-connector.md)
- 결과: #1536 squash `f47d20a3` · Deploy 49133918460 success · 운영 health 200 · `/api/mcp` 토큰 없음/가짜 토큰 401 · `/api/version` 2026.12.14-0126.
