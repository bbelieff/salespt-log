# 2026-12-13 09:00 — 일반 일정 고치기·지우기 · 겹친 카드 펼치기

- 목표·변경: [plan](../plans/completed/schedule-general-event-edit.md).
- 담당 파일: `app/(app)/schedule/_components/board/WeekGrid.tsx` · `WeekBoard.tsx` · `useMobileExtras.tsx` · `MobileDayExtra.tsx` · `week-board.css` · `app/(app)/schedule/_lib/board.ts` · `app/(app)/calendar/_components/board/EventViewPopover.tsx` · `tests/components/schedule-general-event-edit.test.ts` · `docs/design/components.md`.
- 검증: 시험·목업, check.sh·CI·배포는 PR 본문.
- 위험·복구: 기존 PATCH/DELETE 경로 재사용(새 서버 코드 없음). squash revert 1번.
