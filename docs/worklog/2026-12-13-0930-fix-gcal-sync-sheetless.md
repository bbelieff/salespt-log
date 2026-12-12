# 2026-12-13 09:30 — 시트 없는 수강생도 구글 캘린더 등록 (gcal 개선 1a)

- 목표·변경: [plan](../plans/active/gcal-upgrade-2026-12.md) §1a.
- 담당 파일: `lib/service/todos.ts` · `lib/service/meetings-write.ts` · `lib/service/gcal-sync.ts` · `lib/repo/gcal-event-ids.ts` · 시험 2개.
- 검증: 시험·check.sh·CI·배포는 PR 본문.
- 위험·복구: 시트 있는 기수 경로는 그대로(isSheetDetached=false). squash revert 1번.
