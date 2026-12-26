---
slug: test-temp-cleanup
status: active
created: 2026-12-27
worktree: ../_wt/salespt-log/test-temp-cleanup
---

# 테스트 임시 폴더 자동 정리

## Intent (왜)
화면 테스트 서버와 배포 묶음 테스트가 임시 폴더를 만들고 지우지 않아 개발 PC 의 Temp 에 수천 개가 쌓였다. 끝날 때 스스로 지우고, 강제 종료로 남은 것은 다음 실행이 치운다.

## Acceptance Criteria (수용 기준)
- [x] `tests/browser/**` 는 공용 `makeTempDir`(`tests/browser/_temp-dir.mjs`)만 쓴다 — 구조 시험이 강제
- [x] 정상·오류 종료 시 폴더 삭제, 강제 종료분은 다음 실행이 삭제, 실행 중인 다른 서버 폴더는 보존
- [x] `trainer-recruitment-delivery`·`weekly-goals-delivery` 시험과 `followups-typology` 도 끝나면 삭제
- [ ] `npm run check` 통과

## Context (참고)
- 운영 앱 코드 변경 없음. 되돌리기 = squash revert.
- 이미 쌓인 옛 이름의 폴더는 이 변경이 지우지 않는다(이름 규칙 `salespt-qa-<pid>-` 만 대상).

## Log
- 2026-12-27 구현. 타입·린트·문서 검사 통과. 시험 692파일 중 34파일은 로컬 Node 26 의 내장 localStorage 때문에 실패 → `NODE_OPTIONS=--no-experimental-webstorage` 로 전부 통과(CI 는 Node 20·22).
