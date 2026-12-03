# 2026-12-04 — 대시보드 「오늘 챙길 일」에서 진행기관·다음 할 일 바로 정하기

- 목표: 진행건 정체 줄(진행기관 없음·다음 할 일 없음)을 대시보드를 떠나지 않고 끝낸다(belie 「진행기관·다음 할 일 정하기도」). 실무/수납 탭과 같은 입력·같은 저장.
- 담당 파일: app/(app)/dashboard/{page.tsx,_lib/useFollowUpStalledWork.tsx} · components/dashboard/dashboard-task-zone.css · tests/components/followup-stalled-work.test.ts · components.md · plan followup-stalled-work-inline(앞선 연락 줄 plan 은 completed 로 이동).
- 변경: 정체 줄 「결과 입력」 → 진행 n·상품·진행률 · 진행기관(비었을 때, 지난 기관 자동완성) · 다음 할 일 제목·날짜·시각(기본 내일 09:00) · 중도중지로 바꾸기. 저장 = 계약 PATCH(그 진행건 기관) → POST /api/todos(같은 기관·진행건 번호).
- 검증·SHA·run: PR 본문에 기록.
- 다음: 직접 적은 할 일(밀린 할 일 완료·날짜 미루기). 30일 넘은 일 일괄 정리는 belie 결정 대기.
- 되돌리기: squash revert 1번(서버·데이터 구조 변경 없음).
