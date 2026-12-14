## 2026-12-14 · MCP 커넥터 PR-5 스위치 켜기
- 브랜치 `chore/mcp-connector-switch-on`. belie 「PR-5 시작해」. 선행: PR-4 #1536(f47d20a3) 배포 success.
- 변경: `.github/workflows/deploy.yml` 주입 키에 `MCP_CONNECTOR_EMAILS`(GitHub Variables 소스, 빈값 스킵 — 끄기는 `off`) · plan PR-4 병합 체크·PR-5 결정.
- 운영 값: Variables `MCP_CONNECTOR_EMAILS` = belie 계정 하나. 수강생 화면 변화 없음(belie 에게만 「AI 앱 연결」 메뉴).
- 검증: check.sh · 배포 뒤 `.env` 키 주입 로그(값 미출력) · 운영 메뉴/연결 확인. 위험·복구: Variables 값 `off` + 재배포. [plan](../plans/active/mcp-connector.md)
