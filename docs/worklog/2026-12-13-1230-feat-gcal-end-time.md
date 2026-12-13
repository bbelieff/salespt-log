# 2026-12-13 12:30 — 미팅 길이·일반 일정 끝 시각 (gcal 개선 2b)

- 목표·변경: [plan](../plans/active/gcal-upgrade-2026-12.md) §2b.
- 담당 파일: `lib/types/{meeting,todo}.ts`(선택 필드) · `lib/util/schedule-length.ts`(새) · `lib/service/{gcal-sync,gcal-import-plan,todos}.ts` · `lib/repo/gcal-client.ts`(end 읽기) · `app/api/todos/**`(종료시각 받기) · `lib/query/todos-hooks.ts` · 일정 화면 `BasicEditDetails`·`BoardMeetingPop`·`MeetingPopHead`·`WeekGrid`·`EventPopover`·`EventViewPopover`·`_lib/board.ts` · 목업 fx-schedule·fx-pay(새 필드 통과) · 시험 1개 · 문서(data-model·components·plan).
- 검증: 시험·목업 화면, check.sh·CI·배포는 PR 본문.
- 위험·복구: 새 필드는 선택·DB 전용이라 옛 기록은 1시간 그대로. squash revert 1번.
