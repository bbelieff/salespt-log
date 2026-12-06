## 2026-12-06 13:55 · 폰 할 일 칩 높이 — 실제로 낮추기

- 브랜치 fix/dashboard-phone-chip-height. 요청: belie 「분류칩 높이 아직도 높다(두 번째)」.
- 원인: #1506 의 28px 가 `.follow-ups-card button` 44px 규칙에 밀려 적용 안 됨 + 분류칩은 36px·두 줄.
- 변경: `components/dashboard/dashboard-task-zone.css` 폰 블록 — 칩·보기 전환 28px(카드 범위 선택자), 누름 영역 44px `::after`, 칩 한 줄. components.md 한 줄. [plan](../plans/completed/dashboard-phone-chip-height.md)
- 담당 파일: 위 CSS·components.md·plan·이 기록. 선행조건 없음.
- 되돌리기: squash revert.
