# 2026-12-03 — 대시보드 「오늘 챙길 일」에서 미팅 결과 바로 입력

- 목표: 「미팅 결과 입력」 줄(전수 집계 186건, 183건이 7일 넘게 밀림)을 대시보드를 떠나지 않고 끝낸다. belie 요청 「실제 그 탭에서 하는 것과 비슷하게」.
- 담당 파일: components/dashboard/{FollowUpRow,DashboardFollowUpsView,DashboardFollowUps}.tsx · dashboard-task-zone.css · app/(app)/dashboard/{page.tsx,_lib/useFollowUpMeetingResult.tsx} · components.md · plan followup-meeting-result-inline.
- 변경: 그 줄에 「결과 입력」(폰은 줄 전체) → 줄 아래에 일정·계약 탭 미팅 창 본문(BoardMeetingPop) 그대로. 저장은 useMeetingPatch/useMeetingActions(계약 → 장부 연결 포함). 토스트·장부 연결 확인·삭제 확인 창은 페이지가 띄워 줄이 사라져도 끊기지 않는다. 사유 빠른 선택 칩은 이 칸에서 PC 에도 보인다.
- 검증·SHA·run: PR 본문에 기록.
- 다음: 첫 연락/다시 연락(컨택 결과) → 진행기관·다음 할 일 → 직접 할 일. 30일 넘은 일 일괄 정리는 belie 결정 대기.
- 되돌리기: squash revert 1번(데이터 구조 변경 없음).
