---
slug: dashboard-period-calendar-layer
status: completed
created: 2026-12-01
worktree: .claude/worktrees/adoring-elgamal-f3fa2d (branch fix/dashboard-period-calendar-layer)
---

> **📄 이 문서는 무엇인가요?**
> - **한 줄 요약**: 대시보드 기간 「직접 설정」의 달력이 아래 「오늘 챙길 일」 구역에 가리던 것을 고친다.
> - **누가 읽나요**: 개발 세션(총괄·제작·검증), belie
> - **어떤 기능·작업과 연결?**: `components/ui/PeriodPicker.tsx`, `app/(app)/dashboard/page.tsx`
> - **읽고 나면 알 수 있는 것**: 원인, 고친 방법, 확인한 것과 못 한 것
> - **관련 문서**: [할 일 구역 개편](dashboard-task-zone.md)

# 대시보드 기간 달력이 아래 구역에 가림

## 배경
- belie 2026-12-01(캡처): 「직접 설정」 날짜를 누르면 달력 아래쪽이 「오늘 챙길 일」 구역 뒤로 들어가 날짜를 못 고른다. 「고쳐줘」.

## 원인
- 할 일 구역 개편(#1466, 2026-11-24)에서 기간 칩에 미끄러지는 표시를 넣으며 칩 묶음 바깥 상자에 `relative isolate` 를 줬다. 날짜 입력도 그 상자 안에 있어서, 달력(`.date-pop`, z-index 400)의 순서가 그 상자 안에서만 통했다. 뒤에 오는 「오늘 챙길 일」 구역(자체 격리 층)이 그 상자 전체보다 위에 그려졌다.

## 결정
1. `PeriodPicker` 가 미끄러지는 표시를 켤 때 칩만 제 묶음(`[data-period-chips]`, `relative isolate`)으로 싼다. 날짜 입력은 그 밖.
2. 대시보드의 바깥 상자에서 `relative isolate` 를 뺀다.
3. 달력 꺼내기 규칙(DateInputCustom `trapsFixed`)은 건드리지 않는다 — 격리 층까지 꺼내면 실무/수납·주간 보드 등 다른 화면의 달력 동작이 함께 바뀐다.

## 수용 기준
- 대시보드에서 달력 전체가 「오늘 챙길 일」 구역 위에 보이고 날짜를 누를 수 있다.
- 기간 칩의 미끄러지는 표시와 줄바꿈 모양은 그대로다.
- 다른 화면의 기간 칩(표시 꺼짐)은 그대로다.
