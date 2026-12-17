## 2026-12-17 · 일정·계약 폰 주간 화면 — 날짜 카드 7장 덱
- 브랜치 feat/schedule-phone-day-deck. 요청: belie 「모바일 주간일정계약탭은 좀 별로」 → 목업 여러 차례 수정 → 「구현해줘」(목업 승인, 시안 docs/design/prototypes/schedule-phone-deck.html).
- 변경: 폰(767px 이하)만 새 화면 — 달력 주(월~일) 제목·7일 띠·결과 5칸 한 줄(PhoneWeekTop), 「결과 입력 대기」 한 줄(PhonePendingRow), 날짜 카드 7장 덱(PhoneDayDeck, 배치 계산 _lib/phone-deck.ts). 태블릿 목록·PC 주간 보드는 그대로. DaySection 의 MeetingRow 를 내보내고 「결과 대기」 표시 추가. 조회 주 = 폰이면 그 주 월요일(useBoardView.isPhone).
- 결정: 폰 제목은 수강 「N주차」 대신 「이번 주 / 지난주 / 다음 주」 + 날짜(목업 그대로). 주간 이슈·삭제한 미팅은 덱 아래.
- 검증: 단위 tests/schedule/phone-deck.test.ts 6건. production build(SKIP_BUILD_CHECKS=1, CI 와 같게) 통과. 합성 화면 tests/browser/schedule-live 폰 375×812 — 7일 모두 띠 겹침 0, 일정 많은 날 띠 24px·화면 스크롤로 전환(touch-action pan-y), 가벼운 날 32px·밀기 유지, 일요일 아래 → 다음 주 월요일, 「지난주」 띠 → 지난주 일요일, ‹ › 같은 요일 유지, 결과 입력 대기 → 그날, 미팅 줄 → 기존 미팅 창. check.sh: 이 PC Node 26 의 내장 localStorage 가 jsdom 을 가려 32파일 실패 → NODE_OPTIONS=--no-experimental-webstorage 로 6100건 통과, tests/service/announcements-org.test.ts 첫 import 5초 경계 타임아웃(단독 실행 통과/실패 오감, 변경 무관).
- 미완료: 실제 폰(탭바 있는 운영 화면) 확인은 배포 뒤.
- [plan](../plans/active/schedule-phone-day-deck.md)
