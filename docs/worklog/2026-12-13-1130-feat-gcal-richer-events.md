# 2026-12-13 11:30 — 구글 일정에 링크·알림·색·상태 머리말 (gcal 개선 2a)

- 목표·변경: [plan](../plans/active/gcal-upgrade-2026-12.md) §2a.
- 담당 파일: `lib/service/gcal-sync.ts`(매핑) · `lib/repo/gcal-client.ts`(색·알림 본문) · `lib/repo/gcal-token.ts`(설정 meetingReminder) · `lib/service/gcal-connect.ts` · `app/api/gcal/route.ts` · `GcalConnectCard.tsx` · 목업 fx-schedule(연결 스위치) · 시험 3개 · 문서(sheet-structure·google-calendar-sync·components·plan).
- 검증: 시험·목업 화면, check.sh·CI·배포는 PR 본문.
- 위험·복구: 사용자가 구글에서 바꾼 색은 다음 동기화 때 앱 색으로 돌아간다. squash revert 1번.
