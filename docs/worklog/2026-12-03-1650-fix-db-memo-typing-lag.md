# 2026-12-03 16:50 fix/db-memo-typing-lag

- 목표: DB정보 상담메모 입력 느림·가끔 흰 오류 화면 해결, DB 목록 기본 정렬 = 도달 STEP → 유입일.
- 담당 파일: app/(app)/db-sheet/_components/{LocalText.tsx,sort-rows.ts,DbDetail.tsx,Grid.tsx}, app/(app)/error.tsx, components/bug-report/error-log.ts, tests/components/db-sheet-memo-typing.test.ts, tests/browser/db-sheet-live/server.mjs, docs/design/components.md.
- 선행: 없음(master 8bb43d1e 기준).
- 검증: db-sheet 시험 47파일 636개 통과, 합성 190줄 실화면 입력 시간 110~520ms → 0~1ms·저장 확인.
- 미완료: 흰 화면의 정확한 오류 문장은 미확인(이후 오류신고에 남는다).
- 위험/복구: 글자 칸이 0.3초 늦게 목록에 반영(닫기·떠남은 즉시). 문제 시 이 PR revert.
