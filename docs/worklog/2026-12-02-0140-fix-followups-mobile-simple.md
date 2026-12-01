# 2026-12-02 01:40 fix/followups-mobile-simple

- 목표: 폰 「오늘 챙길 일」 줄을 업체·할 일·이유 세 줄짜리 링크로, 「예정된 일」 창을 날짜별 목록으로(PC 그대로).
- 담당 파일: components/dashboard/FollowUpRow.tsx · FollowUpsDetailPanel.tsx · dashboard-task-zone.css · followups-table.css, tests/components/follow-ups-phone.test.ts · dashboard-follow-ups-card.test.ts, docs/design/components.md.
- 선행: fix/upcoming-panel-detail-layout(#1476) 위에 쌓음 — #1476 이 먼저 병합돼야 한다.
- 검증: 관련 시험 통과, 가상 데이터 실화면(폰 375·PC 1440) 확인.
- 위험/복구: CSS·표시만 바뀐다. 문제 시 이 PR revert.
