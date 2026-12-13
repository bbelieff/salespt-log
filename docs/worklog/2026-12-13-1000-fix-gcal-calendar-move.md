# 2026-12-13 10:00 — 캘린더를 바꾸면 일정을 새 캘린더로 옮긴다 (gcal 개선 1b)

- 목표·변경: [plan](../plans/active/gcal-upgrade-2026-12.md) §1b. 선행: #1526(1a) 위에 쌓음.
- 담당 파일: `lib/repo/gcal-client.ts` · `lib/repo/gcal-event-ids.ts` · `lib/repo/db/gcal-event-ids-db.ts` · `lib/service/gcal-sync.ts` · `lib/service/gcal-connect.ts` · `GcalConnectCard.tsx` · 시험 1개.
- 검증: 시험·check.sh·CI·배포는 PR 본문.
- 위험·복구: 캘린더 변경 때만 동작. squash revert 1번.
