# 할 일 구역 — 폰 화면 단순화

- 목적: 폰에서 「오늘 챙길 일」 줄과 「예정된 일」 창을 읽고 바로 누를 수 있게 줄인다(belie 2026-12-01 「모바일은 더 간추리거나 단순화」, 2026-12-02 설계안 진행 승인 — 펼침 없앰 권고안).
- 설계안: claude.ai 아티팩트 「챙길 일 모바일 단순화안」.
- 범위: 폰(할 일 줄 1024px 미만 · 예정된 일 창 768px 미만)만. PC 는 그대로.

## 변경
- `FollowUpRow`: 폰 전용 `.tz-tap` 링크(업체 · 할 일 · 왜 떴는지). `followUpPhoneReason` 추가.
- `dashboard-task-zone.css`: 폰은 `.tz-what`·`.tz-go`·`.tz-detail` 숨김, 줄 전체 링크. PC 는 `.tz-tap` 숨김.
- `FollowUpsDetailPanel`: 폰 날짜별 목록 `.ft-days`, `upcomingDayLabel`.
- `followups-table.css`: 768px 미만 표 숨김·목록 표시.

## 수용 조건
- 폰 줄에 누를 곳이 하나, 같은 말 반복 없음, 이유 한 줄(밀린 일은 붉게).
- 예정된 일: 날짜 제목 아래 시간 · 업체 · 할 일, 잘림 없이 한 줄씩.
- PC 화면 변화 없음. 시험: tests/components/follow-ups-phone.test.ts.
