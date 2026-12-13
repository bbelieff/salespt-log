> **📄 이 문서는 무엇인가요?**
> - **한 줄 요약**: 구글 캘린더 연동 개선(2026-12 belie 「바로 진행해줘」)의 결정과 단계별 진행 기록.
> - **누가 읽나요**: 개발자, 에이전트, belie
> - **어떤 기능·작업과 연결?**: `lib/service/gcal-*.ts`, `lib/repo/gcal-*.ts`, 연결 카드(GcalConnectCard)
> - **관련 문서**: [google-calendar-sync](google-calendar-sync.md) · [gcal-import-general](gcal-import-general.md) · 기획안 아티팩트 「구글 캘린더 연동 한 단계 올리기」

# 구글 캘린더 연동 개선 (2026-12-13)

## 결정 (belie 2026-12-13)
- 캘린더 연동은 **점수와 분리**한다(「이제 아레나 안해」). 구글에서 바꾼 일정은 확인 없이 앱에 반영.
- 전용 캘린더 이름은 「세일즈PT」 고정이 아니라 **사용자가 입력**(기본값 = 자기 업체명).
- 구글 앱 검증 심사는 **하지 않는다**(「확인되지 않은 앱」 경고는 연결 카드 안내로 넘긴다).
- 이월 미팅은 지금처럼 올리지 않는다 — 원래 미팅이 이미 올라가 있어 중복(meetings-write 주석).

## 단계
1. 새는 곳 막기
   - [x] 1a 시트 없는 수강생·떼어 낸 기수도 구글 등록(시트 큐에서 분리) — `fix/gcal-sync-sheetless`
   - [x] 1b 캘린더를 바꾸면 이벤트 옮기기(events.move, 실패 시 지우고 새로) — `fix/gcal-calendar-move`
   - [x] 1c 연동 상태 기록·표시(토큰 풀림 표식·안내, PostHog 계수) + 재시도 간격 — `fix/gcal-sync-health`
2. 쓸모 늘리기:
   - [x] 2a 「경영일지에서 열기」 링크 · 미팅 30분 전 알림(켜고 끔) · 종류별 색 · 계약/변경 머리말 — `feat/gcal-richer-events`
   - [x] 2b 끝나는 시각 — 미팅 길이(30·60·90·120분, 기본 60)·일반 일정 끝 시각·가져올 때 같은 날 끝 시각 — `feat/gcal-end-time`
   - [x] 이름을 직접 정하는 전용 캘린더 — 권한 `calendar.app.created` 추가(belie 「권한 넓혀서 전용 캘린더 만들어줘」, [ADR-0042](../../decisions/0042-gcal-app-calendar-scope.md)) — `feat/gcal-dedicated-calendar`
3. 저절로 맞춰지기:
   - [x] 15분 배경 가져오기 · 구글에서 바꾼 앱 일정 자동 반영(나중 고친 쪽 우선) — `feat/gcal-auto-sync`

## 전용 캘린더 기록
- 변경: 동의 권한에 `calendar.app.created` 추가, 연결 때 구글이 돌려준 권한으로 `canCreateCalendar` 기록. 카드(연결됨)에 권한 있으면 「전용 캘린더 [이름] [만들기]」, 없으면(예전 연결) 「한 번 더 연결하면 만들 수 있어요 [다시 연결]」. 만들면 `appCalendarId`·`calendarId` 를 새 캘린더로 바꾸고 1b 로 일정을 옮긴다. `POST /api/gcal/calendar`.
- 이름 기본값: 앱에 수강생 본인 업체명을 저장하는 칸이 없어 빈칸 + 「업체명 (예: 한빛상사)」 안내로 둔다(기본값 자동 채움은 업체명 칸이 생기면).
- 예전 연결은 끊기지 않는다 — 다시 연결 전까지 지금처럼 고른 캘린더에 올라간다.
- 검증: tests/service/gcal-dedicated-calendar.test.ts 6, check.sh.

