# 2026-12-16 feat/mcp-work-tools — AI 비서가 업무도구도 다룬다

- 목표: belie 「mcp가 업무도구에도 접근할 수 있게 해줘」
- 변경: `lib/service/mcp-worktools.ts` 읽기 전용 도구 5종(research_company · grant_matches · policy_news · training_log · work_tools) → `lib/service/mcp-server.ts` 등록·지시문, `lib/types/mcp.ts` 입력 5종, `mcp-prompts.ts` 「전화 전 준비」에 업체 조사 추가, `components/mcp/McpConnections.tsx` 「업무도구」 예시 줄(2열), plan·data-model·components.md 동기화.
- 범위 밖: 간편·공동인증 서류 조회, 사업계획서 작성은 대표 승인·인증서·파일이 필요해 주소 안내만. 새 권한·migration 없음(records:read).
- 검증: `tests/service/mcp-worktools.test.ts` 7 · `mcp-server`·`mcp-assist` 통과. check.sh 결과는 PR 에.
- 담당 파일: 위 파일들. 선행: #1542 병합.
- 위험/복구: 읽기만, 저장 없음. 바깥 조회(국세청·국민연금·뉴스)는 화면과 같은 키·캐시. 되돌리기 = revert, 급하면 스위치 끄기.
