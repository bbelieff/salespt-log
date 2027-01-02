## 2026-12-27 · 미팅을 연결한 업체를 고쳐도 「미팅예약」 그대로 보이기

- 브랜치 `fix/linked-meeting-save-answer`(기준 `3daa6fc0`). 요청: 미팅을 「연결」한 업체의 칸을 고쳐 저장하면 컨택결과가 「미컨택」으로 바뀌어 보이고 새로고침해야 돌아오던 것.
- 변경: 저장 명령의 답을 모두 목록과 같은 규칙(`shown` → `projectMeeting`)으로. 함께 본 자리에서 같은 문제 발견 — 다음 연락일·기록 설정·유입 반영(일정도 빈 값으로 답해 다음 저장이 막힘), 결과를 미컨택으로, 휴지통 되돌리기. 최초상담일은 바꿔 보인 결과를 저장해 연결을 풀어도 안 돌아왔다 → 저장값 위에 고친다.
- 담당 파일: `lib/repo/db/db-sheet.ts` · `tests/repo/db-sheet-absence-meeting-link.pglite.test.ts` · 문서. PR 1570 도 같은 파일(휴지통)을 고치지만 겹치는 줄 없음(`git merge-tree` 충돌 0).
- 검증: 시험용 Postgres(PGlite) 시험 10개를 먼저 써서 8개 실패를 본 뒤 고쳐 모두 통과. DB 목록 관련 64파일 881개 통과. production build(`SKIP_BUILD_CHECKS=1`)·커밋 훅 `check.sh`. 화면 코드·모양 변경 없음, 실제 화면 확인 NOT_RUN.
- 미완료: 병합·배포(belie 확인 뒤). 이미 「미팅예약」으로 저장된 옛 행은 고치지 않는다.
- [plan](../plans/completed/linked-meeting-save-answer.md)
