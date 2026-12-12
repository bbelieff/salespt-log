# 2026-12-12 14:00 — 할 일·한 일 날짜순·한 모양, 100% 진행건 정체 제외

- 목표: 실무 진행건 기록을 시간순 한 줄로, 끝난 기록 모양 통일, 100% 진행건은 오늘 챙길 일(정체)에서 제외. [plan](../plans/completed/todo-history-one-look.md).
- 담당 파일: `app/(app)/payment/_components/TodoSection.tsx` · `TodoRow.tsx` · `lib/analytics/dashboard-follow-ups.ts` · `tests/components/todo-section-order.test.ts` · `tests/components/todo-result-note.test.ts` · `docs/design/components.md`.
- 자율결정: 끝난 기록에서 취소선을 없앴다(한 일과 같게). History 에도 「+ 결과」를 연다(같은 결과 칸). isSlotClosed 는 건드리지 않음(장기관리 자동 이동 영향).
- 검증: 관련 시험 33파일 통과, 합성 목업에서 완료 할 일·한 일 같은 모양·날짜순 확인. check.sh·CI·배포 결과는 PR 본문.
- 위험·복구: 서버·데이터 쓰기 없음. 문제 시 squash revert 1번.
