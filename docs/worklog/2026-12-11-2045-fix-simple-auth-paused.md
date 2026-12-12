# 2026-12-11 20:45 fix/simple-auth-paused

- 목표: CODEF 데모 종료·정식 견적 보류에 맞춰 간편인증·공동인증 서류 조회를 「연결 준비 중」으로 멈춘다(belie 「준비 중으로 바꿔」).
- 담당 파일: lib/config/simple-auth.ts, lib/service/simple-auth.ts, tests/service/{simple-auth-paused,simple-auth.pglite}.test.ts, docs/plans/active/simple-auth-scraping.md, docs/plans/completed/simple-auth-paused.md.
- 선행: 없음(master 4117f52f 기준).
- 검증: 관련 시험 2파일 18개 통과, check.sh, build.
- 위험/복구: 새 요청만 막고 기록·원문·DB 연결은 그대로, 데이터·마이그레이션 변경 없음. 되돌리려면 `SIMPLE_AUTH_PAUSED = false` 또는 이 PR revert.
