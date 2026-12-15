# 2026-12-16 feat/mcp-assistant-guide — AI 비서 메뉴·사용법 안내

- 목표: belie 「커넥터 연결방법부터 사용방법, 메뉴가 어디에 달리던지 보여야 하는데 안보이거든?」
- 원인: `/settings/connections` 입구가 헤더 로고 → 계정 메뉴 안 「AI 앱 연결」 한 줄뿐. 사용법 안내 없음.
- 변경: `components/desktop/DesktopNav.tsx` 사이드탭에 「AI 비서」(스위치 켜진 사람만, 폰 ☰ 서랍 공용) · 계정 메뉴·화면 제목 「AI 비서」 · `components/mcp/McpConnections.tsx` 「이렇게 말해 보세요」(예시 문장 + 바로가기 메뉴) · 목업 서버에 연결 목록 응답 · components.md·plan 동기화.
- 검증: 목업(실제 컴포넌트) PC 1440·폰 375 화면 확인, 폰 ☰ 서랍에 「AI 비서」 확인. check.sh 결과는 PR 에.
- 담당 파일: 위 파일들. 선행: #1541 병합.
- 위험/복구: 화면 문구·메뉴만. 되돌리기 = revert.
