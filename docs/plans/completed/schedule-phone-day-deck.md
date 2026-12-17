---
slug: schedule-phone-day-deck
status: active
created: 2026-12-17
worktree: .claude/worktrees/determined-davinci-5bf7d5 (feat/schedule-phone-day-deck)
---

# 일정·계약 폰 주간 화면 — 날짜 카드 7장 덱

## Intent (왜)
폰(767px 이하) 일정·계약 탭은 7일 판을 위아래로 길게 늘어놓아, 원하는 날을 찾으려면 계속 굴려야 했다(belie: 「모바일 주간일정계약탭은 좀 별로」).
위에 주·7일 띠·요약 한 줄을 두고, 아래에 날짜 카드 7장을 두되 고른 날 한 장만 펼치는 화면으로 바꾼다. 목업은 2026-12-17 belie 가 「구현해줘」로 승인했다(시안 `docs/design/prototypes/schedule-phone-deck.html`).

## Acceptance Criteria (수용 기준)
- [ ] 폰 너비에서 주는 달력 주(월~일), 제목은 「이번 주 / 지난주 / 다음 주 / n주 전·뒤」 + 날짜 범위
- [ ] 7일 띠: 점 = 미팅 수·상태색(4개 넘으면 +n), 오늘 = 날짜에 파란 동그라미, 고른 날 = 진남색, 결과 대기 = 빨간 점
- [ ] 결과 5칸은 한 줄로 접고 누르면 기존 SummaryBar(이번 주 계약 금액 포함)
- [ ] 「결과 입력 대기」 한 줄(빨간 테두리·건수·가장 이른 미팅) → 그날 카드 펼침
- [ ] 날짜 카드 7장: 한 장만 펼침(진남색 머리·＋ 일정), 접힌 띠는 겹치지 않고 7일이 늘 보임, 펼친 카드는 앞 요일 띠 바로 밑, 일정이 많으면 띠가 24px 까지 얇아지고 그래도 넘치면 화면이 내려감
- [ ] 위아래로 밀면(손가락·휠) 하루씩, 월요일 위 → 지난주 일요일, 일요일 아래 → 다음 주 월요일, 「지난주」·「다음 주」 점선 띠
- [ ] 밀 수 있다는 신호: 손잡이 막대, 이웃 띠만 하얗게·멀수록 좁고 흐림, 처음 한 번 들썩임, 끌면 따라오고 넘어갈 띠에 불
- [ ] 미팅 줄·미팅 창·＋ 일정·메모/투두/일반 일정·주간 이슈·삭제한 미팅은 기존 부품 그대로
- [ ] 태블릿(768~1279px) 목록과 PC 주간 보드는 그대로
- [ ] 움직임 줄이기 설정이면 움직임 없음
- [ ] `bash scripts/check.sh` 통과, production build, 합성 데이터로 폰 화면 확인

## Context (참고)
- 시안: docs/design/prototypes/schedule-phone-deck.html
- 부품: docs/design/components.md §10-3

## Steps
1. `_lib/phone-deck.ts` 배치 계산(순수 함수)·단위 시험
2. `PhoneWeekTop`·`PhoneDayDeck` 부품, `DaySection` 의 `MeetingRow` 내보내기(+결과 대기 표시)
3. `page.tsx` 폰 분기(`useBoardView.isPhone`), 조회 주 = 폰이면 월요일
4. 합성 화면(tests/browser/schedule-live)으로 폰 확인, 문서 동기화

## Log
- 2026-12-17 목업 승인 → 구현 시작
- 2026-12-17 구현·합성 화면 확인. 일정이 많아 펼친 카드가 화면을 넘는 날은 밀기를 끄고 화면 스크롤(아래 미팅까지 내려 볼 수 있게) — 목업에 없던 경우라 추가.
- 2026-12-17 #1548 병합(ef465618) · Deploy to VPS 성공 · health 200 → completed.
