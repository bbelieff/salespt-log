## 2026-12-13 · 구글 캘린더 전용 캘린더
- 브랜치 `feat/gcal-dedicated-calendar`. belie 「권한 넓혀서 전용 캘린더 만들어줘」. [ADR-0042](../decisions/0042-gcal-app-calendar-scope.md) · [plan](../plans/active/gcal-upgrade-2026-12.md)
- 변경: `lib/repo/gcal-oauth.ts`(스코프 `calendar.app.created`·`grantsAppCalendar`·`createAppCalendar`) · `lib/repo/gcal-token.ts`(설정 `canCreateCalendar`·`appCalendarId`) · `lib/service/gcal-connect.ts`(`createDedicatedCalendar`) · `app/api/gcal/calendar/route.ts` · GcalConnectCard.
- 사용자 화면 변화: 연결 카드에 「전용 캘린더 [이름] [만들기]」, 예전 연결이면 [다시 연결] 안내.
- 검증: tests/service/gcal-dedicated-calendar.test.ts 6, check.sh. 위험·복구: 스코프 줄을 되돌리면 새 연결은 예전처럼, 이미 만든 전용 캘린더는 구글에 남고 계속 일정이 올라간다(events 스코프).
