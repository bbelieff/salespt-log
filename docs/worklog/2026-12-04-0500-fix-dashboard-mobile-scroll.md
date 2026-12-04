# 2026-12-04 05:00 — 폰 대시보드 스크롤·높이 정리 · 통화 버튼 · 부 선택 칩 · 배지 배너

- 목표: belie 폰 대시보드 5가지(펼친 목록 스크롤·오른쪽 열 높이·「가장 오래 D+」·예정된 일·배지 배너) + 안내 문구 삭제 + 통화 버튼 + 부 선택 칩·탭 단추.
- 담당 파일: `components/dashboard/*`(View·SidePanel·Row·Banner·task-zone.css), `components/badges/BadgeChip.tsx`, `app/(app)/dashboard/page.tsx`·`_lib/useFollowUpPhones.ts`, 테스트, components.md, plan.
- 자율결정: 통화 번호는 DB관리시트 업체에서만 찾는다(계약·미팅에는 번호 칸이 없음) — 같은 업체명이 DB에 없으면 버튼이 안 보인다. 폰 배지는 그림만(진행 막대가 사라지지 않게).
- 되돌리기: squash revert 1번.
