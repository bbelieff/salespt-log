# 간편인증 서류 조회 잠시 멈춤 (2026-12-11)

- 요청(belie): 「준비 중으로 바꿔」 — CODEF 데모 30일이 끝났고, 본사 정식 견적(월 140만원)은 감당이 어려워 보류.
- 변경: `lib/config/simple-auth.ts` 에 `SIMPLE_AUTH_PAUSED = true`. `simpleAuthReady()` 가 멈춤이면 false 라 화면은 기존 「연결 준비 중」 안내로 보내기를 막고(간편인증·공동인증 둘 다), `startSimpleAuth`·`resendSimpleAuth` 는 CODEF 를 부르기 전에 503. 받은 기록 목록·원문 PDF·DB 연결은 그대로.
- 되돌리기: 정식 키(또는 다른 제공사)를 붙이면 `SIMPLE_AUTH_PAUSED = false`.
- 수용: tests/service/simple-auth-paused.test.ts(키가 있어도 준비 중 · 새 요청/다시 보내기 503 · CODEF 호출 0), 기존 simple-auth.pglite(멈춤 끔으로 흐름 그대로), check.sh·build.
- 관련: [simple-auth-scraping](../active/simple-auth-scraping.md) 「잠시 멈춤」.
