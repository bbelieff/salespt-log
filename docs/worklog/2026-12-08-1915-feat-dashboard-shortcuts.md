# 2026-12-08 19:15 — 대시보드 폰 바로가기 4칸

- 목표: 폰 대시보드 첫 화면에서 STEP 1·2·3과 캘린더를 한 번에 연다. [plan](../plans/completed/dashboard-shortcuts.md).
- 담당 파일: `components/dashboard/DashboardShortcuts.tsx`(새) · `app/(app)/dashboard/page.tsx` · `lib/util/role-view.ts` · `tests/components/dashboard-shortcuts.test.ts` · `docs/design/components.md`.
- 자율결정: 목업의 「STEP N」 글자 배지는 실제 아이콘을 가려서, 사이드탭 접힘 모드와 같은 번호 동그라미로 바꿨다(색·번호 같음). 목업 아이콘(이모지) 대신 사이드탭 아이콘을 그대로 쓴다.
- 검증: 시험 3개(링크 순서·주소, PC 숨김, 목적지 기억 목록) + role-view 기존 시험. 목업 화면 375·320px 확인, 1280px 숨김 확인, 누르면 /db-sheet 이동. check.sh·build·CI·배포 결과는 PR 본문.
- 위험·복구: 서버·데이터 쓰기 없음. 폰 대시보드가 세로 약 80px 길어진다. 문제 시 squash revert 1번.