## 1a 기록
- 원인: `queueSheetSync`/`queueMeetingSheetSync` 가 `local:` 번호면 바로 return, 떼어 낸 기수는 `whenSheetAttached` 로 잡 전체를 건너뛰어 gcal reconcile(잡 안)이 같이 빠졌다. 지우기만 요청 경로에서 직접 불려 갔다.
- 변경: 같은 직렬 큐에서 `isSheetDetached` 면 `syncTodoEventOnly`/`syncMeetingEventOnly`(최신 DB 상태로 이벤트만). `gcal-event-ids` 는 그런 번호면 시트 읽기·미러 없이 DB 만. `gcal-sync` 토글·[다시 올리기]도 그런 번호면 DB 에서 읽는다.
- 검증: tests/service/todos.test.ts(local: 만들기→reconcile·시트 0 / 지우기), tests/repo/gcal-event-ids-db.test.ts(local: DB 전용 3건), 기존 sheet-detach pglite 하네스 통과.

## 1b 기록
- 원인: 기획(google-calendar-sync §2·QA #19)엔 「캘린더 바꾸면 옮긴다」였으나 코드는 설정만 저장. 옛 캘린더 이벤트가 남고, 다음 수정 때 새 캘린더 patch 가 404 → 새로 insert = 두 벌.
- 변경: `updateGcalSettings` 가 바뀐 경우 `moveAllEvents`(DB 맵의 이 사용자 실제 이벤트 전부 events.move). 옮기기 실패 = 옛 이벤트 삭제 + 맵 비움 → 뒤에서 resyncAll 이 새 캘린더에 생성. 404 = 건너뜀(다음 동기화가 만듦). 카드 토스트 「일정 N개를 새 캘린더로 옮겼어요」.
- 한계: 구글에서 가져온 일정(gcalSource)은 사용자 본인 일정이라 옮기지 않는다 — 옛 캘린더에서 가져온 것은 앱에 남는다. DB 없는 환경은 옮길 목록이 없어 다시 올리기에 맡긴다.
- 검증: tests/service/gcal-calendar-move.test.ts 3건(전부 이동·맵 유지 / 실패=삭제+맵 비움, 404 건너뜀 / 같은 캘린더·미연결 no-op).

## 1c 기록
- 원인: 동기화·가져오기 실패가 console.warn 에만 남았다. 토큰이 풀려도 연동 카드를 열어야만 알았다(plan §3 「토큰 만료/철회 감지 → 무효 표시」 미구현).
- 변경
  - `lib/service/gcal-health.ts`: 토큰 거절(invalid_grant·401) → 설정 `brokenAt` 기록, 실패마다 PostHog `gcal_sync_error {reason: auth|api, where}`. 성공·재연결 때 표식 지움. 상태가 바뀔 때만 DB 쓰기.
  - `gcal-sync` guard: 즉시 1회 재시도 → 0·1초·3초 세 번. 토큰 거절은 바로 멈춤.
  - 가져오기(`gcal-import`)·연동 카드 조회도 같은 기록을 남긴다. `/api/gcal/import` 응답에 `broken`.
  - 화면: `GcalBrokenNotice`(캘린더·일정 화면 왼쪽 아래 「구글 연결이 풀렸어요 [다시 연결]」).
- 마지막 성공 시각은 기록하지 않는다 — 성공마다 DB 를 쓰게 돼서. 필요해지면 따로.
- 검증: tests/service/gcal-health.test.ts 6건(판별·기록·재시도), tests/components/gcal-broken-notice.test.ts 2건, 목업 PC·375px 화면(떠 있는 버튼과 안 겹침).

## 2a 기록
- 변경: `meetingToInput`/`todoToInput` 에 색(`GCAL_COLOR` 미팅 6·실무 8·일반 7)·설명 끝 링크(미팅 `/schedule?date=&focus=`, 실무·일반 `/calendar?date=`)·미팅 `remindMinutes` 30·상태 머리말(✓계약·(변경)). `gcal-client.toEvent` 가 colorId·reminders(없으면 useDefault=true 로 되돌림) 전송.
- 설정 `meetingReminder`(없으면 켬). 연동 카드 체크칸 「미팅 30분 전 구글 알림」. 바꾸면 뒤에서 [다시 올리기]로 이미 올린 일정에도 적용.
- 이미 올라간 일정은 다음 수정이나 [다시 올리기] 때 새 모양이 된다(배포만으로 일괄 갱신하지 않음).
- 사용자가 구글에서 직접 바꾼 색은 다음 동기화 때 앱 색으로 돌아간다.
- 연동 카드 「(점수에는 안 들어가요)」 문구 삭제(아레나 중단).
- 검증: tests/service/gcal-sync.test.ts(링크·색·알림·머리말), tests/repo/gcal-client-event.test.ts(reminders 본문), tests/service/gcal-health.test.ts(알림 끔 설정), 목업 연동 카드 화면.

## 2b 기록
- 변경: `Meeting.미팅길이?`(분)·`Todo.종료시각?`(HH:MM) — 둘 다 DB payload 전용(시트 열 없음, 옛 시트 기수에서는 저장 안 됨 = 1시간 그대로). 계산은 `@/util/schedule-length`(meetingMinutes·eventMinutes·addMinutes).
- 쓰는 곳: 주간 판 높이(WeekGrid), 결과 입력 대기 판정(needsResult), 미팅 창 머리 「11:00–12:30」, 구글 끝 시각(timedRange), 가져오기(같은 날 끝나는 구글 일정만 종료시각, 하루 넘는 건 1시간).
- 입력: 미팅 「일정 수정」에 「미팅 길이」 고르기, 일반 일정 만들기·고치기에 「끝」 시각(시작을 옮기면 길이 유지). 미팅을 새로 잡는 다른 화면(DB관리·컨택)은 그대로 1시간 — 길이는 일정 화면에서 고친다.
- 이미 가져온 구글 일정은 구글에서 다시 바뀔 때 끝 시각이 들어온다.
- 검증: tests/util/schedule-length.test.ts(길이·구글 끝·가져오기·결과 대기), 목업 PC 화면(미팅 2시간 카드·11:00–13:00 머리, 일반 일정 14:00–16:30 카드·고치기 칸).

## 3 기록
- 15분 가져오기: 새 cron 없이 기존 서버 시계(`/api/internal/push/dispatch`, 07~21시 15분마다)에 `dispatchGcalImports` 를 붙였다. 알림 보내기와 나란히 돌아 cron curl 120초 안(DB 시트 25초 + max(알림 90초, 구글 20초)). 오래 안 돈 사람부터, 20초 넘으면 다음 시계. 끄기 = 환경변수 `GCAL_AUTO_IMPORT=0`.
- 대상: DB `gcal_tokens` 에 토큰이 있는 사람(시트 레지스트리에만 토큰이 남은 옛 연결은 화면을 열 때만 — 다시 연결하면 DB 로 옮겨짐). 시트 저장 기수는 원래대로 건너뜀.
- 구글 → 앱(판단 `lib/service/gcal-pullback-plan.ts`): 앱이 올린 일정(salesptId)을 구글에서 옮기거나 늘리면 날짜·시작 시각·길이만 앱에 맞춘다. 조건 = 구글 수정 시각 > 앱 행 마지막 저장 시각(`sheet_rows.updated_at`) **그리고** 값이 다를 때. 앱에서 고치면 행 저장 → 곧바로 구글로 올라가 값이 같아지므로 되돌림 고리가 없다. 앱 쪽 올리기가 실패해 구글이 옛 값이면 구글 수정 시각이 더 이르므로 앱 쪽이 남는다.
- 받지 않는 것: 제목·메모(앱 머리말·링크가 섞임), 결과가 난 미팅(완료·계약·반려·취소), 하루 종일로 바꾼 미팅, 구글에서 지운 앱 일정(영업 기록 보호).
- 검증: tests/service/gcal-pullback-plan.test.ts(규칙 7), gcal-import.test.ts(미팅 반영·시계 돌리기·끄기), push-dispatch-route.test.ts(같은 시계에서 호출). 실제 구글 계정 확인 안 함.
