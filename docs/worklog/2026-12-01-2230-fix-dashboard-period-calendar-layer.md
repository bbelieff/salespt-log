## 2026-12-01 · 대시보드 기간 「직접 설정」 달력이 「오늘 챙길 일」 구역에 가림
- 브랜치 `fix/dashboard-period-calendar-layer`. belie 2026-12-01 캡처 + 「고쳐줘」 — [plan](../plans/completed/dashboard-period-calendar-layer.md).
- 원인: #1466 에서 기간 칩 바깥 상자에 준 `relative isolate` 안에 날짜 입력이 함께 있어 달력의 겹침 순서가 그 상자에 갇힘.
- 변경: `PeriodPicker` 가 칩만 제 묶음으로 격리, 날짜 입력은 밖. 대시보드 바깥 상자의 격리 제거. 달력 꺼내기 규칙은 그대로.
- 시험: 날짜 입력이 격리 묶음 밖에 있는지, 바깥 상자에 격리가 없는지, 표시는 칩 묶음의 첫 자식인지.
- 검증: 관련 시험 + `scripts/check.sh` + production build, 합성 실화면(달력 칸마다 맨 위 요소가 달력인지).
- 미완료: 운영 로그인 화면은 확인하지 못함.
