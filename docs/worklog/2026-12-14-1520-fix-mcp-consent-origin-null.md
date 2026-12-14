## 2026-12-14 · AI 앱 연결 동의 [연결 허용] 403 고침
- 브랜치 `fix/mcp-consent-origin-null`. 선행: #1537(631ab4d6) 스위치 belie 켜짐. belie 첫 claude.ai 연결에서 `/api/oauth/authorize` 403 `forbidden`.
- 원인: `app/oauth/authorize/page.tsx` 의 `referrer: "no-referrer"` 때문에 폼 POST 의 Origin 이 `null` → `sameSite()` 실패. 운영에 `Origin: null` POST → 403, 정상 Origin → 401(로그인 필요)로 재현.
- 변경: `referrer: "same-origin"` + `tests/components/mcp-consent-referrer.test.ts`. 같은 사이트 Origin 검사(CSRF)는 그대로.
- 사용자 화면 변화: belie 의 AI 앱 연결 [연결 허용]이 끝까지 간다(수강생은 스위치 밖). 위험·복구: revert. [plan](../plans/active/mcp-connector.md)
